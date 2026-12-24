'use strict';
/* «Світ» на телефоні: замість програми Windows дані дає файл state.json, а все особисте лежить лише в пам'яті цього телефона */
(()=>{
window.svitDirect=true;
const hear=[],say=m=>hear.forEach(f=>f({data:m})),el=id=>document.getElementById(id);
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('svit.'+k))??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem('svit.'+k,JSON.stringify(v));return true}catch{return false}};
const HOME={name:'Варшава',lat:52.23,lon:21.01};
let raw=null,loading=false,weather=get('weather',null),bad=[],at=0;
// ---------- що цікаво: схожі заголовки впізнаємо за спільними коренями слів ----------
const roots=c=>new Set((c.items.slice(0,3).map(i=>(i.uk||'')+' '+i.t).join(' ').toLowerCase().match(/\p{L}{4,}/gu)??[]).map(w=>w.slice(0,5)));
const alike=(a,b)=>{let n=0;for(const x of a)if(b.has(x))n++;return n>=3&&n/Math.min(a.size,b.size)>=.4};
function build(){
 const s=JSON.parse(raw),mine=get('cfg',null),t=get('tastes',[]).map(x=>({...x,r:new Set(x.r)}));
 s.cfg={...s.cfg,city:{...HOME},...mine,ch:s.cfg.ch,all:s.cfg.all,dig:s.cfg.dig,kan:{},al:[],wt:mine?.wt??[],reg:mine?.reg??[]};if(mine&&(mine.ver??0)<s.cfg.ver){if((mine.ver??0)<4)s.cfg.top=[...new Set([...mine.top,'Ігри й кіно'])];if((mine.ver??0)<5)s.cfg.top=[...new Set([...s.cfg.top,'Світ'])];s.cfg.ver=JSON.parse(raw).cfg.ver}if(s.cfg.src==='kan')s.cfg.src='mill';
 const off=n=>s.cfg.press[n]<0,news=[];
 for(const c of s.news){
  if(c.items.some(i=>off(i.s))){c.items=c.items.filter(i=>!off(i.s));if(!c.items.length)continue;c.own=Math.min(c.own,new Set(c.items.filter(i=>!i.tg).map(i=>i.s)).size)}
  const own=t.find(x=>c.items.some(i=>i.u===x.u));c.mood=0;
  if(own)c.mood=own.good?1:-1;else if(t.length){const r=roots(c),x=t.find(x=>alike(r,x.r));if(x)c.mood=x.good?1:-1}
  news.push(c)}
 return {...s,news,saved:get('saved',[]),tastes:t.map(({u,t,good})=>({u,t,good})),seen:get('seen',s.seen),fired:{},keyBusy:false,weather,loading,errors:[...s.errors.filter(e=>e!=='Погода'),...bad],trends:s.cfg.hype?s.trends:[]};
}
const push=()=>{if(raw)say(build())};
// ---------- новини ----------
async function load(ask){
 if(loading)return;loading=true;if(ask)push();
 try{const r=await fetch('state.json',{cache:'no-cache'});if(!r.ok)throw 0;const t=await r.text();JSON.parse(t);raw=t;at=Date.now();bad=[];try{(await caches.open('svit-1')).put('state.json',new Response(t))}catch{}}catch{bad=['Інтернет']}
 loading=false;push();sky();more();
 if(ask&&!bad.length)setTimeout(()=>{const s=el('state');if(raw&&!s.hidden)s.textContent='Новини від '+new Date(JSON.parse(raw).newsAt).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'})},1000);
}
// початки статей лежать окремо: спершу показуємо новини, тоді тихо довантажуємо
async function more(){try{const r=await fetch('more.json',{cache:'no-cache'});if(r.ok)say({t:'texts',v:await r.json()})}catch{}}
// ---------- погода: телефон питає сам, для міста з налаштувань ----------
let again=0,tries=0;
async function sky(){
 clearTimeout(again);
 const c={...HOME,...get('cfg',{}).city},k=c.lat+','+c.lon;if(weather?.k===k&&Date.now()-weather.t<18e5)return;
 try{
  const r=await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${(+c.lat).toFixed(2)}&longitude=${(+c.lon).toFixed(2)}&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,precipitation_probability,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7&models=icon_seamless,ecmwf_ifs`,{signal:AbortSignal.timeout(8000)})).json();
  const M=['_icon_seamless','_ecmwf_ifs'],v=(e,k,i)=>M.map(m=>e[k+m]?.[i]).filter(x=>typeof x==='number'),mix=(e,k,i)=>{const l=v(e,k,i);return l.length?Math.round(l.reduce((a,b)=>a+b)/l.length*10)/10:null},one=(e,k,i)=>v(e,k,i)[0]??0,d=r.daily,h=r.hourly;
  weather={k,t:Date.now(),now:r.current.temperature_2m,code:r.current.weather_code,day:!!r.current.is_day,at:r.current.time,
   days:d.time.map((t,i)=>[t,one(d,'weather_code',i),mix(d,'temperature_2m_max',i),mix(d,'temperature_2m_min',i)]).filter(x=>x[2]!==null&&x[3]!==null),
   hours:h.time.map((t,i)=>[t,mix(h,'temperature_2m',i),one(h,'weather_code',i),Math.round(mix(h,'precipitation_probability',i)??0),mix(h,'wind_speed_10m',i)??0,one(h,'is_day',i)]).filter(x=>x[1]!==null)};
  set('weather',weather);push();tries=0;
 }catch{if(tries<4)again=setTimeout(sky,[4e3,12e3,3e4,9e4][tries++])}
}
async function cities(q){
 const seen=new Set(),list=[];
 const ask=async u=>{for(let n=0;;n++)try{return await (await fetch(u,{signal:AbortSignal.timeout(6000)})).json()}catch(e){if(n)throw e}};
 for(const r of await Promise.all(['uk','pl'].map(lang=>ask(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=${lang}`).catch(()=>null))))try{for(const x of r?.results??[])if(!seen.has(x.id)){seen.add(x.id);list.push({name:x.name,lat:x.latitude,lon:x.longitude,where:[x.admin1,x.country].filter(Boolean).join(', ')})}}catch{}
 say({t:'cities',q,list:list.slice(0,6)});
}
const clusters=()=>{const s=JSON.parse(raw);return [...s.news,...s.digests.flatMap(d=>d.news)]},last=c=>c.items[c.items.length-1].u;
// ---------- стаття прямо у «Світі» ----------
// ці сайти дозволяють показувати себе всередині інших сторінок (перевірено 23.12.2026), решта забороняє
const INSIDE=['lb.ua','itc.ua','rmf24.pl','antyweb.pl','defence24.pl','oko.press','pravda.com.ua','rp.pl','inpoland.net.pl','radiosvoboda.org','epravda.com.ua','gry-online.pl','mezha.ua','mezha.media','mezha.net','playua.net','naszwybir.pl','ukrainianinpoland.pl','demagog.org.pl','notesfrompoland.com'];
// решта: звичайне посилання, айфон показує його у віконці поверх програми, а «Світ» лишається на тому самому місці
const out=u=>{const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove()};
let shut=null;
// та сама стаття українською: перекладач Google. Усередині «Світу» він себе показувати не дозволяє
const gt=u=>{const x=new URL(u);x.protocol='https:';x.host=x.hostname.replace(/-/g,'--').replace(/\./g,'-')+'.translate.goog';for(const [k,v] of [['sl','auto'],['tl','uk'],['hl','uk']])x.searchParams.set('_x_tr_'+k,v);return x.href};
const inside=window.svitInside=u=>{const h=new URL(u).hostname;return u.startsWith('https:')&&INSIDE.some(x=>h===x||h.endsWith('.'+x))};
// аркуш поверх стрічки: шапка з хрестиком і назвою, нижче стаття або її текст
function sheet(name,body){
 shut?.(true);const back=document.activeElement,r=document.createElement('section');r.id='read';r.setAttribute('role','dialog');r.setAttribute('aria-modal','true');
 r.innerHTML='<header><button type="button" class="rx" aria-label="Закрити статтю"><svg width="14" height="14" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M1 1l10 10M11 1L1 11"/></svg></button><b></b><button type="button" class="ro">На сайті</button></header>'+body;
 r.querySelector('b').textContent=name;r.setAttribute('aria-label','Стаття: '+name);document.body.append(r);void r.offsetHeight;r.classList.add('on');r.querySelector('.rx').focus({preventScroll:true});
 shut=now=>{shut=null;r.classList.remove('on');r.style.transform='';if(now)r.remove();else setTimeout(()=>r.remove(),260);if(back?.isConnected)back.focus({preventScroll:true})};
 r.querySelector('.rx').onclick=()=>shut?.();
 // потягни шапку вниз, щоб закрити
 const h=r.querySelector('header');let y=null,d=0;
 h.addEventListener('touchstart',e=>{y=e.touches[0].clientY;d=0;r.classList.add('drag')},{passive:true});
 h.addEventListener('touchmove',e=>{if(y!==null){d=Math.max(0,e.touches[0].clientY-y);r.style.transform=`translateY(${d}px)`}},{passive:true});
 const end=()=>{if(y===null)return;y=null;r.classList.remove('drag');if(d>90)shut?.();else r.style.transform=''};h.addEventListener('touchend',end);h.addEventListener('touchcancel',end);
 return r}
