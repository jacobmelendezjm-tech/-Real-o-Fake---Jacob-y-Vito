// Pruebas de navegador del mando. Usa el Edge instalado (channel: 'msedge').
// Ejecutar: npm run test:e2e
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const ROOT = resolve(import.meta.dirname, '..');
const file = (name) => pathToFileURL(resolve(ROOT, name)).href;
const CANAL = 'rof-test0123456789ab';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const until = async (fn, ms = 3000) => {
  const t0 = Date.now();
  for (;;) {
    try { return await fn(); } catch (e) { if (Date.now() - t0 > ms) throw e; }
    await new Promise((r) => setTimeout(r, 50));
  }
};

/* ---------- móvil: mando.html ---------- */

async function abrirMando(browser, { url = file('mando.html') + '?c=' + CANAL, status = 200 } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const enviados = [];
  await page.route('https://ntfy.sh/**', async (route) => {
    const req = route.request();
    if (req.method() === 'POST') enviados.push({ url: req.url(), body: req.postData() });
    await route.fulfill({ status, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(url);
  return { page, enviados, cuerpos: () => enviados.map((e) => JSON.parse(e.body)) };
}

test('mando: al abrir envía hello al canal', async (browser) => {
  const { enviados } = await abrirMando(browser);
  await until(() => assert.equal(enviados.length, 1));
  assert.equal(enviados[0].url, 'https://ntfy.sh/' + CANAL);
  assert.deepEqual(JSON.parse(enviados[0].body), { c: 'hello' });
});

test('mando: Siguiente y Anterior envían next y prev', async (browser) => {
  const { page, cuerpos } = await abrirMando(browser);
  await page.getByRole('button', { name: /Siguiente/ }).click();
  await page.getByRole('button', { name: /Anterior/ }).click();
  await until(() => assert.deepEqual(cuerpos().slice(1), [{ c: 'next' }, { c: 'prev' }]));
});

test('mando: votar suma en local y no baja de 0', async (browser) => {
  const { page, cuerpos } = await abrirMando(browser);
  const masB = page.getByRole('button', { name: 'Sumar voto B' });
  const menosB = page.getByRole('button', { name: 'Quitar voto B' });
  await masB.click();
  await until(async () => assert.equal(await page.locator('#nB').textContent(), '1'));
  await until(() => assert.deepEqual(cuerpos().at(-1), { c: 'vote', v: 'B', d: 1 }));
  await menosB.click();
  await menosB.click();
  await until(async () => assert.equal(await page.locator('#nB').textContent(), '0'));
  await until(() => assert.deepEqual(cuerpos().slice(1), [
    { c: 'vote', v: 'B', d: 1 }, { c: 'vote', v: 'B', d: -1 }, { c: 'vote', v: 'B', d: -1 }]));
});

test('mando: Revelar pide confirmación antes de enviar', async (browser) => {
  const { page, cuerpos } = await abrirMando(browser);
  const rev = page.locator('#reveal');
  await rev.click();
  await until(async () => assert.match(await rev.textContent(), /¿Seguro\? Pulsa otra vez/));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(cuerpos().filter((c) => c.c === 'reveal').length, 0);
  await rev.click();
  await until(() => assert.deepEqual(cuerpos().at(-1), { c: 'reveal' }));
});

test('mando: sin canal pide escanear el QR y desactiva los botones', async (browser) => {
  const { page, enviados } = await abrirMando(browser, { url: file('mando.html') });
  await until(async () => assert.match(await page.locator('body').textContent(), /Escanea el QR de la pantalla/));
  for (const b of await page.locator('button').all()) assert.equal(await b.isDisabled(), true);
  assert.equal(enviados.length, 0);
});

test('mando: si ntfy falla muestra un aviso de error', async (browser) => {
  const { page } = await abrirMando(browser, { status: 429 });
  await until(async () => assert.match(await page.locator('#estado').textContent(), /error/i));
});

/* ---------- ejecutor ---------- */

const browser = await chromium.launch({ channel: 'msedge' });
const only = process.argv[2];
let fail = 0;
for (const t of tests) {
  if (only && !t.name.startsWith(only)) continue;
  try { await t.fn(browser); console.log('ok   ' + t.name); }
  catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + String(e.message).split('\n').slice(0, 4).join('\n     ')); }
}
await browser.close();
console.log(fail ? `\n${fail} fallos` : '\ntodo bien');
process.exit(fail ? 1 : 0);
