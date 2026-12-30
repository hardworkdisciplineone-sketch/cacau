/* Avisa o Meta pelo servidor quando o Pix é pago (API de Conversões), mesmo com a página fechada.
   Usa o mesmo event_id do pixel do site: o Meta junta os dois e conta uma compra só.
   Só o produto principal. Só liga com META_CAPI_TOKEN no Railway. */
const PIXEL = process.env.META_PIXEL_ID || "1843606420029171";
const BASE = process.env.META_API_BASE || "https://graph.facebook.com/v23.0";
const token = () => String(process.env.META_CAPI_TOKEN || "").trim();
const enviando = new Set();

const corta = (v, n) => (v ? String(v).slice(0, n) : undefined);
// o que o navegador já manda pro pixel; fica guardado no pedido até o pagamento
function origem(req, fb) {
  const f = fb && typeof fb === "object" ? fb : {};
  return {
    ip: corta(String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim(), 60),
    ua: corta(req.headers["user-agent"], 400),
    fbp: /^fb\.\d\./.test(f.fbp || "") ? corta(f.fbp, 200) : undefined,
    fbc: /^fb\.\d\./.test(f.fbc || "") ? corta(f.fbc, 400) : undefined,
  };
}
const falta = (c) => c.status === "pago" && c.oferta === "main" && c.meta && c.meta.ua && !c.metaEnviado &&
  Date.now() - Date.parse(c.pagoEm || c.t) < 6 * 86400000;

async function compra(c, salvar) {
  if (!token() || !falta(c) || enviando.has(c.pedido)) return false;
  enviando.add(c.pedido);
  try {
    const r = await fetch(BASE + "/" + PIXEL + "/events", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        data: [{
          event_name: "Purchase", event_time: Math.floor(Math.min(Date.now(), Date.parse(c.pagoEm || c.t)) / 1000), event_id: String(c.pedido),
          action_source: "website", event_source_url: "https://fabrica-de-videos.click/checkout",
          user_data: { client_ip_address: c.meta.ip, client_user_agent: c.meta.ua, fbp: c.meta.fbp, fbc: c.meta.fbc },
          custom_data: { value: 37, currency: "BRL", content_name: "Fábrica de Vídeos IA", content_ids: ["fabrica-de-videos"], content_type: "product" },
        }],
        test_event_code: process.env.META_TEST_CODE || undefined,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("meta_fail", r.status, j.error ? String(j.error.message).slice(0, 200) : ""); return false; }
    c.metaEnviado = true; salvar();
    console.log("meta_compra", c.pedido, j.events_received);
    return true;
  } catch (e) { console.error("meta_fail", e.message); return false; }
  finally { enviando.delete(c.pedido); }
}
// tenta de novo o que falhou
function iniciar(todas, salvar) {
  setInterval(async () => { if (token()) for (const c of todas().filter(falta).slice(0, 20)) await compra(c, salvar); }, Number(process.env.META_RETRY_MS || 300000)).unref();
}
module.exports = { origem, compra, iniciar, ligado: () => Boolean(token()) };
