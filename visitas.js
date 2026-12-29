/* Visitas únicas por dia e por página, sem cookie e sem guardar dado de ninguém.
   O IP vira um código embaralhado só na memória (some a cada reinício); em /data ficam só os totais. */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DIR } = require("./compras");

const ARQ = path.join(DIR, "visitas.json");
const PAGINAS = { "/": "home", "/checkout": "checkout", "/oferta-1": "oferta1", "/oferta-2": "oferta2", "/membros": "membros" };
const ROBO = /bot|crawl|spider|slurp|preview|facebookexternalhit|meta-external|headless|curl|wget|python|monitor|uptime|lighthouse/i;
const sal = crypto.randomBytes(16);
let dados = {};
try { dados = JSON.parse(fs.readFileSync(ARQ, "utf8")) || {}; } catch {}
let vistos = new Set(), diaAtual = "", sujo = false;

const dia = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function contar(req, pathname) {
  const pg = PAGINAS[pathname.replace(/\/+$/, "") || "/"];
  const ua = String(req.headers["user-agent"] || "");
  if (!pg || req.method !== "GET" || !ua || ROBO.test(ua) || /prefetch/i.test(String(req.headers["sec-purpose"] || req.headers.purpose || ""))) return;
  const d = dia();
  if (d !== diaAtual) { diaAtual = d; vistos = new Set(); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const k = crypto.createHash("sha256").update(sal).update(pg + "|" + ip + "|" + ua).digest("base64").slice(0, 16);
  if (vistos.has(k) || vistos.size > 300000) return;
  vistos.add(k);
  (dados[d] = dados[d] || {})[pg] = (dados[d][pg] || 0) + 1;
  sujo = true;
}
function gravar() {
  if (!sujo) return;
  sujo = false;
  try { fs.writeFileSync(ARQ + ".tmp", JSON.stringify(dados)); fs.renameSync(ARQ + ".tmp", ARQ); } catch (e) { sujo = true; console.error("visitas_fail", e.message); }
}
setInterval(gravar, 20000).unref();
process.on("SIGTERM", () => { gravar(); process.exit(0); });

module.exports = { contar, todas: () => dados };
