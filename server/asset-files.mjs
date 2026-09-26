import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';

export function inside(root,file){const relative=path.relative(root,file);return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative));}

// Copy first with exclusive creation, then persist references, then remove sources.
// A failed copy never removes an original. glTF shared dependencies stay at source.
export async function moveAssetFiles(assets,directory,commit){
 const target=await fs.realpath(directory);if(!(await fs.stat(target)).isDirectory())throw new Error('目标不是文件夹');
 const transfers=new Map(),updates=[];
 async function plan(source,dest,remove=true){
  source=await fs.realpath(source);if(path.resolve(source).toLowerCase()===path.resolve(dest).toLowerCase())return;
  if(!inside(target,dest))throw new Error('模型引用超出目标文件夹');
  const key=dest.toLowerCase(),old=transfers.get(key);if(old&&old.source!==source)throw new Error('所选素材有同名文件，请分别移动');
  try{await fs.access(dest);throw new Error('目标已有同名文件：'+path.basename(dest));}catch(e){if(e.code!=='ENOENT')throw e;}
  transfers.set(key,{source,dest,remove:remove||old?.remove});
 }
 for(const asset of assets){
  const source=await fs.realpath(asset.path),dest=path.join(target,path.basename(source));if(source.toLowerCase()===dest.toLowerCase())continue;
  if(path.extname(source).toLowerCase()==='.gltf'){
   const doc=JSON.parse(await fs.readFile(source,'utf8')),base=path.dirname(source);
   for(const resource of [...(doc.buffers||[]),...(doc.images||[])]){if(!resource.uri||resource.uri.startsWith('data:'))continue;const uri=decodeURIComponent(resource.uri);if(/^[a-z]+:/i.test(uri)||uri.startsWith('//'))throw new Error('模型含外部资源，无法安全迁移');const dep=await fs.realpath(path.resolve(base,uri));if(!inside(base,dep))throw new Error('模型资源位于其他目录，请先打包为 GLB');await plan(dep,path.resolve(target,uri),false);}
  }
  await plan(source,dest);updates.push({asset,path:dest});
 }
 const created=[];
 try{for(const f of transfers.values()){
   await fs.mkdir(path.dirname(f.dest),{recursive:true});const actualParent=await fs.realpath(path.dirname(f.dest));if(!inside(target,actualParent))throw new Error('目标子文件夹超出连接目录');
   const before=await fs.stat(f.source);await fs.copyFile(f.source,f.dest,constants.COPYFILE_EXCL);created.push(f.dest);const after=await fs.stat(f.source);
   if(before.size!==after.size||before.mtimeMs!==after.mtimeMs)throw new Error('源文件正在编辑，请稍后重试');f.stat=after;
  }
  await commit(updates);
 }catch(e){for(const file of created)await fs.unlink(file).catch(()=>{});throw e;}
 const retained=[];for(const f of transfers.values())if(f.remove)try{const now=await fs.stat(f.source);if(now.size!==f.stat.size||now.mtimeMs!==f.stat.mtimeMs){retained.push(f.source);continue;}await fs.unlink(f.source);}catch{retained.push(f.source);}
 return{count:updates.length,retained:retained.length};
}