function read(u,tr){
 let name='';try{name=clusters().flatMap(c=>c.items).find(i=>i.u===u)?.s??''}catch{}
 name||=new URL(u).hostname.replace(/^www\./,'');const r=sheet(name,'<div class="rb"><p><i class="spin"></i> Завантажую статтю…</p></div>');
 const f=document.createElement('iframe');f.title=name;f.referrerPolicy='no-referrer';f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox');f.allow='fullscreen';f.src=u;
 f.onload=()=>r.classList.add('ready');setTimeout(()=>r.classList.add('soon'),2500);setTimeout(()=>{if(!r.classList.contains('ready'))r.querySelector('.rb p').textContent='Сайт відповідає повільно. Зачекай або натисни кнопку вгорі праворуч.'},8000);r.querySelector('.rb').append(f);
 r.querySelector('.ro').onclick=()=>out(tr?gt(u):u);if(tr)r.querySelector('.ro').textContent='Українською';
}
// сайт не дозволяє показувати себе всередині: даємо доступний текст і посилання. false = новини з такою адресою немає
function text(u,o){
 const a=svitArticle(u,o,inside);if(!a)return false;const r=sheet(a.name,'<div class="rt"></div>'),b=r.querySelector('.rt'),ua=a.tr&&!o;r.classList.add('ready');r.querySelector('.ro').style.visibility='hidden';b.innerHTML=a.html;
 b.querySelector('img')?.addEventListener('error',e=>e.target.remove());
 const l=document.createElement('a');l.className='readbtn';l.href=ua?gt(u):u;l.target='_blank';l.rel='noopener noreferrer';l.innerHTML=(ua?'Уся стаття українською ':'Уся стаття на сайті ')+OUT;b.append(l);
 if(ua){const g=document.createElement('button');g.type='button';g.className='rorig';g.textContent='Оригінал';g.onclick=()=>inside(u)?read(u,true):out(u);b.append(g)}
 b.insertAdjacentHTML('beforeend',a.more);b.addEventListener('click',e=>{const x=e.target.closest('[data-u]');if(x)DO.open({u:x.dataset.u})});return true}
