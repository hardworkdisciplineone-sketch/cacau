/* Fábrica de Vídeos IA · interações (JS puro, sem dependências) */
(function(){
  var d=document,w=window;
  var reduce=w.matchMedia&&w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO='IntersectionObserver' in w;
  function $$(s,r){return [].slice.call((r||d).querySelectorAll(s))}

  /* comprimento dos rabiscos (pra desenhar com stroke-dashoffset) */
  $$('.draw path').forEach(function(p){try{p.style.setProperty('--len',Math.ceil(p.getTotalLength()+2))}catch(e){}});

  /* contadores */
  function fmt(n,dec){return n.toLocaleString('pt-BR',{minimumFractionDigits:dec,maximumFractionDigits:dec})}
  function count(el){
    if(el._done)return;el._done=1;
    var to=parseFloat(el.dataset.count),dec=+(el.dataset.dec||0),pre=el.dataset.pre||'',suf=el.dataset.suf||'';
    if(reduce){el.textContent=pre+fmt(to,dec)+suf;return}
    var t0=null,dur=1400;
    function step(t){if(!t0)t0=t;var k=Math.min(1,(t-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=pre+fmt(to*e,dec)+suf;if(k<1)requestAnimationFrame(step)}
    el.textContent=pre+fmt(0,dec)+suf;requestAnimationFrame(step);
  }

  /* revelações em cascata + gatilhos (rabisco, marca-texto, risco, contador) */
  var targets=$$('.rv,.mk,.draw,.nolist,[data-count]');
  function reveal(el){el.classList.add('on');if(el.dataset&&el.dataset.count)count(el)}
  if(hasIO&&!reduce){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){reveal(e.target);io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px',threshold:.12});
    targets.forEach(function(t){io.observe(t)});
  }else targets.forEach(reveal);

  /* demo: pedido se escreve sozinho e as entregas aparecem uma a uma */
  var demo=d.getElementById('demo'),typed=d.getElementById('typed'),thumb=d.getElementById('thumb'),items=$$('#demo .steps-ok li');
  var txt='quero um vídeo de novela de romance',running=false;
  function runDemo(){
    if(running)return;running=true;
    items.forEach(function(i){i.classList.remove('on')});thumb.classList.remove('on');typed.textContent='';
    var i=0;(function type(){
      if(i<=txt.length){typed.textContent=txt.slice(0,i++);setTimeout(type,48)}
      else{var n=0;(function next(){if(n<items.length){items[n++].classList.add('on');setTimeout(next,380)}else{thumb.classList.add('on');setTimeout(function(){running=false;if(demo._vis)runDemo()},5200)}})()}
    })();
  }
  if(demo){
    if(reduce||!hasIO){items.forEach(function(i){i.classList.add('on')});thumb.classList.add('on')}
    else new IntersectionObserver(function(es){demo._vis=es[0].isIntersecting;if(demo._vis)runDemo()},{threshold:.35}).observe(demo);
  }

  /* carrosséis: duplica os cards pro giro infinito em CSS (sempre pro lado, sem a pessoa rolar) */
  $$('.loop').forEach(function(car){
    var track=car.querySelector('.track');if(!track)return;
    if(track.dataset.dup)return;
    $$(':scope > *',track).forEach(function(n){var c=n.cloneNode(true);c.setAttribute('aria-hidden','true');$$('button,a,video',c).forEach(function(b){b.setAttribute('tabindex','-1')});track.appendChild(c)});
    track.dataset.dup='1';
  });

  /* vídeos dos cards: só tocam quando estão na tela */
  $$('.loop').forEach(function(car){
    var vs=$$('.reel video',car).filter(function(v){return v.getAttribute('src')});
    if(!vs.length)return;
    function playAll(){vs.forEach(function(v){v.muted=true;if(v.preload!=='auto')v.preload='auto';var p=v.play();if(p&&p.catch)p.catch(function(){})})}
    function pauseAll(){vs.forEach(function(v){v.pause()})}
    if(hasIO)new IntersectionObserver(function(es){es[0].isIntersecting?playAll():pauseAll()},{threshold:.1}).observe(car);
    else playAll();
  });

  /* botão fixo: aparece depois do primeiro botão e some quando outro botão de compra está na tela */
  var sticky=d.getElementById('stickycta');
  if(sticky&&hasIO){
    var main=$$('main .btn'),seen={},passed=false;
    var upd=function(){
      var vis=false;for(var k in seen)if(seen[k])vis=true;
      var on=passed&&!vis;
      sticky.classList.toggle('show',on);
      sticky.setAttribute('aria-hidden',on?'false':'true');
      sticky.querySelector('a').tabIndex=on?0:-1;
    };
    var sio=new IntersectionObserver(function(es){
      es.forEach(function(e){seen[main.indexOf(e.target)]=e.isIntersecting;if(!e.isIntersecting&&e.boundingClientRect.top<0)passed=true});
      upd();
    },{threshold:.01});
    main.forEach(function(b){sio.observe(b)});
    d.body.classList.add('has-sticky');
  }

  /* lightbox dos prints */
  var lb=d.getElementById('lb'),lbi=lb.querySelector('img');
  d.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-zoom]');if(!b)return;
    lbi.src=b.getAttribute('data-zoom');lbi.alt=b.getAttribute('aria-label')||'';lb.classList.add('open');d.body.style.overflow='hidden';
  });
  function close(){lb.classList.remove('open');d.body.style.overflow='';lbi.removeAttribute('src')}
  lb.addEventListener('click',close);
  d.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
})();
