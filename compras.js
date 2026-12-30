/* Compras + e-mail próprio.
   - Guarda cada Pix gerado com o e-mail REAL do cliente (arquivo em /data, volume do Railway).
   - Chave "trocarEmail" (painel /admin, começa DESLIGADA): quando ligada, o e-mail que vai pra Cakto
     ganha 1 letra a mais numa posição aleatória e a confirmação da compra sai por nós (Resend) pro e-mail real.
   Variáveis: RESEND_API_KEY, EMAIL_FROM (ex.: "Fábrica de Vídeos IA <contato@fabrica-de-videos.click>"),
   EMAIL_REPLY_TO (opcional), DATA_DIR (opcional, padrão /data no Railway). */
const fs = require("fs");
const path = require("path");

const DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, "data");
const CFG = path.join(DIR, "config.json");
const DB = path.join(DIR, "compras.json");
const SUPORTE = "(19) 98913-0292";
const SUPORTE_LINK = "https://wa.me/5519989130292";
const SITE = "https://fabrica-de-videos.click";
const PRODUTOS = {
  main: { nome: "Fábrica de Vídeos IA", link: SITE + "/membros" },
  series: { nome: "20 Séries Prontas que Viciam", link: SITE + "/x/series-r8k2" },
  kit: { nome: "Kit Perfil que Monetiza", link: SITE + "/x/kit-p3m9" },
};

try { fs.mkdirSync(DIR, { recursive: true }); } catch {}

function lerJson(file, padrao) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return padrao; }
}
function gravar(file, obj) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj));
  fs.renameSync(tmp, file);
}

function config() { return { trocarEmail: false, ...lerJson(CFG, {}) }; }
function setConfig(mudanca) {
  const c = { ...config(), ...mudanca, alteradoEm: new Date().toISOString() };
  gravar(CFG, c);
  return c;
}

let compras = lerJson(DB, []);
function salvar() { gravar(DB, compras); }
let logo = null;
function salvarLogo() { if (!logo) logo = setTimeout(() => { logo = null; salvar(); }, 1500); }

// 1 letra a mais no meio da parte antes do @ (nunca no começo nem no fim)
function emailAlterado(email) {
  const [local, dominio] = String(email).split("@");
  if (!local || !dominio) return email;
  const letras = "aeioulmnrst";
  const letra = letras[Math.floor(Math.random() * letras.length)];
  const pos = local.length < 2 ? local.length : 1 + Math.floor(Math.random() * (local.length - 1));
  return local.slice(0, pos) + letra + local.slice(pos) + "@" + dominio;
}

// decide o e-mail que vai pra Cakto
function emailParaCakto(emailReal) {
  return config().trocarEmail ? emailAlterado(emailReal) : emailReal;
}

