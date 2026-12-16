/* Mando a distancia: lógica compartida por el ordenador (index.html) y el móvil (mando.html). */
(function () {
  var NTFY = 'https://ntfy.sh';
  var ABC = 'abcdefghijklmnopqrstuvwxyz0123456789';
  var CHANNEL = /^rof-[a-z0-9]{16}$/;

  function newChannel() {
    var bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    var s = 'rof-';
    for (var i = 0; i < bytes.length; i++) s += ABC[bytes[i] % ABC.length];
    return s;
  }

  function isChannel(s) {
    return typeof s === 'string' && CHANNEL.test(s);
  }

  var MAX_LOTE = 50;

  function simple(o) {
    if (!o || typeof o !== 'object') return null;
    if (o.c === 'next' || o.c === 'prev' || o.c === 'reveal' || o.c === 'hello') return { c: o.c };
    if (o.c === 'vote' && (o.v === 'A' || o.v === 'B') && (o.d === 1 || o.d === -1)) return { c: 'vote', v: o.v, d: o.d };
    return null;
  }

  /* Devuelve la orden normalizada, o null si el texto no es una orden válida.
     {"c":"multi","l":[...]} es un lote de órdenes simples (1 a 50), para gastar menos envíos. */
  function parseCommand(text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { return null; }
    if (o && o.c === 'multi') {
      if (!Array.isArray(o.l) || o.l.length < 1 || o.l.length > MAX_LOTE) return null;
      var l = o.l.map(simple);
      return l.indexOf(null) === -1 ? { c: 'multi', l: l } : null;
    }
    return simple(o);
  }

  /* URL de la página del mando, junto a la página actual. */
  function remoteUrl(pageHref, channel) {
    var u = new URL(pageHref);
    u.search = ''; u.hash = '';
    var path = u.pathname;
    var dir = path.slice(0, path.lastIndexOf('/') + 1);
    u.pathname = dir + (/\.html?$/i.test(path) ? 'mando.html' : 'mando');
    return u.href + '?c=' + channel;
  }

  var api = { NTFY: NTFY, MAX_LOTE: MAX_LOTE, newChannel: newChannel, isChannel: isChannel, parseCommand: parseCommand, remoteUrl: remoteUrl };
  if (typeof window !== 'undefined') window.MandoCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
