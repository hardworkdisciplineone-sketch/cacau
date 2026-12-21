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
function salvar() { gravar(DB, compras.slice(-20000)); }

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

function registrar(d) {
  compras.push({
    t: new Date().toISOString(),
    pedido: d.pedido, refId: d.refId || "", oferta: d.oferta || "main", valor: d.valor,
    nome: d.nome, email: d.email, emailCakto: d.emailCakto, celular: d.celular,
    status: "aguardando", emailEnviado: false,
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
<p style="font-size:12px;color:#888;text-align:center;margin:14px 0 0">Pagamento processado pela Cakto.</p>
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
  c.status = status;
  if (status === "pago") c.pagoEm = new Date().toISOString();
  salvar();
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
      c.status = "aguardando";
      await atualizar(c.pedido, "pago");
    }
  }, 90 * 1000).unref();
}

function listar(n = 300) { return compras.slice(-n).reverse(); }

function csv() {
  const cols = ["t", "status", "oferta", "valor", "nome", "email", "emailCakto", "celular", "refId", "pedido", "emailEnviado"];
  const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  return [cols.join(",")].concat(compras.map((c) => cols.map((k) => q(c[k])).join(","))).join("\n");
}

module.exports = { salvar, config, setConfig, emailParaCakto, registrar, atualizar, iniciarVarredura, listar, csv, enviarEmail, DIR };
