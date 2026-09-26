import {Worker} from 'node:worker_threads';
export class SerpentConnector{
 constructor(){this.worker=null;this.pending=new Map();this.seq=0;this.cached=null;this.at=0;}
 call(method,args={}){
  if(!this.worker){this.worker=new Worker(new URL('./serpent-worker.mjs',import.meta.url));this.worker.on('message',m=>{const p=this.pending.get(m.id);if(p){clearTimeout(p.timer);this.pending.delete(m.id);m.error?p.reject(new Error(m.error)):p.resolve(m.result);}});this.worker.on('error',e=>{for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(e);}this.pending.clear();this.worker=null;});}
  return new Promise((resolve,reject)=>{const id=++this.seq,timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('资源库暂时忙，请重试'));},8000);this.pending.set(id,{resolve,reject,timer});this.worker.postMessage({id,method,args});});
 }
 async roots(force=false){if(!force&&this.cached&&Date.now()-this.at<5000)return this.cached;this.cached=await this.call('roots');this.at=Date.now();return this.cached;}
 async status(){try{const data=await this.roots();return{status:'available',message:`已连接 ${data.library.name}`,library:data.library,folders:data.roots.map(({path,...r})=>r)};}catch(e){return {status:'offline',message:'未找到已打开的 Serpent 资源库',detail:e.message,folders:[]};}}
 async resolve(id){return(await this.roots()).roots.find(r=>r.id===id);}
 async candidates(name){try{return await this.call('findFile',{name});}catch{return [];}}
 close(){return this.worker?.terminate();}
}
