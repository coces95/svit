'use strict';
const $=id=>document.getElementById(id);
const post=m=>window.chrome.webview.postMessage(m);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(v,d=2)=>v.toLocaleString('uk-UA',{minimumFractionDigits:d,maximumFractionDigits:d});
const deg=v=>String(Math.round(v)).replace('-','−')+'°';

const CUR={USD:'Долар',EUR:'Євро',UAH:'100 ₴',GBP:'Фунт',CHF:'Франк'};
const SRC={mill:['Bank Millennium','Курс із таблиці банку'],kan:['Kantor у застосунку Millennium, приблизно','Твої числа із застосунку, які рухаються разом із ринком'],walu:['Walutomat','Обмін між людьми онлайн, плюс комісія сервісу'],kant:['InternetowyKantor.pl','Онлайн-обмінник'],nbpc:['NBP, купівля і продаж','Офіційний курс польського нацбанку'],nbpa:['NBP, середній','Одне офіційне число на день']};
const LV=['Ще не оцінено','Часто неправда','То правда, то чутки','Надійне'];
const LK=['rumor','fake','part','ok'],LN=['без оцінки','ненадійні','змішані','надійні джерела'];
const PER=[['Тиждень',7],['Місяць',31],['3 місяці',92],['Рік',366]];

// логотипи лежать поруч із програмою, у мережу за ними не ходимо
const LOGO={'Українська правда':'up','Укрінформ':'ukrinform','Радіо Свобода':'rs','LB.ua':'lb','Європейська правда':'ep','Економічна правда':'epravda','DW Україна':'dw','BBC Україна':'bbc','BBC News':'bbc','BBC Technology':'bbc','TVN24':'tvn','Rzeczpospolita':'rp','OKO.press':'oko','RMF24':'rmf','Polsat News':'polsat','Bankier.pl':'bankier','Notes from Poland':'nfp','The Moscow Times':'tmt','Politico Europe':'politico','Білий дім':'wh','ФРС США':'fed','StopFake':'stopfake','ITC.ua':'itc','dev.ua':'devua','Mezha':'mezha','Antyweb':'antyweb','The Verge, ШІ':'verge','inPoland':'inpoland','Наш вибір':'naszwybir','Ukrainian in Poland':'uip'};

let S=null,cfg=null,tab='Усі',lv=null,q='',opened=null,sel=null,per=31,pts=[],shown=40;

/* ---------- малюємо лише те, що змінилося: фото не вантажаться наново, анімації не збиваються ---------- */
const put=(el,html)=>{if(el._h!==html){el._h=html;el.innerHTML=html}};
const kOf=e=>e.querySelector?.('[data-k]')?.dataset.k;
function paint(html){
 window.svitLift?.();
 const box=$('list'),t=document.createElement('template');t.innerHTML=html;
 const old=new Map();for(const e of box.children){const k=kOf(e)??e._h;if(k&&!old.has(k))old.set(k,e)}
 const out=[...t.content.children].map(n=>{
  const h=n.outerHTML,k=kOf(n)??h,o=old.get(k);old.delete(k);
  if(o&&o._h===h)return o;
  n._h=h;
  // картка змінилася, але фото те саме: переносимо вже завантажене
  if(o&&o.matches('.story')&&n.matches('.story'))for(const s of ['.thumb','.wash','img.ava']){const a=o.querySelector(s),b=n.querySelector(s);if(a&&b&&a.getAttribute('src')===b.getAttribute('src'))b.replaceWith(a)}
  return n});
 const keep=new Set(out);for(const e of [...box.children])if(!keep.has(e))e.remove();
 let at=box.firstElementChild;for(const e of out)if(e===at)at=at.nextElementSibling;else box.insertBefore(e,at);
 window.svitDrop?.();
}

/* ---------- рух: короткий і лише у відповідь на дію ---------- */
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const move=(el,frames,ms=200)=>calm.matches||!el||el.hidden?null:el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.8,.2,1)'});
// фото летить зі старого місця на нове; обрізаємо, а не сплющуємо
const fly=(el,a)=>{const b=el.getBoundingClientRect();if(!a?.width||!b.width)return;const s=Math.max(a.width/b.width,a.height/b.height),x=(b.width-a.width/s)/2,y=(b.height-a.height/s)/2;
 (DIRECT?flow:move)(el,[{transform:`translate(${a.x+a.width/2-b.x-b.width/2}px,${a.y+a.height/2-b.y-b.height/2}px) scale(${s})`,clipPath:`inset(${y}px ${x}px round ${14/s}px)`},{transform:'none',clipPath:'inset(0px 0px round 14px)'}],DIRECT?340:300)};
const enter=el=>move(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],190);
// усе, що нижче за блок курсу, плавно переїжджає на нове місце
function glide(change){
 const l=['tabs',$('settings').hidden?'feed':'settings'].map($),a=l.map(e=>e.getBoundingClientRect().top);change();
 l.forEach((e,i)=>{const d=a[i]-e.getBoundingClientRect().top;if(d)move(e,[{transform:`translateY(${d}px)`},{transform:'none'}],230)});
}
// клік по новині: картка розгортається, а натиснутий заголовок лишається на місці
let folding=false;
// телефон: картка одним рухом змінює висоту, фото й заголовок переїжджають, решта стрічки їде разом із нею
const flow=(el,frames,ms=340)=>calm.matches||!el?null:el.animate(frames,{duration:ms,easing:'cubic-bezier(.32,.72,0,1)'});
// висота від from до справжньої; поки рухається, браузер сам стрічку не підкручує
function grow(n,from){
 const f=$('feed'),h=n.getBoundingClientRect().height,clean=()=>{if(n._g===x){n.style.overflow='';f.style.overflowAnchor=''}};
 if(Math.abs(from-h)<2)return;
 n.style.overflow='clip';f.style.overflowAnchor='none';
 const x=n._g=flow(n,[{height:Math.max(0,from)+'px'},{height:h+'px'}]);if(x)x.finished.then(clean,clean);else clean();
}
function morph(k){
 const at=k=>[...$('list').querySelectorAll('[data-k]')].find(x=>x.dataset.k===k)?.closest('.story'),box=e=>e.closest('li')??e,R=e=>e?.getBoundingClientRect(),f=$('feed');
 const draw=k=>{const e=at(k),c=(tab===DG?S.digests[dig]?.news??[]:tab===SV?kept:wideNews()).find(c=>key(c)===k);if(!e||!c)return;const im=e.querySelector('.thumb');e.outerHTML=card(c);const n=at(k);n._h=n.outerHTML;if(im)n.querySelector('.thumb')?.replaceWith(im)};
 const a=at(k);if(!a)return;
 const im0=a.querySelector('.thumb'),h0=a.querySelector('strong'),r0=R(a),ph=R(im0),hr0=R(h0),by0=R(a.querySelector('.by')),fs0=parseFloat(getComputedStyle(h0).fontSize);
 const line=(R(document.getElementById('stick'))?.bottom??0)+8,want=Math.max(r0.top,line);
 if(im0?.complete&&im0.naturalWidth<360)tiny.add(im0.getAttribute('src'));
 const was=opened;opened=was===k?null:k;full=null;og=false;reading(opened);
 const w0=was&&was!==k?at(was):null,wr=R(w0);
 f.style.overflowAnchor='none';if(w0)draw(was);draw(k);
 const n=at(k);f.scrollTop+=R(n).top-want;const r1=R(n);
 n.querySelector('[data-k]').focus({preventScroll:true});
 // новина, відкрита перед тим, згортається сама: нижче просто меншає, вище разом із сусідами під'їжджає
 if(w0&&wr.bottom>0&&wr.top<innerHeight){const w=at(was),y=R(w);if(wr.top>r0.top)grow(w,wr.height);else for(let e=box(w);e;e=e.previousElementSibling){if(R(e).bottom<-innerHeight)break;flow(e,[{transform:`translateY(${wr.top-y.top}px)`},{transform:'none'}])}}
 const d=want-r1.top;
 if(Math.abs(d)>1){grow(n,r0.height);for(let e=box(n);e;e=e.nextElementSibling){if(R(e).top>innerHeight*1.5)break;flow(e,[{transform:`translateY(${d}px)`},{transform:'none'}])}}
 else grow(n,r0.bottom-r1.top);
 f.style.overflowAnchor=n._g?.playState==='running'?'none':'';
 if(calm.matches)return;
 const im=n.querySelector('.thumb'),h=n.querySelector('strong'),b=R(h),by=n.querySelector('.by'),b1=R(by),vis=r0.top>=line-40;
 // верх картки був поза екраном: переїжджати нема звідки, м'яко з'являється
 if(!vis){flow(n.querySelector('.open-btn'),[{opacity:0},{opacity:1}],260)}
 else{
  if(im&&ph)fly(im,ph);
  // текст біля фото, що росте, і текст, що меншає, не їдуть, а проявляються на своєму місці
  if(!opened||n.matches('.pic'))flow(n.querySelector('.txt'),[{opacity:0},{opacity:0,offset:.12},{opacity:1}],300);
  else{if(h&&hr0)flow(h,[{transform:`translate(${hr0.x-b.x}px,${hr0.y-b.y}px) scale(${fs0/parseFloat(getComputedStyle(h).fontSize)})`,transformOrigin:'0 0'},{transform:'none',transformOrigin:'0 0'}]);
  if(by&&by0)flow(by,[{transform:`translate(${by0.x-b1.x}px,${by0.y-b1.y}px)`},{transform:'none'}])}
 }
 flow(n.querySelector('.info'),opened?[{opacity:0},{opacity:1}]:[{opacity:0},{opacity:0,offset:.35},{opacity:1}]);
 flow(n.querySelector('.more'),[{opacity:0},{opacity:1}],420);
}
async function toggle(k){
 if(DIRECT)return morph(k);
 og=false;full=null;
 const at=k=>[...$('list').querySelectorAll('[data-k]')].find(x=>x.dataset.k===k)?.closest('.story'),art=()=>at(k);
 // міняємо лише потрібні картки: якщо малювати всю стрічку, фото завантажуються наново і рух смикається
 const redraw=k=>{const e=at(k),c=(tab===DG?S.digests[dig]?.news??[]:tab===SV?kept:wideNews()).find(c=>key(c)===k);if(!e||!c)return;const im=e.querySelector('.thumb');e.outerHTML=card(c);const n=at(k);n._h=n.outerHTML;if(im)at(k).querySelector('.thumb')?.replaceWith(im)};
 if(folding)return;
 const old=opened===k?art()?.querySelector('.more'):null;
 if(old&&!calm.matches){folding=true;old.style.overflow='hidden';await move(old,[{height:old.offsetHeight+'px',opacity:1},{height:'0px',paddingTop:'0px',opacity:0}],150)?.finished.catch(()=>{});folding=false}
 const top=art()?.getBoundingClientRect().top,im0=art()?.querySelector('.thumb'),ph=im0?.getBoundingClientRect(),tx=art()?.querySelector('.txt')?.getBoundingClientRect();
 if(im0?.complete&&im0.naturalWidth<360)tiny.add(im0.getAttribute('src'));const wasPic=art()?.matches('.pic');
 const was=opened;opened=was===k?null:k;full=null;og=false;reading(opened);if(was&&was!==k)redraw(was);redraw(k);
 const now=art();if(!now)return;
 if(top!==undefined){$('feed').scrollTop+=now.getBoundingClientRect().top-top;
  // стрічка вже на самому верху й прокрутити нікуди: картка й усе під нею плавно під'їжджають
  const d=top-now.getBoundingClientRect().top;if(Math.abs(d)>1)for(let e=now.closest('li')??now;e;e=e.nextElementSibling){if(e.getBoundingClientRect().top>innerHeight)break;move(e,[{transform:`translateY(${d}px)`},{transform:'none'}],210)}}
 now.querySelector('[data-k]').focus({preventScroll:true});
 if(wasPic||now.matches('.pic')){const im=now.querySelector('.thumb');if(im)fly(im,ph);const x=now.querySelector('.txt'),n=x.getBoundingClientRect();move(x,[{transform:`translate(${tx.x-n.x}px,${tx.y-n.y}px)`},{transform:'none'}],260)}
 const m=now.querySelector('.more');
 if(m){const h=m.offsetHeight;m.style.overflow='hidden';const x=move(m,[{height:'0px',opacity:0},{height:h+'px',opacity:1}],210);if(x)x.onfinish=()=>m.style.overflow='';else m.style.overflow=''}
}

/* ---------- дані ---------- */
const level=n=>cfg.rel[n]??S.sources.find(s=>s.n===n)?.l??0;
const bars=n=>`<span class="bars l${level(n)}" role="img" aria-label="${LV[level(n)]}" title="${LV[level(n)]}"><i></i><i></i><i></i></span>`;
const cLevel=c=>Math.max(...c.items.map(i=>level(i.s)));
const key=c=>c.items[c.items.length-1].u;
// прапорці: Windows не має емодзі прапорів, тому малюємо самі
const FLAG={
 PLN:'<path fill="#fff" d="M0 0h18v9H0z"/><path fill="#dc143c" d="M0 9h18v9H0z"/>',
 USD:'<path fill="#fff" d="M0 0h18v18H0z"/><path stroke="#C8313E" stroke-width="2" d="M0 1h18M0 5h18M0 9h18M0 13h18M0 17h18"/><path fill="#33478F" d="M0 0h9v10H0z"/><g fill="#fff"><circle cx="3" cy="3.500" r=".8"/><circle cx="6.500" cy="3.500" r=".8"/><circle cx="4.800" cy="5.500" r=".8"/><circle cx="3" cy="7.500" r=".8"/><circle cx="6.500" cy="7.500" r=".8"/></g>',
 EUR:'<path fill="#1E4AA8" d="M0 0h18v18H0z"/><g fill="#FFD43B">'+[...Array(12)].map((_,i)=>`<circle cx="${(9+5.4*Math.sin(i*Math.PI/6)).toFixed(2)}" cy="${(9-5.4*Math.cos(i*Math.PI/6)).toFixed(2)}" r=".95"/>`).join('')+'</g>',
 GBP:'<path fill="#24407F" d="M0 0h18v18H0z"/><path stroke="#fff" stroke-width="3.600" d="M0 0l18 18M18 0L0 18"/><path stroke="#CF2B3A" stroke-width="1.400" d="M0 0l18 18M18 0L0 18"/><path stroke="#fff" stroke-width="6" d="M9 0v18M0 9h18"/><path stroke="#CF2B3A" stroke-width="3.400" d="M9 0v18M0 9h18"/>',
 CHF:'<path fill="#D8232F" d="M0 0h18v18H0z"/><path stroke="#fff" stroke-width="3" d="M9 4v10M4 9h10"/>',
 UAH:'<path fill="#2F7BE0" d="M0 0h18v9H0z"/><path fill="#FFD83A" d="M0 9h18v9H0z"/>'};
const flag=c=>FLAG[c]?`<svg class="flag" viewBox="0 0 18 18" aria-hidden="true">${FLAG[c]}</svg>`:'';
const quote=c=>S.rates[cfg.src]?.[c]??null;
// ≈ стоїть лише там, де курс приблизний: невписані валюти беремо з таблиці банку
const est=c=>cfg.src==='kan'&&cfg.kan[c]?'≈ ':'';
// гривня: скільки ₴ за 1 zł, [банк купує, банк продає]
const fq=c=>c==='UAH'?S.uah:quote(c),un=c=>c==='UAH'&&S.uah?' ₴':' zł';
const price=c=>{const r=quote(c);return r?r[cfg.side==='buy'?0:1]:S.nbp[c]??null};
const sellNow=c=>quote(c)?.[0]??S.nbp[c]??null;
function ago(t){const m=Math.max(0,Math.round((Date.now()-new Date(t))/6e4));return m<1?'щойно':m<60?m+' хв тому':m<1440?Math.round(m/60)+' год тому':m<2880?'вчора':new Date(t).toLocaleDateString('uk-UA',{day:'numeric',month:'long'})}
// у стрічці час коротший
const age=t=>ago(t).replace(' тому','');
// заголовок і опис: переклад, якщо він є; оригінал завжди видно в розгорнутій новині
// телефон: іншомовну статтю відкриваємо в перекладачі Google. Bloomberg і WSJ його не пускають
let og=false;const trans=i=>cfg.tr&&!!i.uk&&!i.tg&&!/\/\/([\w-]+\.)*(bloomberg|wsj|barrons|marketwatch|dowjones)\.com\//.test(i.u);
const openUrl=(u,o,site)=>{const i=[...wideNews(),...S.digests.flatMap(d=>d.news),...S.saved,...kept].flatMap(c=>c.items).concat((S.trends??[]).flatMap(t=>t.news)).find(i=>i.u===u);const m={t:'open',u,...(i&&trans(i)?{tr:o?1:2}:{}),...(site?{site:1}:{})};DIRECT?post(m):svitRead(m,u=>post({t:'open',u}))};
// сторінка новини, сайт якої не можна показати всередині. Лише те, що видання саме дає у стрічку; here(u) = цей сайт відкривається у «Світі»
function svitArticle(u,o,here){
 const cs=[...wideNews(),...S.digests.flatMap(d=>d.news),...S.saved,...kept],c=cs.find(c=>c.items.some(i=>i.u===u))??(S.trends??[]).flatMap(t=>t.news).filter(i=>i.u===u).map(i=>({items:[i]}))[0];if(!c)return null;
 const m=c.items.find(i=>i.u===u),tr=trans(m),img=m.img??photo(c),seen=new Set([m.s]),more=c.items.filter(i=>!i.tg&&here(i.u)&&!trans(i)&&!seen.has(i.s)&&seen.add(i.s)).slice(0,3);
 return {name:m.s||new URL(u).hostname.replace(/^www\./,''),tr,html:`${img?`<img src="${esc(wide(img))}" alt="" referrerpolicy="no-referrer">`:''}<h2>${esc(o?m.t:tt(m))}</h2>${m.time?`<small>${m.tg?TG+', ':''}${when(m.time)}${!o&&cfg.tr&&m.uk?', переклад':''}</small>`:''}${about(c,m,o)}`,
  more:more.length?`<h3>Повністю у «Світі»</h3>${more.map(i=>`<button type="button" class="srcline" data-u="${esc(i.u)}"><span>${esc(tt(i))}</span><small>${bars(i.s)}${esc(i.s)}, ${when(i.time)}</small></button>`).join('')}`:''}}
