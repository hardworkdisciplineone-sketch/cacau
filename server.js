const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const QRCode = require("qrcode");
const members = require("./members");
const xpag = require("./xpag");
const utmify = require("./utmify");

const ROOT = path.join(__dirname, "public");
const PORT = Number(process.env.PORT || 8080);
const OFFER_ID = process.env.CAKTO_OFFER_ID || "9kug2nw";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const COMPRESSIBLE = new Set([".html", ".css", ".js", ".svg", ".txt"]);
const zipCache = new Map();
let tokenCache = { value: "", exp: 0 };

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
};

function send(res, status, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  res.writeHead(status, { "Content-Length": buf.length, ...headers });
  res.end(buf);
}

function json(res, status, obj) {
  send(res, status, JSON.stringify(obj), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > 20000) {
        reject(new Error("too big"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function digits(s) {
  return String(s || "").replace(/\D/g, "");
}

function validCpf(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (base) => {
    let sum = 0;
    for (let i = 0; i < base; i++) sum += Number(cpf[i]) * (base + 1 - i);
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

function phoneE164(phone) {
  let d = digits(phone);
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return d;
  if (d.length === 10 || d.length === 11) return "55" + d;
  return d;
}

async function caktoFetch(url, options = {}) {
  const headers = {
    "User-Agent": UA,
    Accept: "application/json",
    ...(options.headers || {}),
  };
  return fetch(url, { ...options, headers });
}

async function getToken() {
  if (tokenCache.value && Date.now() < tokenCache.exp) return tokenCache.value;
  const id = process.env.CAKTO_CLIENT_ID;
  const secret = process.env.CAKTO_CLIENT_SECRET;
  if (!id || !secret) throw new Error("missing_credentials");
  const body = new URLSearchParams({ client_id: id, client_secret: secret });
  const res = await caktoFetch("https://api.cakto.com.br/public_api/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = new Error("token_failed");
    err.status = res.status;
    throw err;
  }
  const ttl = Number(data.expires_in || 3600);
  tokenCache = { value: data.access_token, exp: Date.now() + Math.max(60, ttl - 120) * 1000 };
  return tokenCache.value;
}

function parseExpiration(value) {
  if (!value) return Date.now() + 30 * 60 * 1000;
  const normalized = String(value).replace(" ", "T");
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : Date.now() + 30 * 60 * 1000;
}

async function createPix(payload) {
  const token = await getToken();
  const idem = payload.chave && String(payload.chave).length <= 255 ? String(payload.chave) : crypto.randomUUID();
  const res = await caktoFetch("https://api.cakto.com.br/public_api/payments/", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": idem,
    },
    body: JSON.stringify({
      paymentMethod: "pix",
      customer: {
        name: payload.nome,
        email: payload.email,
        phone: payload.phone,
        fingerprint: payload.fingerprint,
        docType: "cpf",
        docNumber: payload.cpf,
      },
      items: [{ offerId: OFFER_ID, quantity: 1, offerType: "main" }],
      metadata: payload.utm || undefined,
    }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function getOrder(id) {
  const token = await getToken();
  const res = await caktoFetch(`https://api.cakto.com.br/public_api/orders/${encodeURIComponent(id)}/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function mapStatus(status) {
  const s = String(status || "").toLowerCase();
  if (["paid", "approved", "completed"].includes(s)) return "pago";
  if (["canceled", "cancelled", "expired", "refused", "failed", "chargeback", "refunded"].includes(s)) return "falhou";
  return "aguardando";
}

function safeFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const rel = decoded === "/" ? "/index.html" : decoded;
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT)) return null;
  return full;
}

const server = http.createServer(async (req, res) => {
  try {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(":")[0].toLowerCase();
    if (host.startsWith("www.")) {
      res.writeHead(301, { Location: "https://" + host.slice(4) + req.url, "Cache-Control": "public, max-age=3600" });
      return res.end();
    }
    const url = new URL(req.url, "http://localhost");
    if (await members.handle(req, res, url)) return;

    if (req.method === "POST" && url.pathname === "/api/checkout") {
      let raw;
      try {
        raw = await readBody(req);
      } catch {
        return json(res, 413, { erro: "Pedido grande demais." });
      }
      let body = {};
      try { body = JSON.parse(raw || "{}"); } catch { return json(res, 400, { erro: "Dados inválidos." }); }

      const nome = String(body.nome || "").trim().replace(/\s+/g, " ");
      const email = String(body.email || "").trim().toLowerCase();
      const cpf = digits(body.cpf);
      const phone = phoneE164(body.celular || body.phone);
      const erros = {};
      if (nome.split(" ").length < 2 || nome.length < 5) erros.nome = "Escreve seu nome e sobrenome.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.email = "Confere o e-mail.";
      if (phone.length < 12 || phone.length > 13) erros.celular = "Confere o WhatsApp com DDD.";
      if (!validCpf(cpf)) erros.cpf = "Confere o CPF.";
      if (Object.keys(erros).length) return json(res, 422, { erros });

      const fingerprint = String(body.fingerprint || "").slice(0, 120) || ("fp_" + crypto.randomUUID());
      const utm = {};
      if (body.utm && typeof body.utm === "object") {
        for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "sck"]) {
          if (body.utm[k]) utm[k] = String(body.utm[k]).slice(0, 180);
        }
      }

      let xpagFalhou = false;
      if (xpag.ativo()) {
        try {
          const r = await xpag.criarPix({ nome, cpf });
          if (!r.ok) {
            console.error("xpag_pix_error", r.status, r.erro, JSON.stringify(r.data).slice(0, 300), "-> usando Cakto");
            xpagFalhou = true;
          }
          if (!xpagFalhou) {
          const qrImage = r.imagem || await QRCode.toDataURL(r.codigo, { margin: 1, width: 280, errorCorrectionLevel: "M" });
          console.log("xpag_pix_ok", r.pedido, r.externo, utm.utm_campaign || "", utm.utm_content || "");
          const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
          utmify.pixGerado({ pedido: r.pedido, valor: r.valor, nome, email, phone, cpf, ip, utm });
          return json(res, 200, { pedido: r.pedido, status: "aguardando", valor: r.valor, qrCode: r.codigo, qrImage, expiraEm: r.expiraEm });
          }
        } catch (err) {
          console.error("xpag_checkout_fail", err.message, "-> usando Cakto");
        }
      }
      // sem XPag, ou XPag recusou: gera pela Cakto

      try {
        const result = await createPix({
          nome,
          email,
          phone,
          cpf,
          fingerprint,
          chave: body.chave,
          utm: Object.keys(utm).length ? utm : undefined,
        });
        if (result.status !== 201 && result.status !== 200) {
          console.error("pix_error", result.status, JSON.stringify(result.data).slice(0, 500));
          return json(res, 502, { erro: "Não rolou gerar o Pix. Tenta de novo." });
        }
        const pix = result.data.pix || {};
        const qrCode = pix.qrCode;
        if (!qrCode) {
          console.error("pix_missing", JSON.stringify(result.data).slice(0, 500));
          return json(res, 502, { erro: "A Cakto não devolveu o código Pix. Tenta de novo." });
        }
        const qrImage = await QRCode.toDataURL(qrCode, { margin: 1, width: 280, errorCorrectionLevel: "M" });
        return json(res, 200, {
          pedido: result.data.id,
          refId: result.data.refId,
          status: mapStatus(result.data.status),
          valor: Number(result.data.amount || result.data.offer?.price || 37),
          qrCode,
          qrImage,
          expiraEm: parseExpiration(pix.expirationDate),
        });
      } catch (err) {
        console.error("checkout_fail", err.message);
        return json(res, 502, { erro: "Não rolou gerar o Pix. Tenta de novo." });
      }
    }

    if (req.method === "POST" && url.pathname === "/api/xpag/webhook") {
      let raw = "";
      try { raw = await readBody(req); } catch { return json(res, 413, { ok: false }); }
      if (!xpag.assinaturaOk(raw, req.headers["x-webhook-signature"])) {
        console.error("xpag_webhook_assinatura_invalida");
        return json(res, 401, { ok: false });
      }
      let ev = {};
      try { ev = JSON.parse(raw || "{}"); } catch {}
      console.log("xpag_webhook", ev.type, ev.status, ev.transaction_id || ev.request_number || "", ev.external_id || "", ev.e2e || "");
      if (ev.type === "cashin" && (ev.status === "confirmed" || ev.status === "completed") && ev.transaction_id) utmify.pixPago(ev.transaction_id);
      return json(res, 200, { ok: true });
    }

    const statusMatch = url.pathname.match(/^\/api\/checkout\/([A-Za-z0-9_-]+)$/);
    if (req.method === "GET" && statusMatch) {
      if (xpag.ativo() && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(statusMatch[1])) { // id da Cakto é UUID; o resto é XPag
        try {
          const r = await xpag.consultar(statusMatch[1]);
          if (r.status === "pago") { console.log("xpag_pago", statusMatch[1]); utmify.pixPago(statusMatch[1]); }
          return json(res, r.status === "aguardando" && r.erro ? 502 : 200, { status: r.status, pedido: statusMatch[1] });
        } catch (err) {
          console.error("xpag_status_fail", err.message);
          return json(res, 502, { status: "aguardando" });
        }
      }
      try {
        const result = await getOrder(statusMatch[1]);
        if (result.status === 404) return json(res, 404, { status: "falhou" });
        if (!result.status || result.status >= 400) return json(res, 502, { status: "aguardando" });
        return json(res, 200, { status: mapStatus(result.data.status), pedido: result.data.id });
      } catch (err) {
        console.error("status_fail", err.message);
        return json(res, 502, { status: "aguardando" });
      }
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return send(res, 405, "Method not allowed");
    }

    let filePath = safeFile(url.pathname);
    if (!filePath) return send(res, 400, "Bad path");
    if (url.pathname === "/checkout" || url.pathname === "/checkout/") {
      filePath = path.join(ROOT, "checkout.html");
    }
    if (url.pathname === "/obrigado" || url.pathname === "/obrigado/") {
      filePath = path.join(ROOT, "obrigado.html");
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return send(res, 404, "Não encontrado", { "Content-Type": "text/plain; charset=utf-8" });
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    const stat = fs.statSync(filePath);
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const headers = {
      "Content-Type": type,
      ETag: etag,
      "Cache-Control": /\/assets\//.test(filePath) ? "public, max-age=31536000, immutable" : "no-cache",
      Vary: "Accept-Encoding",
    };
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, headers);
      return res.end();
    }
    const accept = String(req.headers["accept-encoding"] || "");
    if (COMPRESSIBLE.has(ext) && stat.size > 1024) {
      const enc = /\bbr\b/.test(accept) ? "br" : /\bgzip\b/.test(accept) ? "gzip" : "";
      if (enc) {
        const key = enc + ":" + filePath + ":" + etag;
        let buf = zipCache.get(key);
        if (!buf) {
          const raw = fs.readFileSync(filePath);
          buf = enc === "br"
            ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })
            : zlib.gzipSync(raw, { level: 9 });
          zipCache.set(key, buf);
        }
        res.writeHead(200, { ...headers, "Content-Encoding": enc, "Content-Length": buf.length });
        return res.end(req.method === "HEAD" ? undefined : buf);
      }
    }
    res.writeHead(200, { ...headers, "Content-Length": stat.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, "Erro");
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("listening", PORT);
});
