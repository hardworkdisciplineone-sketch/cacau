/* Pix pela XPag (https://xpag.global/docs).
   Variáveis: XPAG_CLIENT_ID, XPAG_CLIENT_SECRET (painel XPag → Integrações → API),
   PRECO (valor da cobrança em reais, padrão 37), SITE_URL (pro webhook, padrão https://fabrica-de-videos.click).
   Quando XPAG_CLIENT_ID e XPAG_CLIENT_SECRET estão preenchidos, o checkout usa a XPag no lugar da Cakto. */
const crypto = require("crypto");

const BASE = process.env.XPAG_BASE_URL || "https://api.xpag.global";
const ID = () => process.env.XPAG_CLIENT_ID || "";
const SECRET = () => process.env.XPAG_CLIENT_SECRET || "";
const PRECO = () => Number(process.env.PRECO || 37);
const SITE = () => (process.env.SITE_URL || "https://fabrica-de-videos.click").replace(/\/+$/, "");

function ativo() { return Boolean(ID() && SECRET()); }

async function chamar(metodo, rota, corpo) {
  const res = await fetch(BASE + rota, {
    method: metodo,
    headers: {
      "X-Client-Id": ID(),
      "X-Client-Secret": SECRET(),
      Accept: "application/json",
      ...(corpo ? { "Content-Type": "application/json" } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

// cria a cobrança Pix de valor fixo; devolve no mesmo formato que o checkout já usa
async function criarPix({ nome, cpf }) {
  const externo = "FV-" + Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex");
  const r = await chamar("POST", "/cashin", {
    currency: "BRL",
    amount: PRECO(),
    name: nome,
    document: cpf,
    description: "Fábrica de Vídeos IA",
    external_id: externo,
    webhook_url: SITE() + "/api/xpag/webhook",
  });
  const d = r.data || {};
  if (r.status >= 400 || d.ok === false || !(d.copyPaste || d.code)) {
    return { ok: false, status: r.status, erro: d.error_code || d.error || "sem_codigo", data: d };
  }
  return {
    ok: true,
    pedido: d.transaction_id || d.request_number,
    codigo: d.copyPaste || d.code,
    imagem: d.qr_img && String(d.qr_img).startsWith("data:image") ? d.qr_img : "",
    valor: PRECO(),
    expiraEm: Date.now() + Number(d.expire_minutes || 30) * 60 * 1000,
    externo,
  };
}

function mapear(status) {
  const s = String(status || "").toLowerCase();
  if (s === "confirmed" || s === "completed" || s === "paid") return "pago";
  if (["expired", "failed", "canceled", "cancelled", "refunded"].includes(s)) return "falhou";
  return "aguardando";
}

async function consultar(pedido) {
  const r = await chamar("GET", "/consult-transaction?transaction_id=" + encodeURIComponent(pedido));
  if (r.status === 404) return { status: "falhou" };
  if (r.status >= 400 || !r.data || r.data.ok === false) return { status: "aguardando", erro: r.data && r.data.error_code };
  return { status: mapear(r.data.status) };
}

// confere a assinatura do webhook: HMAC-SHA256 do corpo cru com o client secret, em hex
function assinaturaOk(corpoCru, assinatura) {
  if (!SECRET()) return false;
  const esperada = crypto.createHmac("sha256", SECRET()).update(corpoCru).digest("hex");
  const a = Buffer.from(esperada), b = Buffer.from(String(assinatura || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { ativo, criarPix, consultar, assinaturaOk, mapear };
