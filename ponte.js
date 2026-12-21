/* Ponte de leitura pro agente de WhatsApp (contrato do Escala Zap, docs/ponte-contrato.md).
   - GET  /api/escala/leads?since&cursor&limit
   - POST /api/escala/leads/status {"ids":[...]}   confere na Cakto na hora os pedidos ainda abertos
   Somente leitura. Token próprio em ESCALA_BRIDGE_TOKEN (mínimo 32 caracteres); sem ele a ponte fica fechada (503).
   Um lead por telefone. CPF, e-mail e nome completo nunca saem.
   Além do contrato, manda: orders (compras) e refundStatus (null | pedido | feito | contestacao). */
const crypto = require("crypto");
const compras = require("./compras");

const MAX_IDS = 100, MAX_LIMIT = 200, RATE_MAX = 120;
let janela = { ate: 0, n: 0 };

const sha = (v) => crypto.createHash("sha256").update(String(v)).digest();
function responder(res, status, obj, extra = {}) {
  const buf = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": buf.length, "Cache-Control": "no-store", ...extra });
  res.end(buf);
  return true;
}

function telefone(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55(\d{10}|\d{2}9\d{8})$/.test(d) ? d : "";
}
function primeiroNome(nome, email) {
  const t = String(nome || "").trim();
  if (!t || /[@._0-9]/.test(t) || t.toLowerCase() === String(email || "").split("@")[0].toLowerCase()) return "";
  return t.split(/\s+/)[0].slice(0, 40);
}
const isoMs = (v) => { const ms = Date.parse(v || ""); return Number.isFinite(ms) ? new Date(ms).toISOString() : null; };
const maior = (l) => l.filter(Boolean).sort().at(-1) || null;
const venceEm = (c) => isoMs(c.expiraEm) || new Date(Date.parse(c.t) + 30 * 60 * 1000).toISOString();

function statusPix(c, agora) {
  if (c.reembolso) return "refunded";
  if (c.status === "pago") return "paid";
  if (c.status === "falhou") return c.metodo === "pix" || !c.metodo ? "expired" : "failed";
  return venceEm(c) > agora ? "pending" : "expired";
}

function montar(phone, lista, agora) {
  const cs = [...lista].sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  const pagas = cs.filter((c) => c.status === "pago");
  const pagoEm = (c) => isoMs(c.pagoEm) || isoMs(c.t);
  const datas = pagas.map(pagoEm).sort();
  const ult = cs.at(-1);
  const ordem = ["contestacao", "pedido", "feito"];
  const refundStatus = ordem.find((r) => cs.some((c) => c.reembolso === r)) || null;
  const aberto = refundStatus ? null
    : [...cs].reverse().find((c) => c.status === "aguardando" && c.pix && venceEm(c) > agora
        // já pagou a mesma oferta: esse Pix aberto é sobra
        && !pagas.some((p) => p.oferta === c.oferta));
  // se a oferta do último Pix já foi paga em outro pedido, quem vale é o pedido pago
  const pagaMesma = ult.status !== "pago" && [...pagas].reverse().find((p) => p.oferta === ult.oferta);
  const ref = pagaMesma || ult;
  return {
    id: "fv_" + sha("fabrica:" + phone).toString("hex").slice(0, 24),
    firstName: [...cs].reverse().map((c) => primeiroNome(c.nome, c.email)).find(Boolean) || "",
    phone,
    createdAt: isoMs(cs[0].t),
    // hora em que a gente soube da mudança: quem lê por "since" nunca perde uma novidade descoberta com atraso
    activityAt: maior(cs.flatMap((c) => [isoMs(c.t), isoMs(c.mexidoEm)])),
    topups: { count: pagas.length, firstAt: datas[0] || null, lastAt: datas.at(-1) || null },
    subscription: null,
    openPix: aberto ? { kind: "topup", amountBrl: Number(aberto.valor), pixCode: aberto.pix, expiresAt: venceEm(aberto), createdAt: isoMs(aberto.t) } : null,
    lastPix: { kind: "topup", status: refundStatus ? "refunded" : statusPix(ref, agora), amountBrl: Number(ref.valor), createdAt: isoMs(ref.t) },
    lastPayments: pagas.filter((c) => !c.reembolso).sort((a, b) => (pagoEm(a) < pagoEm(b) ? 1 : -1)).slice(0, 5)
      .map((c) => ({ kind: "topup", amountBrl: Number(c.valor), paidAt: pagoEm(c) })),
    lifetimeTest: null,
    refundStatus,
    orders: [...cs].reverse().slice(0, 20).map((c) => ({
      id: c.pedido, refId: c.refId || null, offer: c.oferta, status: statusPix(c, agora), method: c.metodo && c.metodo !== "pix" ? "card" : "pix",
      amountBrl: Number(c.valor), createdAt: isoMs(c.t), paidAt: c.status === "pago" ? pagoEm(c) : null,
      refund: c.reembolso || null,
    })),
  };
}

