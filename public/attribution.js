/* Atribuição: guarda UTMs/sck/fbclid da entrada e leva até o checkout (a Cakto só aceita utm_* e sck) */
(function () {
  var KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "sck"];
  var STORE = "fv_attr", TTL = 30 * 24 * 3600 * 1000;
  var w = window, d = document;

  function read() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE) || "null");
      if (o && o.t && Date.now() - o.t < TTL) return o;
    } catch (e) {}
    return null;
  }
  function write(o) { try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) {} }

  function cookie(name) {
    var m = d.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : "";
  }

  var started = false;
  function start() {
    if (started) return; started = true;
    var q = new URLSearchParams(location.search), found = {}, any = false;
    KEYS.forEach(function (k) { var v = q.get(k); if (v) { found[k] = v.slice(0, 180); any = true; } });
    var fbclid = q.get("fbclid");
    if (any || fbclid) {
      /* o clique mais recente com dados substitui o anterior */
      var o = { t: Date.now(), p: found };
      if (fbclid) o.fbclid = fbclid.slice(0, 200);
      write(o);
      /* cookie _fbc no formato do Meta, só se ainda não existir */
      if (fbclid && !cookie("_fbc")) {
        d.cookie = "_fbc=fb.1." + Date.now() + "." + encodeURIComponent(fbclid) + ";path=/;max-age=7776000;SameSite=Lax";
      }
    }
    decorate();
  }

  /* params guardados (+ os da URL atual, que têm prioridade) */
  function get() {
    var s = read(), out = {};
    if (s) for (var k in s.p) out[k] = s.p[k];
    var q = new URLSearchParams(location.search);
    KEYS.forEach(function (k) { var v = q.get(k); if (v) out[k] = v.slice(0, 180); });
    return out;
  }

  /* repassa os params nos links para /checkout */
  function decorate() {
    var p = get(), keys = Object.keys(p);
    if (!keys.length) return;
    [].slice.call(d.querySelectorAll('a[href^="/checkout"]')).forEach(function (a) {
      var u = new URL(a.getAttribute("href"), location.origin);
      keys.forEach(function (k) { if (!u.searchParams.has(k)) u.searchParams.set(k, p[k]); });
      a.setAttribute("href", u.pathname + u.search + u.hash);
    });
  }

  w.fcAttribution = { start: start, get: get, fbp: function () { return cookie("_fbp"); }, fbc: function () { return cookie("_fbc"); } };
  start();
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", decorate);
})();
