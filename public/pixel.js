/* Pixel do Meta: visita, início de checkout e compra do produto principal.
   Upsell não entra aqui (o custo por compra é calculado só pelo produto principal).
   trackSingle: manda só pra este pixel, sem duplicar no que estiver no Tag Manager. */
(function () {
  var ID = "1843606420029171", w = window, d = document;
  if (!w.fbq) {
    var n = w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!w._fbq) w._fbq = n;
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    var s = d.createElement("script"); s.async = true; s.src = "https://connect.facebook.net/en_US/fbevents.js";
    d.head.appendChild(s);
  }
  var item = { value: 37, currency: "BRL", content_name: "Fábrica de Vídeos IA", content_ids: ["fabrica-de-videos"], content_type: "product" };
  w.fbq("init", ID);
  w.fbq("trackSingle", ID, "PageView");
  if (/^\/checkout\/?$/.test(location.pathname)) w.fbq("trackSingle", ID, "InitiateCheckout", item);

  /* uma vez por pedido, mesmo se a pessoa recarregar a página */
  w.fvCompra = function (pedido) {
    var k = "fv_px_" + pedido;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); } catch (e) {}
    w.fbq("trackSingle", ID, "Purchase", item, { eventID: String(pedido) });
  };
})();
