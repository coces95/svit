'use strict';
/* ---------- карта: суша дрібними крапками, береги й кордони лініями ---------- */
let geo=null;
function geoLoad(){
 if(geo)return geo;
 const arcs=GEO.a.map(a=>{const p=[];let x=0,y=0;for(let i=1;i<a.length;i+=2){x+=a[i];y+=a[i+1];p.push(x/GEO.q,-y/GEO.q)}return {k:a[0],p}});
 const box=l=>{let b=[1e9,1e9,-1e9,-1e9];for(const p of l)for(let i=0;i<p.length;i+=2){b[0]=Math.min(b[0],p[i]);b[1]=Math.min(b[1],p[i+1]);b[2]=Math.max(b[2],p[i]);b[3]=Math.max(b[3],p[i+1])}return b};
 const lines=arcs.filter(a=>a.k).map(a=>{const d=new Path2D();d.moveTo(a.p[0],a.p[1]);for(let i=2;i<a.p.length;i+=2)d.lineTo(a.p[i],a.p[i+1]);return {k:a.k,d,b:box([a.p])}});
 const lands=GEO.c.map(([c,rs])=>{const d=new Path2D(),used=[];for(const r of rs){let first=true;for(const j of r){const a=arcs[j<0?~j:j].p,n=a.length/2;used.push(a);for(let i=0;i<n;i++){const q=(j<0?n-1-i:i)*2;first?d.moveTo(a[q],a[q+1]):d.lineTo(a[q],a[q+1]);first=false}}d.closePath()}return {c,d,b:box(used)}});
 return geo={lines,lands};
}
// c: центр x,y (довгота, широта), L скільки градусів завширшки, k наскільки витягнуто по висоті
const geoX=(c,w,lon)=>(lon-c.x)/c.L*w+w/2,geoY=(c,w,h,lat)=>h/2-(lat-c.y)*c.k/c.L*w;
let dotTile=null;
function drawGeo(cv,w,h,c,glows,ua){
 const {lines,lands}=geoLoad(),z=devicePixelRatio,g=cv.getContext('2d'),W=Math.round(w*z),H=Math.round(h*z);
 if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
 const sx=w/c.L*z,sy=sx*c.k,ox=W/2-c.x*sx,oy=H/2+c.y*sy,seen=b=>b[2]*sx+ox>0&&b[0]*sx+ox<W&&b[3]*sy+oy>0&&b[1]*sy+oy<H;
 g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.clearRect(0,0,W,H);
 g.setTransform(sx,0,0,sy,ox,oy);
 for(const l of lands)if(seen(l.b)){g.fillStyle=ua&&l.c==='UKR'?'#8b8b8b':'#565656';g.fill(l.d,'evenodd')}
 g.setTransform(1,0,0,1,0,0);
 // світло навколо подій лягає лише на крапки суші
 g.globalCompositeOperation='source-atop';
 for(const o of glows){const x=o.x*z,y=o.y*z,r=o.r*z,q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,o.c);q.addColorStop(1,o.c.replace(/[\d.]+\)$/,'0)'));g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r)}
 const t=Math.max(3,Math.round(4.200*z));
 if(dotTile?.width!==t){dotTile=new OffscreenCanvas(t,t);const q=dotTile.getContext('2d');q.fillStyle='#fff';q.beginPath();q.arc(t/2,t/2,Math.max(.7,.8*z),0,7);q.fill()}
 const p=g.createPattern(dotTile,'repeat');p.setTransform(new DOMMatrix([1,0,0,1,ox%t,oy%t]));
 g.globalCompositeOperation='destination-in';g.fillStyle=p;g.fillRect(0,0,W,H);
 g.globalCompositeOperation='source-over';g.lineJoin='round';
 const m=new DOMMatrix([sx,0,0,sy,ox,oy]);
 for(const [k,col,lw] of [[1,'rgba(255,255,255,.26)',.7],[2,'rgba(255,255,255,.5)',.8]]){const d=new Path2D();for(const l of lines)if(l.k===k&&seen(l.b))d.addPath(l.d,m);g.strokeStyle=col;g.lineWidth=lw*z;g.stroke(d)}
}