const tt=i=>cfg.tr&&i.uk||i.t,td=i=>cfg.tr&&i.ud||i.d;
// колір часу: до години зелений, до 6 годин помаранчевий, до доби жовтий, далі сірий
const fresh=t=>{const h=(Date.now()-new Date(t))/36e5;return h<1?'h1':h<6?'h6':h<24?'h24':'old'};
const clock=t=>new Date(t).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'});
// номер зміни: якщо назустріч уже летить стан зі старими налаштуваннями, він не затре нових
const send=()=>{cfg.rev=(cfg.rev??0)+1;post({t:'cfg',cfg})};
function save(){send();draw()}

/* ---------- потягнути новину: вліво = тема не цікава, вправо = дуже цікава ---------- */
const FAR=100; // скільки треба протягнути, щоб зарахувалося
let drag=null,busy=false,late=false,showHid=false,sayTimer,wheelTimer,wheelRest=false;
const swipes=()=>!$('feed').hidden&&!PAGES.includes(tab);
// новини стрічки разом зі світовими, які живуть лише на карті
const wideNews=()=>S.world?.length?[...S.news,...S.world]:S.news;
const byKey=k=>wideNews().find(c=>key(c)===k);
function mood(c,v){
 c.mood=v;post({t:'taste',u:key(c),v});
 S.tastes=S.tastes.filter(t=>t.u!==key(c));if(v)S.tastes.unshift({u:key(c),t:tt(c.items[0]),good:v>0});
}
function rate(c,v){
 const was=S.tastes.find(t=>t.u===key(c));
 mood(c,v);if(v<0&&opened===key(c))opened=null;drawNews();
 $('say').firstElementChild.textContent=v<0?'Менше новин на цю тему':'Більше новин на цю тему';
 $('say').hidden=false;move($('say'),[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],180);
 $('undo').onclick=()=>{$('say').hidden=true;mood(c,was?(was.good?1:-1):0);drawNews()};
 clearTimeout(sayTimer);sayTimer=setTimeout(()=>$('say').hidden=true,7000);
}
function slide(d,dx){
 if(!d.under){const u=d.under=document.createElement('div');u.className='under';u.innerHTML='<span>Дуже цікаво</span><span>Не цікаво</span>';Object.assign(u.style,{left:d.art.offsetLeft+'px',width:d.art.offsetWidth+'px',top:d.art.offsetTop+'px',height:d.art.offsetHeight+'px'});d.art.before(u);d.art.classList.add('moving')}
 d.dx=dx;d.art.style.transform=`translateX(${dx}px)`;
 d.under.className='under '+(dx>0?'yes':'no')+(Math.abs(dx)>=FAR?' set':'');
}
async function drop(d,cancel){
 const a=d.art,x=d.dx??0,v=!cancel&&Math.abs(x)>=FAR?Math.sign(x):0,c=byKey(a.querySelector('[data-k]').dataset.k);
 busy=true;
 const go=v<0?[{transform:`translateX(${x}px)`,opacity:1},{transform:'translateX(-105%)',opacity:0}]:[{transform:`translateX(${x}px)`},{transform:'none'}];
 a.style.transform=v<0?'translateX(-105%)':'';
 await move(a,go,190)?.finished.catch(()=>{});
 if(v<0){d.under.remove();a.style.visibility='hidden';const h=a.offsetHeight;a.style.overflow='hidden';await move(a,[{height:h+'px',marginBottom:'8px'},{height:'0px',marginBottom:'0px'}],160)?.finished.catch(()=>{})}
 d.under?.remove();a.classList.remove('moving');a.removeAttribute('style');busy=false;
 if(v&&c)rate(c,v);
 if(late){late=false;draw()}
}
$('list').onpointerdown=e=>{pulled=false;const b=e.target.closest('.open-btn,.info,.mark'); // тягнути можна й від кнопок на картці
 if(b&&e.button===0&&!busy&&swipes())drag={art:b.closest('.story'),x:e.clientX,y:e.clientY,id:e.pointerId}};
$('list').ondragstart=e=>e.preventDefault();
let pulled=false; // після перетягування не розгортати картку
$('list').onpointermove=e=>{
 if(!drag||drag.wheel||e.pointerId!==drag.id)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!pulled){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){drag=null;return}if(Math.abs(dx)<8)return;pulled=true;$('list').setPointerCapture(e.pointerId)}
 slide(drag,dx);
};
$('list').onpointerup=$('list').onpointercancel=e=>{const d=drag;if(!d||d.wheel)return;drag=null;if(d.under)drop(d,e.type==='pointercancel')};
// два пальці на тачпаді
$('list').addEventListener('wheel',e=>{
 if(!swipes()||Math.abs(e.deltaX)<=Math.abs(e.deltaY)&&!drag?.wheel)return;
 e.preventDefault();clearTimeout(wheelTimer);
 if(!drag&&!wheelRest&&!busy){const b=e.target.closest('.open-btn');if(b)drag={art:b.closest('.story'),wheel:true,dx:0}}
 if(drag?.wheel)slide(drag,Math.max(-260,Math.min(260,drag.dx-e.deltaX)));
 wheelTimer=setTimeout(()=>{const d=drag;wheelRest=false;if(d?.wheel){drag=null;drop(d)}},140);
 if(drag?.wheel&&Math.abs(drag.dx)>=220){const d=drag;drag=null;wheelRest=true;drop(d)}
},{passive:false});

/* ---------- верх: курс, погода ---------- */
// кожна рухома частина значка лежить у власному <i>: такі шари рухає відеокарта. Анімація самого svg навантажує процесор у 50 разів більше
const three=(x,w,c)=>[7,11,15].map((v,i)=>['fall d'+i,`<path d="M${v} ${x}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`]);
const CLOUD=['cloud','<path d="M6 17a5 5 0 0 1-.6-9.96A6 6 0 0 1 16.7 8.1 4.5 4.5 0 0 1 17 17z" fill="#c4d6f6"/>'],MOON='<path d="M17 14.500A8 8 0 1 1 10.500 3a6.300 6.300 0 0 0 6.500 11.500z" fill="#dfe6ff"/>';
const I={c:[CLOUD],m:[['',MOON]],
 s:[['rays','<path d="M11 1v2.500M11 18.500V21M1 11h2.500M18.500 11H21M3.900 3.900l1.800 1.800M16.300 16.300l1.800 1.800M3.900 18.100l1.800-1.800M16.300 5.700l1.800-1.800" stroke="#ffd60a" stroke-width="1.800" stroke-linecap="round"/><circle cx="11" cy="11" r="5" fill="#ffd60a"/>']],
 p:[['sun','<circle cx="15" cy="7" r="5" fill="#ffd60a"/>'],CLOUD],
 q:[['',`<g transform="translate(8 -1) scale(.7)">${MOON}</g>`],CLOUD],
 r:[CLOUD,...three('19.5v2.500',2,'#64b5ff')],
 n:[CLOUD,...three('21h.01',3,'#fff')],
 t:[CLOUD,['bolt','<path d="M12 16l-3 4h3l-2 4" stroke="#ffd60a" stroke-width="1.8" fill="none"/>']],
 f:[['mist','<path d="M4 6h14M2 11h16M5 16h14M8 21h9" stroke="#b9c6da" stroke-width="2.200" stroke-linecap="round"/>']]};
const WMO=c=>c===0?['s','Ясно']:c<=2?['p','Мінлива хмарність']:c===3?['c','Хмарно']:c<=48?['f','Туман']:c<=67?['r','Дощ']:c<=77?['n','Сніг']:c<=82?['r','Злива']:c<=86?['n','Снігопад']:['t','Гроза'];

// погода й курс на всю ширину лише на головній; деінде лишається рядок мініатюр
const home=()=>$('settings').hidden&&!PAGES.includes(tab);
let wasHome=true;
// погода: рядок днів, а після натискання на день години під ним
let wday=null;
// справжнє небо за рядком погоди: дощ, сніг, хмари, сонце, туман або гроза
const some=(n,f)=>[...Array(n)].map((_,i)=>`<i style="${f(i)}"></i>`).join('');
function scene(c,day){
 const k=WMO(c)[0],hard=[65,67,75,82,86,99].includes(c),n=hard?44:24;
 const clouds=some(3,i=>`top:${[-30,10,-10][i]}%;width:${[200,280,240][i]}px;animation-duration:${[46,64,54][i]}s;animation-delay:-${[8,40,25][i]}s`);
 return `<div class="scene ${k}${day?'':' night'}" aria-hidden="true">`+({
  s:day?'<b></b>':some(16,i=>`left:${i*61%97}%;top:${i*37%83+6}%;animation-delay:-${i*7%40/10}s`),
  p:(day?'<b></b>':'')+clouds,c:clouds,f:some(3,i=>`top:${[5,38,68][i]}%;animation-duration:${[17,23,20][i]}s;animation-delay:-${i*6}s`),
  r:some(n,i=>`left:${(i*37.7%100).toFixed(1)}%;animation-duration:${70+i*13%35}0ms;animation-delay:-${i*29%100}0ms`),
  n:some(n,i=>`left:${(i*37.7%100).toFixed(1)}%;scale:${.6+i*7%10/12};animation-duration:${5+i*3%5}s;animation-delay:-${i*17%80/10}s`),
  t:some(n,i=>`left:${(i*37.7%100).toFixed(1)}%;animation-duration:${60+i*13%30}0ms;animation-delay:-${i*29%100}0ms`)+'<u></u>'}[k])+'</div>';
}
const sky=(c,s,night)=>{let [k,n]=WMO(c);if(night)k={s:'m',p:'q'}[k]??k;return `<span class="sky" style="width:${s}px;height:${s*1.1}px" role="img" aria-label="${n}">${I[k].map(([m,d])=>`<i class="${m}"><svg viewBox="0 0 22 25">${d}</svg></i>`).join('')}</span>`};
function drawWeek(w){
 if(wday&&!w.days.some(d=>d[0]===wday))wday=null;
 const on=wday&&wday!==w.days[0][0]?w.days.find(d=>d[0]===wday):null;
 const days=scene(on?on[1]:w.code,on?true:w.day)+'<div class="days">'+w.days.map((d,i)=>`<button data-d="${d[0]}" aria-expanded="${wday===d[0]}" title="${WMO(d[1])[1]}. Натисни, щоб побачити погоду по годинах"><span>${i?new Date(d[0]+'T12:00').toLocaleDateString('uk-UA',{weekday:'short'}):'Сьогодні'}</span>${sky(d[1],17)}<b>${deg(d[2])}</b><span>${deg(d[3])}</span></button>`).join('')+'</div>';
 if(!wday)return days;
 const now=wday===w.days[0][0],d=w.days.find(d=>d[0]===wday);
 // сьогодні показуємо не минуле, а найближчу добу
 const h=now?w.hours.filter(x=>x[0].slice(0,13)>=w.at.slice(0,13)).slice(0,24):w.hours.filter(x=>x[0].startsWith(wday));
 if(!h.length)return days;
 const rain=Math.max(...h.map(x=>x[3])),wind=Math.round(Math.max(...h.map(x=>x[4])));
 return days+`<p>${now?'Найближчі 24 години':new Date(wday+'T12:00').toLocaleDateString('uk-UA',{weekday:'long',day:'numeric',month:'long'})+', '+WMO(d[1])[1].toLowerCase()}. Опади до ${rain}%, вітер до ${wind} км/год.</p><div class="hrs">`
  +h.map(x=>`<div title="${x[0].slice(11)}, ${WMO(x[2])[1].toLowerCase()}, опади ${x[3]}%, вітер ${Math.round(x[4])} км/год"><span>${+x[0].slice(11,13)}</span>${sky(x[2],18,x[5]===0)}<b>${deg(x[1])}</b><small>${x[3]>=10?x[3]+'%':''}</small></div>`).join('')+'</div>';
}
function drawInfo(){
 drawPin();const hm=wasHome=home();
 const w=S.weather;
 put($('quick'),`<button data-c="" aria-pressed="${hm&&!sel}">${esc(cfg.city?.name??'Погода')} <b>${w?deg(w.now):''}</b></button>`
  +cfg.cur.map(c=>{const p=price(c),r=fq(c),ua=c==='UAH';return `<button data-c="${c}" aria-pressed="${hm&&sel===c}" title="${ua&&r?'1 злотий у гривнях':CUR[c]}${r?': зелене купую, червоне продаю':''}" aria-label="${ua&&r?'1 злотий у гривнях':CUR[c]}${r?`: купую по ${num(r[1])}, продаю по ${num(r[0])}`:p?`: ${num(p)} zł`:''}">${flag(c)}${ua?r?'1 zł ':'100 ₴ ':''}${r?`${est(c)}<b class="inn">${num(r[1])}</b> <b class="outt">${num(r[0])}</b>${ua?' ₴':''}`:`<b>${p?num(p)+' zł':'…'}</b>`}${spark(c)}</button>`}).join('')
  +`<button data-c="MY" aria-pressed="${hm&&sel==='MY'}">Мої <b class="${tone(myGain())}">${cfg.my.length?signed(myGain()):'додати'}</b></button>`);roll();air();
 $('week').hidden=!!sel;$('fx').hidden=!sel||sel==='MY';$('my').hidden=sel!=='MY';$('al').hidden=!sel;if(!hm){for(const i of ['week','fx','my','al'])$(i).hidden=true;return}if(sel)drawAl();
 if(!sel)put($('week'),w?drawWeek(w):cfg.city?S.errors.includes('Погода')?'<span class="empty">Погода не завантажилась. Скоро спробую ще раз.</span>':'<span class="empty"><i class="spin"></i>Завантажую погоду…</span>':'<button class="link" id="pickcity">Вибрати місто для погоди</button>');
 else if(sel==='MY')drawMy();else drawFx();
}
// тоненька лінія за тиждень біля кожної валюти
function spark(c){
 const ua=c==='UAH'&&S.uah,j=cfg.side==='buy'?1:2,src=ua?S.histUah:cfg.src==='mill'&&S.histMill[c]?.length>1?S.histMill[c]:S.histC?.[c]?.length>1?S.histC[c]:S.histNbp[c]??[],from=new Date(Date.now()-8*864e5).toLocaleDateString('sv');
 const v=src.filter(p=>p[0]>=from).map(p=>p[j]??p[1]);if(v.length<3)return '';
 const lo=Math.min(...v),d=Math.max(...v)-lo||1;return `<svg class="spark" viewBox="0 0 40 16" aria-hidden="true"><polyline points="${v.map((y,i)=>`${(2+i/(v.length-1)*36).toFixed(1)},${(14-(y-lo)/d*12).toFixed(1)}`).join(' ')}"/></svg>`;
}
// змінився курс: прокручуються лише ті цифри, що стали іншими
const last={};
function roll(){for(const b of $('quick').querySelectorAll('b')){const k=b.closest('[data-c]').dataset.c+b.className,v=b.textContent,o=last[k];last[k]=v;if(!o||o===v||o.length!==v.length||calm.matches)continue;
 b.innerHTML=[...v].map((x,i)=>x===o[i]?x:`<span class="dg">${x}</span>`).join('');for(const s of b.querySelectorAll('.dg'))move(s,[{transform:'translateY(80%)',opacity:0},{transform:'none',opacity:1}],520)}}