addEventListener('keydown',e=>{if(e.key==='Escape'&&shut){e.stopPropagation();shut()}},true);
const DO={
 async ready(){try{raw=await (await caches.match('state.json'))?.text()??null}catch{}if(raw)push();say({t:'shown'});load()},
 refresh(){load(true)},
 open(m){if(!/^https?:/.test(m.u))return;if(!m.site&&(m.tr===2||!inside(m.u))&&text(m.u,m.tr===1))return;if(m.tr===2)return out(gt(m.u));if(inside(m.u))return read(m.u,m.tr===1);out(m.u)},
 ask(m){navigator.clipboard?.writeText(m.text).then(()=>{localStorage.asked=1}).catch(()=>say({t:'copyfail'}));window.open(m.to==='gemini'?'https://gemini.google.com/app':'https://claude.ai/new','_blank','noopener')},
 save(m){let l=get('saved',[]);if(m.on){const c=clusters().find(c=>last(c)===m.u);if(c&&!l.some(x=>last(x)===m.u))l=[c,...l].slice(0,200)}else l=l.filter(c=>last(c)!==m.u);set('saved',l)},
 taste(m){const l=get('tastes',[]).filter(t=>t.u!==m.u);if(m.v){const c=clusters().find(c=>c.items.some(i=>i.u===m.u));if(c)l.unshift({u:m.u,t:c.items[0].uk||c.items[0].t,good:m.v>0,r:[...roots(c)]})}set('tastes',l.slice(0,300));setTimeout(push,400)},
 cfg(m){const old=get('cfg',{}).city;set('cfg',m.cfg);push();if(old?.lat!==m.cfg.city?.lat)sky()},
 city(m){cities(m.q)}
};
window.chrome??={};window.chrome.webview={postMessage(m){m=JSON.parse(JSON.stringify(m));m.t==='open'||m.t==='ask'?DO[m.t](m):setTimeout(()=>DO[m.t]?.(m),0)},addEventListener(_,f){hear.push(f)}};
// ---------- телефонні дрібниці ----------
addEventListener('DOMContentLoaded',()=>{
 // у налаштуваннях лишаємо тільки те, що працює на телефоні
 const hide=/Kantor|Telegram-канали|^Дайджест|Термінове|^Програма/;let off=false;
 for(const e of [...el('settings').children]){if(e.tagName==='H3')off=hide.test(e.textContent.trim());if(off&&!e.matches('.about'))e.hidden=true;if(e.id==='sidebox'){off=false;e.hidden=false}}
 el('wtwin').hidden=true;
 for(const p of el('settings').querySelectorAll('p')){if(/Перекладає сам комп/.test(p.textContent))p.textContent='Перекладає комп\'ютер, тому бувають помилки, особливо в прізвищах. Оригінал видно, коли розгорнеш новину.';p.childNodes.forEach(n=>{if(n.nodeType===3)n.data=n.data.replace('на цьому комп\'ютері','на цьому телефоні')})}
 // потягни вниз, щоб оновити
 const f=el('feed'),b=document.createElement('div');b.id='pull';b.innerHTML='<i class="spin"></i>';el('feed').before(b);let y0=null,x0=0,d=0;
 f.addEventListener('touchstart',e=>{y0=f.scrollTop<=0&&e.touches.length===1?e.touches[0].clientY:null;x0=e.touches[0].clientX;d=0},{passive:true});
 f.addEventListener('touchmove',e=>{if(y0===null)return;const dy=e.touches[0].clientY-y0;if(Math.abs(e.touches[0].clientX-x0)>Math.abs(dy)&&d===0){y0=null;return}d=f.scrollTop<=0?Math.max(0,Math.min(90,dy*.45)):0;b.style.height=d+'px';b.style.opacity=Math.min(1,d/60)},{passive:true});
 const done=()=>{if(y0===null)return;y0=null;b.classList.add('back');b.style.height='';b.style.opacity='';setTimeout(()=>b.classList.remove('back'),220);if(d>=60)el('refresh').click();d=0};
 // погода лежить у самій стрічці: їде вгору разом із новинами, а вкладки зачіпаються зверху. Нічого не стискається, тож нічого й не смикається
 const st=document.createElement('div');st.id='stick';st.append(el('tabs'));const tops=['week','fx','my'].map(el);f.prepend(...tops,st);
 const edge=()=>f.classList.toggle('moved',f.scrollTop>tops.reduce((s,e)=>s+e.offsetHeight,8));f.addEventListener('scroll',edge,{passive:true});
 el('quick').addEventListener('click',e=>{if(e.target.closest('[data-c]')&&f.scrollTop>0)f.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})});
 // «Люди шукають» і надійність стоять після третьої новини, щоб новини починалися вище
 const ex=document.createElement('div'),ls=el('list');ex.id='extras';ex.append(el('hype'),el('bar'),el('legend'));ls.before(ex);let hx=0;
 window.svitLift=()=>{if(ex.parentNode===ls){hx=ex.querySelector('.hyl')?.scrollLeft??0;ls.before(ex)}};
 window.svitDrop=()=>{if([...ex.children].every(e=>e.hidden))return;const s=ls.querySelectorAll(':scope>.story'),at=s[Math.min(2,s.length-1)];if(!at)return;at.after(ex);const h=ex.querySelector('.hyl');if(h&&hx)h.scrollLeft=hx};
 // знизу п'ять кнопок із підписами, рідкісне сховане під «Ще»
 const rl=el('rail'),R=t=>rl.querySelector(`[data-t="${t}"]`),rare=[[R('Преса'),'Преса','Які видання тобі цікаві'],[R('Перевірки'),'Правда чи фейк','Що виявилося неправдою'],[el('gear'),'Налаштування','Місто, валюти, теми новин']];
 for(const [t,n] of [['Усі','Новини'],['Дайджест','Дайджест'],['Карта','Карта'],['Збережені','Збережені']]){const s=document.createElement('span');s.textContent=n;R(t).append(s)}
 const mb=document.createElement('button');mb.id='etcb';mb.setAttribute('aria-haspopup','dialog');mb.setAttribute('aria-expanded','false');mb.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24"><path d="M5.5 12h.01M12 12h.01M18.500 12h.01" stroke-width="3"/></svg><span>Ще</span>';rl.append(mb);
 const mn=document.createElement('div');mn.id='etc';mn.hidden=true;mn.innerHTML='<div class="etcs" role="dialog" aria-label="Ще"></div>';const sh=mn.firstChild;el('panel').append(mn);
 const more=on=>{if(on===!mn.hidden)return;mn.hidden=!on;mb.setAttribute('aria-expanded',on);if(on)sh.querySelector('button').focus({preventScroll:true});else mb.focus({preventScroll:true})};
 for(const [b,n,d] of rare){const x=document.createElement('button');x.innerHTML=b.querySelector('svg').outerHTML+`<span><b>${n}</b><small>${d}</small></span>`;x.onclick=()=>{more(false);if(b.getAttribute('aria-pressed')!=='true')b.click()};sh.append(x);b.hidden=true}
 const mark=()=>{let any=false;rare.forEach(([b],i)=>{const v=b.getAttribute('aria-pressed')==='true';any||=v;sh.children[i].setAttribute('aria-current',v)});mb.setAttribute('aria-pressed',any)};
 const mo=new MutationObserver(mark);for(const [b] of rare)mo.observe(b,{attributes:true,attributeFilter:['aria-pressed']});mark();
 mb.onclick=e=>{e.stopPropagation();more(mn.hidden)};mn.onclick=e=>{if(e.target===mn)more(false)};rl.addEventListener('click',()=>more(false));
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!mn.hidden){e.stopPropagation();more(false)}},true);
 // довгий список видань згорнутий
 const rb=document.createElement('details');rb.id='relbox';rb.innerHTML='<summary>Оцінки всіх видань<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg></summary>';el('setrel').before(rb);rb.append(el('setrel'));
 // вибрана вкладка завжди на видноті
 const tb=el('tabs');new MutationObserver(()=>{const b=tb.querySelector('[aria-pressed=true]');if(b)tb.scrollLeft=b.offsetLeft-(tb.clientWidth-b.offsetWidth)/2}).observe(tb,{childList:true});
 f.addEventListener('touchend',done);f.addEventListener('touchcancel',done);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)set('seen',new Date().toISOString());else if(Date.now()-at>3e5)load()});
setInterval(()=>{if(!document.hidden&&Date.now()-at>6e5)load()},6e4);
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
})();