// só o que serve pro painel; "{{campaign.name}}" é o anúncio que não preencheu o nome
function limparUtm(u) {
  const o = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "sck"]) {
    const v = u && u[k];
    if (v && !/^\{\{/.test(v)) o[k.replace("utm_", "")] = String(v).slice(0, 180);
  }
  return Object.keys(o).length ? o : undefined;
}

function registrar(d) {
  const antes = achar(d.pedido);
  if (antes) { // pedido repetido ou aviso que chegou antes: completa sem duplicar nem perder o status
    Object.assign(antes, { nome: d.nome, email: d.email, emailCakto: d.emailCakto, celular: d.celular, pix: d.pix || antes.pix });
    return salvar();
  }
  compras.push({
    t: new Date().toISOString(),
    pedido: d.pedido, refId: d.refId || "", oferta: d.oferta || "main", valor: d.valor,
    nome: d.nome, email: d.email, emailCakto: d.emailCakto, celular: d.celular,
    status: "aguardando", emailEnviado: false, metodo: "pix",
    pix: d.pix || undefined, expiraEm: d.expiraEm ? new Date(d.expiraEm).toISOString() : undefined,
    mexidoEm: new Date().toISOString(),
    base: d.base || undefined, utm: limparUtm(d.utm), meta: d.meta,
  });
  salvar();
}

function achar(pedido) { return compras.find((c) => c.pedido === pedido); }

function brl(v) { return "R$ " + Number(v || 0).toFixed(2).replace(".", ","); }
function esc(s) { return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

function htmlEmail(c) {
  const p = PRODUTOS[c.oferta] || PRODUTOS.main;
  const primeiro = esc(String(c.nome || "").split(" ")[0]);
  return `<!DOCTYPE html><html><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1d1d1f">
<div style="max-width:520px;margin:0 auto;padding:28px 18px">
<div style="background:#fff;border-radius:16px;padding:28px 24px">
<h1 style="font-size:22px;margin:0 0 12px">Compra confirmada ✅</h1>
<p style="font-size:16px;line-height:1.5;margin:0 0 16px">Oi, ${primeiro}! Recebemos seu pagamento. Aqui estão os dados da sua compra:</p>
<table style="width:100%;font-size:15px;border-collapse:collapse;margin:0 0 20px">
<tr><td style="padding:6px 0;color:#666">Produto</td><td style="padding:6px 0;text-align:right"><b>${esc(p.nome)}</b></td></tr>
<tr><td style="padding:6px 0;color:#666">Valor</td><td style="padding:6px 0;text-align:right"><b>${brl(c.valor)}</b> · Pix</td></tr>
<tr><td style="padding:6px 0;color:#666">Pedido</td><td style="padding:6px 0;text-align:right">${esc(c.refId || c.pedido)}</td></tr>
<tr><td style="padding:6px 0;color:#666">Data</td><td style="padding:6px 0;text-align:right">${new Date(c.pagoEm || c.t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td></tr>
</table>
<a href="${p.link}" style="display:block;text-align:center;background:#16a34a;color:#fff;text-decoration:none;font-weight:bold;font-size:17px;padding:15px;border-radius:12px">Acessar agora</a>
<p style="font-size:14px;line-height:1.5;color:#444;margin:20px 0 0">Dúvidas, suporte ou reembolso (garantia de 7 dias): chama no WhatsApp <a href="${SUPORTE_LINK}" style="color:#16a34a;font-weight:bold">${SUPORTE}</a> ou responda este e-mail.</p>
</div>
<p style="font-size:12px;color:#888;text-align:center;margin:14px 0 0">Pagamento processado pela ${/^dsp_/.test(c.pedido) ? "Disrupty" : "Cakto"}.</p>
</div></body></html>`;
}

async function enviarEmail(c) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, erro: "sem RESEND_API_KEY" };
  const p = PRODUTOS[c.oferta] || PRODUTOS.main;
  const body = {
    from: process.env.EMAIL_FROM || "Fábrica de Vídeos IA <contato@fabrica-de-videos.click>",
    to: [c.email],
    subject: "Compra confirmada: " + p.nome,
    html: htmlEmail(c),
  };
  if (process.env.EMAIL_REPLY_TO) body.reply_to = process.env.EMAIL_REPLY_TO;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": "compra-" + c.pedido },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: j.id } : { ok: false, erro: (j.message || ("http " + r.status)).slice(0, 200) };
}

// chamado quando a gente descobre o status do pedido (polling do cliente ou varredura)
async function atualizar(pedido, status) {
  const c = achar(pedido);
  if (!c || c.status === status) return;
  // pedido pago não volta pra "aguardando" nem "falhou": estorno entra só pela sincronização (campo reembolso)
  if (c.status === "pago") return;
  c.status = status;
  c.mexidoEm = new Date().toISOString();
  if (status === "pago") c.pagoEm = c.pagoEm || new Date().toISOString();
  salvar();
  if (status === "pago") require("./meta").compra(c, salvar);
  // confirmação própria só quando a Cakto recebeu o e-mail trocado
  if (status === "pago" && !c.emailEnviado && c.emailCakto !== c.email) {
    c.emailEnviado = "enviando";
    try {
      const r = await enviarEmail(c);
      c.emailEnviado = r.ok;
      c.emailErro = r.ok ? undefined : r.erro;
      c.emailId = r.id;
      if (!r.ok) console.error("email_fail", pedido, r.erro);
    } catch (e) {
      c.emailEnviado = false;
      c.emailErro = e.message;
    }
    salvar();
  }
}

