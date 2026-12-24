// Читання новини всередині «Світу»: однаково в Windows і на телефоні. svitRead(m,out): m={u,tr:1 оригінал|2 переклад,site:1 кнопка «на сайт»}, out(u) відкриває адресу в браузері
(()=>{
let out;
// ---------- стаття прямо у «Світі» ----------
// ці сайти дозволяють показувати себе всередині інших сторінок (перевірено 23.12.2026), решта забороняє
const INSIDE=['lb.ua','itc.ua','rmf24.pl','antyweb.pl','defence24.pl','oko.press','pravda.com.ua','rp.pl','inpoland.net.pl','radiosvoboda.org','epravda.com.ua','gry-online.pl','mezha.ua','mezha.media','mezha.net','playua.net','naszwybir.pl','ukrainianinpoland.pl','demagog.org.pl','notesfrompoland.com'];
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
 const name=svitArticle(u,true,inside)?.name??new URL(u).hostname.replace(/^www\./,''),r=sheet(name,'<div class="rb"><p><i class="spin"></i> Завантажую статтю…</p></div>');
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
 b.insertAdjacentHTML('beforeend',a.more);b.addEventListener('click',e=>{const x=e.target.closest('[data-u]');if(x)svitRead({u:x.dataset.u},out)});return true}
addEventListener('keydown',e=>{if(e.key==='Escape'&&shut){e.stopPropagation();shut()}},true);
window.svitRead=(m,o)=>{out=o;if(!/^https?:/.test(m.u))return;if(!m.site&&(m.tr===2||!inside(m.u))&&text(m.u,m.tr===1))return;if(m.tr===2)return out(gt(m.u));if(inside(m.u))return read(m.u,m.tr===1);out(m.u)};
})();
