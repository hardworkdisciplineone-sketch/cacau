/* Área de membros: acesso por link assinado (sem banco de dados).
   - /admin            painel pra gerar o link de acesso de cada cliente (login: ADMIN_EMAIL + ADMIN_PASSWORD)
   - /acesso?t=TOKEN   valida o link, grava o cookie e manda pra /membros
   - /membros          área de membros (aberta: qualquer pessoa com o link; o cookie só traz o nome)
   - /sair             apaga o cookie
   Variáveis: MEMBER_SECRET (assina os links), ADMIN_EMAIL/ADMIN_PASSWORD (login do painel),
   MUSE_INVITE (seu link de convite), REVOKED (ids ou e-mails bloqueados, separados por vírgula). */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PRIVATE = path.join(__dirname, "private");
const IS_PROD = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === "production");
const SECRET = process.env.MEMBER_SECRET || (IS_PROD ? "" : "dev-secret");
const MUSE_INVITE = process.env.MUSE_INVITE || "https://muse.ai/";
const COOKIE = "fv_m";
// login do painel: e-mail + senha (variáveis ADMIN_EMAIL e ADMIN_PASSWORD no Railway)
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "admin@fabrica-de-videos.click").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (IS_PROD ? "" : "dev-senha");
const ADM_COOKIE = "fv_adm";
const ADM_HORAS = 12;
const tentativas = new Map(); // ip -> { n, ate }
const compras = require("./compras");
const disrupty = require("./disrupty");

