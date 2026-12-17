/* Envia as vendas do Pix (XPag) pro Utmify. Liga quando UTMIFY_API_TOKEN está preenchido
   (Utmify → Integrações → Webhooks → Credenciais de API).
   Sem banco: os dados do pedido ficam em memória e num arquivo local até o pagamento cair. */
const fs = require("fs");
const path = require("path");

const URL_API = "https://api.utmify.com.br/api-credentials/orders";
const ARQ = path.join(process.env.TMPDIR || "/tmp", "fv-pedidos.json");
const TOKEN = () => process.env.UTMIFY_API_TOKEN || "";
let pedidos = {};
try { pedidos = JSON.parse(fs.readFileSync(ARQ, "utf8")); } catch {}

function salvar() {
  const limite = Date.now() - 3 * 24 * 3600 * 1000;
  for (const k of Object.keys(pedidos)) if ((pedidos[k].t || 0) < limite) delete pedidos[k];
  try { fs.writeFileSync(ARQ, JSON.stringify(pedidos)); } catch {}
}
function dataUtc(ms) { return new Date(ms).toISOString().replace("T", " ").slice(0, 19); }

async function mandar(p, status) {
  if (!TOKEN()) return;
  const centavos = Math.round(Number(p.valor) * 100);
  const corpo = {
    orderId: p.pedido,
    platform: "FabricaDeVideos",
    paymentMethod: "pix",
    status,
    createdAt: dataUtc(p.t),
    approvedDate: status === "paid" ? dataUtc(p.pagoEm || Date.now()) : null,
    refundedAt: null,
    customer: { name: p.nome, email: p.email, phone: p.phone || null, document: p.cpf || null, country: "BR", ip: p.ip || "0.0.0.0" },
    products: [{ id: "fabrica-de-videos-ia", name: "Fábrica de Vídeos IA", planId: null, planName: null, quantity: 1, priceInCents: centavos }],
    trackingParameters: {
      src: p.utm.src || null, sck: p.utm.sck || null,
      utm_source: p.utm.utm_source || null, utm_campaign: p.utm.utm_campaign || null, utm_medium: p.utm.utm_medium || null,
      utm_content: p.utm.utm_content || null, utm_term: p.utm.utm_term || null,
    },
    commission: { totalPriceInCents: centavos, gatewayFeeInCents: 0, userCommissionInCents: centavos },
    isTest: false,
  };
  try {
    const r = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json", "x-api-token": TOKEN() }, body: JSON.stringify(corpo) });
    if (!r.ok) console.error("utmify_erro", status, r.status, (await r.text()).slice(0, 200));
    else console.log("utmify_ok", status, p.pedido);
  } catch (e) { console.error("utmify_falha", e.message); }
}

// Pix gerado: guarda os dados e avisa "aguardando pagamento"
function pixGerado(dados) {
  pedidos[dados.pedido] = { ...dados, utm: dados.utm || {}, t: Date.now() };
  salvar();
  mandar(pedidos[dados.pedido], "waiting_payment");
}

// Pix pago (vem do webhook ou da consulta da tela): avisa uma vez só
function pixPago(pedido) {
  const p = pedidos[pedido];
  if (!p) { console.error("utmify_sem_dados", pedido); return; }
  if (p.pago) return;
  p.pago = true; p.pagoEm = Date.now(); salvar();
  mandar(p, "paid");
}

module.exports = { pixGerado, pixPago };
