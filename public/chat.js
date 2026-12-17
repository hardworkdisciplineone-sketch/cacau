/* Fábrica de Vídeos IA · assistente de dúvidas (automático, sem IA externa)
   Perguntas prontas + interpretação por palavras-chave. Respostas baseadas no que a página já promete. */
(function () {
  var d = document, w = window;
  var PRECO = "R$ 37";

  /* ---------- base de respostas ---------- */
  /* k: palavras-chave (frases valem mais), a: resposta, cta: mostra botão de compra */
  var KB = [
    { id: "custo", q: "Preciso pagar alguma coisa?",
      k: ["pagar", "pago", "paga", "gastar", "gasto", "custa", "custo", "mensalidade", "mensal", "assinatura", "centavo", "taxa", "claude", "claude code", "chatgpt", "gpt", "ia paga", "quanto custa", "quanto e", "qual o preco", "preco", "valor"],
      a: "Você paga só o curso: " + PRECO + ", uma vez só. A Fábrica de Vídeos IA é grátis pra quem entra. Não precisa de Claude, Claude Code, ChatGPT nem de qualquer outra IA paga, não tem mensalidade e não paga nada por vídeo.", cta: true },
    { id: "computador", q: "Precisa de computador?",
      k: ["computador", "pc", "notebook", "celular", "iphone", "android", "aparelho", "pesa", "pesado", "memoria", "so com o celular"],
      a: "Não. Você faz tudo pelo celular. Se tiver computador, também funciona nele, mas não é obrigatório. E o vídeo é gerado na Fábrica, então não pesa no seu aparelho: dá pra continuar usando o celular normalmente enquanto ele fica pronto." },
    { id: "tempo", q: "Quanto tempo leva pra gerar um vídeo?",
      k: ["rapido", "demora", "demorar", "tempo", "quanto tempo", "leva", "minuto", "gerar", "pronto", "rapidez"],
      a: "Menos de 1 minuto, 100% no automático. Você escreve o que quer, a Fábrica cria e você pega o vídeo pronto pra postar." },
    { id: "programar", q: "Preciso saber programar ou escrever roteiro?",
      k: ["programar", "programacao", "codigo", "roteiro", "saber", "experiencia", "iniciante", "dificil", "facil", "conhecimento", "nunca fiz", "nao sei", "sem experiencia", "leigo", "nunca editei", "editei", "consigo", "sou capaz", "serve pra mim", "sem saber"],
      a: "Não. Você só escreve o que quer, tipo “quero um vídeo de novela de romance”. A Fábrica cria o roteiro, a voz, a narração, a edição, a capa, o título, a legenda e as hashtags." },
    { id: "pronto", q: "O que já vem pronto no vídeo?",
      k: ["voz", "narracao", "legenda", "capa", "titulo", "hashtag", "hashtags", "edicao", "editar", "musica", "o que vem", "ja vem pronto", "vem pronto"],
      a: "Já sai com roteiro, voz, narração, edição, capa, título, legenda viral e hashtags. É só postar." },
    { id: "quantidade", q: "Quantos vídeos posso fazer?",
      k: ["quantos videos", "quantos", "limite", "limitado", "infinito", "infinitos", "ilimitado", "por dia", "todo dia"],
      a: "Quantos quiser, todo dia. Os vídeos são infinitos e você não paga nada por vídeo." },
    { id: "tamanho", q: "Qual o tamanho dos vídeos?",
      k: ["tamanho", "duracao", "minutos", "segundos", "formato", "longo", "curto", "comprido"],
      a: "De 1 minuto ou de quantos minutos você quiser. Não é limitado a 10 segundos. E já sai com voz, narração e edição, tudo pronto." },
    { id: "idioma", q: "Dá pra fazer em outro idioma?",
      k: ["idioma", "ingles", "espanhol", "lingua", "outro idioma", "gringo", "exterior", "outro pais"],
      a: "Sim. Você escolhe o idioma e a Fábrica faz a voz, a narração e a legenda nele. É ótimo pra postar pra fora e ganhar em dólar." },
    { id: "estilos", q: "Que tipos de vídeo dá pra criar?",
      k: ["estilo", "estilos", "tipo de video", "tipos", "novela", "dorama", "terror", "cartoon", "nicho", "ugc", "realista", "skin", "documentario", "viral", "que videos"],
      a: "Novela de fruta, novela de romance, dorama, vídeo realista, UGC, vídeo de skin, vídeo viral, terror, documentário, cartoon 3D e o que mais você imaginar." },
    { id: "postar", q: "Onde eu posto e quando começo a monetizar?",
      k: ["postar", "posto", "tiktok", "instagram", "facebook", "youtube", "monetizar", "monetizacao", "monetizado", "monetizados", "quando comeco", "comecar a ganhar", "onde posto", "reels"],
      a: "Você posta no TikTok, no Facebook e no Instagram, e o curso mostra o passo a passo. A média dos alunos é de cerca de 1 semana pra começar a monetizar, mas isso depende do seu esforço e das regras de cada plataforma." },
    { id: "ganhos", q: "Quanto dá pra ganhar?",
      k: ["quanto ganha", "quanto da pra ganhar", "quanto posso ganhar", "ganhar", "ganho", "renda", "lucro", "dolar", "mil por semana", "2000", "3000", "1000", "garantido", "garante", "resultado", "retorno"],
      a: "Os prints da página são resultados reais, mas cada pessoa tem um resultado diferente e ninguém pode garantir ganho. Mil, dois mil, três mil por semana é a meta pra quem aplica o passo a passo com dedicação. Esforço, resultado: quanto mais você posta, mais você colhe." },
    { id: "garantia", q: "E se eu não gostar?",
      k: ["garantia", "reembolso", "devolver", "devolucao", "dinheiro de volta", "cancelar", "arrependi", "nao gostar", "nao gostei", "estorno", "risco", "7 dias"],
      a: "Você tem 7 dias de garantia. Pediu, recebe 100% do valor de volta, sem burocracia.", cta: true },
    { id: "pagamento", q: "Como funciona o pagamento?",
      k: ["pix", "cartao", "boleto", "pagamento", "parcelar", "parcelado", "cakto", "seguro", "confiavel", "golpe", "como compro", "como pago", "forma de pagamento"],
      a: "Pagamento único de " + PRECO + ", processado pela Cakto, no Pix ou no cartão. Assim que paga, você é levado pro nosso WhatsApp e recebe o acesso. Sem mensalidade.", cta: true },
    { id: "acesso", q: "Quando recebo o acesso?",
      k: ["acesso", "receber", "recebo", "chegou", "liberado", "liberacao", "area de membros", "onde entro", "login", "senha"],
      a: "Na hora. Assim que o pagamento é confirmado, você é levado pro nosso WhatsApp e a gente libera seu acesso." },
    { id: "como", q: "Como funciona?",
      k: ["como funciona", "funciona", "passo a passo", "o que e", "o que eh", "curso", "ferramenta", "fabrica", "o que tem", "explica"],
      a: "São 3 passos, todos no celular: 1) você escreve o que quer, tipo “quero um vídeo de novela de romance”; 2) a Fábrica faz tudo em menos de 1 minuto: roteiro, voz, narração, edição, capa, título, legenda e hashtags; 3) você posta e monetiza, e o curso mostra o passo a passo.", cta: true },
    { id: "suporte", q: "E se eu travar em alguma parte?",
      k: ["suporte", "ajuda", "travei", "travar", "duvida", "contato", "email", "falar com", "atendente", "humano", "pessoa", "whatsapp", "telefone", "problema"],
      a: "Você fala com a gente pelo e-mail suporte@maquinapreguica3d.click ou pela área de membros. A ajuda vai até você postar o seu primeiro vídeo. (Eu sou um assistente automático, então pra casos específicos o e-mail é o melhor caminho.)" },
    { id: "comprar", q: "",
      k: ["quero comprar", "vou comprar", "quero entrar", "quero", "onde compro", "comprar", "link", "inscrever", "entrar no curso", "bora"],
      a: "Boa! É só tocar no botão abaixo. Pagamento único de " + PRECO + ", Pix ou cartão, e o acesso chega na hora.", cta: true },
    { id: "oi", q: "",
      k: ["oi", "ola", "bom dia", "boa tarde", "boa noite", "e ai", "eae", "opa", "hey", "hello"],
      a: "Oi! 👋 Escolha uma pergunta abaixo ou escreva a sua. Eu respondo na hora." },
    { id: "obrigado", q: "",
      k: ["obrigado", "obrigada", "valeu", "brigado", "show", "top", "beleza", "ok", "entendi"],
      a: "Por nada! Se surgir mais alguma dúvida, é só perguntar. 😉" }
  ];

  var CHIPS = ["custo", "computador", "tempo", "programar", "postar", "garantia", "pagamento", "suporte"];
  var FALLBACK = "Não entendi direito essa. Tenta perguntar de outro jeito, escolher uma das perguntas abaixo ou falar com a gente por e-mail: suporte@maquinapreguica3d.click";

  /* ---------- interpretação ---------- */
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9$ ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function match(text) {
    var t = " " + norm(text) + " ", best = null, bestScore = 0;
    KB.forEach(function (e) {
      var s = 0;
      e.k.forEach(function (kw) {
        var n = " " + norm(kw) + " ";
        var hit = kw.length <= 4 ? t.indexOf(n) !== -1 : t.indexOf(n.trim()) !== -1;
        if (hit) s += kw.indexOf(" ") !== -1 ? 3 : 1;
      });
      if (s > bestScore) { bestScore = s; best = e; }
    });
    return bestScore > 0 ? best : null;
  }
  function byId(id) { for (var i = 0; i < KB.length; i++) if (KB[i].id === id) return KB[i]; }

  function track(ev, extra) {
    try { (w.dataLayer = w.dataLayer || []).push(Object.assign({ event: ev }, extra || {})); } catch (e) {}
  }

  /* ---------- estilo ---------- */
  var css = "\
.fvchat-fab{position:fixed;right:14px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:45;display:flex;align-items:center;gap:8px;padding:12px 16px;border:2.5px solid #131313;border-radius:999px;background:#25D366;color:#0B2E14;font:800 14px/1 Manrope,system-ui,sans-serif;box-shadow:4px 4px 0 #131313;cursor:pointer}\
.fvchat-fab svg{width:24px;height:24px;flex:none;fill:#fff}\
.fvchat-fab i{position:absolute;top:-4px;right:-2px;width:14px;height:14px;border-radius:50%;background:#FF4A1C;border:2px solid #fff}\
.fvchat-fab:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #131313}\
.fvchat{position:fixed;inset:0;z-index:60;display:none;align-items:flex-end;justify-content:flex-end;background:rgba(19,19,19,.45)}\
.fvchat.open{display:flex}\
.fvchat-box{display:flex;flex-direction:column;width:100%;height:min(92dvh,92vh);max-height:100%;background:#EFEAE2;border-radius:20px 20px 0 0;overflow:hidden;font-family:Manrope,system-ui,sans-serif}\
.fvchat-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#131313;color:#fff}\
.fvchat-av{width:46px;height:46px;border-radius:50%;background:#FF4A1C url(assets/tipos/novela-fruta.webp) 42% 38%/cover no-repeat;border:2.5px solid #fff;flex:none}\
.fvchat-head b{display:block;font-size:15px;line-height:1.2}\
.fvchat-head small{display:block;font-size:12px;opacity:.75;line-height:1.2}\
.fvchat-x{margin-left:auto;width:48px;height:48px;border:2.5px solid #fff;border-radius:50%;background:#E5232B;color:#fff;display:grid;place-items:center;padding:0;cursor:pointer;flex:none;animation:fvpulse 1.4s ease-in-out infinite}\
.fvchat-x svg{width:28px;height:28px;fill:none;stroke:#fff;stroke-width:3.6;stroke-linecap:round}\
@keyframes fvpulse{0%{transform:scale(1);box-shadow:0 0 0 0 rgba(229,35,43,.7)}60%{transform:scale(1.1);box-shadow:0 0 0 11px rgba(229,35,43,0)}100%{transform:scale(1);box-shadow:0 0 0 0 rgba(229,35,43,0)}}\
@media(prefers-reduced-motion:reduce){.fvchat-x{animation:none}}\
.fvchat-msgs{flex:1;overflow-y:auto;padding:14px 12px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}\
.fvm{max-width:84%;padding:9px 12px;border-radius:14px;font-size:15px;line-height:1.45;color:#131313;white-space:pre-wrap;word-wrap:break-word}\
.fvm.bot{align-self:flex-start;background:#fff;border-top-left-radius:4px;box-shadow:0 1px 1px rgba(0,0,0,.08)}\
.fvm.me{align-self:flex-end;background:#FFE45C;border-top-right-radius:4px;font-weight:600}\
.fvm.typing{display:flex;gap:4px;padding:12px 14px}\
.fvm.typing span{width:7px;height:7px;border-radius:50%;background:#9a9a93;animation:fvdot 1s infinite}\
.fvm.typing span:nth-child(2){animation-delay:.15s}.fvm.typing span:nth-child(3){animation-delay:.3s}\
@keyframes fvdot{0%,60%,100%{opacity:.3;transform:none}30%{opacity:1;transform:translateY(-3px)}}\
.fvchat-chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}\
.fvchat-chips button{border:1.5px solid #131313;background:#fff;color:#131313;border-radius:999px;padding:8px 12px;font:700 13px/1.2 Manrope,system-ui,sans-serif;cursor:pointer;text-align:left}\
.fvchat-chips button:active{background:#FFE45C}\
.fvm a.fvcta{display:block;margin-top:8px;padding:12px 14px;border:2.5px solid #131313;border-radius:14px;background:#FF4A1C;color:#fff;text-align:center;font-weight:800;text-decoration:none;box-shadow:3px 3px 0 #131313}\
.fvchat-form{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #ddd}\
.fvchat-form input{flex:1;min-width:0;height:46px;padding:0 14px;border:2px solid #131313;border-radius:999px;font:500 16px Manrope,system-ui,sans-serif;background:#fff;color:#131313}\
.fvchat-form button{width:46px;height:46px;border:2px solid #131313;border-radius:50%;background:#FF4A1C;color:#fff;font-size:20px;cursor:pointer;flex:none}\
.fvchat-note{padding:0 14px 6px;font-size:11px;color:#6B6B66;text-align:center}\
@media(min-width:880px){.fvchat-fab{bottom:20px;right:20px}.fvchat{align-items:flex-end;background:transparent;pointer-events:none}.fvchat-box{pointer-events:auto;width:390px;height:600px;margin:0 20px 20px 0;border-radius:20px;border:3px solid #131313;box-shadow:8px 8px 0 #131313}}\
";

  /* ---------- UI ---------- */
  var root, msgs, chipsEl, input, opened = false, busy = false, asked = {};

  function el(tag, cls, txt) { var e = d.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; }
  function scroll() { msgs.scrollTop = msgs.scrollHeight; }

  function checkoutHref() {
    var href = "/checkout";
    try {
      var p = w.fcAttribution && w.fcAttribution.get(), qs = new URLSearchParams();
      for (var k in (p || {})) qs.set(k, p[k]);
      var s = qs.toString(); if (s) href += "?" + s;
    } catch (e) {}
    return href;
  }

  function addMsg(text, who, cta) {
    var m = el("div", "fvm " + who, text);
    if (cta) {
      var a = el("a", "fvcta", "Quero começar por " + PRECO.replace(" ", " ")); a.href = checkoutHref();
      a.addEventListener("click", function () { track("chat_cta_click"); });
      m.appendChild(a);
    }
    msgs.appendChild(m); scroll(); return m;
  }

  function renderChips() {
    chipsEl.textContent = "";
    var ids = CHIPS.filter(function (id) { return !asked[id]; }).slice(0, 5);
    if (!ids.length) ids = ["suporte", "garantia"];
    ids.forEach(function (id) {
      var e = byId(id), b = el("button", "", e.q); b.type = "button";
      b.addEventListener("click", function () { ask(e.q, e); });
      chipsEl.appendChild(b);
    });
  }

  function ask(text, entry) {
    if (busy) return;
    text = String(text || "").trim(); if (!text) return;
    busy = true;
    addMsg(text, "me");
    var e = entry || match(text);
    track("chat_question", { chat_topic: e ? e.id : "sem_resposta" });
    if (e) asked[e.id] = 1;
    var typing = el("div", "fvm bot typing"); typing.appendChild(el("span")); typing.appendChild(el("span")); typing.appendChild(el("span"));
    msgs.appendChild(typing); scroll();
    setTimeout(function () {
      typing.remove();
      if (e) addMsg(e.a, "bot", e.cta); else addMsg(FALLBACK, "bot");
      renderChips(); busy = false;
    }, 650 + Math.min(700, (e ? e.a.length : 60) * 4));
  }

  function open() {
    if (!root) build();
    root.classList.add("open"); d.body.style.overflow = "hidden"; fab.style.display = "none";
    if (!opened) { opened = true; track("chat_open");
      setTimeout(function () { addMsg("Oi! Eu sou o assistente automático da Fábrica de Vídeos IA. 👋", "bot");
        setTimeout(function () { addMsg("Escolhe uma pergunta aqui embaixo ou escreve a sua. Eu respondo na hora.", "bot"); renderChips(); }, 500); }, 250); }
    setTimeout(function () { scroll(); }, 50);
  }
  function close() { root.classList.remove("open"); d.body.style.overflow = ""; fab.style.display = ""; }

  var fab;
  function build() {
    root = el("div", "fvchat"); root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Tire suas dúvidas");
    var box = el("div", "fvchat-box");
    var head = el("div", "fvchat-head");
    var av = el("div", "fvchat-av"); av.setAttribute("role", "img"); av.setAttribute("aria-label", "Fábrica de Vídeos IA"); head.appendChild(av);
    var t = el("div"); t.appendChild(el("b", "", "Fábrica de Vídeos IA")); t.appendChild(el("small", "", "assistente automático · responde na hora")); head.appendChild(t);
    var x = el("button", "fvchat-x"); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4L4 20"/></svg>'; x.type = "button"; x.setAttribute("aria-label", "Fechar"); x.addEventListener("click", close); head.appendChild(x);
    msgs = el("div", "fvchat-msgs"); msgs.setAttribute("aria-live", "polite");
    chipsEl = el("div", "fvchat-chips");
    var form = el("form", "fvchat-form");
    input = el("input"); input.type = "text"; input.placeholder = "Escreva sua dúvida..."; input.setAttribute("aria-label", "Sua dúvida"); input.autocomplete = "off"; input.maxLength = 200;
    var send = el("button", "", "➤"); send.type = "submit"; send.setAttribute("aria-label", "Enviar");
    form.appendChild(input); form.appendChild(send);
    form.addEventListener("submit", function (ev) { ev.preventDefault(); var v = input.value; input.value = ""; ask(v); });
    box.appendChild(head); box.appendChild(msgs); box.appendChild(chipsEl); box.appendChild(form);
    root.appendChild(box); d.body.appendChild(root);
    root.addEventListener("click", function (ev) { if (ev.target === root) close(); });
    d.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && root.classList.contains("open")) close(); });
  }

  function init() {
    var st = el("style"); st.textContent = css; d.head.appendChild(st);
    fab = el("button", "fvchat-fab"); fab.type = "button"; fab.setAttribute("aria-label", "Tire suas dúvidas");
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>Tire suas dúvidas<i></i>';
    fab.addEventListener("click", open);
    d.body.appendChild(fab);
  }

  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init); else init();
})();
