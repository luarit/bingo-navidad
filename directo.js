// Partida en directo: el administrador emite el estado y los jugadores lo ven en su móvil con un código.
// Nunca se envía el vídeo. El título solo viaja si el administrador lo permite y cuando ya está desvelado.
(()=>{
const $=i=>document.getElementById(i);
const SERV=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'],RAIZ='luarit-bingo-navidad/1/';
const LET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',azar=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>LET[x%32]).join('');
const limpia=s=>(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
let lib;
const mqttLib=()=>lib=lib||new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';s.integrity='sha384-u4uqeACkFcoKl57rBQJHVGDd1pqhW4w8X3WjTu1ZksPdxoLqdt34jpoNkJisE25W';s.crossOrigin='anonymous';s.onload=()=>ok(window.mqtt);s.onerror=()=>{lib=null;no()};document.head.append(s)});
// Tercera vía por el puerto normal de las webs, para redes que bloquean los otros.
function itty(tema,recibe,estado){
  let w,fin=false,oculto=0;const canal='wss://itty.ws/c/'+tema.replace(/\/j$/,'').replace(/\//g,'-');
  const c={connected:false,publish:(t,s)=>w.send(JSON.stringify({k:t,s})),end:()=>{fin=true;w.close()}};
  const abre=()=>{w=new WebSocket(canal);w.onopen=()=>{c.connected=true;estado()};
    w.onclose=()=>{c.connected=false;estado();if(!fin)setTimeout(abre,2000)};
    w.onmessage=e=>{try{const m=JSON.parse(e.data).message;if(m&&m.k===tema)recibe(JSON.parse(m.s))}catch(x){}}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)oculto=Date.now();else if(!fin&&oculto&&Date.now()-oculto>15000)w.close()});
  abre();return c;
}
// Se conecta a tres servidores gratuitos a la vez: si uno falla, siguen los otros.
async function red(tema,recibe,estado){
  const cs=[itty(tema,recibe,estado)];mqttLib().then(m=>SERV.forEach(u=>{const c=m.connect(u,{clientId:'bn-'+azar(12),keepalive:30,reconnectPeriod:3000,connectTimeout:10000});
    c.on('connect',()=>{c.subscribe(tema);estado()});c.on('close',estado);c.on('error',()=>{});
    c.on('message',(t,b)=>{try{recibe(JSON.parse(b.toString()))}catch(e){}});cs.push(c)}),()=>{});
  return{envia:(t,o)=>cs.forEach(c=>c.connected&&c.publish(t,JSON.stringify(o))),vivo:()=>cs.some(c=>c.connected),fin:()=>cs.forEach(c=>c.end())};
}
const q=new URLSearchParams(location.search);
// QR con el enlace de la partida. Si no carga el generador, queda el código.
let qrs;const qrLib=()=>qrs=qrs||new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';s.integrity='sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k';s.crossOrigin='anonymous';s.onload=()=>ok(window.qrcode);s.onerror=()=>{qrs=null;no()};document.head.append(s)});
const ponQR=(e,cod)=>qrLib().then(f=>{const c=f(0,'M');c.addData(location.origin+location.pathname+'?j='+cod);c.make();e.innerHTML=c.createSvgTag({cellSize:4,margin:16,scalable:true});const g=e.firstChild;g.style.cssText='display:block;width:100%;height:auto;border-radius:10px';g.setAttribute('role','img');g.setAttribute('aria-label','Código QR para entrar en la partida '+cod);e.hidden=false},()=>{});
q.has('j')?jugador(limpia(q.get('j'))):location.hash==='#pantalla'?pantalla():admin();

// En la pantalla para proyectar, el QR y el código acompañan toda la partida.
function pantalla(){
  let ya='';const d=document.createElement('div');d.hidden=true;d.style.cssText='margin-top:4vh;display:flex;gap:20px;align-items:center;font-size:clamp(16px,1.5vw,26px)';d.innerHTML='<div style="width:clamp(130px,24vh,280px);flex:none"></div><p>Escanea para jugar<br>Código <b></b></p>';$('ph').after(d);
  const mira=()=>{let c='';try{c=JSON.parse(localStorage.getItem('bingo-directo')).cod||''}catch(e){}if(c===ya)return;ya=c;d.hidden=!c;if(c){d.querySelector('b').textContent=c;ponQR(d.firstChild,c)}};
  mira();setInterval(mira,2000);
}

function admin(){
  const K='bingo-directo';let D={cod:'',ver:false,pis:true},r=null,abriendo=false,fallo=false,ult=null,env=0,clave='',gente={};
  try{D={...D,...JSON.parse(localStorage.getItem(K))}}catch(e){}
  const guarda=()=>{try{localStorage.setItem(K,JSON.stringify(D))}catch(e){}};
  const caja=document.createElement('div');caja.className='paper';caja.style.marginTop='32px';
  document.querySelector('#play .two').before(caja);
  const p=document.createElement('p');p.style.marginBottom='18px';p.innerHTML='¿Te han dado un código? <a href="?j" style="color:inherit;font-weight:600">Entra como jugador</a>';$('play').prepend(p);
  const enlace=()=>location.origin+location.pathname+'?j='+D.cod;
  const sp=document.createElement('script');sp.src='pistas.js?v=1';document.head.append(sp);
  const pista=o=>{if(!o||!o.i)return'';const h=(window.PISTAS||{})[o.id],w=(o.x||'').match(/[\p{L}\d]+/gu)||[];return h||`El título tiene ${w.length} ${w.length===1?'palabra':'palabras'} y ${w.join('').length} letras.`};
  const emite=()=>{if(!r||!ult)return;env=Date.now();r.envia(RAIZ+D.cod,{...ult,id:undefined,x:undefined,p:D.pis?pista(ult):'',t:D.ver?ult.t:'',a:D.ver?ult.a:'',q:env})};
  window.directo=o=>{ult=o;const h=$('d-h');if(h){const z=D.pis&&pista(o)?'Pista que ven ahora: '+pista(o):'';if(h.textContent!==z)h.textContent=z}if(!r)return;const c=[o.i,window.PISTAS?o.id:'',o.n,o.on,o.fin,o.hay,o.frag,D.ver&&o.t,o.tit].join('|');if(c!==clave||Date.now()-env>3000){clave=c;emite()}};
  async function abre(){
    if(r||abriendo)return;abriendo=true;fallo=false;if(!D.cod){D.cod=azar(5);guarda()}pinta();gente={};
    try{r=await red(RAIZ+D.cod+'/j',o=>{if(typeof o.id==='string'){const nuevo=!gente[o.id];gente[o.id]=Date.now();if(nuevo&&Object.keys(gente).length<500)emite();cuenta()}},()=>{emite();cuenta()})}catch(e){fallo=true}
    abriendo=false;pinta();
  }
  function cuenta(){
    const e=$('d-n');if(!e)return;for(const k in gente)if(Date.now()-gente[k]>25000)delete gente[k];const n=Object.keys(gente).length;
    e.textContent=!r||!r.vivo()?'Conectando…':n?`${n} ${n===1?'jugador conectado':'jugadores conectados'}`:'Todavía no ha entrado nadie';
  }
  function pinta(){
    if(!D.cod||fallo){caja.innerHTML=`<div class="row"><div style="flex:1 1 260px"><h3>Jugadores en sus móviles</h3><p class="small">${fallo?'No se ha podido conectar. Comprueba internet y vuelve a intentarlo.':'Crea un código para que sigan la partida desde su móvil, sin ver el nombre de la canción.'}</p></div><button class="gold" id="d-on">Invitar jugadores</button></div>`;$('d-on').onclick=abre;return}
    caja.innerHTML=`<div class="row" style="align-items:flex-start;gap:18px 32px"><div><h3>Código de la partida</h3><div id="d-c" style="font:400 clamp(40px,7vw,60px)/1.2 var(--t);color:var(--red);letter-spacing:.08em">${D.cod}</div><p class="small" id="d-n" aria-live="polite"></p></div><div style="flex:1 1 280px;display:grid;gap:12px"><p class="small" style="overflow-wrap:anywhere">Enlace para los jugadores: <b id="d-l">${enlace()}</b></p><div class="row"><button class="gold" id="d-s">Compartir enlace y código</button><button id="d-off">Cerrar partida</button></div><label class="row small" style="flex-wrap:nowrap"><input type="checkbox" id="d-p" ${D.pis?'checked':''}> Dar una pista difícil de cada canción</label><p class="small" id="d-h"></p><label class="row small" style="flex-wrap:nowrap"><input type="checkbox" id="d-v" ${D.ver?'checked':''}> Enseñar el título a los jugadores cuando acabe cada canción</label><p class="small">La música suena solo en este dispositivo. Déjalo encendido y con esta página abierta.</p></div></div>`;
    const bq=document.createElement('button');bq.hidden=true;bq.title='Ver el QR en grande';bq.style.cssText='width:170px;padding:0;background:#fff;border-radius:10px;margin-top:10px';$('d-n').after(bq);ponQR(bq,D.cod);
    bq.onclick=()=>{const g=document.createElement('dialog');g.style.cssText='border:0;border-radius:20px;padding:20px;width:min(92vw,72vh,560px);max-height:96vh;text-align:center;color:var(--ink)';g.innerHTML=`<h2>Escanea para jugar</h2><div></div><p style="font-size:22px;margin-bottom:14px">Código <b>${D.cod}</b></p><button class="gold">Cerrar</button>`;document.body.append(g);ponQR(g.querySelector('div'),D.cod);g.querySelector('button').onclick=()=>g.close();g.onclose=()=>g.remove();g.showModal()};
    $('d-p').onchange=e=>{D.pis=e.target.checked;guarda();emite()};
    $('d-v').onchange=e=>{D.ver=e.target.checked;guarda();emite()};
    $('d-off').onclick=()=>{if(!confirm('¿Cerrar la partida para los jugadores? El código dejará de valer.'))return;if(r){r.envia(RAIZ+D.cod,{cerrada:true,q:Date.now()});const x=r;r=null;setTimeout(x.fin,800)}D.cod='';guarda();pinta()};
    $('d-s').onclick=async e=>{const b=e.currentTarget,t=`Bingo musical de Navidad\nEntra aquí: ${enlace()}\nCódigo: ${D.cod}`;
      if(navigator.share){try{await navigator.share({text:t})}catch(x){}return}
      try{await navigator.clipboard.writeText(t);b.textContent='Copiado'}catch(x){prompt('Copia el enlace:',enlace())}setTimeout(()=>{b.textContent='Compartir enlace y código'},2000)};
    cuenta();
  }
  setInterval(cuenta,5000);pinta();if(D.cod)abre();
}

function jugador(cod){
  $('top').hidden=true;document.querySelector('main').hidden=true;$('proj').hidden=false;document.title='Bingo musical: jugador';
  const pon=(t,a,h)=>{$('pt').textContent=t;$('pa').textContent=a;$('ph').textContent=h},bola=(c,l,p,on)=>{$('pc').textContent=c;$('pl').textContent=l;$('pb').style.setProperty('--p',p);$('pb').classList.toggle('spin',on)};
  if(innerWidth<=820){$('pb').style.width='min(70vw,42vh)';$('pl').style.fontSize='14px'}
  bola('♪','',0,false);
  if(cod.length<5){
    pon('Entra en la partida','Escribe el código que te ha dado el administrador.','');
    const f=document.createElement('form');f.className='row';f.style.marginTop='20px';f.innerHTML='<input type="text" id="j-c" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Código de la partida" placeholder="Código" style="max-width:190px;font-size:24px;text-transform:uppercase;letter-spacing:.1em"><button class="gold main">Entrar</button>';
    $('pa').after(f);f.onsubmit=e=>{e.preventDefault();const c=limpia($('j-c').value);if(c.length<5)$('ph').textContent='El código tiene 5 letras o números.';else location.search='?j='+c};return;
  }
  const sal=document.createElement('p');sal.className='small';sal.style.marginTop='18px';sal.innerHTML='<a href="?j" style="color:inherit">Usar otro código</a>';$('ph').after(sal);
  const pis=document.createElement('p');pis.hidden=true;pis.style.cssText='margin-top:20px;padding:14px 18px;border-radius:14px;background:var(--gold);color:var(--ink);font-size:clamp(18px,1.9vw,30px);line-height:1.35;max-width:34em';$('pa').after(pis);
  const id=azar(10),ini=Date.now();let st=null,rec=0,r=null,mal=false;
  const hola=()=>r&&r.envia(RAIZ+cod+'/j',{id});
  red(RAIZ+cod,o=>{if(!(o.q>(st?st.q:0)))return;st=o;rec=Date.now();ve()},()=>setTimeout(hola,300)).then(x=>{r=x;hola()},()=>{mal=true;ve()});
  setInterval(hola,8000);
  function ve(){
    const pie='Código '+cod,h=st&&!st.cerrada&&!st.t&&+st.i&&Date.now()-rec<15001&&st.p?'Pista: '+st.p:'';if(pis.textContent!==h){pis.textContent=h;pis.hidden=!h}
    if(mal){bola('♪','',0,false);return pon('No hay conexión','Comprueba internet y recarga la página.',pie)}
    if(!st){bola('♪','',0,false);if(r&&!r.vivo()&&Date.now()-ini>12000)return pon('No hay conexión','Comprueba internet. Seguiré intentándolo.',pie);return Date.now()-ini>15000?pon('No encuentro la partida','Revisa el código o pide al administrador que abra la página del bingo.',pie):pon('Buscando la partida…','',pie)}
    if(st.cerrada){bola('♪','',0,false);return pon('La partida ha terminado','¡Feliz Navidad!',pie)}
    if(Date.now()-rec>15000){bola('♪','',0,false);return pon('Esperando al administrador','Se ha perdido la conexión. La partida seguirá sola cuando vuelva.',pie)}
    const n=+st.i||0,tot=+st.n||0,fr=+st.frag||45,el=Math.min(fr,Math.max(0,(+st.el||0)+(st.on?(Date.now()-rec)/1000:0))),de=pie+` · han salido ${n} de ${tot}`;
    if(!n){bola('♪','',0,false);return pon(String(st.tit||'Bingo musical de Navidad'),'Prepara tu cartón. La partida empieza enseguida.',pie)}
    if(st.fin||!st.hay){bola(st.fin?'✓':'♪','',st.fin?100:0,false);return st.t?pon(String(st.t),String(st.a||''),de):pon('Canción '+n,'Atentos a la siguiente.',de)}
    bola(Math.max(0,Math.ceil(fr-el)),'segundos',el/fr*100,!!st.on);
    pon(st.t?String(st.t):'Canción '+n,st.t?String(st.a||''):st.on?'¿La tienes en tu cartón?':'En pausa',de);
  }
  setInterval(ve,250);ve();
  const luz=()=>{if(document.visibilityState==='visible'){hola();try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{})}catch(e){}}};
  document.addEventListener('visibilitychange',luz);document.addEventListener('click',luz);luz();
}
})();
