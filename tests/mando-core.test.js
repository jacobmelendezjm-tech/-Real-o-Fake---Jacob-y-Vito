const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/mando-core.js');

test('newChannel genera rof- + 16 caracteres [a-z0-9], distintos cada vez', () => {
  const a = M.newChannel(), b = M.newChannel();
  assert.match(a, /^rof-[a-z0-9]{16}$/);
  assert.match(b, /^rof-[a-z0-9]{16}$/);
  assert.notEqual(a, b);
});

test('isChannel acepta solo canales válidos', () => {
  assert.equal(M.isChannel(M.newChannel()), true);
  assert.equal(M.isChannel('rof-abc'), false);
  assert.equal(M.isChannel('rof-ABCDEFGHIJKLMNOP'), false);
  assert.equal(M.isChannel(null), false);
  assert.equal(M.isChannel(undefined), false);
});

test('parseCommand normaliza órdenes válidas', () => {
  assert.deepEqual(M.parseCommand('{"c":"next"}'), { c: 'next' });
  assert.deepEqual(M.parseCommand('{"c":"prev"}'), { c: 'prev' });
  assert.deepEqual(M.parseCommand('{"c":"reveal"}'), { c: 'reveal' });
  assert.deepEqual(M.parseCommand('{"c":"hello"}'), { c: 'hello' });
  assert.deepEqual(M.parseCommand('{"c":"vote","v":"B","d":-1}'), { c: 'vote', v: 'B', d: -1 });
  assert.deepEqual(M.parseCommand('{"c":"vote","v":"A","d":1,"x":9}'), { c: 'vote', v: 'A', d: 1 });
});

test('parseCommand devuelve null para lo que no es una orden', () => {
  for (const t of ['hola', '{"c":"vote","v":"C","d":1}', '{"c":"vote","v":"A","d":5}',
    '{"c":"vote","v":"A"}', '{"c":"borrar"}', 'null', '[]', '', '{"c":"next"']) {
    assert.equal(M.parseCommand(t), null, t);
  }
});

test('remoteUrl apunta a /mando en web y a mando.html en local', () => {
  assert.equal(M.remoteUrl('https://x.vercel.app/', 'rof-aaaaaaaaaaaaaaaa'), 'https://x.vercel.app/mando?c=rof-aaaaaaaaaaaaaaaa');
  assert.equal(M.remoteUrl('https://x.vercel.app/?a=1#tarjeta', 'rof-aaaaaaaaaaaaaaaa'), 'https://x.vercel.app/mando?c=rof-aaaaaaaaaaaaaaaa');
  assert.equal(M.remoteUrl('file:///C:/p/index.html', 'rof-aaaaaaaaaaaaaaaa'), 'file:///C:/p/mando.html?c=rof-aaaaaaaaaaaaaaaa');
  assert.equal(M.remoteUrl('http://localhost:3000/index.html', 'rof-aaaaaaaaaaaaaaaa'), 'http://localhost:3000/mando.html?c=rof-aaaaaaaaaaaaaaaa');
});

test('NTFY es el servidor público', () => {
  assert.equal(M.NTFY, 'https://ntfy.sh');
});

test('parseCommand acepta lotes de órdenes válidas en orden', () => {
  assert.deepEqual(M.parseCommand('{"c":"multi","l":[{"c":"next"},{"c":"vote","v":"A","d":1,"x":2},{"c":"reveal"}]}'),
    { c: 'multi', l: [{ c: 'next' }, { c: 'vote', v: 'A', d: 1 }, { c: 'reveal' }] });
});

test('parseCommand rechaza lotes vacíos, anidados, con órdenes malas o de más de 50', () => {
  const muchos = JSON.stringify({ c: 'multi', l: Array(51).fill({ c: 'next' }) });
  for (const t of ['{"c":"multi","l":[]}', '{"c":"multi"}', '{"c":"multi","l":{}}',
    '{"c":"multi","l":[{"c":"next"},{"c":"borrar"}]}', '{"c":"multi","l":[{"c":"multi","l":[{"c":"next"}]}]}', muchos]) {
    assert.equal(M.parseCommand(t), null, t);
  }
});