function b64(buf) { return Buffer.from(buf).toString("base64url"); }
function sign(data) { return crypto.createHmac("sha256", SECRET).update(data).digest("base64url").slice(0, 32); }
function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function revoked() {
  return new Set(String(process.env.REVOKED || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

function admSign(data) {
  return crypto.createHmac("sha256", SECRET + "|" + ADMIN_PASSWORD).update("adm:" + data).digest("base64url");
}
function admSessao(req) {
  if (!SECRET || !ADMIN_PASSWORD) return false;
  const [exp, sig] = cookieOf(req, ADM_COOKIE).split(".");
  return Boolean(exp && sig && Number(exp) > Date.now() && same(sig, admSign(exp)));
}
function ipDe(req) { return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim(); }
const ADM_HEAD = { "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };

function makeToken(nome, email) {
  const payload = b64(JSON.stringify({ n: nome, e: email, i: crypto.randomBytes(5).toString("hex"), t: Date.now() }));
  return payload + "." + sign(payload);
}
function readToken(tok) {
  if (!SECRET || !tok || typeof tok !== "string") return null;
  const [payload, sig] = tok.split(".");
  if (!payload || !sig || !same(sig, sign(payload))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const bl = revoked();
  if (bl.has(String(data.i).toLowerCase()) || (data.e && bl.has(String(data.e).toLowerCase()))) return null;
  return data;
}
function cookieOf(req, name) {
  const m = String(req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : "";
}
function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function out(res, status, body, headers = {}) {
  const buf = Buffer.from(body);
  res.writeHead(status, { "Content-Length": buf.length, "Cache-Control": "no-store", ...headers });
  res.end(buf);
  return true;
}
function redirect(res, to, headers = {}) {
  res.writeHead(302, { Location: to, "Cache-Control": "no-store", ...headers });
  res.end();
  return true;
}
function isHttps(req) { return String(req.headers["x-forwarded-proto"] || "").includes("https"); }
function readJson(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => { raw += c; if (raw.length > 5000) req.destroy(); });
    req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch { resolve({}); } });
    req.on("error", () => resolve({}));
  });
}
const HTML = { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" };

async function handle(req, res, url) {
  const p = url.pathname.replace(/\/+$/, "") || "/";

  if (p === "/acesso") {
    const tok = url.searchParams.get("t") || "";
    if (!readToken(tok)) return redirect(res, "/membros");
    const flags = "Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax" + (isHttps(req) ? "; Secure" : "");
    return redirect(res, "/membros", { "Set-Cookie": COOKIE + "=" + encodeURIComponent(tok) + "; " + flags });
  }

  if (p === "/sair") {
    return redirect(res, "/membros", { "Set-Cookie": COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" });
  }

  if (p === "/membros") {
    // acesso aberto: qualquer pessoa com o link entra; se tiver o cookie do link assinado, usa o nome
    const user = readToken(cookieOf(req, COOKIE));
    const nome = String((user && user.n) || "").trim().split(/\s+/)[0] || "";
    const html = fs.readFileSync(path.join(PRIVATE, "membros.html"), "utf8")
      .replaceAll("{{NOME}}", esc(nome))
      .replaceAll("{{MUSE_INVITE}}", esc(MUSE_INVITE));
    return out(res, 200, html, HTML);
  }

  if (p === "/entrar") {
    return redirect(res, "/membros");
  }

  if (p === "/admin") {
    const arq = admSessao(req) ? "admin.html" : "admin-login.html";
    return out(res, 200, fs.readFileSync(path.join(PRIVATE, arq), "utf8"), { ...HTML, ...ADM_HEAD });
  }

  if (p === "/api/admin/login" && req.method === "POST") {
    const JS = { "Content-Type": "application/json", ...ADM_HEAD };
    if (!ADMIN_PASSWORD || !SECRET) return out(res, 503, JSON.stringify({ erro: "Painel sem senha configurada." }), JS);
    const ip = ipDe(req);
    const t = tentativas.get(ip) || { n: 0, ate: 0 };
    if (t.ate > Date.now()) return out(res, 429, JSON.stringify({ erro: "Muitas tentativas. Espera 15 minutos." }), JS);
    const body = await readJson(req);
    const okEmail = same(String(body.email || "").trim().toLowerCase(), ADMIN_EMAIL);
    const okSenha = same(String(body.senha || ""), ADMIN_PASSWORD);
    if (!okEmail || !okSenha) {
      t.n += 1;
      if (t.n >= 5) { t.ate = Date.now() + 15 * 60 * 1000; t.n = 0; }
      tentativas.set(ip, t);
      console.log("admin_login_falhou", ip);
      await new Promise((r) => setTimeout(r, 900));
      return out(res, 401, JSON.stringify({ erro: "E-mail ou senha errados." }), JS);
    }
    tentativas.delete(ip);
    const exp = String(Date.now() + ADM_HORAS * 3600 * 1000);
    const flags = "Path=/; Max-Age=" + ADM_HORAS * 3600 + "; HttpOnly; SameSite=Strict" + (isHttps(req) ? "; Secure" : "");
    console.log("admin_login_ok", ip);
    return out(res, 200, JSON.stringify({ ok: true }), { ...JS, "Set-Cookie": ADM_COOKIE + "=" + exp + "." + admSign(exp) + "; " + flags });
  }

  if (p === "/api/admin/sair" && req.method === "POST") {
    return out(res, 200, "{}", { "Content-Type": "application/json", "Set-Cookie": ADM_COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict" });
  }

  if (p.startsWith("/api/admin/")) {
    const JS = { "Content-Type": "application/json", ...ADM_HEAD };
    if (!admSessao(req)) return out(res, 401, JSON.stringify({ erro: "Sessão expirou. Entra de novo." }), JS);
    if (req.method === "POST" && !String(req.headers["content-type"] || "").includes("application/json")) {
      return out(res, 415, JSON.stringify({ erro: "?" }), JS);
    }
    if (p === "/api/admin/config") {
      if (req.method === "POST") {
        const body = await readJson(req);
        const c = compras.setConfig({ trocarEmail: body.trocarEmail === true });
        console.log("admin_config", JSON.stringify(c));
      }
      const c = compras.config();
      return out(res, 200, JSON.stringify({ ...c, resend: Boolean(process.env.RESEND_API_KEY), from: process.env.EMAIL_FROM || "Fábrica de Vídeos IA <contato@fabrica-de-videos.click>" }), JS);
    }
    if (p === "/api/admin/painel") {
      return out(res, 200, JSON.stringify({
        agora: new Date().toISOString(), vendas: compras.paraPainel(), visitas: require("./visitas").todas(),
        config: { ...compras.config(), resend: Boolean(process.env.RESEND_API_KEY), from: process.env.EMAIL_FROM || "contato@fabrica-de-videos.click" },
        sistema: { main: disrupty.atende("main") ? "Disrupty" : "Cakto", cartao: disrupty.linkCartao() ? "Disrupty" : "Cakto",
          series: disrupty.atende("series") ? "Disrupty" : "Cakto", kit: disrupty.atende("kit") ? "Disrupty" : "Cakto",
          meta: require("./meta").ligado(), sync: compras.ultimaSync() ? new Date(compras.ultimaSync()).toISOString() : null },
      }), JS);
    }
    if (p === "/api/admin/compras") return out(res, 200, JSON.stringify(compras.listar(300)), JS);
    if (p === "/api/admin/compras.csv") {
      return out(res, 200, "\ufeff" + compras.csv(), { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=compras.csv" });
    }
    if (p === "/api/admin/reenviar" && req.method === "POST") {
      const body = await readJson(req);
      const c = compras.listar(20000).find((x) => x.pedido === body.pedido);
      if (!c) return out(res, 404, JSON.stringify({ erro: "Pedido não achado." }), JS);
      const r = await compras.enviarEmail(c);
      if (r.ok) { c.emailEnviado = true; c.emailErro = undefined; compras.salvar(); }
      return out(res, r.ok ? 200 : 502, JSON.stringify(r), JS);
    }
    if (p !== "/api/admin/link") return out(res, 404, JSON.stringify({ erro: "?" }), JS);
  }

  if (p === "/api/admin/link" && req.method === "POST") {
    const body = await readJson(req);
    if (!SECRET) return out(res, 503, JSON.stringify({ erro: "Painel sem MEMBER_SECRET." }), { "Content-Type": "application/json" });
    const nome = String(body.nome || "").trim().slice(0, 80);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
    if (!nome) return out(res, 400, JSON.stringify({ erro: "Coloca o nome do cliente." }), { "Content-Type": "application/json" });
    const tok = makeToken(nome, email);
    const base = (isHttps(req) ? "https://" : "http://") + String(req.headers["x-forwarded-host"] || req.headers.host);
    const id = JSON.parse(Buffer.from(tok.split(".")[0], "base64url").toString("utf8")).i;
    return out(res, 200, JSON.stringify({ link: base + "/acesso?t=" + tok, id }), { "Content-Type": "application/json" });
  }

  return false;
}

module.exports = { handle };