// varre pedidos aguardando (das últimas 3h) pra pegar quem pagou e fechou a página
function iniciarVarredura(getOrder, mapStatus) {
  setInterval(async () => {
    const limite = Date.now() - 3 * 60 * 60 * 1000;
    const pend = compras.filter((c) => c.status === "aguardando" && Date.parse(c.t) > limite).slice(-40);
    for (const c of pend) {
      try {
        const r = await getOrder(c.pedido);
        if (r.status === 200) await atualizar(c.pedido, mapStatus(r.data.status));
      } catch {}
    }
    // reenvia e-mails que falharam (até 3h)
    for (const c of compras.filter((x) => x.status === "pago" && x.emailEnviado === false && x.emailCakto !== x.email && Date.parse(x.t) > limite)) {
      c.status = "aguardando"; // pagoEm fica
      await atualizar(c.pedido, "pago");
    }
  }, 90 * 1000).unref();
}

/* ---- Sincronização com a lista de pedidos da Cakto ----
   Traz o que o nosso checkout não vê: cartão, recusa, reembolso e contestação.
   A conta da Cakto tem outros produtos: só entra pedido das ofertas da Fábrica. */
const OFERTAS = {
  [process.env.CAKTO_OFFER_ID || "9kug2nw"]: "main",
  [process.env.CAKTO_UPSELL_SERIES || "z527kyc"]: "series",
  [process.env.CAKTO_UPSELL_KIT || "38orsoy"]: "kit",
};
const PRODUTO_MAIN = process.env.CAKTO_PRODUCT_ID || "81cbc443-9be9-4740-b839-e2d16ad250f2";
const CONTESTADO = ["chargedback", "chargeback", "prechargeback", "in_protest", "med"];

function iso(v) { const ms = Date.parse(v || ""); return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined; }
function ofertaDe(o) {
  if (o && o.oferta) return o.oferta; // Disrupty já vem identificada
  return OFERTAS[o && o.offer && o.offer.id] || (o && o.product && o.product.id === PRODUTO_MAIN ? "main" : "");
}
// estado do pedido na Cakto -> { status, reembolso }
function lerEstado(o) {
  const s = String(o.status || "").toLowerCase();
  const pagou = Boolean(o.paidAt);
  if (CONTESTADO.includes(s) || o.chargedbackAt) return { status: "pago", reembolso: "contestacao" };
  if (s === "refunded" || o.refundedAt) return { status: "pago", reembolso: "feito" };
  if (s === "refund_requested") return { status: "pago", reembolso: "pedido" };
  if (["paid", "approved", "completed", "in_settlement"].includes(s)) return { status: "pago" };
  if (["refused", "canceled", "cancelled", "expired", "failed", "blocked", "acquirer_error"].includes(s)) return { status: pagou ? "pago" : "falhou" };
  return { status: "aguardando" };
}

async function aplicarPedido(o) {
  const oferta = ofertaDe(o);
  if (!oferta || !o.id) return false;
  const est = lerEstado(o);
  const cli = o.customer || {};
  let c = achar(o.id);
  let mudou = false;
  if (!c) {
    // não passou pelo nosso checkout (ex.: cartão na página da Cakto)
    c = {
      t: iso(o.createdAt) || new Date().toISOString(), pedido: o.id, refId: o.refId || "", oferta, valor: Number(o.amount || 0),
      nome: String(cli.name || ""), email: String(cli.email || ""), emailCakto: String(cli.email || ""),
      celular: String(cli.phone || "").replace(/\D/g, ""), status: "aguardando", emailEnviado: false, origem: o.oferta ? "disrupty" : "cakto",
    };
    compras.push(c);
    mudou = true;
  }
  const campos = {
    metodo: o.paymentMethod || c.metodo,
    recusa: est.status === "falhou" ? (o.reason || undefined) : undefined,
    reembolso: est.reembolso,
    reembolsoMotivo: est.reembolso ? (String(o.refund_reason || "").trim().slice(0, 500) || undefined) : undefined,
    reembolsoPedidoEm: est.reembolso ? iso(o.refundRequestedAt) : undefined,
    reembolsadoEm: iso(o.refundedAt) || (o.oferta && est.reembolso === "feito" ? c.reembolsadoEm || new Date().toISOString() : undefined),
  };
  for (const k of Object.keys(campos)) if (c[k] !== campos[k]) { c[k] = campos[k]; mudou = true; }
  if (est.status === "pago" && o.paidAt && c.pagoEm !== iso(o.paidAt)) { c.pagoEm = iso(o.paidAt); mudou = true; }
  // dados só do painel: gravam sem contar como novidade pro agente de WhatsApp
  const com = Array.isArray(o.commissions) ? o.commissions.find((x) => x && x.type === "producer") : null;
  const painel = { utm: c.utm || limparUtm(o), base: c.base || o.base, liquido: Number((com && com.commissionValue) || o.liquido) || c.liquido };
  for (const k of Object.keys(painel)) if (painel[k] !== undefined && JSON.stringify(c[k]) !== JSON.stringify(painel[k])) { c[k] = painel[k]; if (!mudou) salvarLogo(); }
  if (mudou) { c.mexidoEm = new Date().toISOString(); salvar(); }
  if (c.status !== est.status) await atualizar(c.pedido, est.status);
  return mudou;
}