// світіння збоку й за погодою живе разом із днем: ранок, день, вечір, ніч, негода, гаряча новина
const mix=(a,b,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
function glow(h,code,hot){
 let [a,b]=h<5||h>=22?['#2c4796','#5b3560']:h<9?['#3b86b0','#cf8440']:h<16?['#2d8cc4','#a4552f']:['#2b62a0','#c4602c'];
 if(code>48){a=mix(a,'#46687f',.45);b=mix(b,'#5a5560',.4)}
 if(hot)b=mix(b,'#d8321c',.6);
 return [a,b];
}
function air(){const [a,b]=glow(new Date().getHours(),S.weather?.code??0,S.news.some(c=>c.hot&&c.mood>=0)),r=document.documentElement.style;if(r.getPropertyValue('--g1')!==a)r.setProperty('--g1',a);if(r.getPropertyValue('--g2')!==b)r.setProperty('--g2',b)}
/* ---------- сповіщення про курс ---------- */
const alC=()=>sel==='UAH'&&S.uah?'PLN':sel; // PLN = 1 злотий у гривнях
const alNow=()=>sel==='MY'?(cfg.my.length?myGain():null):alC()==='PLN'?S.uah[cfg.side==='buy'?0:1]:price(sel);
const fine=v=>v.toLocaleString('uk-UA',{maximumFractionDigits:4}).replace('-','−');
function drawAl(){
 $('alv').placeholder=sel==='MY'?'200':alC()==='PLN'?'11,50':'4,35';$('alu').textContent=un(sel).trim();
 $('allab').textContent=sel==='MY'?'Сповістити, коли прибуток':alC()==='PLN'?'Сповістити, коли 1 zł'+(cfg.side==='buy'?' (продаю)':' (купую)'):sel==='UAH'?'Сповістити, коли 100 ₴':'Сповістити, коли '+CUR[sel].toLowerCase()+(quote(sel)?cfg.side==='buy'?' (продаю)':' (купую)':'');
 $('allist').innerHTML=cfg.al.filter(a=>a.c===sel||sel==='UAH'&&a.c==='PLN').map(a=>`<div class="chan"><span>${a.c==='UAH'?'100 ₴: '+(a.up?'вище':'нижче'):a.c==='PLN'||a.c!=='MY'&&quote(a.c)?((a.s??cfg.side)==='buy'?'Продаю':'Купую')+': '+(a.up?'вище':'нижче'):a.up?'Вище':'Нижче'} ніж ${fine(a.v)} ${a.c==='PLN'?'₴':'zł'}${S.fired[a.id]?`<small class="gain">Спрацювало ${when(S.fired[a.id])}</small>`:''}</span><button data-id="${esc(a.id)}" aria-label="Прибрати сповіщення">Прибрати</button></div>`).join('');
}
$('alform').onsubmit=e=>{e.preventDefault();
 const raw=$('alv').value.replace(/\s/g,'').replace(',','.').replace('−','-'),v=+raw,up=$('aldir').value==='1',now=alNow(),bad=m=>{$('alnote').textContent=m;$('alv').focus()};
 if(!raw||!Number.isFinite(v)||sel!=='MY'&&v<=0)return bad(sel==='MY'?'Впиши суму в злотих, наприклад 200.':'Впиши курс, наприклад 4,35.');
 if(sel==='MY'&&!cfg.my.length)return bad('Спершу додай куплену валюту вище.');
 if(now!==null&&(up?now>=v:now<=v))return bad(`Вже ${up?'вище':'нижче'}: зараз ${sel==='MY'?signed(now):num(now,4)+un(sel)}.`);
 cfg.al.push({id:Date.now().toString(36),c:alC(),up,v,s:cfg.side});$('alv').value='';$('alnote').textContent='Готово. Курс перевіряю кожні 15 хвилин.';glide(save)};
$('allist').onclick=e=>{const b=e.target.closest('[data-id]');if(b){cfg.al=cfg.al.filter(a=>a.id!==b.dataset.id);$('alnote').textContent='';glide(save)}};
const reveal=()=>move($('pl'),[{clipPath:'inset(-5% 100% -5% 0)'},{clipPath:'inset(-5% 0 -5% 0)'}],380);
function drawFx(){
 const ua=sel==='UAH'&&!!S.uah,r=fq(sel),dg=ua?2:4,mill=cfg.src==='mill'&&(S.histMill[sel]?.length??0)>1;
 const side=cfg.side==='buy'?1:2;
 const two=r&&!mill&&(S.histC?.[sel]?.length??0)>1;
 let all=ua?[...S.histUah.filter(p=>p[0]<S.uahAt),[S.uahAt,...S.uah]].map(p=>[p[0],p[side]]):mill||two?(mill?S.histMill:S.histC)[sel].map(p=>[p[0],p[side]]):(S.histNbp[sel]??[]);
 $('pl').setAttribute('stroke',!r?'#409cff':side===1?'#e8c0bb':'#b9dcc3');
 $('selll').textContent=ua?'Продаю 1 zł за':'Продаю';$('buyl').textContent=ua?'Купую 1 zł за':r?'Купую':'Середній курс NBP';$('buy').className=r?'inn':'';$('buybox').disabled=!r;$('buybox').setAttribute('aria-pressed',!!r&&cfg.side!=='buy');$('sellbox').setAttribute('aria-pressed',cfg.side==='buy');$('buy').textContent=r?est(sel)+num(r[1],dg)+(ua?' ₴':''):S.nbp[sel]?num(S.nbp[sel],4):'…';
 $('sellbox').hidden=!r;if(r)$('sell').textContent=est(sel)+num(r[0],dg)+(ua?' ₴':'');
 if(mill&&r){const t=new Date().toLocaleDateString('sv');all=[...all.filter(p=>p[0]<t),[t,r[side-1]]]}
 const from=new Date();from.setDate(from.getDate()-per);
 pts=all.filter(p=>new Date(p[0])>=from);
 $('seg').innerHTML=PER.map(p=>`<button data-p="${p[1]}" aria-pressed="${p[1]===per}">${p[0]}</button>`).join('');
 noHover();
 if(pts.length<2){$('pl').setAttribute('points','');$('chg').textContent='';pts.note='Завантажую історію курсу…';$('fxnote').textContent=pts.note;return}
 const v=pts.map(p=>p[1]),lo=Math.min(...v),hi=Math.max(...v),t0=+new Date(pts[0][0]),t1=+new Date(pts.at(-1)[0]);
 pts.xy=pts.map(p=>[(new Date(p[0])-t0)/(t1-t0)*500,90-(p[1]-lo)/((hi-lo)||1)*84]);
 $('pl').setAttribute('points',pts.xy.map(p=>p.join()).join(' '));
 const d=(v.at(-1)/v[0]-1)*100;$('chg').textContent=`За період ${d<0?'−':'+'}${num(Math.abs(d),1)}%`;
 pts.note=`Графік: ${ua?'ПриватБанк, '+(side===1?'продаю':'купую'):mill||two?(mill?'Bank Millennium, ':'NBP, ')+(side===1?'продаю':'купую'):'NBP, середній'}. Від ${num(lo,dg)} до ${num(hi,dg)}${est(sel)?'. Курс вгорі приблизний, вписано '+when(cfg.kan[sel].t):''}`;
 $('fxnote').textContent=pts.note;
}
// підказка просто біля точки, над якою стоїть курсор
const noHover=()=>{$('cross').setAttribute('visibility','hidden');$('bub').hidden=$('dot').hidden=true};
$('plot').onpointermove=e=>{
 if(pts.length<2)return;
 const r=$('plot').getBoundingClientRect(),x=(e.clientX-r.left)/r.width*500;let i=0;pts.xy.forEach((p,j)=>{if(Math.abs(p[0]-x)<Math.abs(pts.xy[i][0]-x))i=j});
 const c=$('cross'),b=$('bub'),d=$('dot'),px=pts.xy[i][0]/500*r.width,py=pts.xy[i][1]/96*r.height;
 c.setAttribute('x1',pts.xy[i][0]);c.setAttribute('x2',pts.xy[i][0]);c.setAttribute('visibility','visible');
 b.innerHTML=`<b>${num(pts[i][1],un(sel)===' ₴'?2:4)+un(sel)}</b><span>${new Date(pts[i][0]+'T12:00').toLocaleDateString('uk-UA',{day:'numeric',month:'long',year:'numeric'})}</span>`;
 b.hidden=d.hidden=false;d.style.left=px+'px';d.style.top=py+'px';d.style.background=$('pl').getAttribute('stroke');
 // біля країв підказка лишається всередині, а біля верху стає під точкою
 const w=b.offsetWidth,h=b.offsetHeight;b.style.left=Math.max(0,Math.min(r.width-w,px-w/2))+'px';b.style.top=(py-h-12<-14?py+12:py-h-12)+'px';
};
$('plot').onpointerleave=noHover;
const look=s=>{if(cfg.side===s)return false;cfg.side=s;send();return true};
document.querySelector('.fx-top').onclick=e=>{const b=e.target.closest('[data-side]');if(b&&look(b.dataset.side)){drawInfo();reveal()}};
$('quick').onclick=e=>{const b=e.target.closest('[data-c]');if(b){const c=b.dataset.c;
 // з іншої сторінки мініатюра веде на головну й одразу відкриває потрібне
 if(!home()){const n=e.target.closest('.inn,.outt');if(n)look(n.classList.contains('inn')?'sell':'buy');sel=c||null;$('q').value=q='';go('Усі');drawInfo();$('quick').querySelector(`[data-c="${c}"]`).focus();return}
 const n=e.target.closest('.inn,.outt'),sw=!!n&&look(n.classList.contains('inn')?'sell':'buy');
 // цифра іншого кольору в уже відкритій валюті лише перемикає графік
 if(sw&&c===sel){drawInfo();reveal();$('quick').querySelector(`[data-c="${c}"]`).focus();return}
 glide(()=>{sel=c&&c!==sel?c:null;$('alnote').textContent='';drawInfo()});enter($(!sel?'week':sel==='MY'?'my':'fx'));if(sel&&sel!=='MY')reveal();$('quick').querySelector(`[data-c="${c}"]`).focus()}};
$('week').onclick=e=>{const b=e.target.closest('[data-d]');if(b){const d=b.dataset.d;glide(()=>{wday=wday===d?null:d;drawInfo()});move($('week').querySelector('.hrs'),[{opacity:0},{opacity:1}],200);$('week').querySelector(`[data-d="${d}"]`)?.focus();return}if(e.target.id==='pickcity'){view('settings');$('city').focus()}};
$('seg').onclick=e=>{const b=e.target.closest('[data-p]');if(b){per=+b.dataset.p;drawFx();reveal();$('seg').querySelector('[aria-pressed=true]').focus()}};

/* ---------- мої валюти: p = ціна в zł за 1 одиницю, для гривні за 100 ---------- */
const unit=c=>c==='UAH'?100:1;
const paid=m=>m.a/unit(m.c)*m.p,worth=m=>{const s=sellNow(m.c);return s?m.a/unit(m.c)*s:paid(m)};
const signed=v=>{const r=Math.round(v*100)/100;return (r<0?'−':r>0?'+':'')+num(Math.abs(r))+' zł'};
const tone=v=>Math.round(v*100)<0?'loss':Math.round(v*100)>0?'gain':'';
const myGain=()=>cfg.my.reduce((s,m)=>s+worth(m)-paid(m),0);
let side='buy',ed=null; // ed = номер запису, який змінюємо
const plain=v=>String(v).replace('.',',');
const stopEd=()=>{ed=null;$('bc').disabled=$('ba').disabled=false;$('ba').value=$('bp').value=''};
const startEd=i=>{const sold=side==='sold',m=(sold?cfg.sold:cfg.my)[i];ed=i;$('bc').value=m.c;$('ba').value=plain(m.a);$('bp').value=plain(m.p);$('bc').disabled=$('ba').disabled=sold;drawMy();
 $('mynote').textContent=sold?'Тут можна змінити ціну продажу. Щоб змінити кількість, скасуй продаж хрестиком і впиши заново.':'Зміни, що треба, і натисни «Зберегти».';const f=$(sold?'bp':'ba');f.focus();f.select()};
const got=m=>m.a/unit(m.c)*m.p,cost=m=>m.a/unit(m.c)*m.b;
const amount=a=>a.toLocaleString('uk-UA',{maximumFractionDigits:2});
const have=c=>cfg.my.reduce((s,m)=>s+(m.c===c?m.a:0),0);
function drawMy(){
 const sold=side==='sold',list=sold?cfg.sold:cfg.my,sum=f=>list.reduce((s,m)=>s+f(m),0),was=sum(sold?cost:paid),now=sum(sold?got:worth);
 document.querySelectorAll('#myside button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===side));
 $('mywas').textContent=list.length?`${sold?'Купив за':'Було'} ${num(was)} zł`:'';
 $('mylab').textContent=sold?'Продав за':'Зараз';
 // різниця курсів банку: лише довідка
 const gap=sold?0:cfg.my.reduce((s,m)=>{const q=quote(m.c);return s+(q?m.a/unit(m.c)*(q[1]-q[0]):0)},0);
 $('myspread').hidden=gap<.005;$('myspread').textContent=`Довідка: різниця між купівлею і продажем у банку на цю суму зараз ${num(gap)} zł.`;
 priceLabel();
 $('mysum').textContent=num(now)+' zł';
 $('mygain').textContent=list.length?signed(now-was):'';$('mygain').className=tone(now-was);
 if(ed!==null&&!list[ed])stopEd();$('bsave').textContent=ed===null?'Додати':'Зберегти';$('bcancel').hidden=ed===null;
 $('mylist').innerHTML=list.map((m,i)=>{const w=sold?cost(m):paid(m),g=(sold?got(m):worth(m))-w,s=sellNow(m.c),a=amount(m.a);return `<div class="pos${ed===i?' on':''}"><span class="cur">${flag(m.c)}<span><b>${a} ${esc(m.c)}</b><small>${sold?`Куплено по ${num(m.b,4)}, продано по ${num(m.p,4)}${m.d?', '+new Date(m.d+'T12:00').toLocaleDateString('uk-UA',{day:'numeric',month:'short'}):''}`:`Куплено по ${num(m.p,4)}, зараз ${s?est(m.c)+num(s,4):'курсу немає'}`}</small></span></span><span><b class="${tone(g)}">${signed(g)}</b><small>${g<0?'−':'+'}${num(Math.abs(g/w*100),1)}%</small></span><button data-ed="${i}" aria-label="Змінити ${a} ${esc(m.c)}" title="Змінити"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500l3.500 3.500"/></svg></button><button data-del="${i}" aria-label="${sold?'Скасувати продаж':'Прибрати'} ${a} ${esc(m.c)}" title="${sold?'Скасувати продаж, валюта повернеться до куплених':'Прибрати'}"><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M1 1l10 10M11 1L1 11"/></svg></button></div>`}).join('')||`<p class="empty">${sold?'Продажів ще немає. Впиши, скільки продав і за якою ціною.':'Додай першу покупку: валюту, суму й ціну.'}</p>`;
 $('mynote').textContent=sold?'Продане віднімається від куплених: спершу від тих, що додані раніше.':cfg.src==='nbpa'?'Рахуємо за середнім курсом NBP. При продажу банк або обмінник дасть трохи менше.':cfg.src==='kan'?'Рахуємо за приблизним курсом Kantor із застосунку Millennium. Невписані валюти рахуємо за таблицею банку, гривню за середнім курсом NBP.':`Рахуємо за курсом, за яким валюту купує ${SRC[cfg.src][0].replace(', купівля і продаж','')}. Гривню рахуємо за середнім курсом NBP.`;
 $('mynote').className='fx-note';
}
$('myside').onclick=e=>{const b=e.target.closest('[data-m]');if(b){stopEd();side=b.dataset.m;drawMy()}};
$('pin').onclick=()=>{cfg.pin=!cfg.pin;save()};
const drawPin=()=>{$('pin').setAttribute('aria-pressed',!!cfg.pin);$('pin').title=cfg.pin?'Вікно пришпилене. Натисни, щоб знову згорталося':'Не згортати вікно, коли клацаєш деінде'};
const parse=v=>{v=v.replace(/\s/g,'').replace(',','.');return /^\d+(\.\d+)?$/.test(v)?+v:0};
// без ціни відлік іде від того ж курсу, за яким рахуємо вартість, тому починається з нуля
const priceHint=()=>{const n=S?.rates?sellNow($('bc').value):null;$('bp').placeholder=n?'зараз '+num(n,4):''};
const priceLabel=()=>{priceHint();$('bpl').textContent=(side==='sold'?'Продав по, ':'Ціна, ')+($('bc').value==='UAH'?'zł за 100 ₴':'zł за 1')};
$('bc').innerHTML=Object.keys(CUR).map(c=>`<option>${c}</option>`).join('');$('bc').onchange=priceLabel;priceLabel();
$('buyform').onsubmit=e=>{e.preventDefault();const own=$('bp').value.trim(),c=$('bc').value,a=parse($('ba').value),p=own?parse(own):sellNow(c)??0;
 if(!a||!p){$('mynote').textContent=!a?`Впиши, скільки валюти ${side==='sold'?'продав':'купив'}, наприклад 500.`:own?'Впиши ціну в злотих, наприклад 3,75, або лиши порожньою.':'Поточного курсу ще немає. Впиши ціну в злотих.';$('mynote').className='fx-note loss';$(!a?'ba':'bp').focus();return}
 if(ed!==null){const m=(side==='sold'?cfg.sold:cfg.my)[ed];if(m){m.p=p;if(side!=='sold'){m.c=c;m.a=a}}stopEd();save();$('mynote').textContent='Зміни збережено.';return}
 if(side==='sold'){
  const h=have(c);if(a>h+1e-6){$('mynote').textContent=h?`У куплених є лише ${amount(h)} ${c}. Спершу додай решту в «Купив».`:`У куплених немає ${c}. Спершу додай покупку в «Купив».`;$('mynote').className='fx-note loss';$('ba').focus();return}
  // віднімаємо від найдавніших покупок; кожна дає свій рядок, бо куплена за своєю ціною
  let left=a;const d=new Date().toLocaleDateString('sv');
  for(const m of cfg.my)if(m.c===c&&left>1e-6){const n=Math.min(left,m.a);cfg.sold.push({c,a:Math.round(n*1e6)/1e6,p,b:m.p,d});m.a=Math.round((m.a-n)*1e6)/1e6;left-=n}
  cfg.my=cfg.my.filter(m=>m.a>0);$('ba').value=$('bp').value='';save();
  $('mynote').textContent=`Записано продаж по ${num(p,4)} zł${own?'':', це поточний курс'}.`;$('mylist').scrollTop=1e5;$('ba').focus();return}
 cfg.my.push({c,a,p});$('ba').value=$('bp').value='';save();if(!own){$('mynote').textContent=`Ціну не вказано, тож рахую від сьогоднішнього курсу ${num(p,4)} zł. Починаємо з нуля.`;$('mynote').className='fx-note'}$('mylist').scrollTop=1e5;$('ba').focus()};
$('bcancel').onclick=()=>{stopEd();drawMy();$('ba').focus()};
$('mylist').onclick=e=>{const x=e.target.closest('[data-ed]');if(x)return startEd(+x.dataset.ed);const b=e.target.closest('[data-del]');if(b){if(ed!==null)stopEd();if(side==='sold'){const [m]=cfg.sold.splice(+b.dataset.del,1),x=cfg.my.find(y=>y.c===m.c&&y.p===m.b);if(x)x.a=Math.round((x.a+m.a)*1e6)/1e6;else cfg.my.unshift({c:m.c,a:m.a,p:m.b})}else cfg.my.splice(+b.dataset.del,1);save();$('ba').focus()}};

/* ---------- новини ---------- */
const FC='Перевірки',DG='Дайджест',SV='Збережені',PR='Преса',MP='Карта',PAGES=[DG,FC,SV,PR,MP];
// закладку впізнаємо за будь-якою спільною новиною: картка могла доповнитися новими джерелами
const savedOf=c=>S.saved.find(s=>s.items.some(i=>c.items.some(j=>j.u===i.u)));
let only=null; // видання, відкрите з «Преси»: показуємо лише його новини
// новина поза темами: видно, лише якщо видання позначене цікавим, відкрите в «Пресі» або знайдене пошуком
const noped=c=>S.tastes.some(t=>!t.good&&c.items.some(i=>i.u===t.u));
const extra=c=>c.items.every(i=>i.x&&!(cfg.press[i.s]>0));
let kept=[]; // що показує список збережених: прибране лишається на місці, доки не вийдеш, щоб можна було повернути
const MARK='<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3.5h12V21l-6-4.6L6 21z"/></svg>';
// уся картка відкриває статтю у «Світі»; коротко розгортає новину лише стрілка внизу
const DIRECT=!!window.svitDirect,ICO=p=>`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"/></svg>`,OUT=ICO('M8 16L17 7M9 7h8v8');
const infoBtn=(k,o)=>!o?'':`<button class="info" data-info="${esc(k)}" aria-expanded="true" aria-label="Згорнути новину" title="Згорнути">${ICO('M5 15l7-7 7 7')}</button>`;
const markBtn=c=>{const on=!!savedOf(c);return `<button class="mark" data-mark="${esc(key(c))}" aria-pressed="${on}" aria-label="Зберегти новину" title="${on?'Прибрати зі збережених':'Зберегти на потім'}">${MARK}</button>`};
const when=t=>new Date(t).toDateString()===new Date().toDateString()?clock(t):new Date(t).toLocaleString('uk-UA',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
let dig=0,sayOn=false; // sayOn: у дайджесті відкрито вкладку «Заяви»
const papers=n=>n%10===1&&n%100!==11?'видання':n%10>1&&n%10<5&&(n%100<12||n%100>14)?'різні видання':'різних видань';
// запитання для Claude або Gemini: людина вставляє його у свій чат сама
const RULES='Знайди в інтернеті незалежні джерела й порівняй їх. Почни з одного слова: ПРАВДА, ЧАСТКОВО, ФЕЙК або НЕВІДОМО. Далі 3–5 простих речень українською: що підтверджено, що ні, хто першим це повідомив. Дай посилання. Якщо доказів бракує, так і скажи, не вгадуй.';
const askNews=c=>'Перевір, чи правдива ця новина.\n\n«'+c.items[0].t+'»\n'+(c.items[0].d?c.items[0].d+'\n':'')+'\nДе я це побачив:\n'+c.items.slice(0,6).map(i=>'- '+i.s+(i.tg?' (Telegram)':'')+', '+new Date(i.time).toLocaleString('uk-UA',{dateStyle:'short',timeStyle:'short'})+': '+i.u).join('\n')+'\n\n'+RULES;
const askText=s=>'Перевір, чи це правда: «'+s+'»\n\nСьогодні '+new Date().toLocaleDateString('uk-UA')+'. '+RULES;
const askRow=(k,label)=>`<div class="check"><span>${label}</span><button data-ask="gemini" data-for="${esc(k)}">Gemini</button>${localStorage.asked?'':`<small>Запитання скопіюється саме. ${window.svitDirect?'У чаті затримай палець у полі, вибери «Вставити» й надішли.':'У чаті натисни Ctrl+V і надішли.'}</small>`}</div>`;
// щоб «Київ» знаходив «Києва», а «війна» знаходила «війни»
const norm=s=>s.toLowerCase().replace(/київ/g,'києв').replace(/харків/g,'харков').replace(/львів/g,'львов');
// пошук розуміє відмінки: «Куба» знаходить і «Куби», і «кубинський», але не «кубок»
const ENDS='(?:а|я|и|і|ї|у|ю|о|е|є|ою|ею|єю|ом|ем|ам|ям|ами|ями|ах|ях)(?!\\p{L})',KIN=Object.entries({'куба':'куб(?:а|и|і|у|ою|ин(?:ськ|ц|ец|к)\\p{L}*)(?!\\p{L})','данія':'дан(?:ія|ії|ію|ією|ськ\\p{L}*)(?!\\p{L})','лівія':'лів(?:ія|ії|ію|ією|ійськ\\p{L}*)(?!\\p{L})','крим':'крим(?!ін)','китай':'кита[йєїюя]','німеччин':'німе[чц]','польщ':'поль[щс]','франці':'франц','греці':'гре[цк]','туреччин':'туре[чц]','угорщин':'угор[щсц]','словаччин':'слова[чц]','чехі':'че(?:х|ськ)','литв':'лит(?:в|ов)','латві':'лат(?:ві|ис)','румуні':'румун','італі':'італ','японі':'япон','іспані':'іспан','норвегі':'норве[гзж]','швеці':'шве[цд]','швейцарі':'швейцар','британі':'британ','великобритані':'(?:велико)?британ','естоні':'естон','фінлянді':'фін(?:лянд|ськ|н)','грузі':'грузі|грузин','вірмені':'вірмен','казахстан':'казах'});
function seek(q,strict){
 const re=q.split(/[\s,«»"]+/).filter(Boolean).map(raw=>{const w=norm(raw),k=KIN.find(([k])=>w.startsWith(k)),x=w.replace(/[.*+?^$()[\]{}|\\]/g,'\\$&');
  const body=k?k[1]:/^\p{Lu}{2,3}$/u.test(raw)||strict&&(w.length<4||/^[a-z\d]{4}$/.test(w))?x+'(?!\\p{L})':!/^\p{L}+$/u.test(w)?x:/^[а-яіїєґ]{3}[аяоеиіїуює]$/.test(w)?w.slice(0,3)+ENDS:w.length>7?w.slice(0,-2):w.length>4?w.slice(0,-1):w;
  return new RegExp('(?:^|[^\\p{L}\\d])(?:'+body+')','u')});
 return s=>re.every(r=>r.test(s))}
function drawNews(){
 const T=S.topics.filter(t=>cfg.top.includes(t));if(tab!=='Усі'&&tab!==ME&&!PAGES.includes(tab)&&!T.includes(tab))tab='Усі';
 rail();
 put($('tabs'),['Усі',ME,...T].map(t=>`<button data-t="${t}" aria-pressed="${t===tab}">${t}</button>`).join(''));
 $('pulse').hidden=!!q||PAGES.includes(tab)||DIRECT&&tab===ME;$('bar').hidden=$('legend').hidden=PAGES.includes(tab);$('hype').hidden=true;$('title').hidden=!PAGES.includes(tab);put($('title'),{[DG]:`<button data-dg="0" aria-pressed="${!sayOn}">Дайджест</button><button data-dg="1" aria-pressed="${sayOn}">Заяви</button>`,[FC]:'Правда чи фейк',[SV]:SV,[PR]:PR,[MP]:'Карта подій'}[tab]??'');if(tab===DG)return drawDigest();if(tab===PR)return drawPress();if(tab===MP)return drawMap();
 const hits=seek(q);
 only=S.sources.find(s=>s.n===q&&!s.m)?.n??cfg.ch.find(c=>c===q)??null;
 const fits=c=>only?c.items.some(i=>i.s===only):!q||c.items.some(i=>hits(norm([i.t,i.d,i.s,i.uk,i.ud].join(' '))));
 if(tab===SV){const l=kept.filter(fits);paint(l.map(card).join('')||`<p class="empty">${q?'Серед збережених такого немає.':'Тут будуть новини, які ти відкладеш. Натисни закладку в кутку новини.'}</p>`);$('upd').textContent=S.saved.length?'Збережено: '+S.saved.length:'';return}
 const hid=c=>c.mood<0&&(tab===ME||noped(c))&&!q&&tab!==FC;let hidden=0;
 let all=S.news.filter(c=>(tab===ME?why(c).length:(q&&tab==='Усі'||!c.top.length||c.top.some(t=>T.includes(t)))&&(tab==='Усі'?q||!onlyPlay(c)||wtHit(c):(tab===FC?c.items[0].fc:c.top.includes(tab))))&&fits(c)&&(q||tab===ME||!extra(c)));
 const wc=new Map();if(tab===ME){for(const c of all)if(!hid(c))for(const [k,t] of why(c)){const x=wc.get(k)??[t,0];x[1]++;wc.set(k,x)}if(mw&&!wc.has(mw))mw=null;if(mw)all=all.filter(c=>why(c).some(x=>x[0]===mw))}
 drawHype();
 if(!$('pulse').hidden)drawPulse(all.filter(c=>!hid(c)&&!c.items[0].fc));
 if(hr!==null)all=all.filter(c=>c.items.some(inHr));
 hidden=all.filter(hid).length;if(!showHid)all=all.filter(c=>!hid(c));
 // вкладки країн і «Усі» йдуть просто за часом. Вибране під людину стоїть вище лише на вкладці «Для мене»
 if(!q&&tab!==FC){const w=c=>+new Date(c.items[0].time)+(tab!==ME?0:(c.mood>0||c.hot?216e5:0)+(liked(c)?108e5:0)+nearH(c)+(why(c).some(x=>x[0] in PRIO||x[0][0]==='w')?216e5:0));all.sort(hr!==null?(a,b)=>b.hot-a.hot||b.own-a.own||w(b)-w(a):(a,b)=>w(b)-w(a))}
 const n=[0,0,0,0];all.forEach(c=>n[cLevel(c)]++);
 put($('bar'),[3,2,1,0].filter(l=>n[l]).map(l=>`<i class="${LK[l]}" style="flex:${n[l]}"></i>`).join(''));
 put($('legend'),[3,2,1,0].filter(l=>n[l]||lv===l).map(l=>`<button class="${LK[l]}" data-l="${l}" aria-pressed="${lv===l}"><span><b>${n[l]}</b> ${LN[l]}</span></button>`).join(''));
 const l=all.filter(c=>lv===null||cLevel(c)===lv);
 const old=S.news.filter(c=>!c.items[0].fc).at(-1);
 // головна новина з великим фото: про неї пише найбільше видань за останні години
 lead=null;
 if(tab!==FC&&!q&&lv===null&&hr===null){let best=0;for(const c of l){const h=(Date.now()-new Date(c.items[0].time))/36e5;if(c.mood<0||!c.own||h>10||!photo(c,true)&&c.heat<100)continue;const s=3*c.own+cLevel(c)+2*c.hot+(c.heat>=100?1e3:0)-h/2+(tab!==ME?0:(c.mood>0?3:0)+(liked(c)?2:0)+2*near(c)+(prio(c)?4:0));if(s>best){best=s;lead=key(c)}}
  if(lead){const i=l.findIndex(c=>key(c)===lead);l.unshift(l.splice(i,1)[0])}}
 // лінія там, де закінчується нове від минулого разу
 let cut=q||tab===FC||lv!==null||hr!==null?-1:l.findIndex(c=>key(c)!==lead&&(tab!==ME||!(c.mood>0)&&!c.hot&&!liked(c)&&!prio(c)&&!nearH(c))&&new Date(c.items[0].time)<new Date(S.seen));if(cut<=(lead?1:0))cut=-1;
  // на телефоні теми стоять одним рядком: назви коротші, а прокрутка вбік лишається на місці
  const MWS={like:'Схоже на відкриті',mood:'Схоже на цікаві'};
  const watched=cfg.wt.some(w=>w.toLowerCase()===q.toLowerCase());
 const chips=wc.size?`<div class="kinds mine">${[...wc].sort((a,b)=>b[1][1]-a[1][1]).map(([k,[t,n]])=>`<button data-mw="${esc(k)}" aria-pressed="${k===mw}">${esc(DIRECT&&MWS[k]||t)} <small>${n}</small></button>`).join('')}</div>`:'',mx=$('list').querySelector('.kinds.mine')?.scrollLeft??0;
 paint(chips+(only?`<div class="check"><span>Лише новини від ${esc(only)}</span><button id="unonly">Показати всі новини</button></div>`:q?(DIRECT&&watched?'':`<div class="check">${watched?'<span>Ти стежиш за цією темою. Прибрати можна в налаштуваннях.</span>':'<button id="watchq">Стежити за цією темою</button>'}</div>`)+(DIRECT?'':askRow('','Запитати ШІ, чи це правда:')):hr!==null?`<div class="check"><span>Новини за ${hrName(hr)}, спершу найголовніші</span><button id="allhr">Показати весь день</button></div>`:tab!==FC&&!S.tastes.length&&S.news.length?`<p class="tip">${DIRECT?'Торкнись новини, щоб читати, або низу картки, щоб побачити, хто про це пише. Потягни вправо, якщо цікаво, вліво, якщо ні.':'Натисни на новину, щоб читати, або на низ картки, щоб побачити, хто про це пише. Потягни вправо, якщо цікаво, вліво, якщо ні.'}</p>`:'')+(tab===FC&&l.length?'<p class="tip">Тут редакції, які перевіряють чутки, розповідають, що виявилося неправдою.</p>'+VERD.map(([k,t,w])=>{const g=l.filter(c=>c.items.find(i=>i.fc).fc===k);return g.length?`<h3 class="prh ${k}">${t} <small>${w}</small></h3>`+g.map(card).join(''):''}).join(''):l.slice(0,shown).map((c,i)=>(i===cut?'<p class="seen"><span>Вище нове, далі те, що вже було</span></p>':'')+card(c)).join('')+(tab!==FC&&l.length>shown?'<button class="wide" id="more">Показати ще</button>':'')
  ||`<p class="empty">${q?'За цим запитом нічого не знайдено. '+(old?'Пошук бачить новини від '+new Date(old.items[0].time).toLocaleString('uk-UA',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+'.':''):S.loading?'<i class="spin"></i>Завантажую новини…':tab===ME?'Тут буде те, що цікаве саме тобі. Вибери міста й теми в налаштуваннях.':tab===FC?'За останній тиждень фактчекери не публікували нічого за твоїми темами.':offline()?NONET:'Тут поки немає новин.'}</p>`)+(hidden?`<button class="wide quiet" id="hid">${showHid?'Сховати нецікаві':'Показати нецікаві'}: ${hidden}</button>`:'')+(q&&!only?`<button class="wide quiet" data-u="https://news.google.com/search?q=${encodeURIComponent(q)}&hl=uk&gl=UA&ceid=UA:uk">Шукати в Google Новинах</button>`+(DIRECT?askRow('','Запитати ШІ, чи це правда:'):''):''));
  {const m=mx&&$('list').querySelector('.kinds.mine');if(m)m.scrollLeft=mx}
  $('upd').textContent=(S.loading?'Оновлюю…':S.newsAt?'Оновлено о '+clock(S.newsAt):'')+(offline()?l.length?(S.newsAt?'. ':'')+NONET:'':S.errors.length?`${S.newsAt||S.loading?'. ':''}Не відповіли: ${S.errors.join(', ')}`:'');
}
// коли мовчать майже всі, річ не в сайтах
const offline=()=>!S.loading&&S.errors.length>25,NONET='Немає зв’язку з інтернетом. Щойно він з’явиться, усе оновиться саме.';
const DIGS=['10:00','16:00','19:00','23:00'];
const slotName=d=>{const t=new Date(d.slot),n=new Date(),y=new Date();y.setDate(n.getDate()-1);const s=x=>x.toDateString();return (s(t)===s(n)?'Сьогодні':s(t)===s(y)?'Учора':t.toLocaleDateString('uk-UA',{day:'numeric',month:'long'}))+' о '+clock(t)};
/* ---------- преса: від кого новини цікаві ---------- */
// важливе для українця в Польщі: що саме, вирішує програма (Sources.Prio), а чи показувати вище, користувач
const ME='Для мене',PRIO={law:'Українцям у Польщі',def:'Захист Польщі'},prio=c=>{const p=cfg.prio??[];return p.length&&c.mood>=0?c.items.map(i=>i.p).find(x=>x&&p.includes(x))??'':''};
/* ---------- вчиться з того, що людина відкриває. Усе лежить лише на цьому пристрої ---------- */
const DULL=new Set('може можут через після проти перед також який якої якого яких яким якщо коли щоби цього цьому тепер зараз більше менше майже понад близьк серед стали стало стане буде будуть було були чому тому тільки лише нових новий нова нове нові новини перший перша перше першу другий роки років року роках день днів тижд тижня місяц люди людей людин заявив заявил заяви сказав розпов повідо назвав назвал показа отрима відбул почала почали хочут хоче треба потріб свого свої своїх своєї своєю інших інший інші дуже знову поки поруч навкол можна варто разом кожен одного одна один двох трьох чотир грудня січня справ питан тисяч мільйо мільяр відео фото онлай оновле допомо'.split(' '));
let opens=[];try{opens=JSON.parse(localStorage.opens??'[]').filter(o=>o.u&&Array.isArray(o.w))}catch{}
const learns=()=>localStorage.learn!=='0',keepOpens=()=>{try{localStorage.opens=JSON.stringify(opens)}catch{}};
const stems=c=>[...new Set((norm(c.items.slice(0,3).map(i=>i.uk||i.t).join(' ')).match(/[\p{L}\d]{4,}/gu)??[]).filter(w=>!/^\d+$/.test(w)&&!DULL.has(w.slice(0,6))).map(w=>w.slice(0,w.length>7?6:5)))];
// v: 1 розгорнув і почитав, 2 відкрив статтю
function opensAdd(c,v){
 if(!c||!learns()||c.mood<0)return;
 const u=key(c),was=opens.find(o=>o.u===u);
 if(was)was.v=Math.max(was.v,v);else opens=[{u,t:Date.now(),v,w:stems(c),top:c.top},...opens].slice(0,150);
 keepOpens()}
let like=new WeakMap();
// оцінку рахуємо, лише коли стрічка й так перемальовується наново: інакше новини стрибали б під пальцем
function study(){
 like=new WeakMap();const now=Date.now();opens=opens.filter(o=>now-o.t<21*864e5);if(!learns()||!opens.length||!S)return;
 const st=new Map(),df=new Map(),N=S.news.length;for(const c of S.news){const s=stems(c);st.set(c,s);for(const w of s)df.set(w,(df.get(w)??0)+1)}
 // слово, яке є всюди, ні про що не говорить; рідкісне важить більше
 const rare=w=>{const d=df.get(w)??0;return d>Math.max(3,N*.03)?0:Math.log(N/(1+d))},by=new Map();
 opens.forEach((o,i)=>{for(const w of o.w)if(rare(w)>0)(by.get(w)??by.set(w,[]).get(w)).push(i)});
 const force=opens.map(o=>o.v*.5**((now-o.t)/6048e5)),read=new Set(opens.map(o=>o.u));
 // розділи, які людина відкриває частіше, ніж вони трапляються
 const tb={};if(opens.length>=8)for(const t of S.topics){const a=opens.filter(o=>o.top?.includes(t)).length/opens.length,b=S.news.filter(c=>c.top.includes(t)).length/N;if(a>=.2&&b)tb[t]=Math.max(0,Math.min(1,(a/b-1.5)/1.5))}
 for(const c of S.news){
  if(c.mood<0||c.items.some(i=>read.has(i.u)))continue;
  const hit=new Map();let s=0;for(const w of st.get(c)){const l=by.get(w);if(!l)continue;for(const i of l){const h=hit.get(i)??[0,0];h[0]++;h[1]+=rare(w);hit.set(i,h)}if(l.length>=3)s+=rare(w)}
  for(const [i,[n,x]] of hit)if(n>=2&&x>=10.5)s+=x*force[i];
  const near=s>=5?Math.min(1,s/25):0,top=Math.max(0,...c.top.map(t=>tb[t]??0));
  if(near||top)like.set(c,{near,add:near*216e5+top*72e5})}
}
const near=c=>like.get(c)?.near??0,nearH=c=>like.get(c)?.add??0;
let dwell=0;const reading=k=>{clearTimeout(dwell);if(k)dwell=setTimeout(()=>{if(opened===k&&!document.hidden)opensAdd(byKey(k),1)},4000)};
const withLink=u=>wideNews().find(c=>c.items.some(i=>i.u===u));
// чому новина на вкладці «Для мене»: список [ключ, підпис]
const FUN='Ігри й кіно',onlyPlay=c=>c.top.length>0&&c.top.every(t=>t===FUN);
let whyKey='',whys=new WeakMap(),mw=null,wtf=[];
function why(c){
 if(c.mood<0||c.items[0].fc)return [];
 const k=JSON.stringify([cfg.prio,cfg.reg,cfg.wt,cfg.press]);if(k!==whyKey){whyKey=k;whys=new WeakMap();wtf=cfg.wt.map(w=>[w,seek(w,true)])}
 let r=whys.get(c);
 if(!r){r=[];const p=prio(c);if(p)r.push([p,PRIO[p]]);
  if(cfg.wt.length){const s=norm(c.items.map(i=>[i.t,i.d,i.uk,i.ud].join(' ')).join(' '));for(const [w,f] of wtf)if(f(s))r.push(['w:'+w,w])}
  for(const g of cfg.reg??[])if(c.items.some(i=>i.r===g))r.push(['r:'+g,S.regions?.[g]??g]);
  if(liked(c))r.push(['press','Цікаві видання']);
  whys.set(c,r)}
 if(near(c))r=[...r,['like','Схоже на те, що ти відкриваєш']];
 return c.mood>0?[...r,['mood','Схоже на цікаве']]:r}
const wtHit=c=>cfg.wt.length>0&&why(c).some(x=>x[0][0]==='w'&&x[0][1]===':');
const liked=c=>c.items.some(i=>cfg.press[i.s]>0);
const pieces=n=>n+' '+(n%10===1&&n%100!==11?'новина':n%10>1&&n%10<5&&(n%100<12||n%100>14)?'новини':'новин');
const PRESS={
 land:[['США',['Bloomberg','Wall Street Journal','Білий дім','ФРС США','TechCrunch, ШІ','The Verge, ШІ']],
  ['Україна',['Українська правда','Укрінформ','Радіо Свобода','LB.ua','Європейська правда','Економічна правда','ITC.ua','dev.ua','Mezha','StopFake']],
  ['Польща',['TVN24','Rzeczpospolita','OKO.press','RMF24','Polsat News','Bankier.pl','Notes from Poland','Antyweb','inPoland','Наш вибір','Ukrainian in Poland','Правова допомога, SIP','Defence24','GRY-Online','Demagog','Demagog про політиків']],
  ['Британія',['BBC News','BBC Україна','BBC Technology']],
  ['Інша Європа',['DW Україна','Politico Europe','The Moscow Times']]],
 kind:[['Гроші й бізнес',['Bloomberg','Wall Street Journal','Економічна правда','Bankier.pl','ФРС США']],
  ['Новини й політика',['Українська правда','Укрінформ','Радіо Свобода','LB.ua','Європейська правда','DW Україна','BBC Україна','BBC News','TVN24','Rzeczpospolita','OKO.press','RMF24','Polsat News','Notes from Poland','Politico Europe','The Moscow Times','Білий дім']],
  ['Технології і ШІ',['ITC.ua','dev.ua','Mezha','Antyweb','TechCrunch, ШІ','The Verge, ШІ','BBC Technology']],
  ['Для українців у Польщі',['inPoland','Наш вибір','Ukrainian in Poland','Правова допомога, SIP']],
  ['Перевірка фактів',['StopFake','Demagog','Demagog про політиків']]]};
function drawPress(){
 const l=[...S.sources.filter(s=>!s.m).map(s=>s.n),...cfg.ch].filter(n=>!q||norm(n).includes(norm(q))),up=$('feed').scrollTop;
 paint('<p class="tip">Цікаві видання потрапляють у «Для мене». Нецікавих не буде у стрічці, дайджесті й сповіщеннях.</p>'+(()=>{const row=n=>{const v=cfg.press[n]??0;return `<div class="pr${v<0?' off':''}"><button class="prn" data-only="${esc(n)}" ${v<0?'disabled':''} title="Показати новини цього видання">${ava({s:n,tg:n[0]==='@'})}<span><b>${esc(n)}</b><small>${v<0?'Не показуємо':pieces(S.counts?.[n]??0)}, ${LV[level(n)].toLowerCase()}</small></span></button><button data-press="1" data-n="${esc(n)}" aria-pressed="${v>0}">Цікаво</button><button data-press="-1" data-n="${esc(n)}" aria-pressed="${v<0}">Не цікаво</button></div>`},pm=localStorage.pm==='kind'?'kind':'land',g=PRESS[pm].map(([t,ns])=>[t,ns.filter(n=>l.includes(n))]),known=new Set(PRESS[pm].flatMap(x=>x[1]));
  g.push(['Інші',l.filter(n=>n[0]!=='@'&&!known.has(n))],['Telegram',l.filter(n=>n[0]==='@')]);
  return `<div class="seg"><button data-pm="land" aria-pressed="${pm==='land'}">За країнами</button><button data-pm="kind" aria-pressed="${pm==='kind'}">За темами</button></div>`+(g.filter(x=>x[1].length).map(([t,ns])=>`<h3 class="prh">${t}</h3>`+ns.map(row).join('')).join('')||'<p class="empty">Такого видання в списку немає.</p>')})());
 $('upd').textContent='Telegram-канали додаються в налаштуваннях.';$('feed').scrollTop=up;
}
// заяви за добу: хто говорить, упізнаємо за заголовком. n = ім'я як підмет, g = «заява кого»
const SAID='заяв(и|ля)|сказа[вл]|каж(е|уть)|пообіця|обіця|пригроз|погрож|заклика|назва[вл]|називає|вважа|оголо[сш]|повідом|попере[дж]|відпов(ів|іл)|запереч|поясн|розпові|розкри|озвуч|висунув|подякува|дяку|привіта|відки(да|ну)|запевн|визна[вл](?!ач)|припуст|прокоментува|засуд(и[вл]|жу)|вимага|наголо[сш]|підкресл|прогноз|натякн|сподіва|вислов|повтори|заговори|виправда|звинува|запропонува|пропону|відреагува|побажа|не сумніва|просить|просив|вказа[вл]|зроби[вл]а? [^.]{0,25}заяв';
const SAY=[
 ['Трамп','трамп','трампа'],
 ['Кремль','путін|пєсков|лавров|захарова|медведєв|ушаков|рябков|кремль|(у|в) кремлі|мзс (рф|росії)|міноборони (рф|росії)','путіна|пєскова|лаврова|захарової|медведєва|кремля'],
 ['Польща','туск|навроцький|сікорський|косіняк-камиш|камиш|кєрвінський|качинський|глава bbn|мзс польщі|польськ(ий|а) (прем.єр|президент|міністр)\\p{L}*|(прем.єр|президент|міністр)[^.,:]{0,25} польщі|уряд польщі|польський уряд|польща|(у|в) польщі|(у|в) варшаві','туска|навроцького|сікорського|косіняка-камиша|президента польщі|прем.єра польщі|уряду польщі'],
 ['Зеленський','зеленський','зеленського']
].map(([name,n,g])=>{const E='(?!\\p{L})',B='(?<!\\p{L})';return {name,re:[
 new RegExp('(?<!попереджав )'+B+'('+n+')'+E+'(?! (просив|попросив) (не )?бити)[^.:;!?«»"]{0,65}?'+B+'('+SAID+')','iu'),            // Трамп заявив
 name==='Польща'?new RegExp(B+'(туск|навроцький|сікорський|камиш)'+E+'[^.:]{0,45}:(?! (де|що|як|чому|деталі|коли|хто|про|яким?)'+E+')','iu'):new RegExp(B+'('+n+')'+E+'[^.:]{0,40}:(?! (де|що|як|чому|деталі|коли|хто|про|яким?)'+E+')','iu'), // Трамп: …
 new RegExp(B+'(сказа|заяви|повідоми)(в|ла|ли) ([\\p{L}.]+ ){0,2}('+n+')'+E,'iu'),                                // …, сказав Трамп
 new RegExp('[,»"—–-]\\s*([\\p{L}]+ )?('+n+')[.\\s]*$','iu'),                                                      // … — Трамп
 new RegExp('(?<!(тлі|після) )'+B+'(заяв[аи]|послання|звернення|деклараці[яї]|побажання) ((?!радник|помічник|речник)[\\p{L}]+ ){0,2}('+g+')'+E,'iu')]}});
// та сама заява в різних виданнях: порівнюємо корені слів, рідкісні важать більше; лишаємо найнадійніше джерело
const sayW=t=>(t.toLowerCase().replace(/[’ʼ']/g,'').replace(/(?<!\p{L})рф(?!\p{L})/gu,'росія').replace(/припиненн\p{L}* вогню|режим\p{L}* тиші/gu,'перемиря').replace(/законопро[еє]кт/g,'закон').replace(/чіпс/g,'чіп').replace(/і/g,'и').match(/[\p{L}\d]{3,}/gu)??[]).map(w=>w.slice(0,Math.max(3,Math.min(5,w.length-1))));
const sayNo=new Set(sayW('трамп трампа дональд путін путіна володимир зеленський зеленського кремль пєсков туск туска заявив заявила заяви заява сказав каже повідомив назвав оголосив відповів що про для його після перед через щодо між або над під при вже чи як'));
function sayOnce(l,wt){
 const keep=[],src=i=>level(i.s)*4+(i.tg?0:2)+(i.uk?0:1);
 for(const x of l.map(m=>{const t=[...m].sort((a,b)=>src(b)-src(a)||new Date(b.time)-new Date(a.time));return {i:t[0],w:new Set(t.slice(0,4).flatMap(i=>sayW(i.uk||i.t)).filter(w=>!sayNo.has(w)))}}).sort((a,b)=>src(b.i)-src(a.i)||new Date(b.i.time)-new Date(a.i.time)))
  if(!keep.some(k=>{let n=0,both=0,a=0,b=0;for(const w of x.w){a+=wt(w);if(k.w.has(w)){both+=wt(w);n++}}for(const w of k.w)b+=wt(w);return n>1&&both/Math.min(a,b)>=.33}))keep.push(x);
 return keep.map(x=>x.i).sort((a,b)=>level(b.s)-level(a.s)||new Date(b.time)-new Date(a.time));
}
let sayer=0,sayWas=[];
function says(from,to){
 const r=SAY.map(()=>[]);
 for(const c of S.news){if(c.items[0].fc||noped(c))continue;const l=c.items.filter(i=>{const t=+new Date(i.time);return t>from&&t<=to});if(!l.length)continue;
  SAY.forEach((p,n)=>{const m=l.filter(i=>{const h=(i.uk||i.t).replace(/[’ʼ]/g,"'");return p.re.some(x=>x.test(h))});if(m.length)r[n].push(m)})}
 const df=new Map();for(const c of S.news)for(const w of new Set(sayW(c.items[0].uk||c.items[0].t)))df.set(w,(df.get(w)??0)+1);
 const wt=w=>Math.log((S.news.length+1)/((df.get(w)??0)+1))**1.4;return r.map(l=>sayOnce(l,wt));
}
function drawSays(){
 if(sayWas[0]!==S.news)sayWas=[S.news,says(Date.now()-24*H,Date.now())];const r=sayWas[1];
 if(!r[sayer].length)sayer=Math.max(0,r.findIndex(l=>l.length));
 paint(r.some(l=>l.length)?`<section class="says"><div class="seg" role="group" aria-label="Чиї заяви">${SAY.map((p,i)=>r[i].length?`<button data-say="${i}" aria-pressed="${i===sayer}">${p.name} <small>${r[i].length}</small></button>`:'').join('')}</div>${r[sayer].map(i=>`<button class="srcline" data-u="${esc(i.u)}"><span>${esc(tt(i))}</span><small>${bars(i.s)}${i.tg?TG+' ':''}${esc(i.s)}, ${when(i.time)}</small></button>`).join('')}</section>`:'<p class="empty">За останню добу заяв не було.</p>');
 $('upd').textContent=S.loading?'Оновлюю…':'';
}
function drawDigest(){
 if(sayOn)return drawSays();
 const l=S.digests;if(dig>=l.length)dig=0;
 paint(l.length?`<div class="seg digs">${l.map((d,i)=>`<button data-dig="${i}" aria-pressed="${i===dig}">${slotName(d).replace('Сьогодні о ','').replace(' о ',' ')}</button>`).join('')}</div><button class="wide play" data-tale="dig">${PLAY}Дивитися як історії</button><ol class="digest">${l[dig].news.map(c=>`<li>${card(c)}</li>`).join('')}</ol><p class="empty">Вище ті події, про які пише більше різних видань. Це не оцінка правдивості.</p>`
  :`<p class="empty">${cfg.dig.length?'Дайджест ще не готовий. Він з’явиться о '+cfg.dig.join(', ')+'.':'Дайджест вимкнено. Увімкни його в налаштуваннях.'}</p>`);
 $('upd').textContent=S.loading?'Оновлюю…':'';
}
const moodRow=(c,k)=>`<div class="check"><span>Ця тема:</span><button data-rate="1" data-for="${esc(k)}" aria-pressed="${c.mood>0}">Дуже цікава</button><button data-rate="-1" data-for="${esc(k)}" aria-pressed="${c.mood<0}">Не цікава</button></div>`;
const TG='<b class="tg">Telegram</b>';
// у стрічці BBC лежить зменшене фото, для великого показу беремо те саме, але ширше
const wide=u=>u?.replace(/^(https:\/\/ichef\.bbci\.co\.uk\/ace\/(?:ws|standard)\/)240\//,'$1800/');
// 100° = треба читати зараз; менше = важливо, але світ не сколихнуло
const hotLine=c=>`${c.heat?`<span class="deg">${c.heat}°</span> `:''}${c.heat>=100?'Читай зараз':'Гаряче'}: пишуть ${c.hot} ${papers(c.hot)}`;
const PLAY='<svg width="13" height="14" viewBox="0 0 13 14" fill="currentColor"><path d="M2 1.300v11.400a.8.8 0 0 0 1.200.7l9-5.700a.8.8 0 0 0 0-1.400l-9-5.700A.8.8 0 0 0 2 1.300z"/></svg>',FLAME='<span class="flame" aria-hidden="true"><i class="f1"><svg viewBox="0 0 24 26"><path d="M12.500 1.500C13 7 19 9.500 19 16.500a7 7 0 0 1-14 0c0-3 1.400-5 2.700-6.600.3 1.700 1 2.600 2 3.100C9.300 8.600 10 4.500 12.500 1.500z" style="fill:var(--f1,#ff5a36)"/></svg></i><i class="f2"><svg viewBox="0 0 24 26"><path d="M12.200 12c.3 2.200 3 3.200 3 6.200a3.200 3.200 0 0 1-6.400 0c0-2.500 2.400-3.600 3.400-6.200z" style="fill:var(--f2,#ffd23f)"/></svg></i></span>';
const PLANE='<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M21.500 3.500L2.800 10.800c-.9.400-.9 1.600.1 1.900l4.600 1.500 1.800 5.400c.3.900 1.400 1.100 2 .4l2.500-2.700 4.700 3.400c.7.500 1.700.1 1.900-.8L22.900 4.700c.2-.9-.6-1.600-1.400-1.200zM9 13.600l8.600-5.900-6.800 7.200-.5 2.800z"/></svg>';
// літери, якщо логотипа немає
const letters=s=>`<span class="ava" aria-hidden="true">${s==='Wall Street Journal'?'WSJ':esc(s.match(/^\p{Lu}{2,3}/u)?.[0]??s.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase())}</span>`;
const ava=i=>i.tg?`<span class="ava t" aria-hidden="true">${PLANE}</span>`:LOGO[i.s]?`<img class="ava" data-s="${esc(i.s)}" src="logo/${LOGO[i.s]}.png" alt="">`:letters(i.s);
let lead=null;const tiny=new Set(); // замалі фото: на всю ширину вони розмиті
const photo=(c,big)=>c.items.find(i=>i.img&&!(big&&tiny.has(i.img)))?.img;
const VERD=[['fake','Неправда','Так писали, але це вигадка'],['part','Перекручено','Частина правди є, але подано так, щоб обманути'],['check','Розбори','Короткої відповіді в заголовку немає, відкрий і подивись'] ];
const CLAIM=/^(фейк|маніпуляція|маніпуляції)\s*[:.]\s*/i;
// якщо в заголовку сама вигадка, пишемо «Неправда»; якщо вже спростування, то «Фейк викрито»
const verdict=(fc,m)=>fc==='check'?'Розбір':CLAIM.test(m.t)?fc==='fake'?'Неправда':'Перекручено':fc==='fake'?'Фейк викрито':'Маніпуляцію викрито';
const mineTag=c=>(tab===ME?why(c).filter(x=>x[0]!=='mood'&&x[0]!=='press'):why(c).filter(x=>x[0][1]===':'&&x[0][0]==='w'||x[0] in PRIO)).slice(0,1).map(x=>x[1])[0]??'';
// початок статті до 100 слів; якщо видання дає мало, додаємо, що написали інші про ту саму подію
let texts={};const wc=s=>s.split(/\s+/).filter(Boolean),same=(a,b)=>{const A=new Set(wc(a.toLowerCase())),B=wc(b.toLowerCase());return B.filter(w=>A.has(w)).length>B.length*.6};
const bodyOf=(i,o)=>{const x=texts[i.u];return (x&&(!i.uk||o||!cfg.tr?x[0]:x[1]))||(o?i.d:td(i))||''};
function about(c,m,o){
 const t=bodyOf(m,o),got=[t||tt(m)],used=new Set([m.s]);let n=wc(t).length,h=t?`<p>${esc(t)}</p>`:'';
 for(const i of c.items){if(n>=60||used.size>3)break;if(i.tg||used.has(i.s))continue;let x=bodyOf(i,false);if(wc(x).length<8||got.some(g=>same(g,x)))continue;const w=wc(x);if(w.length>100-n)x=w.slice(0,100-n).join(' ')+'…';used.add(i.s);got.push(x);n+=w.length;h+=`<p class="oth"><b>${esc(i.s)}</b> ${esc(x)}</p>`}
 return h}
const pubs=n=>n+' '+(n%10===1&&n%100!==11||n%10>1&&n%10<5&&(n%100<12||n%100>14)?'видання':'видань');
function card(c){
 const m=only&&q===only&&c.items.find(i=>i.s===only)||c.items.find(i=>level(i.s)===cLevel(c)),k=key(c),o=k===opened,fc=c.items.find(i=>i.fc)?.fc,tg=c.items.every(i=>i.tg),big=k===lead&&!PAGES.includes(tab),img=big?photo(c,true):m.img??photo(c);
 const cls=fc??(tg?'rumor':'ok'),st=fc?`<b class="verdict ${fc}">${verdict(fc,m)}</b>`:tg?'Не підтверджено: лише '+TG:c.own>1?'':c.items.length>1?`Ще ${c.items.length-1} ${c.items.length===2?'джерело':c.items.length<6?'джерела':'джерел'}`:'';
 const more=c.items.length-1,md=swipes()?c.mood<0&&tab!==ME&&!noped(c)?0:c.mood:0,hot=(swipes()||tab===MP)&&md>=0?c.hot:0,pic=o&&!big&&img&&!tiny.has(img),tr=cfg.tr&&!!m.uk,sw=o&&tr&&!m.tg,org=sw&&og;
 const line=[hot?`<b class="hotl${c.heat>=100?' max':''}" title="За останні 5 годин про цю подію написали ${hot} ${papers(hot)}">${FLAME}${hotLine(c).replace(/: пишуть.*/,'')}</b>`:big&&c.own>1?'Головне зараз':'',mineTag(c)?`<b class="me">${esc(mineTag(c))}</b>`:'',md>0?'<b class="tg">Тобі цікаво</b>':md<0?'Не цікаво':'',hot?'':st].filter(Boolean).map((s,i)=>i?s.replace(/^(<b class="(?:tg|me)">)?./,x=>x.slice(0,-1)+x.at(-1).toLowerCase()):s).join(', ');
 const nn=fc?0:hot||c.own,cnt=!nn||!o&&nn<2?'':`<span class="${o?'cnt':'pn'}">${pubs(nn)}</span>`,down=!o?'<span class="down" aria-hidden="true" title="Хто про це пише"><svg viewBox="0 0 44 12"><path d="M0 1.5h8l14 7.500 14-7.500h8"/></svg></span>':'';
 return `<article class="story ${cls}${md<0?' dull':''}${big?' lead':''}${hot?c.heat>=100?' hot max':' hot':''}${pic?' pic':''}">${big&&img?`<img class="wash" src="${esc(wide(img))}" alt="" referrerpolicy="no-referrer">`:''}<button class="open-btn" data-k="${esc(k)}" aria-expanded="${o}"><span class="txt"><span class="by">${ava(m)}<span class="who">${m.tg&&!tg?TG+' ':''}${esc(m.s)}${cfg.press[m.s]>0?'<i class="fav" title="Цікаве видання"> ★</i>':''}</span><small><span class="age"><span class="${fresh(m.time)}">${age(m.time)}</span>${tr&&!org&&o?', переклад':''}</span></small>${cnt}</span>${line?`<span class="status">${line}</span>`:''}<strong data-tu="${esc(m.u)}">${esc(org?m.t:fc?tt(m).replace(CLAIM,''):tt(m))}</strong>${big&&!o&&m.d?`<span class="lede">${esc(td(m))}</span>`:''}</span>${img?`<img class="thumb" src="${esc(big||pic?wide(img):img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}${fc?'':bars(m.s)}${down}</button>${markBtn(c)}${infoBtn(k,o)}${o?`<div class="more">${sw?`<div class="seg lng" role="group" aria-label="Мова новини"><button data-og="0" aria-pressed="${!og}">Українською</button><button data-og="1" aria-pressed="${og}">Оригінал</button></div>`:tr?`<p class="orig">Оригінал: ${esc(m.t)}</p>`:''}${about(c,m,org)}<div class="acts"><button class="readbtn" data-u="${esc(m.u)}">${fc?'Читати, як це перевіряли':!sw||!trans(m)?!svitInside(m.u)?'Відкрити на сайті':'Читати статтю':org?'Читати оригінал':'Читати українською'} ${OUT}</button>${fc?'':`<button class="gem" data-ask="gemini" data-for="${esc(k)}" aria-label="Перевірити новину в Gemini">Gemini</button>`}</div>${fc||localStorage.asked?'':`<div class="check gemh"><small>Gemini перевірить новину: запитання скопіюється саме, ${DIRECT?'у чаті затримай палець у полі, вибери «Вставити»':'у чаті натисни Ctrl+V'} й надішли.</small></div>`}${hot||c.own>1?chron(c,hot):few(k,c.items.filter(i=>i!==m).map(i=>`<button class="srcline" data-u="${esc(i.u)}"><span>${esc(tt(i))}</span><small>${bars(i.s)}${i.tg?TG+' ':''}${esc(i.s)}, ${when(i.time)}</small></button>`))}${swipes()&&!DIRECT?moodRow(c,k):''}<button class="foldb" data-info="${esc(k)}">Згорнути ${ICO('M5 15l7-7 7 7')}</button></div>`:''}</article>`;
}
/* ---------- хронологія події ---------- */
const WORDS={один:1,одна:1,двоє:2,дві:2,троє:3,три:3,четверо:4,чотири:4,"п'ятеро":5,"п'ять":5,шестеро:6,шість:6,семеро:7,сім:7,восьмеро:8,вісім:8,"дев'ятеро":9,"дев'ять":9,десятеро:10,десять:10,одинадцять:11,дванадцять:12};
// дослівна фраза про загиблих із самої новини. Програма нічого не рахує й не порівнює: у хвилі бувають різні міста й дні
const NUM="(?:\\d{1,4}|"+Object.keys(WORDS).join('|')+")",MAN='(?:людей|осіб|людини|людина)',LEAST='(?:щонайменше\\s+|понад\\s+|майже\\s+)?',
 TOLL=new RegExp(`(?<![\\p{L}\\d.,:-])(?:${LEAST}${NUM}\\s+(?:${MAN}\\s+)?(?:загибл\\p{L}+|загинул[иоа])|загинул[иоа]\\s+${LEAST}${NUM}\\s+${MAN})(?!\\p{L})`,'iu');
const toll=i=>((i.uk||i.t)+'. '+(i.ud||i.d||'')).replace(/[’ʼ]/g,"'").match(TOLL)?.[0].toLowerCase()??'';
const tollN=s=>{const w=s.split(/\s+/).find(w=>/^\d+$/.test(w)||w in WORDS);return w?WORDS[w]??+w:0};
// телефон: спершу три публікації, решта на вимогу
let full=null;const few=(k,l)=>l.length<4?l.join(''):(full===k?l:l.slice(0,3)).join('')+`<button class="allsrc" data-all="${esc(k)}" aria-expanded="${full===k}">${full===k?'Сховати решту':'Показати ще '+(l.length-3)}</button>`;
function chron(c,hot){
 const all=(hot&&S.waves?.[key(c)]||c.items).slice().sort((a,b)=>new Date(a.time)-new Date(b.time)),seen=new Set();let was=0;
 let l=all.filter(i=>{const s=hot?toll(i):'',n=tollN(s),up=n>0&&n!==was;if(n)was=n;i.up=up?s:'';const f=!seen.has(i.s);seen.add(i.s);return f||up});
 // довгу хвилю скорочуємо, але перша, остання й ті, де змінилися цифри, лишаються
 const cut=l.length;if(l.length>12){const must=l.filter((i,j)=>!j||j===l.length-1||i.up),rest=l.filter(i=>!must.includes(i)),k=Math.max(0,12-must.length),st=rest.length/(k||1);const pick=new Set([...must,...[...Array(k)].map((_,j)=>rest[Math.floor(j*st)])]);l=l.filter(i=>pick.has(i))}
 return `<h4>Як розвивалася новина</h4><div class="chron">${few(key(c),l.map((i,j)=>`<button class="srcline" data-u="${esc(i.u)}"><time>${when(i.time)}</time><span>${esc(tt(i))}</span><small>${bars(i.s)}${i.tg?TG+' ':''}${esc(i.s)}${hot&&!j?'<em>найперша, яку побачив «Світ»</em>':''}${i.up&&!tt(i).toLowerCase().replace(/[’ʼ]/g,"'").includes(i.up)?`<em class="up">у тексті: «${esc(i.up)}»</em>`:''}</small></button>`))}</div>${cut>l.length&&full===key(c)?`<p class="hint">Показано ${l.length} із ${cut}.</p>`:''}`;
}
// фото не відкрилося або замале для великої картки: головною стає звичайна картка або інша новина
const noPhoto=im=>{tiny.add(im.getAttribute('src'));if(drag||busy||folding)late=true;else if(!opened)drawNews()};
document.addEventListener('error',e=>{const im=e.target;if(im.dataset?.s&&im.classList.contains('ava')){im.outerHTML=letters(im.dataset.s);return}if(im.classList?.contains('thumb')){if(im.closest('.lead'))noPhoto(im);else im.remove()}},true);
document.addEventListener('load',e=>{const im=e.target;if(im.classList?.contains('thumb')&&im.closest('.lead')&&im.naturalWidth<360)noPhoto(im)},true);
$('list').onclick=e=>{
 if(pulled){pulled=false;return}
 const r=e.target.closest('[data-rate]');if(r){const c=byKey(r.dataset.for);if(c)rate(c,+r.dataset.rate);return}
 if(e.target.id==='unonly'){$('q').value=q='';return go('Усі')}
 const pm=e.target.closest('[data-pm]');if(pm){localStorage.pm=pm.dataset.pm;drawPress();enter($('list'));return $('list').querySelector('[data-pm][aria-pressed=true]').focus()}
 if(e.target.id==='allhr'){hr=null;drawNews();return enter($('list'))}
 if(e.target.closest('[data-tale]'))return tale(S.digests[dig].news);
 if(e.target.closest('#filmgo'))return film();
 const mv=e.target.closest('[data-mv]');if(mv){localStorage.mv=mv.dataset.mv;drawNews();enter($('list').querySelector('.map'));return $('list').querySelector('[data-mv][aria-pressed=true]').focus()}
 const kb=e.target.closest('[data-kd]');if(kb){const n=kb.dataset.kd;kd=kd===n?null:n;spot=null;opened=null;drawNews();return $('list').querySelector(`[data-kd="${n}"]`)?.focus({preventScroll:true})}
 const pt=e.target.closest('[data-pl]');if(pt){const n=pt.dataset.pl;spot=spot===n?null:n;opened=null;drawNews();const x=[...$('list').querySelectorAll('[data-pl]')].find(b=>b.dataset.pl===n);x?.focus({preventScroll:true});return}
 const wb=e.target.closest('[data-mw]');if(wb){const k=wb.dataset.mw;mw=mw===k?null:k;opened=null;drawNews();return [...$('list').querySelectorAll('[data-mw]')].find(b=>b.dataset.mw===k)?.focus({preventScroll:true})}
 if(e.target.id==='watchq'){cfg.wt.push(q);save();return}
 if(e.target.id==='hid'){showHid=!showHid;return drawNews()}
 const p=e.target.closest('[data-press]');if(p){const n=p.dataset.n,v=+p.dataset.press;if(cfg.press[n]===v)delete cfg.press[n];else cfg.press[n]=v;save();return [...$('list').querySelectorAll('[data-press]')].find(b=>b.dataset.n===n&&+b.dataset.press===v)?.focus({preventScroll:true})}
 const on=e.target.closest('[data-only]');if(on){$('q').value=q=on.dataset.only;return go('Усі')}
 const lg=e.target.closest('[data-og]');if(lg){og=lg.dataset.og==='1';drawNews();return $('list').querySelector(`[data-og="${+og}"]`)?.focus({preventScroll:true})}
  const u=e.target.closest('[data-u]');if(u){opensAdd(withLink(u.dataset.u),2);return openUrl(u.dataset.u,og&&u.matches('.readbtn'),u.matches('.readbtn'))}
 const s=e.target.closest('[data-ask]');if(s){const c=[...wideNews(),...S.digests.flatMap(d=>d.news),...kept].find(c=>key(c)===s.dataset.for);if(!DIRECT)localStorage.asked=1;return post({t:'ask',to:s.dataset.ask,text:c?askNews(c):askText(q)})}
 const mk=e.target.closest('[data-mark]');if(mk)return mark(mk);
 const sy=e.target.closest('[data-say]');if(sy){sayer=+sy.dataset.say;drawNews();$('list').querySelectorAll('.says .srcline').forEach(x=>enter(x));return $('list').querySelector('[data-say][aria-pressed=true]')?.focus({preventScroll:true})}
 const g=e.target.closest('[data-dig]');if(g){dig=+g.dataset.dig;opened=null;drawNews();enter($('list').querySelector('.digest'));return $('list').querySelector('[data-dig][aria-pressed=true]').focus()}
 if(e.target.id==='more'){shown+=40;return drawNews()}
 const al=e.target.closest('[data-all]');if(al){const k=al.dataset.all,get=()=>[...$('list').querySelectorAll('[data-all]')].find(x=>x.dataset.all===k),y=al.getBoundingClientRect().top,ch=al.closest('.story')?.getBoundingClientRect().height;full=full===k?null:k;drawNews();const b=get();if(!b)return;if(DIRECT&&full&&ch)grow(b.closest('.story'),ch);
   if(full){const l=[...b.parentElement.querySelectorAll('.srcline')].slice(3);l.forEach(x=>enter(x));l[0].focus({preventScroll:true})}else{$('feed').scrollTop+=b.getBoundingClientRect().top-y;b.focus({preventScroll:true})}return}
  const inf=e.target.closest('[data-info]');if(inf)return toggle(inf.dataset.info);
 const b=e.target.closest('[data-k]');if(b){const h=b.querySelector('strong'),u=h?.dataset.tu,keys=!e.clientX&&!e.clientY,cn=b.querySelector('.down')?.getBoundingClientRect(),row=cn&&e.clientY>Math.max(cn.top,h?h.getBoundingClientRect().top+22:0);if(!u||(keys?b.getAttribute('aria-expanded')!=='true':row))return toggle(b.dataset.k);opensAdd(byKey(b.dataset.k),2);openUrl(u,og)}
};
function mark(b,c=(tab===DG?S.digests[dig]?.news??[]:tab===SV?kept:wideNews()).find(c=>key(c)===b.dataset.mark)){
 if(!c)return;
 const old=savedOf(c),on=!old;
 S.saved=on?[c,...S.saved]:S.saved.filter(s=>s!==old);post({t:'save',u:key(old??c),on});
 b.setAttribute('aria-pressed',on);b.title=on?'Прибрати зі збережених':'Зберегти на потім';
 move(b,[{transform:'scale(.7)'},{transform:'scale(1.15)'},{transform:'none'}],240);
 if(tab===SV)$('upd').textContent='Збережено: '+S.saved.length;
}
// коли гортати нічого, розмиття країв вимикаємо: інакше воно лишається з довгої сторінки
{const still=new ResizeObserver(()=>$('feed').classList.toggle('still',$('feed').scrollHeight<=$('feed').clientHeight));still.observe($('list'));still.observe($('feed'))}
// тло, погода й полум'я рухаються 10 секунд після відкриття чи наведення: безперервний рух коштує чверть ядра процесора
let rest=0;const live=()=>{clearTimeout(rest);document.body.classList.add('live');rest=setTimeout(()=>document.body.classList.remove('live'),1e4)};
document.addEventListener('pointerover',e=>{if(e.target.closest?.('#rail,#week,.story.hot,.map'))live()});live();
function go(t){live();tab=t;sayOn=false;hr=null;spot=kd=null;showHid=false;if(t===SV)kept=[...S.saved];lv=null;opened=null;shown=40;study();view('feed');drawNews();$('feed').scrollTop=0;enter($('list'))}
$('title').onclick=e=>{const dg=e.target.closest('[data-dg]');if(dg){sayOn=dg.dataset.dg==='1';opened=null;drawNews();$('feed').scrollTop=0;enter($('list'));$('title').querySelector('[aria-pressed=true]').focus({preventScroll:true})}};
$('rail').onclick=e=>{const b=e.target.closest('[data-t]');if(b)go(b.dataset.t)};
$('tabs').onclick=e=>{const b=e.target.closest('[data-t]');if(b){go(b.dataset.t);$('tabs').querySelector('[aria-pressed=true]').focus()}};
$('legend').onclick=e=>{const b=e.target.closest('[data-l]');if(b){const l=+b.dataset.l;lv=lv===l?null:l;drawNews();enter($('list'));$('legend').querySelector(`[data-l="${l}"]`)?.focus()}};
$('q').oninput=()=>{q=$('q').value.trim();shown=40;hr=null;if(tab===DG||tab===MP)tab='Усі';view('feed');drawNews()};
$('ask').onsubmit=e=>{e.preventDefault();$('q').focus()};
// видно, що програма працює: крутиться кнопка, а в рядку пошуку напис
let asked=0,askedAt=null,okTimer,wasBusy=false;
function work(){
 const on=!!S?.loading||Date.now()-asked<900;
 $('refresh').classList.toggle('busy',on);
 if(on){clearTimeout(okTimer);$('state').hidden=false;if(!wasBusy)$('state').innerHTML='<i class="spin"></i>Оновлюю…'}
 else if(wasBusy){if(asked){$('state').textContent=S.newsAt&&S.newsAt!==askedAt?'Оновлено о '+clock(S.newsAt):'Не вдалося оновити. Перевір інтернет';okTimer=setTimeout(()=>$('state').hidden=true,4000);asked=0}else $('state').hidden=true}
 wasBusy=on;
}
$('refresh').onclick=()=>{asked=Date.now();askedAt=S?.newsAt??null;work();post({t:'refresh'});setTimeout(work,950)};

/* ---------- налаштування ---------- */
// бічні кнопки показують, де ти зараз; теми потрібні лише у звичайній стрічці
function rail(){
 const set=!$('settings').hidden,at=PAGES.includes(tab)?tab:'Усі';
 for(const b of $('rail').querySelectorAll('[data-t]'))b.setAttribute('aria-pressed',!set&&b.dataset.t===at);
 if(S&&wasHome!==home())drawInfo();$('gear').setAttribute('aria-pressed',set);$('tabs').hidden=set||at!=='Усі';
}
function view(v){$('feed').hidden=v!=='feed';$('settings').hidden=v!=='settings';rail();if(v==='settings')drawSet()}
$('gear').onclick=()=>{const s=$('settings').hidden;view(s?'settings':'feed');$('settings').scrollTop=0;enter($(s?'settings':'feed'))};
$('setback').onclick=()=>{view('feed');enter($('feed'))};
$('quit').onclick=()=>post({t:'quit'});
const check=(v,on,label)=>`<label><input type="checkbox" value="${v}" ${on?'checked':''}>${label}</label>`;
function drawSet(){
 if(document.activeElement!==$('city'))$('city').value=cfg.city?.name??'';
 put($('setcur'),Object.keys(CUR).map(c=>check(c,cfg.cur.includes(c),c==='UAH'?'Гривня':CUR[c])).join(''));
 put($('setreg'),Object.entries(S.regions??{}).map(([k,t])=>check(k,(cfg.reg??[]).includes(k),t)).join(''));
 put($('wtq'),['Hogwarts Legacy','Fortnite','Marvel','GTA','PlayStation','Netflix'].filter(w=>!cfg.wt.some(x=>x.toLowerCase()===w.toLowerCase())).map(w=>`<button type="button" data-w="${w}">+ ${w}</button>`).join(''));
 put($('settop'),S.topics.map(t=>check(t,cfg.top.includes(t),t)).join(''));
 $('setsrc').innerHTML=Object.keys(SRC).map(k=>{const r=S.rates[k]?.USD,a=S.nbp.USD;return `<label><input type="radio" name="src" value="${k}" ${k===cfg.src?'checked':''} ${k==='kan'&&!Object.keys(cfg.kan).length?'disabled':''}><span>${SRC[k][0]}<small>${SRC[k][1]}</small></span><span class="q">${k==='nbpa'?(a?num(a,4):'немає'):r?(k==='kan'&&cfg.kan.USD?'≈ ':'')+`<b class="inn">${num(r[1],4)}</b> / <b class="outt">${num(r[0],4)}</b>`:k==='kan'?'впиши нижче':'немає'}</span></label>`}).join('');
 $('kans').innerHTML=Object.entries(cfg.kan).map(([c,k])=>`<div class="chan"><span>${flag(c)}${c}: банк купує ${num(k.b,4)}, продає ${num(k.s,4)}<small>Вписано ${when(k.t)}. Зараз ≈ ${S.rates.kan?.[c]?num(S.rates.kan[c][0],4)+' і '+num(S.rates.kan[c][1],4):'…'}</small></span><button data-c="${c}" aria-label="Прибрати курс ${c}">Прибрати</button></div>`).join('');
 $('sidebox').hidden=cfg.src==='nbpa';
 for(const b of $('setside').children)b.setAttribute('aria-pressed',b.dataset.v===cfg.side);
 put($('chans'),cfg.ch.map((c,i)=>`<div class="chan">${esc(c)}${S.errors.includes(c)?' (не відкривається)':''}<label><input type="checkbox" data-all="${esc(c)}" ${cfg.all.includes(c)?'checked':''}>Усі новини</label><button data-i="${i}" aria-label="Прибрати ${esc(c)}">Прибрати</button></div>`).join(''));
 $('auto').checked=cfg.auto;$('note').checked=cfg.note;$('dign').checked=cfg.dig.length>0;$('digt').hidden=!cfg.dig.length;
 $('trans').checked=cfg.tr;$('hypeon').checked=cfg.hype;for(const k in PRIO)$('p'+k).checked=(cfg.prio??[]).includes(k);$('burst').checked=cfg.burst;$('quiet').checked=cfg.quiet.length>0;$('quiett').hidden=!cfg.quiet.length;$('hot').value=cfg.key;$('hotnote').hidden=!S.keyBusy;
 if(!$('quiett').contains(document.activeElement)){$('q1').value=cfg.quiet[0]??'23:00';$('q2').value=cfg.quiet[1]??'07:00'}
 $('wts').innerHTML=cfg.wt.map((w,i)=>`<div class="chan">${esc(w)}<button data-i="${i}" aria-label="Прибрати ${esc(w)}">Прибрати</button></div>`).join('');
 if(!$('digt').contains(document.activeElement))DIGS.forEach((x,i)=>$('dig'+(i+1)).value=cfg.dig.length?cfg.dig[i]??'':x)
 $('tastes').innerHTML=S.tastes.map(t=>`<div class="chan"><span>${esc(t.t)}<small class="${t.good?'gain':'loss'}">${t.good?'Дуже цікаво':'Не цікаво'}</small></span><button data-u="${esc(t.u)}" aria-label="Прибрати позначку: ${esc(t.t)}">Прибрати</button></div>`).join('')||'<p>Поки нічого не позначено. Потягни новину в стрічці вправо або вліво.</p>';
 $('learn').checked=learns();$('lrn').hidden=!opens.length;$('lrnn').textContent='Запам\'ятовано: '+pieces(opens.length);
 const src=[...S.sources,...cfg.ch.map(c=>({n:c,w:'Telegram-канал, рейтингу немає'}))];
 put($('setrel'),src.map(s=>`<div class="rel">${bars(s.n)}<span>${esc(s.n)}<small>${esc(s.w)}</small></span><select data-n="${esc(s.n)}" aria-label="Оцінка: ${esc(s.n)}"><option value="">Авто</option>${[3,2,1].map(v=>`<option value="${v}" ${cfg.rel[s.n]===v?'selected':''}>${LV[v]}</option>`).join('')}</select></div>`).join(''));
}
$('learn').onchange=e=>{localStorage.learn=e.target.checked?'1':'0';study();drawNews()};
$('lrnx').onclick=()=>{opens=[];keepOpens();study();drawNews();drawSet();$('learn').focus()};
$('tastes').onclick=e=>{const b=e.target.closest('[data-u]');if(b){const u=b.dataset.u,c=S.news.find(c=>c.items.some(i=>i.u===u));S.tastes=S.tastes.filter(t=>t.u!==u);if(c)c.mood=0;post({t:'taste',u,v:0});drawSet()}};
$('kc').innerHTML=['USD','EUR','GBP','CHF'].map(c=>`<option>${c}</option>`).join('');
$('kanform').onsubmit=e=>{e.preventDefault();
 const c=$('kc').value,b=parse($('kb').value),s=parse($('ks').value),bad=(m,i)=>{$('kannote').textContent=m;$(i).focus()};
 if(!b)return bad('Впиши курс, за яким банк купує, наприклад 4,1200.','kb');
 if(!s)return bad('Впиши курс, за яким банк продає, наприклад 4,1500.','ks');
 if(b>s)return bad('Купівля вища за продаж. Схоже, числа переплутані місцями.','kb');
 const w=S.rates.walu?.[c],m=w?(w[0]+w[1])/2:S.nbp[c];
 if(m&&(b<m*.9||s>m*1.1))return bad(`Числа далекі від ринку: зараз близько ${num(m,2)} zł. Перевір, чи це та валюта.`,'kb');
 cfg.kan[c]={b,s,m:0,t:new Date().toISOString()};cfg.src='kan';$('kb').value=$('ks').value='';save();$('kannote').textContent=`Готово. Тепер «Світ» рахує за курсом Kantor. Для точності вписуй нові числа, коли помітиш різницю.`};
$('kans').onclick=e=>{const b=e.target.closest('[data-c]');if(b){delete cfg.kan[b.dataset.c];if(!Object.keys(cfg.kan).length&&cfg.src==='kan')cfg.src='mill';$('kannote').textContent='';save()}};
const picked=(id,all)=>all.filter(v=>$(id).querySelector(`[value="${v}"]`).checked);
const again=(id,v)=>$(id).querySelector(`[value="${v}"]`).focus({preventScroll:true});
$('setcur').onchange=e=>{const v=e.target.value;cfg.cur=picked('setcur',Object.keys(CUR));if(sel&&sel!=='MY'&&!cfg.cur.includes(sel))sel=null;save();again('setcur',v)};
$('setreg').onchange=e=>{const v=e.target.value;cfg.reg=picked('setreg',Object.keys(S.regions));save();again('setreg',v)};
$('wtq').onclick=e=>{const b=e.target.closest('[data-w]');if(b){cfg.wt.push(b.dataset.w);save()}};
$('settop').onchange=e=>{const v=e.target.value;cfg.top=picked('settop',S.topics);save();again('settop',v)};
$('setsrc').onchange=e=>{const v=e.target.value;cfg.src=v;save();again('setsrc',v)};
$('setside').onclick=e=>{const b=e.target.closest('[data-v]');if(b){cfg.side=b.dataset.v;save()}};
$('auto').onchange=()=>{cfg.auto=$('auto').checked;save()};
$('note').onchange=()=>{cfg.note=$('note').checked;save()};
$('dign').onchange=()=>{cfg.dig=$('dign').checked?[...DIGS]:[];save()};
for(const k in PRIO)$('p'+k).onchange=()=>{cfg.prio=Object.keys(PRIO).filter(k=>$('p'+k).checked);save()};
$('hypeon').onchange=()=>{cfg.hype=$('hypeon').checked;save()};
$('trans').onchange=()=>{cfg.tr=$('trans').checked;save()};
$('burst').onchange=()=>{cfg.burst=$('burst').checked;save()};
$('hot').onchange=()=>{cfg.key=$('hot').value;save()};
$('quiet').onchange=()=>{cfg.quiet=$('quiet').checked?['23:00','07:00']:[];save()};
for(const i of ['q1','q2'])$(i).onblur=()=>{const v=[$('q1').value,$('q2').value];if(v.every(Boolean)&&v.join()!==cfg.quiet.join()){cfg.quiet=v;save()}};
$('addwt').onsubmit=e=>{e.preventDefault();const v=$('wt').value.trim();if(v.length<2)return $('wt').focus();if(!cfg.wt.some(w=>w.toLowerCase()===v.toLowerCase()))cfg.wt.push(v);$('wt').value='';save()};
$('wts').onclick=e=>{const b=e.target.closest('[data-i]');if(b){cfg.wt.splice(+b.dataset.i,1);save()}};
for(const i of ['dig1','dig2','dig3','dig4'])$(i).onblur=()=>{const v=DIGS.map((_,i)=>$('dig'+(i+1)).value).filter(Boolean);if(v.length&&[...new Set(v)].sort().join()!==cfg.dig.join()){cfg.dig=[...new Set(v)].sort();save()}};
$('setrel').onchange=e=>{const n=e.target.dataset.n,v=+e.target.value;if(v)cfg.rel[n]=v;else delete cfg.rel[n];save()};
$('addchan').onsubmit=e=>{e.preventDefault();const v=$('chan').value.trim().replace(/^(https?:\/\/)?t\.me\/(s\/)?/,'').replace(/^@/,'').replace(/[/?].*$/,'');if(!/^\w{3,64}$/.test(v)){$('chan').select();return}if(!cfg.ch.includes('@'+v))cfg.ch.push('@'+v);$('chan').value='';save()};
$('chans').onchange=e=>{const c=e.target.dataset.all;if(c){cfg.all=e.target.checked?[...cfg.all,c]:cfg.all.filter(x=>x!==c);save()}};
$('chans').onclick=e=>{const b=e.target.closest('[data-i]');if(b){const c=cfg.ch.splice(+b.dataset.i,1)[0];delete cfg.rel[c];save()}};
let cityTimer,found=[];
$('city').oninput=()=>{clearTimeout(cityTimer);const v=$('city').value.trim();$('cities').innerHTML='';if(v.length>1)cityTimer=setTimeout(()=>post({t:'city',q:v}),350)};
$('cities').onclick=e=>{const b=e.target.closest('[data-i]');if(b){const c=found[+b.dataset.i];cfg.city={name:c.name,lat:c.lat,lon:c.lon};$('cities').innerHTML='';$('city').value=c.name;save()}};

/* ---------- перекладач: окремий потік, щоб панель не гальмувала ---------- */
let trw=null,trIdle;
function translate(list){
 clearTimeout(trIdle);
 const end=m=>{post({t:'tr',...m});trIdle=setTimeout(()=>{trw?.terminate();trw=null},40000)}; // без роботи звільняємо пам'ять
 try{trw??=new Worker('tr/worker.js')}catch(e){return end({err:String(e)})}
 trw.onerror=e=>{trw?.terminate();trw=null;end({err:e.message||'не завантажився'})};
 trw.onmessage=e=>{const m=e.data;if(m.err){trw.terminate();trw=null;return end(m)}
  if(m.dead){trw.terminate();trw=null}
  const all=S?[...wideNews(),...S.digests.flatMap(d=>d.news),...S.saved,...kept].flatMap(c=>c.items).concat((S.trends??[]).flatMap(t=>t.news)):[];
  for(const r of m.list){for(const i of all)if(i.u===r.u)i[r.k==='t'?'uk':'ud']=r.x;
   // міняємо лише текст заголовка, щоб стрічка не стрибала
   if(r.k==='t'&&r.x&&cfg?.tr)for(const s of document.querySelectorAll('strong[data-tu]'))if(s.dataset.tu===r.u&&s.textContent!==r.x){s.textContent=s.closest('.story').querySelector('.verdict')?r.x.replace(CLAIM,''):r.x;const a=s.closest('.open-btn').querySelector('.age');if(!a.textContent.includes('переклад'))a.append(', переклад')}}
  if(cfg?.tr&&hy)drawHype();
  end({list:m.list})};
 trw.postMessage(list);
}

/* ---------- про що говорять: найчастіші запити в Google за добу ---------- */
let hy=null;
const HYF={PL:'PLN',UA:'UAH'},many=n=>n>=1e6?num(n/1e6,0)+' млн+':n>=1e3?num(n/1e3,0)+' тис.+':n+'+';
function drawHype(){
 const l=cfg.hype?S.trends??[]:[];$('hype').hidden=!!q||tab!=='Усі'||hr!==null||!l.length;if($('hype').hidden)return;
 const o=l.find(t=>t.g+t.q===hy);if(!o)hy=null;
 const x=$('hype').querySelector('.hyl')?.scrollLeft??0;
 put($('hype'),`<div class="hy"><span>Люди шукають</span><div class="hyl">${l.map(t=>`<button data-hy="${esc(t.g+t.q)}" aria-expanded="${t===o}" aria-pressed="${t===o}" title="${t.g==='PL'?'Польща':'Україна'}: ${many(t.n)} запитів">${flag(HYF[t.g])}${esc(t.q)} <small>${many(t.n)}</small></button>`).join('')}</div></div>${o?`<div class="hyn">${o.news.map(i=>`<button data-u="${esc(i.u)}"><b>${esc(tt(i))}</b><small>${esc(i.s)}</small></button>`).join('')}</div>`:''}`);
 const e=$('hype').querySelector('.hyl');if(e.scrollLeft!==x)e.scrollLeft=x;
}
$('hype').onclick=e=>{const u=e.target.closest('[data-u]');if(u)return openUrl(u.dataset.u);const b=e.target.closest('[data-hy]');if(b){const k=b.dataset.hy;hy=hy===k?null:k;drawHype();[...$('hype').querySelectorAll('[data-hy]')].find(x=>x.dataset.hy===k)?.focus({preventScroll:true});if(hy)enter($('hype').querySelector('.hyn'))}};
$('hype').addEventListener('wheel',e=>{const l=e.target.closest('.hyl');if(l&&!e.deltaX&&l.scrollWidth>l.clientWidth){const x=l.scrollLeft;l.scrollLeft+=e.deltaY;if(l.scrollLeft!==x)e.preventDefault()}},{passive:false});

/* ---------- пульс дня: скільки новин виходило щогодини ---------- */
let hr=null;const H=36e5,inHr=i=>{const t=+new Date(i.time);return t>=hr&&t<hr+H},hrName=t=>clock(t)+'–'+clock(t+H);
function drawPulse(l){
 const now=Math.floor(Date.now()/H)*H,n=Array(24).fill(0);for(const c of l)for(const i of c.items){const k=23-Math.round((now-Math.floor(new Date(i.time)/H)*H)/H);if(k>=0&&k<24)n[k]++}
 const max=Math.max(...n,1),p=n.map((v,i)=>[i*10+5,31-v/max*27]);let d='M0 '+p[0][1]+' L'+p[0].join(' ');for(let i=1;i<24;i++){const x=p[i][0]-5;d+=`C${x} ${p[i-1][1].toFixed(1)} ${x} ${p[i][1].toFixed(1)} ${p[i][0]} ${p[i][1].toFixed(1)}`}d+=' L240 '+p[23][1].toFixed(1);
 put($('wave'),`<svg viewBox="0 0 240 34" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${d} V34 H0 Z"/><path class="line" d="${d}"/></svg>`+n.map((v,i)=>{const t=now-(23-i)*H;return `<button data-h="${t}" aria-pressed="${hr===t}" aria-label="${hrName(t)}, ${pieces(v)}"></button>`}).join(''));
 waveLab();
}
const waveLab=b=>$('wlab').textContent=b?b.getAttribute('aria-label'):hr!==null?hrName(hr):'Пульс дня';
$('wave').onpointerover=$('wave').onfocusin=e=>{const b=e.target.closest('button');if(b)waveLab(b)};
$('wave').onpointerleave=()=>waveLab();$('wave').addEventListener('focusout',()=>waveLab());
$('wave').onclick=e=>{const b=e.target.closest('[data-h]');if(b){const h=+b.dataset.h;hr=hr===h?null:h;opened=null;shown=40;drawNews();enter($('list'));$('wave').querySelector(`[data-h="${h}"]`)?.focus({preventScroll:true})}};
$('tales').onclick=()=>tale(best());

/* ---------- історії: головне на весь екран ---------- */
let T=null;const LONG=9000;
// те саме правило, що й у дайджесті: більше видань вище, теми не повторюються поспіль
function best(){
 const pool=S.news.filter(c=>c.own&&!c.items[0].fc&&c.mood>=0&&c.top.some(t=>cfg.top.includes(t))&&!extra(c)&&(!onlyPlay(c)||wtHit(c))).map(c=>({c,s:3*c.own+cLevel(c)+2*c.hot+(c.heat>=100?1e3:0)+(photo(c)?2:0)+(c.mood>0?3:0)+(prio(c)?4:0)-(Date.now()-new Date(c.items[0].time))/H/3})),out=[];
 while(out.length<10&&pool.length){let b=0,bs=-1e9;pool.forEach((x,i)=>{const s=x.s-.8*out.filter(o=>o.top[0]===x.c.top[0]).length;if(s>bs){bs=s;b=i}});out.push(pool.splice(b,1)[0].c)}
 return out;
}
function tale(list){if(!list?.length)return;endTale();T={list,i:0,from:document.activeElement};$('tale').hidden=false;frame();move($('tale'),[{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'none'}],220);$('tale').focus()}
function endTale(){if(!T)return;const f=T.from;T.run?.cancel();T=null;$('tale').hidden=true;$('tale').innerHTML='';if(f?.isConnected)f.focus({preventScroll:true})}
// inert тут не годиться: браузер інколи лишає стрічку замкненою й після зняття. Історії закривають усе, тож досить утримати клавіатуру
document.addEventListener('focusin',e=>{if(T&&!e.target.closest('#tale'))$('tale').focus()});
function step(d){if(!T)return;const i=T.i+d;if(i>=T.list.length)return endTale();T.i=Math.max(0,i);frame()}
function frame(){
 const c=T.list[T.i],m=c.items.find(i=>level(i.s)===cLevel(c)),img=wide(m.img??photo(c)),src=S.news.some(x=>key(x)===key(c));T.run?.cancel();
 $('tale').innerHTML=`${img?`<img class="back" src="${esc(img)}" alt="" referrerpolicy="no-referrer"><div class="pict"><img src="${esc(img)}" alt="" referrerpolicy="no-referrer"></div>`:'<div class="nopic"></div>'}<button class="zone prev" data-go="-1" aria-label="Попередня"></button><button class="zone next" data-go="1" aria-label="Наступна"></button><div class="tbars" aria-hidden="true">${T.list.map((_,i)=>`<i><b style="transform:scaleX(${i<T.i?1:0})"></b></i>`).join('')}</div><button class="tx" data-go="0" aria-label="Закрити історії"><svg width="14" height="14" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M1 1l10 10M11 1L1 11"/></svg></button><div class="tbody"><p class="by">${ava(m)}<span class="who">${esc(m.s)}</span><small class="${fresh(m.time)}">${age(m.time)}</small></p>${c.hot&&src?`<b class="hotl${c.heat>=100?' max':''}">${FLAME}${hotLine(c)}</b>`:c.own>1?`<span class="own">Пишуть ${c.own} ${papers(c.own)}</span>`:''}<h2>${esc(tt(m))}</h2>${m.d?`<p class="d">${esc(td(m))}</p>`:''}<div class="tact"><button data-u="${esc(m.u)}">Читати повністю</button>${src?'<button data-feed>Показати в стрічці</button>':''}${markBtn(c)}</div></div>`;
 const go=[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}];move($('tale').querySelector('.tbody'),go,320);
 const pi=$('tale').querySelector('.pict img');if(pi){pi.onload=()=>pi.classList.toggle('small',pi.naturalWidth<480);pi.onerror=()=>{if(!pi.isConnected)return;$('tale').querySelector('.pict').className='nopic';$('tale').querySelector('.back')?.remove()};if(!calm.matches)pi.animate([{transform:'scale(1)'},{transform:'scale(1.07)'}],{duration:LONG+1500,fill:'forwards'})}
 const nx=T.list[T.i+1],ni=nx&&wide(nx.items.find(i=>level(i.s)===cLevel(nx)).img??photo(nx));if(ni){const x=new Image();x.referrerPolicy='no-referrer';x.src=ni}
 const bar=$('tale').querySelectorAll('.tbars b')[T.i];
 // без анімацій у Windows історії не гортаються самі
 if(calm.matches)bar.style.transform='none';else{T.run=bar.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:LONG,fill:'forwards'});T.run.onfinish=()=>step(1)}
}
const hold=on=>{const r=T?.run;if(r&&r.playState!=='finished')on?r.pause():r.play()};
$('tale').onpointerdown=e=>{hold(true);if(T)T.at=Date.now()};$('tale').onpointerup=$('tale').onpointercancel=()=>hold(false);
$('tale').onpointerover=e=>{if(e.target.closest('.tbody'))hold(true)};$('tale').onpointerout=e=>{if(e.target.closest('.tbody')&&!e.relatedTarget?.closest?.('.tbody'))hold(false)};
$('tale').onclick=e=>{if(!T)return;const c=T.list[T.i],g=e.target.closest('[data-go]');
 if(g){const d=+g.dataset.go;if(!d)return endTale();if(e.detail&&Date.now()-T.at>400)return;return step(d)} // довге натискання лише зупиняє час
 const u=e.target.closest('[data-u]');if(u){opensAdd(withLink(u.dataset.u),2);return openUrl(u.dataset.u)}
 const mk=e.target.closest('[data-mark]');if(mk)return mark(mk,c);
 if(e.target.closest('[data-feed]')){endTale();jump({to:'card',v:key(c)})}};
function taleKey(e){if(e.key==='Escape')endTale();else if(e.key==='ArrowRight')step(1);else if(e.key==='ArrowLeft')step(-1);else if(e.key===' '&&!e.target.closest('.tact')){e.preventDefault();hold(T.run?.playState==='running')}}

/* ---------- карта подій ---------- */
// межі трьох карт: довгота, широта, наскільки витягнуто по висоті
const LAND={ua:{lon0:21.4,lon1:41,lat1:52.8,lat0:44,k:1.5},eu:{lon0:-12,lon1:48,lat1:61,lat0:36.5,k:1.55},w:{lon0:-170,lon1:180,lat1:75,lat0:-55,k:1.1}};
let spot=null,kd=null;const placed=new Map(),sorts=new Map();
// що сталося: вид події та чи це удар. Лише за заголовком, щоб не вгадувати з дрібниць у тексті
function kind(c){
 const k=key(c)+(c.items[0].uk??'');if(sorts.has(k))return sorts.get(k);
 const l=c.items.slice(0,3).map(i=>(i.uk||i.t).replace(/[’ʼ]/g,"'")),t=l.join(' . '),hit=l.some(t=>STRIKE.test(t)&&!CALM.test(t)),biz=l.some(t=>BIZ.test(t)),dull=biz||l.some(t=>CALM.test(t));
 const x=KINDS.find(x=>x[0]==='war'?hit:(hit||!dull||x[0]==='space'||x[0]==='protest'||x[0]==='ship'&&!biz)&&x[3].test(t)),r=x?{x,hit:hit&&x[0]!=='space'}:null;
 if(sorts.size>4000)sorts.clear();sorts.set(k,r);return r;
}
const icon=x=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${x[4]}"/></svg>`;
// місце шукаємо в заголовку: спершу місто, тоді країну, тоді людину чи установу; якщо там нічого, то в описі
const TIER={};for(const n of [1,2,3])TIER[n]=new RegExp(PLACES.filter(p=>p[3]===n).map(p=>p[4].source).join('|'),'iu');
// місця для карти рахуємо наперед малими порціями, щоб вона відкривалася без паузи
let warming=0;
function warm(i=0){clearTimeout(warming);const t=performance.now(),l=wideNews();for(;i<l.length;i++){if(performance.now()-t>6){warming=setTimeout(warm,30,i);return}place(l[i]);kind(l[i])}}
function place(c){
 const k=key(c)+(c.items[0].uk??'');if(placed.has(k))return placed.get(k);
 const IN=/(?<!\p{L})(в|у|на|по|під|біля|поблизу|неподалік|над|in|w|we|na|pod|near)\s+$/iu;
 const find=(s,tiers,near)=>{for(const n of tiers){if(!TIER[n].test(s))continue;let b=null,at=1e9;for(const p of PLACES)if(p[3]===n){let i=s.search(p[4]);if(near&&i>=0&&!IN.test(s.slice(0,i))){i=-1;for(const m of s.matchAll(new RegExp(p[4].source,'giu')))if(IN.test(s.slice(0,m.index))){i=m.index;break}}if(i>=0&&i<at){at=i;b=p}}if(b)return b}return null};
 const l=c.items.slice(0,3),h=l.map(i=>(i.uk||'')+' '+i.t).join(' '),city=find(h,[1],1)??find(h,[1]),land=find(h,[2],1);
 // столиця в заголовку часто означає владу: «Москва заперечує атаку в Сербії»
 const OWN={'Москва':'Росія','Вашингтон':'США','Київ':'Україна','Варшава':'Польща','Брюссель':'ЄС'};
 const r=(city&&!(land&&OWN[city[0]]&&OWN[city[0]]!==land[0]&&!find(h,[1],1))?city:land)??find(h,[2,3])??find(l.map(i=>(i.ud||'')+' '+i.d).join(' '),[1,2]);
 // «атака РФ» майже завжди про Україну, а не про місце в самій Росії
 const all=l.map(i=>(i.uk||'')+' '+i.t+' '+(i.ud||i.d||'')).join(' ');
 const p=r?.[0]==='Росія'&&/атак|атакув|обстр|удар|вдарил|ракет|дрон|шахед|strike|missile|attack/iu.test(all)&&!/(?<!\p{L})(в|у|по|на|всередині)\s+(росії|рф|російськ\p{L}*\s+(нпз|завод|порт|аеродром|нафт))/iu.test(all)?PLACES.find(x=>x[0]==='Україна'):r;
 if(placed.size>4000)placed.clear();placed.set(k,p);return p;
}
function drawMap(){
 const held=document.activeElement?.dataset?.pl;lead=null;const v=LAND[localStorage.mv]?localStorage.mv:'eu',V=LAND[v],day=Date.now()-24*H,at=new Map(),cnt={};let none=0;
 for(const c of wideNews()){if(noped(c)||c.items[0].fc||extra(c)||onlyPlay(c)||new Date(c.items[0].time)<day||c.top.length&&!c.top.some(t=>cfg.top.includes(t)))continue;
  const p=place(c);if(!p){none++;continue}const e=kind(c);if(e)cnt[e.x[0]]=(cnt[e.x[0]]??0)+1;if(kd&&e?.x[0]!==kd)continue;const n=at.get(p[0])??{p,l:[],s:new Set(),hot:0,e:{}};n.l.push(c);if(e){const o=n.e[e.x[0]]??={x:e.x,n:0,hit:0};o.n+=c.own+3*c.hot;o.hit+=e.hit?1:0}c.items.forEach(i=>n.s.add(i.s));n.hot=Math.max(n.hot,c.hot);at.set(p[0],n)}
 const inside=n=>n.p[1]<V.lat1&&n.p[1]>V.lat0&&n.p[2]>V.lon0&&n.p[2]<V.lon1,all=[...at.values()].sort((a,b)=>b.s.size-a.s.size||b.l.length-a.l.length),now=all.filter(inside),out=all.length-now.length;
 const w=$('list').clientWidth||820,h=w*(V.lat1-V.lat0)/(V.lon1-V.lon0)*V.k,X=n=>(n.p[2]-V.lon0)/(V.lon1-V.lon0),Y=n=>(V.lat1-n.p[1])/(V.lat1-V.lat0),put=[];for(const n of now)n.k=Object.values(n.e).sort((a,b)=>b.n-a.n)[0];
 // де значкам тісно, лишається важливіший, решта стають крапками свого кольору
 for(const n of now.filter(n=>n.k).sort((a,b)=>(b.p[0]===spot)-(a.p[0]===spot)||b.hot-a.hot||b.k.n-a.k.n)){const x=X(n)*w,y=Y(n)*h;n.mini=put.some(p=>Math.hypot(p[0]-x,p[1]-y)<21);if(!n.mini)put.push([x,y])}
 const boxes=now.map(n=>{const q=n.k&&!n.mini?10:5;return [X(n)*w-q,Y(n)*h-q,X(n)*w+q,Y(n)*h+q,n]});
 for(const n of now){n.r=Math.min(15,4+1.9*Math.sqrt(n.s.size));const x=X(n)*w,y=Y(n)*h,tw=n.p[0].length*7.6+8,o=n.k&&!n.mini?11:n.r*.5,b=[x-tw/2,y+o,x+tw/2,y+o+17];n.lab=b[0]>0&&b[2]<w&&b[3]<h&&!boxes.some(o=>o[4]!==n&&b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);if(n.lab)boxes.push(b)}
 if(spot&&!at.has(spot))spot=null;const on=spot&&at.get(spot),evs=kd&&!on?all.flatMap(n=>n.l):null,rank=(a,b)=>b.hot-a.hot||!!kind(b)-!!kind(a)||b.own-a.own||new Date(b.items[0].time)-new Date(a.items[0].time),K=KINDS.find(x=>x[0]===kd);
 paint(`<div class="seg"><button data-mv="ua" aria-pressed="${v==='ua'}">Україна</button><button data-mv="eu" aria-pressed="${v==='eu'}">Європа</button><button data-mv="w" aria-pressed="${v==='w'}">Світ</button></div><button id="filmgo">${PLAYI}Події у світі<small>остання доба на карті</small></button><div class="map" style="height:${Math.round(h)}px"><canvas></canvas>${now.map(n=>`<button class="pt${n.k?' ev k-'+n.k.x[0]+(n.mini?' mini':n.k.hit?' hit':''):''}${n.hot?' hot':''}${n.lab?'':' nolab'}" data-pl="${esc(n.p[0])}" aria-pressed="${spot===n.p[0]}" style="left:${(X(n)*100).toFixed(2)}%;top:${(Y(n)*100).toFixed(2)}%;--r:${n.r.toFixed(1)}px${n.k?';--c:'+(n.k.hit?'#ff5a3c':n.k.x[2]):''}" aria-label="${esc(n.p[0])}, ${pieces(n.l.length)}${n.k?', '+n.k.x[1].toLowerCase():''}"><i></i>${n.k?`<b><em>${icon(n.k.x)}</em></b>`:''}<span>${esc(n.p[0])}</span></button>`).join('')}</div>${Object.keys(cnt).length?`<div class="kinds" role="group" aria-label="Види подій">${KINDS.filter(x=>cnt[x[0]]||kd===x[0]).map(x=>`<button data-kd="${x[0]}" aria-pressed="${kd===x[0]}" style="--c:${x[2]}">${icon(x)}${x[1]} <small>${cnt[x[0]]??0}</small></button>`).join('')}</div>`:''}`
  +(on?`<h3 class="prh">${esc(spot)} <small>${pieces(on.l.length)} за добу</small></h3>`+on.l.sort(rank).slice(0,40).map(card).join(''):evs?`<h3 class="prh">${K[1]} <small>${pieces(evs.length)} за добу</small></h3>`+evs.sort(rank).slice(0,40).map(card).join(''):S.news.length?`<p class="tip">Значок показує, що сталося, червоний означає удар чи атаку. Натисни на місце, щоб побачити новини, або на вид події, щоб лишити тільки такі.${out?` Ще місць поза цією картою: ${out}.`:''}</p>`:'<p class="empty">Новини ще завантажуються.</p>'));
 if(held&&!document.activeElement?.dataset?.pl)[...$('list').querySelectorAll('[data-pl]')].find(b=>b.dataset.pl===held)?.focus({preventScroll:true});
 $('upd').textContent=`Місце й вид події програма вгадує із заголовка, тож інколи помиляється. Без місця: ${pieces(none)}.`;
 drawGeo($('list').querySelector('canvas'),w,h,{x:(V.lon0+V.lon1)/2,y:(V.lat0+V.lat1)/2,L:V.lon1-V.lon0,k:V.k},now.map(n=>({x:X(n)*w,y:Y(n)*h,r:18+n.r*3,c:n.hot?'rgba(255,85,60,.9)':'rgba(110,185,255,.75)'})).sort((a,b)=>a.r-b.r),true);
}

/* ---------- зв'язок із програмою ---------- */
// куди веде натиснуте сповіщення
function jump(m){
 endTale();endFilm();if(m.to==='digest'){tab=DG;sayOn=false;dig=0;opened=null;view('feed');drawNews();$('feed').scrollTop=0;if(S.digests[0])tale(S.digests[0].news)}
 else if(m.to==='q'){$('q').value=q=m.v;go('Усі')}
 else if(m.to==='cur'){sel=m.v;drawInfo()}
 else if(m.to==='card'){$('q').value=q='';go('Усі');const c=S.news.find(c=>c.items.some(i=>i.u===m.v));if(!c)return;opened=key(c);const at=()=>[...$('list').querySelectorAll('[data-k]')].find(x=>x.dataset.k===opened);drawNews();while(!at()&&$('more')){shown+=40;drawNews()}at()?.closest('.story').scrollIntoView({block:'start'})}
}
function draw(){if(drag?.under||busy){late=true;return}drawInfo();drawNews();if(!$('settings').hidden)drawSet()}
window.chrome.webview.addEventListener('message',e=>{
 const m=e.data;
 if(m.t==='state'){
  if(cfg&&(m.cfg.rev??0)<(cfg.rev??0))m.cfg=cfg;
  S=m;cfg=m.cfg;work();if(!opened)study();clearTimeout(warming);warming=setTimeout(warm,1500);
  // не перемальовуємо форму, поки людина в неї пише
  const a=document.activeElement,typing=['ba','bp','bc','alv','aldir'].includes(a?.id);
  if(typing&&!busy&&!drag?.under){drawNews()}else draw();
 }else if(m.t==='cities'){
  if($('city').value.trim()!==m.q)return;
  found=m.list;$('cities').innerHTML=found.map((c,i)=>`<button data-i="${i}">${esc(c.name)} <small>${esc(c.where)}</small></button>`).join('')||'<p>Такого міста не знайдено. Перевір назву.</p>';
 }else if(m.t==='go'){if(S)jump(m);
 }else if(m.t==='tr'){translate(m.list);
 }else if(m.t==='texts'){texts=m.v;if(opened&&S&&!drag&&!busy){const e=[...$('list').querySelectorAll('[data-k]')].find(x=>x.dataset.k===opened)?.closest('.story'),h=e?.getBoundingClientRect().height;drawNews();const n=[...$('list').querySelectorAll('[data-k]')].find(x=>x.dataset.k===opened)?.closest('.story');if(h&&n)grow(n,h)}
 }else if(m.t==='copyfail'){delete localStorage.asked;drawNews();$('list').querySelectorAll('.check small').forEach(x=>{const e=x.closest('#list>*');if(e)e._h=null;x.textContent='Не вдалося скопіювати: буфер зайнятий іншою програмою. Спробуй ще раз.'});
 }else if(m.t==='hide'){endTale();$('panel').classList.remove('in');
 }else if(m.t==='shown'){$('panel').classList.add('in');live();if(S&&!drag&&!busy&&!folding&&!opened)drawNews()} // час на картках міг застаріти
});
addEventListener('keydown',e=>{if(F)return filmKey(e);if(T)return taleKey(e);if(e.key==='Escape')post({t:'close'})});
setInterval(()=>{if(S&&!document.hidden&&$('settings').hidden&&$('feed').scrollTop<50&&!opened&&!drag&&!busy)drawNews()},60000);
post({t:'ready'});
