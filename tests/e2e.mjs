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

// estado(n) decide la respuesta HTTP al envío n (0 = el hello); retraso en ms antes de responder.
async function abrirMando(browser, { url = file('mando.html') + '?c=' + CANAL, status = 200, estado = () => status, retraso = 0 } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const enviados = [];   // envíos aceptados (200)
  let n = 0;
  await page.route('https://ntfy.sh/**', async (route) => {
    const req = route.request();
    const st = estado(n++);
    if (retraso) await new Promise((r) => setTimeout(r, retraso));
    if (req.method() === 'POST' && st === 200) enviados.push({ url: req.url(), body: req.postData() });
    await route.fulfill({ status: st, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(url);
  // órdenes recibidas en orden, deshaciendo los lotes {"c":"multi","l":[...]}
  const cuerpos = () => enviados.map((e) => JSON.parse(e.body)).flatMap((c) => c.c === 'multi' ? c.l : [c]);
  return { page, enviados, cuerpos };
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
  const { page } = await abrirMando(browser, { status: 500 });
  await until(async () => assert.match(await page.locator('#estado').textContent(), /error/i));
});

test('mando: un envío atascado no bloquea los siguientes', async (browser) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const enviados = [];
  let atascar = true;
  await page.route('https://ntfy.sh/**', async (route) => {
    const body = JSON.parse(route.request().postData());
    if (body.c === 'next' && atascar) { atascar = false; return; } // nunca responde
    enviados.push(body);
    await route.fulfill({ status: 200, body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(file('mando.html') + '?c=' + CANAL);
  await page.getByRole('button', { name: /Siguiente/ }).click();
  await until(async () => assert.match(await page.locator('#estado').textContent(), /error/i), 8000);
  await page.getByRole('button', { name: /Anterior/ }).click();
  await until(() => assert.deepEqual(enviados.at(-1), { c: 'prev' }));
});

test('mando: si ntfy dice 429 guarda las pulsaciones y las reintenta sin perder ninguna', async (browser) => {
  // el hello pasa; los dos envíos siguientes reciben 429; luego todo bien
  const { page, cuerpos } = await abrirMando(browser, { estado: (n) => (n === 1 || n === 2 ? 429 : 200) });
  await until(() => assert.equal(cuerpos().length, 1));
  await page.getByRole('button', { name: /Siguiente/ }).click();
  await until(async () => assert.match(await page.locator('#estado').textContent(), /límite/i));
  await page.getByRole('button', { name: 'Sumar voto A' }).click();
  await until(() => assert.deepEqual(cuerpos().slice(1), [{ c: 'next' }, { c: 'vote', v: 'A', d: 1 }]), 15000);
  await until(async () => assert.match(await page.locator('#estado').textContent(), /conectado/));
});

test('mando: las pulsaciones rápidas se agrupan en pocos envíos', async (browser) => {
  const { page, enviados, cuerpos } = await abrirMando(browser, { retraso: 300 });
  await until(() => assert.equal(enviados.length, 1));
  const mas = page.getByRole('button', { name: 'Sumar voto A' });
  for (let i = 0; i < 10; i++) await mas.click({ delay: 0 });
  await until(() => assert.equal(cuerpos().filter((c) => c.c === 'vote').length, 10), 6000);
  assert.ok(enviados.length - 1 <= 4, 'envíos de votos: ' + (enviados.length - 1));
  assert.equal(await page.locator('#nA').textContent(), '10');
});

/* ---------- ordenador: index.html ---------- */

// Simula ntfy.sh: cada conexión SSE recibe los mensajes pendientes y se cierra;
// "retry: 50" hace que el navegador vuelva a conectar enseguida.
async function abrirPresentacion(browser, context, { fallos = 0 } = {}) {
  context ??= await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ntfy\.sh|fonts\./.test(m.text())) errores.push(m.text()); });
  const pendientes = [];
  const conexiones = [];
  await page.route('https://ntfy.sh/**', async (route) => {
    const url = route.request().url();
    conexiones.push(url);
    if (fallos > 0) { fallos--; return route.fulfill({ status: 503, body: 'caído', headers: { 'access-control-allow-origin': '*' } }); }
    const body = 'retry: 50\n\n' + pendientes.splice(0).map((msg) =>
      'data: ' + JSON.stringify({ id: 'x', event: 'message', topic: 't', message: msg }) + '\n\n').join('');
    await route.fulfill({ status: 200, body, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' } });
  });
  await page.goto(file('index.html'));
  const enviar = async (...msgs) => { pendientes.push(...msgs.map((m) => typeof m === 'string' ? m : JSON.stringify(m))); };
  const paso = () => page.locator('#stepLabel').textContent();
  const abrirPanel = async () => { await page.keyboard.press('m'); await until(async () => assert.equal(await page.locator('#mandoPanel').isVisible(), true)); };
  const canal = async () => (await page.locator('#mandoLink').getAttribute('href')).match(/c=(rof-[a-z0-9]{16})/)[1];
  return { context, page, errores, conexiones, enviar, paso, abrirPanel, canal };
}

test('ordenador: la tecla M abre el panel con QR y enlace al mando', async (browser) => {
  const { page, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  assert.ok(await page.locator('#mandoPanel').locator('svg, img, canvas').count() >= 1);
  assert.match(await page.locator('#mandoLink').getAttribute('href'), /\/mando\.html\?c=rof-[a-z0-9]{16}$/);
  await page.keyboard.press('Escape');
  await until(async () => assert.equal(await page.locator('#mandoPanel').isVisible(), false));
});

test('ordenador: el botón Mando de la cabecera abre el panel', async (browser) => {
  const { page } = await abrirPresentacion(browser);
  await page.locator('nav.top').getByRole('button', { name: /Mando/ }).click();
  await until(async () => assert.equal(await page.locator('#mandoPanel').isVisible(), true));
});

test('ordenador: al recargar conserva el mismo canal y vuelve a escuchar', async (browser) => {
  const p = await abrirPresentacion(browser);
  await p.abrirPanel();
  const antes = await p.canal();
  await p.page.close();
  const q = await abrirPresentacion(browser, p.context);
  await until(() => assert.ok(q.conexiones.some((u) => u.includes(antes + '/sse'))));
  await q.abrirPanel();
  assert.equal(await q.canal(), antes);
});

test('ordenador: hello marca el mando como conectado', async (browser) => {
  const { page, enviar, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  await until(async () => assert.match(await page.locator('#mandoEstado').textContent(), /Esperando/));
  await enviar({ c: 'hello' });
  await until(async () => assert.match(await page.locator('#mandoEstado').textContent(), /Mando conectado/));
});

test('ordenador: el panel se cierra solo al conectar el móvil', async (browser) => {
  const { page, enviar, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  await enviar({ c: 'hello' });
  await until(async () => assert.match(await page.locator('#mandoEstado').textContent(), /Mando conectado/));
  await until(async () => assert.equal(await page.locator('#mandoPanel').isVisible(), false), 4000);
});

test('ordenador: next y prev mueven la presentación', async (browser) => {
  const { enviar, paso, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  await enviar({ c: 'next' });
  await until(async () => assert.equal(await paso(), '02 / 14'));
  await enviar({ c: 'prev' });
  await until(async () => assert.equal(await paso(), '01 / 14'));
});

test('ordenador: votar desde el móvil salta a la tarjeta y suma', async (browser) => {
  const { page, enviar, paso, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  await enviar({ c: 'vote', v: 'B', d: 1 }, { c: 'vote', v: 'B', d: 1 });
  await until(async () => assert.equal(await page.locator('#vB').inputValue().catch(() => page.locator('#vB').textContent()), '2'));
  await until(async () => assert.equal(await paso(), '14 / 14'));
});

test('ordenador: revelar desde el móvil revela sin confirmación', async (browser) => {
  const { page, enviar, paso, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  await enviar({ c: 'reveal' });
  await until(async () => assert.match(await page.locator('#revealBox').getAttribute('class'), /\bon\b/));
  await until(async () => assert.equal(await paso(), '14 / 14'));
});

test('ordenador: mensajes que no son órdenes se ignoran sin errores', async (browser) => {
  const { page, enviar, paso, abrirPanel, errores } = await abrirPresentacion(browser);
  await abrirPanel();
  await enviar('hola', '{"c":"borrar"}', { c: 'next' });
  await until(async () => assert.equal(await paso(), '02 / 14'));
  assert.equal(await page.locator('#vA').textContent(), '0');
  assert.deepEqual(errores, []);
});

test('ordenador: si ntfy responde con un error HTTP vuelve a escuchar solo', async (browser) => {
  const { enviar, paso, abrirPanel, conexiones } = await abrirPresentacion(browser, undefined, { fallos: 1 });
  await abrirPanel();
  await enviar({ c: 'next' });
  await until(async () => assert.equal(await paso(), '02 / 14'), 8000);
  assert.ok(conexiones.length >= 2);
});

test('ordenador: aplica los lotes de órdenes en orden', async (browser) => {
  const { page, enviar, paso, abrirPanel } = await abrirPresentacion(browser);
  await abrirPanel();
  await enviar({ c: 'multi', l: [{ c: 'next' }, { c: 'next' }] });
  await until(async () => assert.equal(await paso(), '03 / 14'));
  await enviar({ c: 'multi', l: [{ c: 'vote', v: 'A', d: 1 }, { c: 'vote', v: 'A', d: 1 }, { c: 'vote', v: 'B', d: 1 }] });
  await until(async () => assert.equal(await page.locator('#vA').textContent(), '2'));
  assert.equal(await page.locator('#vB').textContent(), '1');
});

test('ordenador: las flechas del teclado siguen funcionando', async (browser) => {
  const { page, paso } = await abrirPresentacion(browser);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await until(async () => assert.equal(await paso(), '03 / 14'));
  await page.keyboard.press('ArrowLeft');
  await until(async () => assert.equal(await paso(), '02 / 14'));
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
