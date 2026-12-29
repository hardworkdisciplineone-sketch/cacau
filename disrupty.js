/* Disrupty: Pix pela API, cartão pelo link do checkout deles e aviso de venda por webhook.
   Liga sozinha quando as três variáveis existem no Railway; sem elas o site segue na Cakto:
     DISRUPTY_PUBLIC_KEY, DISRUPTY_PRIVATE_KEY (as duas valem 180 dias) e DISRUPTY_OFFER_ID (número da oferta de R$ 37).
   Opcionais: DISRUPTY_CHECKOUT_URL (link do cartão, https://pay.disruptybr.app/c/...),
     DISRUPTY_OFFER_SERIES e DISRUPTY_OFFER_KIT (upsells; sem elas cada upsell continua na Cakto).
   Valores: mandamos em reais, eles respondem em centavos. O pedido ganha o prefixo "dsp_" pra não confundir com os da Cakto. */
const BASE = process.env.DISRUPTY_BASE_URL || "https://api-sellers.disruptybr.app";
const PREFIXO = "dsp_";
const env = (k) => String(process.env[k] || "").trim();

const ITENS = {
  main: { titulo: "Fábrica de Vídeos IA", preco: 37, env: "DISRUPTY_OFFER_ID" },
  series: { titulo: "20 Séries Prontas que Viciam", preco: 22.9, env: "DISRUPTY_OFFER_SERIES" },
  kit: { titulo: "Kit Perfil que Monetiza", preco: 14.9, env: "DISRUPTY_OFFER_KIT" },
};

function chaves() { return Boolean(env("DISRUPTY_PUBLIC_KEY") && env("DISRUPTY_PRIVATE_KEY")); }
function ofertaId(oferta) { const n = Number(env(ITENS[oferta].env)); return Number.isInteger(n) && n > 0 ? n : 0; }
function atende(oferta) { return chaves() && ofertaId("main") > 0 && ofertaId(oferta) > 0; }
function ehPedido(id) { return /^dsp_\d{1,15}$/.test(String(id)); }

function linkCartao() {
  if (!atende("main")) return "";
  try { const u = new URL(env("DISRUPTY_CHECKOUT_URL")); return u.protocol === "https:" ? u.toString() : ""; } catch { return ""; }
}

async function chamar(caminho, opcoes = {}) {
  const res = await fetch(BASE + caminho, {
    method: opcoes.body ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      ...(opcoes.body ? { "Content-Type": "application/json" } : {}),
      "x-api-public-key": env("DISRUPTY_PUBLIC_KEY"),
      "x-api-private-key": env("DISRUPTY_PRIVATE_KEY"),
    },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

// devolve no mesmo formato que o servidor já usa com a Cakto
async function criarPix({ oferta, nome, email, phone, cpf, utm }) {
  const item = ITENS[oferta];
  const u = utm || {};
  const body = {
    amount: item.preco,
    paymentMethod: "PIX",
    offerId: ofertaId(oferta),
    customer: { name: nome, email, document: cpf, phone: phone.replace(/^55(?=\d{10,11}$)/, "") },
    items: [{ title: item.titulo, unitPrice: item.preco, quantity: 1 }],
  };
  const campos = { utm_source: "utmSource", utm_medium: "utmMedium", utm_campaign: "utmCampaign", utm_content: "utmContent", utm_term: "utmTerm", sck: "sck" };
  for (const [de, para] of Object.entries(campos)) if (u[de]) body[para] = u[de];
  const r = await chamar("/api/sales", { body });
  const s = r.data && r.data.sale;
  if (r.status !== 201 && r.status !== 200) return r;
  const pix = (s && s.payment && s.payment.pix) || {};
  if (!s || !s.id || !pix.key) return { status: 502, data: { erro: "resposta sem pix" } };
  return {
    status: 201,
    data: { id: PREFIXO + s.id, refId: String(s.id), status: "waiting_payment", amount: Number(s.totalAmount || s.amount) / 100,
      pix: { qrCode: pix.key, expirationDate: pix.expiresAt } },
  };
}

const STATUS = {
  PAGO: "paid", PENDENTE: "waiting_payment", EM_PROCESSAMENTO: "waiting_payment", RECUSADO: "refused", FALHA: "failed",
  CANCELADO: "canceled", ESTORNADO: "refunded", REEMBOLSO_PENDENTE: "refund_requested",
};

// a consulta traz o produto, não a oferta: descobre o produto de cada oferta uma vez só
const produtos = {};
async function produtoDe(oferta) {
  if (!ofertaId(oferta)) return 0;
  if (!produtos[oferta]) {
    const r = await chamar("/api/offers/" + ofertaId(oferta));
    const o = (r.data && (r.data.data || r.data.offer)) || r.data || {};
    if (r.status !== 200 || !Number(o.productId)) throw new Error("oferta http " + r.status);
    produtos[oferta] = Number(o.productId);
  }
  return produtos[oferta];
}

async function getOrder(id) {
  const r = await chamar("/api/sales/" + String(id).slice(PREFIXO.length));
  const d = r.data && r.data.data;
  if (r.status !== 200 || !d) return { status: r.status === 200 ? 502 : r.status, data: {} };
  return {
    status: 200,
    data: {
      id: PREFIXO + d.id, refId: String(d.id), status: STATUS[d.status] || "waiting_payment",
      amount: Number(d.totalAmount || d.amount || 0) / 100, createdAt: d.date,
      paymentMethod: String(d.paymentMethod || "").toLowerCase(), produtoId: Number(d.productId || (d.product && d.product.id) || 0),
      customer: { name: d.customerName, email: d.customerEmail, phone: d.customerPhone },
    },
  };
}

// qual oferta nossa é essa venda ("" = outro produto da mesma conta)
async function ofertaDaVenda(produtoId) {
  if (!produtoId) return "";
  for (const o of Object.keys(ITENS)) if ((await produtoDe(o)) === produtoId) return o;
  return "";
}

module.exports = { atende, ehPedido, linkCartao, criarPix, getOrder, ofertaDaVenda, chaves, PREFIXO };
