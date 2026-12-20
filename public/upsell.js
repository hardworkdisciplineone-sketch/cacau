/* Pix de 1 toque pros upsells. Usa os dados que a pessoa já preencheu no checkout.
   Sem pixel e sem UTM: o servidor não manda campanha pra essas vendas. */
(function(){
  var cfg = window.UPSELL || {};
  var $ = function(id){ return document.getElementById(id); };
  var salvo = null;
  try { salvo = JSON.parse(localStorage.getItem("fv_dados") || "null"); } catch (e) {}
  var temDados = salvo && salvo.nome && salvo.email && salvo.cpf && salvo.celular;
  var form = $("u-form"), pix = $("u-pix"), erro = $("u-erro");
  if (!temDados) form.hidden = false;
  if (salvo) ["nome","email","celular","cpf"].forEach(function(k){ if (salvo[k] && $("u-" + k)) $("u-" + k).value = salvo[k]; });

  var poll, tick;
  function dados(){
    if (form.hidden && temDados) return salvo;
    return { nome: $("u-nome").value.trim(), email: $("u-email").value.trim(), celular: $("u-celular").value.trim(), cpf: $("u-cpf").value.trim() };
  }
  function fmt(ms){ var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function pago(){
    clearInterval(poll); clearInterval(tick);
    try { localStorage.setItem(cfg.marca, "1"); } catch (e) {}
    pix.hidden = true; $("u-ok").hidden = false;
    setTimeout(function(){ location.href = cfg.depois; }, 2500);
  }
  var ocupado = false;
  async function gerar(){
    if (ocupado) return; ocupado = true; erro.textContent = "";
    var botoes = document.querySelectorAll("[data-sim]");
    [].forEach.call(botoes, function(b){ b.dataset.txt = b.dataset.txt || b.innerHTML; b.innerHTML = "Gerando seu Pix…"; });
    try {
      var d = dados(); d.oferta = cfg.oferta;
      var r = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
      var j = await r.json().catch(function(){ return {}; });
      if (!r.ok) {
        if (j.erros) { form.hidden = false; erro.textContent = Object.values(j.erros)[0]; form.scrollIntoView({ behavior: "smooth" }); }
        else erro.textContent = j.erro || "Não rolou gerar o Pix. Tenta de novo.";
        return;
      }
      if (!form.hidden) { try { localStorage.setItem("fv_dados", JSON.stringify({ nome: d.nome, email: d.email, celular: d.celular, cpf: d.cpf })); } catch (e) {} }
      $("u-qr").src = j.qrImage; $("u-code").value = j.qrCode;
      form.hidden = true; pix.hidden = false; pix.scrollIntoView({ behavior: "smooth", block: "center" });
      var fim = j.expiraEm || (Date.now() + 30 * 60000);
      clearInterval(tick); tick = setInterval(function(){ var l = fim - Date.now(); $("u-timer").textContent = "O código vale por " + fmt(l); if (l <= 0) { clearInterval(tick); clearInterval(poll); $("u-timer").textContent = "Esse Pix expirou. Toca no botão de novo pra gerar outro."; } }, 1000);
      clearInterval(poll); poll = setInterval(async function(){
        try { var s = await (await fetch("/api/checkout/" + encodeURIComponent(j.pedido), { cache: "no-store" })).json(); if (s.status === "pago") pago(); } catch (e) {}
      }, 4000);
    } catch (e) {
      erro.textContent = "Sem conexão. Tenta de novo.";
    } finally {
      ocupado = false;
      [].forEach.call(botoes, function(b){ b.innerHTML = b.dataset.txt; });
    }
  }
  [].forEach.call(document.querySelectorAll("[data-sim]"), function(b){ b.addEventListener("click", gerar); });
  $("u-copiar").addEventListener("click", function(){
    var t = $("u-code"); t.select();
    var ok = function(){ $("u-copiar").textContent = "Copiado ✓"; setTimeout(function(){ $("u-copiar").textContent = "Copiar"; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(ok, function(){ document.execCommand("copy"); ok(); }); else { document.execCommand("copy"); ok(); }
  });
  // máscaras simples
  var cel = $("u-celular"), cpf = $("u-cpf");
  if (cel) cel.addEventListener("input", function(){ var d = cel.value.replace(/\D/g, "").slice(0, 11); cel.value = d.length > 6 ? "(" + d.slice(0,2) + ") " + d.slice(2, d.length - 4) + "-" + d.slice(-4) : d.length > 2 ? "(" + d.slice(0,2) + ") " + d.slice(2) : d; });
  if (cpf) cpf.addEventListener("input", function(){ var d = cpf.value.replace(/\D/g, "").slice(0, 11); cpf.value = d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2"); });
})();