let ultimaSync = 0;
function syncOk(maxMs = 15 * 60 * 1000) { return Date.now() - ultimaSync < maxMs; }

async function sincronizar(listarPedidos, dias) {
  const desde = new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10);
  let n = 0;
  for (let page = 1; page <= 50; page++) {
    const r = await listarPedidos({ createdAt__gte: desde, ordering: "createdAt", limit: "100", page: String(page) });
    if (r.status !== 200 || !Array.isArray(r.data.results)) throw new Error("lista http " + r.status);
    for (const o of r.data.results) if (await aplicarPedido(o)) n++;
    if (!r.data.next) { ultimaSync = Date.now(); return n; }
  }
  throw new Error("lista longa demais");
}

// a cada 2 min: últimos 2 dias. A cada 30 min: 15 dias (garantia). Ao ligar e a cada 12 h: 90 dias (contestação).
function iniciarSync(listarPedidos) {
  let rodando = false, meio = 0, longo = 0;
  const rodar = async () => {
    if (rodando) return;
    rodando = true;
    const agora = Date.now();
    const dias = agora - longo > 12 * 3600000 ? 90 : agora - meio > 30 * 60000 ? 15 : 2;
    try {
      const n = await sincronizar(listarPedidos, dias);
      if (dias >= 15) meio = agora;
      if (dias === 90) longo = agora;
      if (n) console.log("sync_cakto", dias + "d", n);
    } catch (e) { console.error("sync_fail", e.message); }
    rodando = false;
  };
  setTimeout(rodar, 3000).unref();
  setInterval(rodar, 2 * 60 * 1000).unref();
}

function todas() { return compras; }
// tudo que o painel precisa, sem o código Pix nem campos internos (compra de teste em example.com fica de fora)
function paraPainel() {
  const CAMPOS = ["t", "pedido", "refId", "oferta", "valor", "base", "liquido", "nome", "email", "emailCakto", "celular", "status", "metodo",
    "expiraEm", "pagoEm", "recusa", "reembolso", "reembolsoMotivo", "reembolsoPedidoEm", "reembolsadoEm", "emailEnviado", "emailErro", "utm"];
  return listar(20000).filter((c) => !/@example\.(com|org)$/i.test(c.email || "")).map((c) => {
    const o = {};
    for (const k of CAMPOS) if (c[k] !== undefined && c[k] !== "") o[k] = c[k];
    if (o.emailCakto === o.email) delete o.emailCakto;
    return o;
  });
}
function listar(n = 300) { return [...compras].sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0)).slice(0, n); }

function csv() {
  const cols = ["t", "status", "oferta", "valor", "nome", "email", "emailCakto", "celular", "refId", "pedido", "emailEnviado", "metodo", "pagoEm", "recusa", "reembolso", "reembolsoMotivo"];
  const q = (v) => '"' + String(v == null ? "" : v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"';
  return [cols.join(",")].concat(compras.map((c) => cols.map((k) => q(c[k])).join(","))).join("\n");
}

module.exports = { achar, salvar, config, setConfig, emailParaCakto, registrar, atualizar, iniciarVarredura, listar, todas, sincronizar, iniciarSync, aplicarPedido, syncOk, ultimaSync: () => ultimaSync, paraPainel, csv, enviarEmail, DIR };