function leads() {
  const grupos = new Map();
  for (const c of compras.todas()) {
    const tel = telefone(c.celular);
    if (!tel || !isoMs(c.t) || !c.pedido) continue;
    if (!grupos.has(tel)) grupos.set(tel, []);
    grupos.get(tel).push(c);
  }
  const agora = new Date().toISOString();
  return [...grupos].map(([tel, l]) => montar(tel, l, agora));
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
function lerCursor(v) {
  const txt = Buffer.from(v, "base64").toString("utf8");
  if (v.length > 1024 || Buffer.from(txt).toString("base64") !== v) return null;
  const [at, id, ...resto] = txt.split("|");
  return !resto.length && id && ISO.test(at) && isoMs(at) === at ? { at, id } : null;
}

function corpo(req) {
  return new Promise((ok, erro) => {
    const partes = []; let n = 0;
    req.on("data", (b) => { n += b.length; if (n <= 65536) partes.push(b); });
    req.on("end", () => (n > 65536 ? erro(new Error("grande")) : ok(Buffer.concat(partes).toString("utf8"))));
    req.on("error", erro);
  });
}

// relê na Cakto os pedidos abertos desses leads (últimas 48 h), 6 por vez; qualquer falha derruba a resposta
async function reconferir(ids, getOrder) {
  const alvo = new Set(leads().filter((l) => ids.has(l.id)).map((l) => l.phone));
  const limite = Date.now() - 48 * 3600000;
  const fila = compras.todas().filter((c) => c.status === "aguardando" && Date.parse(c.t) > limite && alvo.has(telefone(c.celular)));
  const um = async () => {
    for (let c; (c = fila.shift()); ) {
      const r = await getOrder(c.pedido);
      if (r.status !== 200) throw new Error("pedido http " + r.status);
      await compras.aplicarPedido(r.data);
    }
  };
  await Promise.race([
    Promise.all(Array.from({ length: 6 }, um)),
    new Promise((_, no) => setTimeout(() => no(new Error("tempo esgotado")), 12000).unref()),
  ]);
}

async function handle(req, res, url, getOrder) {
  const p = url.pathname;
  if (p !== "/api/escala/leads" && p !== "/api/escala/leads/status") return false;
  const token = String(process.env.ESCALA_BRIDGE_TOKEN || "").trim();
  if (token.length < 32) return responder(res, 503, { error: "Ponte não configurada." });
  if (!crypto.timingSafeEqual(sha(req.headers.authorization || ""), sha("Bearer " + token))) return responder(res, 401, { error: "Não autorizado." });
  if (Date.now() > janela.ate) janela = { ate: Date.now() + 60000, n: 0 };
  if (++janela.n > RATE_MAX) return responder(res, 429, { error: "Muitas chamadas. Tente de novo em um minuto." }, { "Retry-After": "60" });
  const metodo = p.endsWith("/status") ? "POST" : "GET";
  if (req.method !== metodo) return responder(res, 405, { error: "Método errado." }, { Allow: metodo });
  // sem notícia recente da Cakto, não responde: melhor não mandar nada do que cobrar quem já pagou
  if (!compras.syncOk()) return responder(res, 503, { error: "Dados da Cakto desatualizados." });
  try {
    if (metodo === "POST") {
      let b;
      try { b = JSON.parse(await corpo(req)); } catch { return responder(res, 400, { error: "Corpo inválido." }); }
      const ids = b && b.ids;
      if (!Array.isArray(ids) || ids.length > MAX_IDS || !ids.every((i) => typeof i === "string" && i && i.length <= 256))
        return responder(res, 400, { error: 'Envie { "ids": [...] } com até 100 ids.' });
      const set = new Set(ids);
      await reconferir(set, getOrder);
      return responder(res, 200, { leads: leads().filter((l) => set.has(l.id)) });
    }
    const q = url.searchParams;
    const limit = q.has("limit") ? Number(/^\d{1,4}$/.test(q.get("limit")) ? q.get("limit") : 0) : 100;
    if (limit < 1 || limit > MAX_LIMIT) return responder(res, 400, { error: "limit precisa ser de 1 a 200." });
    const cursor = q.get("cursor") ? lerCursor(q.get("cursor")) : null;
    if (q.get("cursor") && !cursor) return responder(res, 400, { error: "cursor inválido." });
    const since = ISO.test(q.get("since") || "") ? isoMs(q.get("since")) : null;
    if (!cursor && !since) return responder(res, 400, { error: "Informe since (ISO 8601) ou cursor." });
    const page = leads()
      .filter((l) => (cursor ? l.activityAt > cursor.at || (l.activityAt === cursor.at && l.id > cursor.id) : l.activityAt >= since))
      .sort((a, b) => (a.activityAt < b.activityAt ? -1 : a.activityAt > b.activityAt ? 1 : a.id < b.id ? -1 : 1))
      .slice(0, limit);
    const u = page.at(-1);
    return responder(res, 200, { leads: page, nextCursor: page.length === limit ? Buffer.from(u.activityAt + "|" + u.id).toString("base64") : null });
  } catch (e) {
    console.error("ponte_fail", e.message);
    return responder(res, 500, { error: "Erro interno." });
  }
}

module.exports = { handle };
