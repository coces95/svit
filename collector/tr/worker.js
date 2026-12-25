'use strict';
/* Перекладач Mozilla (Bergamot, ліцензія MPL-2.0). Працює на цьому комп'ютері, тексти нікуди не надсилає.
   Прямих моделей з польської та російської на українську немає, тому перекладаємо через англійську. */
importScripts('bergamot.js');
const file=async n=>{const r=await fetch(n);if(!r.ok)throw new Error(n+' '+r.status);return r.arrayBuffer()};
const CONFIG=Object.entries({'beam-size':1,normalize:'1.0','word-penalty':0,'max-length-break':128,'mini-batch-words':1024,workspace:128,'max-length-factor':'2.0','skip-cost':true,'cpu-threads':0,quiet:true,'quiet-translation':true,'gemm-precision':'int8shiftAlphaAll',alignment:'soft'}).reduce((s,[k,v])=>s+'            '+k+': '+v+'\n','\n')+'            ';
let engine;
const models={};
const start=()=>engine??=(async()=>{
 const wasmBinary=await file('bergamot.wasm');
 const B=await new Promise((ok,no)=>{const m=loadBergamot({INITIAL_MEMORY:41943040,print:()=>{},onAbort:()=>no(new Error('перекладач не запустився')),onRuntimeInitialized:()=>setTimeout(()=>ok(m)),wasmBinary})});
 return {B,service:new B.BlockingService({cacheSize:0})};
})();
const model=(a,b)=>models[a+b]??=(async()=>{
 const {B}=await start(),[m,l,v]=await Promise.all(['model','lex','vocab'].map(x=>file(a+b+'.'+x)));
 const put=(buf,align)=>{const x=new B.AlignedMemory(buf.byteLength,align);x.getByteArrayView().set(new Uint8Array(buf));return x};
 const list=new B.AlignedMemoryList();list.push_back(put(v,64));
 return new B.TranslationModel(a,b,CONFIG,put(m,256),put(l,64),list,null);
})();
/* Слова, які переклад через англійську губить: [мова, що шукати, чим замінити перед перекладом, що виправити після] */
const HARD=[
 ['pl',/(?<!\p{L})rozejm(?:u|owi|em|ie)?(?!\p{L})/giu,'zawieszenie broni',s=>s.replace(/(припинен)(ня|ню|ням|ні) (?:вогню|бойових дій)/giu,(m,a,e)=>(a[0]==='П'?'П':'п')+'еремир’'+{'ня':'я','ню':'ю','ням':'ям','ні':'ї'}[e.toLowerCase()])],
 ['pl',/(?<!\p{L})(?:Królewiec|Królewca|Królewcowi|Królewcem|Królewcu)(?!\p{L})/gu,'Kaliningrad'],
 ['pl',/(?<!\p{L})królewieck(?=i|a|ą|ie)/giu,'kaliningradzk'],
];
async function translate(from,text){
 const fix=[];for(const [l,re,to,after] of HARD)if(l===from){const n=text.replace(re,m=>m[0]!==m[0].toLowerCase()?to[0].toUpperCase()+to.slice(1):to);if(n!==text){text=n;if(after)fix.push(after)}}
 const {B,service}=await start(),uk=await model('en','uk'),first=from==='en'?null:await model(from,'en');
 const q=new B.VectorString(),o=new B.VectorResponseOptions();let r;
 try{
  q.push_back(text);o.push_back({qualityScores:false,alignment:false,html:false});
  r=first?service.translateViaPivoting(first,uk,q,o):service.translate(uk,q,o);
  const s=r.get(0).getTranslatedText().trim();
  return s.length>text.length*3+40?'':fix.reduce((a,f)=>f(a),s); // зациклився на одному слові
 }finally{q.delete();o.delete();r?.delete()}
}
let done=0;
onmessage=async e=>{
 try{
  await start();await model('en','uk');
  const out=[];
  for(const i of e.data){
   let x='';
   try{x=await translate(i.l,i.x)}
   catch(err){
    // двигун зламався. Готове віддаємо, далі працюватиме новий. Якщо текст валить і свіжий двигун, лишаємо його без перекладу
    if(err instanceof WebAssembly.RuntimeError){if(!done)out.push({u:i.u,k:i.k,x:''});return postMessage({list:out,dead:true})}
   }
   done++;out.push({u:i.u,k:i.k,x});
  }
  postMessage({list:out});
 }catch(err){postMessage({err:String(err?.message??err)})}
};
