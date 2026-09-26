import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
export class AssetWatcher{
 constructor(onChange){this.onChange=onChange;this.files=new Map();this.dirs=new Map();this.timers=new Map();}
 track(asset){if(!asset.path)return;const absolute=path.resolve(asset.path),key=absolute.toLowerCase(),known=this.files.get(key);if(!known||known.id.startsWith('folder-')||!asset.id.startsWith('folder-'))this.files.set(key,{...asset,path:absolute});const dir=path.dirname(absolute);if(this.dirs.has(dir))return;
  try{const watch=fs.watch(dir,{persistent:false},(event,filename)=>{if(!filename)return;const k=path.join(dir,String(filename)).toLowerCase();if(!this.files.has(k))return;clearTimeout(this.timers.get(k));this.timers.set(k,setTimeout(()=>this.check(k),350));});watch.on('error',()=>{});this.dirs.set(dir,watch);}catch{}
 }
 async check(key){this.timers.delete(key);const a=this.files.get(key);if(!a)return;try{const stat=await fsp.stat(a.path),v=`${stat.mtimeMs}-${stat.size}`;if(a.mediaVersion!==v||a.missing){a.mediaVersion=v;a.missing=false;await this.onChange(a);}}catch(e){if(e.code==='ENOENT'&&!a.missing){a.missing=true;await this.onChange(a);}}}
 relocate(asset){for(const [key,value] of this.files)if(value.id===asset.id){clearTimeout(this.timers.get(key));this.timers.delete(key);this.files.delete(key);}this.track(asset);}
 close(){for(const w of this.dirs.values())w.close();for(const t of this.timers.values())clearTimeout(t);}
}