/* ---------- фільм: остання доба на карті ---------- */
let F=null;
const GO=1100,STAY=2900,BIG=/^(Росія|США|Китай|Канада|Австралія|Бразилія|Індія|Гренландія|Аргентина|Казахстан)$/;
const WORLD={x:12,y:22,L:300,k:1.150};
const shotOf=p=>{const L=BIG.test(p[0])?75:p[3]===1?17:p[3]===2?32:20;return {x:p[2],y:p[1],L,k:Math.min(2.200,1/Math.cos(p[1]*Math.PI/180))}};
// вибираємо найважливіше, але так, щоб одне місто чи країна не зайняли весь фільм
function filmPick(){
 const day=Date.now()-24*H,all=[];
 for(const c of wideNews()){if(noped(c)||c.items[0].fc||extra(c)||c.top.length&&!c.top.some(t=>cfg.top.includes(t)))continue;
  const p=place(c),e=kind(c),t=Math.min(...c.items.map(i=>+new Date(i.time)));if(!p||!e||t<day||kd&&e.x[0]!==kd)continue;
  all.push({c,p,e,t,s:3*c.own+6*c.hot+(e.hit?2:0)+(photo(c)?1:0)+cLevel(c)*.5})}
 const pool=[...all],ev=[],near=(a,b)=>Math.hypot(a[1]-b[1],a[2]-b[2])<9;
 while(ev.length<16&&pool.length){let b=0,bs=-1e9;pool.forEach((x,i)=>{const s=x.s-ev.reduce((n,o)=>n+(o.p[0]===x.p[0]?9:near(o.p,x.p)?2.500:0)+(o.e.x[0]===x.e.x[0]?.6:0),0);if(s>bs){bs=s;b=i}});ev.push(pool.splice(b,1)[0])}
 return {all:all.sort((a,b)=>a.t-b.t),ev:ev.sort((a,b)=>a.t-b.t),day};
}
const eventsN=n=>n+' '+(n%10===1&&n%100!==11?'подія':n%10>1&&n%10<5&&(n%100<12||n%100>14)?'події':'подій');
const CROSS='<svg width="14" height="14" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M1 1l10 10M11 1L1 11"/></svg>';
const PLAYI='<svg width="13" height="14" viewBox="0 0 13 14" fill="currentColor"><path d="M2 1.300v11.400a.8.8 0 0 0 1.200.7l9-5.700a.8.8 0 0 0 0-1.400l-9-5.700A.8.8 0 0 0 2 1.300z"/></svg>',PAUSEI='<svg width="13" height="14" viewBox="0 0 13 14" fill="currentColor"><rect x="1.500" y="1" width="3.500" height="12" rx="1"/><rect x="8" y="1" width="3.500" height="12" rx="1"/></svg>';
function film(){
 endFilm();const r=filmPick();if(!r.ev.length)return;
 F={...r,i:-1,at:0,cam:{...WORLD},from:{...WORLD},to:WORLD,on:true,now:r.day,t0:r.day,t1:r.day,back:document.activeElement};
 const el=$('film');el.hidden=false;
 el.innerHTML=`<div class="fstage"><canvas></canvas><canvas></canvas><div class="fhead"><b id="fclock"></b><span id="fcount"></span></div><button class="tx" data-f="x" aria-label="Закрити">${CROSS}</button></div><div class="fbar" aria-hidden="true"><i></i>${r.ev.map(e=>`<s style="left:${((e.t-r.day)/(24*H)*100).toFixed(2)}%;--c:${e.e.hit?'#ff5a3c':e.e.x[2]}"></s>`).join('')}</div><div class="fcap" id="fcap" aria-live="polite"></div><div class="fctl"><button data-f="-1" aria-label="Попередня подія">‹</button><button data-f="p" id="fplay"></button><button data-f="1" aria-label="Наступна подія">›</button></div>`;
 move(el,[{opacity:0,transform:'scale(.97)'},{opacity:1,transform:'none'}],240);el.focus();filmPlay(true);filmGo(0);
 F.raf=requestAnimationFrame(filmTick);
}
function endFilm(){if(!F)return;const b=F.back;cancelAnimationFrame(F.raf);F=null;$('film').hidden=true;$('film').innerHTML='';if(b?.isConnected)b.focus({preventScroll:true});else $('filmgo')?.focus({preventScroll:true})}
function filmPlay(on){F.on=on;F.last=0;$('fplay').innerHTML=on?PAUSEI:PLAYI;$('fplay').setAttribute('aria-label',on?'Зупинити':'Продовжити')}
function filmGo(i){
 i=Math.max(0,Math.min(F.ev.length,i));F.i=i;F.at=0;F.base='';F.from={...F.cam};F.t0=F.now;F.shown=false;
 const e=F.ev[i];F.to=e?shotOf(e.p):WORLD;F.t1=e?e.t:Date.now();
}
function filmCap(){
 const e=F.ev[F.i],cap=$('fcap');F.shown=true;
 if(!e){const by={};F.all.forEach(a=>by[a.e.x[0]]=(by[a.e.x[0]]??0)+1);
  cap.innerHTML=`<h2>За добу: ${eventsN(F.all.length)}</h2><p class="fkinds">${KINDS.filter(x=>by[x[0]]).map(x=>`<span style="--c:${x[2]}">${icon(x)}${x[1]} <small>${by[x[0]]}</small></span>`).join('')}</p><div class="tact"><button data-f="again">Ще раз</button><button data-f="x">До карти</button></div>`;filmPlay(false)}
 else{const m=e.c.items.find(i=>level(i.s)===cLevel(e.c))??e.c.items[0],img=wide(m.img??photo(e.c));
  cap.innerHTML=`<div class="ftxt"><p class="fkind" style="--c:${e.e.hit?'#ff5a3c':e.e.x[2]}">${icon(e.e.x)}<b>${esc(e.p[0])}</b><span>${e.e.x[1]}</span></p><h2>${esc(tt(m))}</h2><p class="by">${ava(m)}<span class="who">${esc(m.s)}</span>${e.c.own>1?`<small>і ще ${e.c.own-1}</small>`:''}</p><div class="tact"><button data-u="${esc(m.u)}">Читати повністю</button><button data-f="card">Показати в стрічці</button></div></div>${img?`<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">`:''}`;
  const im=cap.querySelector(':scope>img');if(im)im.onerror=()=>im.remove()}
 move(cap,[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],320);
}
function filmTick(now){
 if(!F)return;F.raf=requestAnimationFrame(filmTick);
 const dt=F.last?Math.min(100,now-F.last):0;F.last=now;
 const go=calm.matches?1:GO,moving=F.at<go;if(F.on||moving)F.at+=dt; // переїзд закінчуємо навіть на паузі
 const u=Math.min(1,F.at/go),k=u*u*(3-2*u),a=F.from,b=F.to,far=Math.hypot(a.x-b.x,a.y-b.y);
 // між далекими місцями камера спершу відлітає, потім знову наближається
 const lift=Math.max(1,Math.min(6,far*1.500/Math.max(a.L,b.L)));
 F.cam={x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,k:a.k+(b.k-a.k)*k,L:Math.min(300,Math.exp(Math.log(a.L)+(Math.log(b.L)-Math.log(a.L))*k)*(1+(lift-1)*Math.sin(Math.PI*k)))};
 F.now=F.t0+(F.t1-F.t0)*k;
 if(!F.shown&&u>.65)filmCap();
 filmDraw(u);
 if(F&&F.on&&F.at>go+STAY&&F.i<F.ev.length)filmGo(F.i+1);
}
function filmDraw(u){
 const st=$('film').querySelector('.fstage'),[bg,top]=st.querySelectorAll('canvas'),w=st.clientWidth,h=st.clientHeight,c=F.cam,z=devicePixelRatio,e=F.ev[F.i];
 const mark=[c.x,c.y,c.L,w,h].map(n=>n.toFixed(3)).join();
 if(mark!==F.base){F.base=mark;drawGeo(bg,w,h,c,e?[{x:geoX(c,w,e.p[2]),y:geoY(c,w,h,e.p[1]),r:Math.min(w,h)*.42,c:e.e.hit?'rgba(255,90,60,.85)':'rgba(110,185,255,.75)'}]:[],true)}
 const g=top.getContext('2d'),W=Math.round(w*z),H2=Math.round(h*z);if(top.width!==W||top.height!==H2){top.width=W;top.height=H2}
 g.setTransform(z,0,0,z,0,0);g.clearRect(0,0,w,h);let n=0;
 for(const o of F.all){if(o.t>F.now+1000)break;n++;if(o===e)continue;const x=geoX(c,w,o.p[2]),y=geoY(c,w,h,o.p[1]);if(x<-9||y<-9||x>w+9||y>h+9)continue;
  const age=(F.now-o.t)/H;g.globalAlpha=.9;g.fillStyle=o.e.hit?'#ff5a3c':o.e.x[2];g.beginPath();g.arc(x,y,2.300+Math.max(0,3-age*2),0,7);g.fill()}
 g.globalAlpha=1;
 if(e&&u>.55){const x=geoX(c,w,e.p[2]),y=geoY(c,w,h,e.p[1]),col=e.e.hit?'#ff5a3c':e.e.x[2],pop=calm.matches?1:Math.min(1,(u-.55)/.45),ph=F.at/1700%1;
  if(!calm.matches)for(const q of [ph,(ph+.5)%1]){g.globalAlpha=(1-q)*.8*pop;g.strokeStyle=col;g.lineWidth=2;g.beginPath();g.arc(x,y,18+q*46,0,7);g.stroke()}
  g.globalAlpha=pop;const r=18*(.6+.4*pop);g.fillStyle='#1b1b1b';g.beginPath();g.arc(x,y,r,0,7);g.fill();g.strokeStyle=col;g.lineWidth=2;g.stroke();
  g.save();g.translate(x-11,y-11);g.scale(22/24,22/24);const d=new Path2D(e.e.x[4]);g.lineWidth=1.700;g.lineJoin=g.lineCap='round';g.globalAlpha=.3*pop;g.fillStyle=col;g.fill(d);g.globalAlpha=pop;g.stroke(d);g.restore();
  g.font='600 17px "Segoe UI Variable Text","Segoe UI",sans-serif';g.textAlign='center';g.shadowColor='#000';g.shadowBlur=6;g.fillStyle='#fff';g.fillText(e.p[0],x,y+42);g.shadowBlur=0;g.globalAlpha=1}
 const d=new Date(F.now),tx=(d.toDateString()===new Date().toDateString()?'Сьогодні ':'Учора ')+clock(d),ct=eventsN(n);
 if($('fclock').textContent!==tx)$('fclock').textContent=tx;if($('fcount').textContent!==ct)$('fcount').textContent=ct;
 $('film').querySelector('.fbar i').style.transform=`scaleX(${Math.max(0,Math.min(1,(F.now-F.day)/(24*H))).toFixed(4)})`;
}
function filmAct(v){
 if(v==='x')return endFilm();
 if(v==='again'){F.now=F.day;filmPlay(true);return filmGo(0)}
 if(v==='card'){const u=key(F.ev[F.i].c);endFilm();return jump({to:'card',v:u})}
 if(v==='p'){if(F.i>=F.ev.length)return filmAct('again');return filmPlay(!F.on)}
 if(+v>0&&F.i>=F.ev.length)return;
 const i=F.i+ +v;if(+v<0)F.now=i>0?F.ev[i-1].t:F.day;filmGo(i);if(F.i<F.ev.length&&!F.on&&+v<0)F.last=0;
}
function filmKey(e){if(e.key==='Escape')filmAct('x');else if(e.key==='ArrowRight')filmAct('1');else if(e.key==='ArrowLeft')filmAct('-1');else if(e.key===' '&&!e.target.closest('button')){e.preventDefault();filmAct('p')}}
{const el=document.getElementById('film');
el.onclick=e=>{if(!F)return;const u=e.target.closest('[data-u]');if(u){filmPlay(false);return post({t:'open',u:u.dataset.u})}
 const b=e.target.closest('[data-f]');if(b)return filmAct(b.dataset.f);if(e.target.closest('.fstage')&&F.i<F.ev.length)filmAct('p')};
document.addEventListener('focusin',e=>{if(F&&!e.target.closest('#film'))el.focus()})}
