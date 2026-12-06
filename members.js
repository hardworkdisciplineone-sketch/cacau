/* Área de membros: acesso por link assinado (sem banco de dados).
   - /admin            painel pra gerar o link de acesso de cada cliente (protegido por ADMIN_KEY)
   - /acesso?t=TOKEN   valida o link, grava o cookie e manda pra /membros
   - /membros          área de membros (só com cookie válido)
   - /sair             apaga o cookie
   Variáveis: MEMBER_SECRET (assina os links), ADMIN_KEY (senha do painel),
   MUSE_INVITE (seu link de convite), REVOKED (ids ou e-mails bloqueados, separados por vírgula). */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PRIVATE = path.join(__dirname, "private");
const IS_PROD = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === "production");
const SECRET = process.env.MEMBER_SECRET || (IS_PROD ? "" : "dev-secret");
const ADMIN_KEY = process.env.ADMIN_KEY || (IS_PROD ? "" : "dev-admin");
const MUSE_INVITE = process.env.MUSE_INVITE || "";
const WPP_INVITE = "https://wa.me/5519989130292?text=" + encodeURIComponent("Oi! Sou aluno da Fábrica de Vídeos IA e quero meu convite da IA com o bônus de 1 bilhão de tokens.");
const COOKIE = "fv_m";

function b64(buf) { return Buffer.from(buf).toString("base64url"); }
function sign(data) { return crypto.createHmac("sha256", SECRET).update(data).digest("base64url").slice(0, 32); }
function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function revoked() {
  return new Set(String(process.env.REVOKED || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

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
    if (!readToken(tok)) return redirect(res, "/entrar?erro=1");
    const flags = "Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax" + (isHttps(req) ? "; Secure" : "");
    return redirect(res, "/membros", { "Set-Cookie": COOKIE + "=" + encodeURIComponent(tok) + "; " + flags });
  }

  if (p === "/sair") {
    return redirect(res, "/entrar", { "Set-Cookie": COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" });
  }

  if (p === "/membros") {
    const user = readToken(cookieOf(req, COOKIE));
    if (!user) return redirect(res, "/entrar");
    const nome = String(user.n || "").trim().split(/\s+/)[0] || "";
    const html = fs.readFileSync(path.join(PRIVATE, "membros.html"), "utf8")
      .replaceAll("{{NOME}}", esc(nome))
      .replaceAll("{{INVITE_HREF}}", esc(MUSE_INVITE || WPP_INVITE))
      .replaceAll("{{INVITE_CLASS}}", MUSE_INVITE ? "" : " wpp")
      .replaceAll("{{INVITE_LABEL}}", MUSE_INVITE ? "Criar minha conta com o bônus" : "Pedir meu convite no WhatsApp")
      .replaceAll("{{INVITE_SUB}}", MUSE_INVITE ? "abre a Muse em outra aba · leva 1 minuto" : "a gente te manda o link com o bônus na hora");
    return out(res, 200, html, HTML);
  }

  if (p === "/entrar") {
    return out(res, 200, fs.readFileSync(path.join(PRIVATE, "entrar.html"), "utf8"), HTML);
  }

  if (p === "/admin") {
    return out(res, 200, fs.readFileSync(path.join(PRIVATE, "admin.html"), "utf8"), HTML);
  }

  if (p === "/api/admin/link" && req.method === "POST") {
    const body = await readJson(req);
    if (!ADMIN_KEY || !SECRET) return out(res, 503, JSON.stringify({ erro: "Painel sem configuração (ADMIN_KEY/MEMBER_SECRET)." }), { "Content-Type": "application/json" });
    if (!same(String(req.headers["x-admin-key"] || ""), ADMIN_KEY)) {
      await new Promise((r) => setTimeout(r, 800));
      return out(res, 401, JSON.stringify({ erro: "Senha do painel errada." }), { "Content-Type": "application/json" });
    }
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
