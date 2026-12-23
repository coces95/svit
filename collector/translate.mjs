// Переклад на сервері: той самий перекладач, що й у програмі (tr/worker.js), тільки запущений у Node.
// node translate.mjs <що перекласти.json> <результат.json>
import {Worker,isMainThread,parentPort} from 'worker_threads';import fs from 'fs';import vm from 'vm';import {fileURLToPath} from 'url';
const me=fileURLToPath(import.meta.url),dir=new URL('./tr/',import.meta.url),LIMIT=(+process.env.TR_MINUTES||7)*6e4;
if(isMainThread){
 const [,,a,b]=process.argv,todo=JSON.parse(fs.readFileSync(a,'utf8')),out=[],end=Date.now()+LIMIT;let crashes=0;
 const turn=async()=>{
  let w=null,got=null;
  const make=()=>{w=new Worker(me);w.on('message',m=>got?.(m));w.on('error',e=>got?.({err:String(e)}))};
  while(todo.length&&Date.now()<end&&crashes<40){
   const part=todo.splice(0,16);if(!w)make();
   const m=await new Promise(r=>{const t=setTimeout(()=>r({err:'не відповів за хвилину'}),6e4);got=x=>{clearTimeout(t);r(x)};w.postMessage(part)});got=null;
   if(m.err){crashes++;console.log('перекладач:',m.err);await w.terminate();w=null;continue} // ця порція спробує наступного разу
   out.push(...m.list);todo.unshift(...part.slice(m.list.length));
   if(m.dead){crashes++;await w.terminate();w=null}
  }
  await w?.terminate();
 };
 await Promise.all([turn(),turn(),turn()]);
 fs.writeFileSync(b,JSON.stringify(out));process.exit(0);
}else{
 const g=globalThis;g.self=g;g.location={href:'http://localhost/worker.js'};g.onmessage=null;
 g.importScripts=f=>vm.runInThisContext(fs.readFileSync(new URL(f,dir),'utf8'),{filename:f});
 g.fetch=async f=>{const x=fs.readFileSync(new URL(f,dir));return {ok:true,arrayBuffer:async()=>x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength)}};
 g.postMessage=m=>parentPort.postMessage(m);
 vm.runInThisContext(fs.readFileSync(new URL('worker.js',dir),'utf8'),{filename:'worker.js'});
 parentPort.on('message',d=>g.onmessage({data:d}));
}
