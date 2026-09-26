import {resolveDroppedFile} from './drop-links.mjs';
import {SerpentConnector} from './serpent.mjs';
import {AssetWatcher} from './watch.mjs';
import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {spawn} from 'node:child_process';
import {inside,moveAssetFiles} from './asset-files.mjs';
import {applyCommand,initialState,publicState,getCanvas,id,saveAtomic} from './store.mjs';

export const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DATA=process.env.CANVAS_DATA_DIR||path.join(ROOT,'.local');
fs.mkdirSync(DATA,{recursive:true});fs.mkdirSync(path.join(DATA,'uploads'),{recursive:true});
const tokenFile=path.join(DATA,'token');if(!fs.existsSync(tokenFile))fs.writeFileSync(tokenFile,crypto.randomBytes(32).toString('hex'),{mode:0o600});
const TOKEN=fs.readFileSync(tokenFile,'utf8').trim();
const db=path.join(DATA,'canvas.json');let state;
try{state=JSON.parse(fs.readFileSync(db,'utf8'));if(state.schema!==1)throw new Error('不支持的数据库版本');}catch(e){if(e.code!=='ENOENT')throw e;state=initialState(path.join(ROOT,'public','demo'));saveAtomic(db,state);}
const serpent=new SerpentConnector();
const app=express();const PORT=Number(process.env.CANVAS_PORT||43127);let serial=Promise.resolve();const clients=new Set();let mcpActiveAt=null;
const serialize=fn=>{const work=serial.then(fn);serial=work.catch(()=>{});return work;};
function broadcast(){for(const r of clients)r.write(`data: ${JSON.stringify({revision:state.revision})}\n\n`);}
function persist(){saveAtomic(db,state);broadcast();}

const watcher=new AssetWatcher(async change=>serialize(async()=>{const a=state.assets[change.id];if(a&&a.path!==change.path)return;state.mediaRevision=(state.mediaRevision||0)+1;if(!a){state.revision++;persist();return;}a.mediaVersion=change.mediaVersion;a.missing=change.missing;if(!a.missing&&a.kind==='image'){try{const m=await sharp(a.path).metadata();a.width=m.width||a.width;a.height=m.height||a.height;}catch{return;}}state.revision++;persist();}));
for(const a of Object.values(state.assets)){a.extension=path.extname(a.path).slice(1).toLowerCase();try{const st=fs.statSync(a.path);a.mediaVersion=String(st.mtimeMs)+'-'+st.size;}catch{a.missing=true;}watcher.track(a);}
async function resolveRoot(id){return state.roots.find(r=>r.id===id)||(String(id).startsWith('serpent-')?await serpent.resolve(id):null);}
sharp.concurrency(2);const thumbs=new Map();
async function thumbnail(file,key){const name=crypto.createHash('sha256').update(key).digest('hex'),out=path.join(DATA,'thumb-'+name+'.webp');if(fs.existsSync(out))return out;if(!thumbs.has(out))thumbs.set(out,sharp(file,{animated:false}).rotate().resize(320,240,{fit:'inside',withoutEnlargement:true}).webp({quality:78}).toFile(out).finally(()=>thumbs.delete(out)));await thumbs.get(out);return out;}

app.disable('x-powered-by');
app.use((req,res,next)=>{const host=(req.headers.host||'').split(':')[0];if(!['127.0.0.1','localhost','[::1]'].includes(host))return res.status(403).json({error:'本机服务不接受此主机'});const origin=req.headers.origin;if(origin&&!([`http://127.0.0.1:${PORT}`,`http://localhost:${PORT}`].includes(origin)))return res.status(403).json({error:'不允许跨站访问'});res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');next();});
app.use(express.json({limit:'2mb'}));
app.get('/api/health',(req,res)=>res.json({app:'infinite-canvas',version:1,port:PORT}));
app.get('/api/session',(req,res)=>{if(req.headers['sec-fetch-site']==='cross-site')return res.sendStatus(403);res.cookie('canvas_session_'+PORT,TOKEN,{httpOnly:true,sameSite:'strict',path:'/'});res.json({ok:true});});
function auth(req,res,next){const cookie=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('canvas_session_'+PORT+'='))?.split('=')[1];if(req.headers.authorization!==`Bearer ${TOKEN}`&&cookie!==TOKEN)return res.status(401).json({error:'请重新打开画布以建立本机会话'});next();}
app.use(['/api','/media'],auth);
app.get('/api/state',(req,res)=>res.json(publicState(state)));
app.get('/api/events',(req,res)=>{res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.flushHeaders();res.write(': connected\n\n');clients.add(res);const timer=setInterval(()=>res.write(': heartbeat\n\n'),20000);req.on('close',()=>{clients.delete(res);clearInterval(timer);});});
app.post('/api/command',async(req,res,next)=>{try{const result=await serialize(()=>{const r=applyCommand(state,req.body);state=r.state;persist();return r.result;});res.json({result,state:publicState(state)});}catch(e){next(e);}});
const extensions=new Set(['.png','.jpg','.jpeg','.webp','.gif','.avif','.mp4','.webm','.mov','.m4v','.ogg','.glb','.gltf','.obj','.stl']);
const modelExtensions=new Set(['.glb','.gltf','.obj','.stl']);
async function registerAsset(file,name,source='local',folder='本地文件'){
  const actual=await fsp.realpath(file);const stat=await fsp.stat(actual);if(!stat.isFile())throw new Error('需要文件路径');const ext=path.extname(name||actual).toLowerCase();if(!extensions.has(ext))throw new Error('支持图片、视频和 GLB/glTF/OBJ/STL 模型');
  const existing=Object.values(state.assets).find(a=>a.path.toLowerCase()===actual.toLowerCase());if(existing)return existing;
  const kind=modelExtensions.has(ext)?'model':['.mp4','.webm','.mov','.m4v','.ogg'].includes(ext)?'video':'image';let width=1280,height=720;if(kind==='image'){const m=await sharp(actual,{animated:false}).metadata();width=m.width||1280;height=m.height||720;if(m.orientation>=5)[width,height]=[height,width];}
  const a={id:id(),name:name||path.basename(actual),kind,width,height,path:actual,folder,source,extension:ext.slice(1),mediaVersion:String(stat.mtimeMs)+'-'+stat.size};state.assets[a.id]=a;watcher.track(a);return a;
}
app.post('/api/import-paths',async(req,res,next)=>{try{const {paths,canvasId,idempotencyKey,taskName}=req.body;if(!Array.isArray(paths)||paths.length<1||paths.length>100)throw new Error('路径数量无效');const result=await serialize(async()=>{
  if(canvasId)getCanvas(state,canvasId);const checkpoint=structuredClone(state);try{const assets=[];for(const p of paths)assets.push(await registerAsset(p,undefined,taskName?'codex':'local',taskName?String(taskName).slice(0,100):'本地文件'));let result={assetIds:assets.map(a=>a.id)};
  if(canvasId){const c=getCanvas(state,canvasId);const bottom=Math.max(40,...c.items.map(i=>i.y+i.height))+60;const items=assets.map((a,n)=>({assetId:a.id,x:120+n*420,y:bottom,width:380,height:380*a.height/a.width}));const r=applyCommand(state,{type:'items.add',canvasId,items,idempotencyKey});state=r.state;result={...result,...r.result};}else state.revision++;persist();return result;}catch(e){state=checkpoint;throw e;}});res.json({result,state:publicState(state)});}catch(e){next(e);}});
const upload=multer({storage:multer.diskStorage({destination:path.join(DATA,'uploads'),filename:(req,file,cb)=>cb(null,id()+path.extname(file.originalname).toLowerCase())}),limits:{fileSize:1024*1024*1024,files:40}});
app.post('/api/upload',upload.array('files'),async(req,res,next)=>{try{
 let metadata=[];try{metadata=JSON.parse(req.body.metadata||'[]');}catch{}
 const incoming=[];for(const [index,f] of (req.files||[]).entries()){let name=f.originalname;try{name=Buffer.from(name,'latin1').toString('utf8');}catch{}const linked=await resolveDroppedFile(f,{name,lastModified:metadata[index]?.lastModified},Object.values(state.assets),serpent);incoming.push({file:f,name,linked});}
 const result=await serialize(async()=>{const checkpoint=structuredClone(state);try{const assets=[];for(const entry of incoming){assets.push(await registerAsset(entry.linked||entry.file.path,entry.name,entry.linked?'linked':'upload',entry.linked?'链接的素材':'拖入的素材'));}state.revision++;persist();return assets.map(a=>a.id);}catch(e){state=checkpoint;throw e;}});
 for(const entry of incoming)if(entry.linked)await fsp.unlink(entry.file.path).catch(()=>{});
 res.json({assetIds:result,linked:incoming.filter(e=>e.linked).length,copied:incoming.filter(e=>!e.linked).length,state:publicState(state)});
 }catch(e){next(e);}});

app.get('/api/model-resource',async(req,res,next)=>{try{const asset=state.assets[req.query.assetId];if(!asset||asset.kind!=='model')return res.sendStatus(404);const directory=path.dirname(asset.path),relative=String(req.query.relative||'');if(/^[a-z]+:/i.test(relative)||relative.startsWith('//'))return res.sendStatus(403);const file=await fsp.realpath(path.resolve(directory,relative)),rel=path.relative(directory,file);if(rel.startsWith('..')||path.isAbsolute(rel))return res.sendStatus(403);const allowed=new Set(['.bin','.png','.jpg','.jpeg','.webp','.ktx2']);if(!allowed.has(path.extname(file).toLowerCase()))return res.sendStatus(415);res.sendFile(file,{dotfiles:'allow'});}catch(e){next(e);}});
app.get('/media/:id',async(req,res,next)=>{try{const a=state.assets[req.params.id];if(!a)return res.sendStatus(404);if(req.query.thumb==='1'&&a.kind==='image'){const out=await thumbnail(a.path,a.id+(a.mediaVersion||''));return res.sendFile(out,{dotfiles:'allow'});}res.sendFile(a.path,{dotfiles:'allow'},err=>{if(err&&!res.headersSent)next(Object.assign(new Error('源文件已移动或不可用'),{status:404}));});}catch(e){next(e);}});
app.post('/api/roots',async(req,res,next)=>{try{const p=await fsp.realpath(req.body.path);if(!(await fsp.stat(p)).isDirectory())throw new Error('需要文件夹路径');await serialize(()=>{if(!state.roots.some(r=>r.path===p))state.roots.push({id:id(),name:path.basename(p)||p,path:p});state.revision++;persist();});res.json({roots:state.roots});}catch(e){next(e);}});
app.post('/api/assets/location',async(req,res,next)=>{try{
 const asset=state.assets[req.body.assetId];let file=asset?.path;
 if(!file&&req.body.rootId){const root=await resolveRoot(req.body.rootId);if(!root)throw new Error('文件夹未连接');const base=await fsp.realpath(root.path);file=await fsp.realpath(path.resolve(base,String(req.body.relative||'')));if(!inside(base,file))return res.sendStatus(403);}
 if(!file)throw new Error('素材不存在');await fsp.access(file);
 if(req.body.reveal){if(process.platform!=='win32')throw new Error('当前仅支持在 Windows 资源管理器定位');await new Promise((resolve,reject)=>{const child=spawn('explorer.exe',['/select,',file],{shell:false,windowsHide:true,stdio:'ignore',detached:true});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});}
 res.json({file,directory:path.dirname(file)});
 }catch(e){next(e);}});
app.post('/api/assets/move',async(req,res,next)=>{try{
 const {assetIds,rootId,relative=''}=req.body;if(!Array.isArray(assetIds)||!assetIds.length||assetIds.length>500)throw new Error('请选择 1–500 个素材');
 const root=await resolveRoot(rootId);if(!root)throw new Error('目标文件夹未连接');const base=await fsp.realpath(root.path),dest=await fsp.realpath(path.resolve(base,String(relative)));if(!inside(base,dest))return res.sendStatus(403);
 const result=await serialize(async()=>{const assets=[...new Set(assetIds)].map(aid=>{const a=state.assets[aid];if(!a)throw new Error('素材不存在');return a;});return moveAssetFiles(assets,dest,async updates=>{
  const next=structuredClone(state);for(const {asset,path:file} of updates){const a=next.assets[asset.id],stat=await fsp.stat(file);a.path=file;a.folder=path.basename(dest);a.mediaVersion=String(stat.mtimeMs)+'-'+stat.size;a.missing=false;}
  next.revision++;saveAtomic(db,next);state=next;for(const {asset} of updates)watcher.relocate(state.assets[asset.id]);broadcast();
 });});res.json({...result,state:publicState(state)});
 }catch(e){next(e);}});
app.get('/api/folder-media',async(req,res,next)=>{try{
 const root=await resolveRoot(req.query.rootId);if(!root)throw new Error('文件夹未连接');
 const file=await fsp.realpath(path.resolve(root.path,String(req.query.relative||''))),rel=path.relative(root.path,file);
 if(rel.startsWith('..')||path.isAbsolute(rel))return res.sendStatus(403);
 const ext=path.extname(file).toLowerCase();if(!extensions.has(ext))return res.sendStatus(415);const watchStat=await fsp.stat(file);watcher.track({id:'folder-'+crypto.createHash('sha256').update(file).digest('hex'),path:file,mediaVersion:String(watchStat.mtimeMs)+'-'+watchStat.size});
 if(req.query.thumb==='1'&&!['.mp4','.webm','.mov','.m4v','.ogg'].includes(ext)){
  const stat=await fsp.stat(file),key=crypto.createHash('sha256').update(file+stat.mtimeMs).digest('hex');
  const out=await thumbnail(file,key);
  return res.sendFile(out,{dotfiles:'allow'});
 }res.sendFile(file,{dotfiles:'allow'});
 }catch(e){next(e);}});
app.get('/api/browse',async(req,res,next)=>{try{const root=await resolveRoot(req.query.rootId);if(!root)throw new Error('请先连接文件夹');const p=await fsp.realpath(path.resolve(root.path,String(req.query.relative||'')));const rel=path.relative(root.path,p);if(rel.startsWith('..')||path.isAbsolute(rel))return res.sendStatus(403);const entries=await fsp.readdir(p,{withFileTypes:true});const out=[];for(const e of entries){if(e.name.startsWith('.')||e.isSymbolicLink())continue;const ext=path.extname(e.name).toLowerCase(),format=String(req.query.format||'all'),kind=modelExtensions.has(ext)?'model':['.mp4','.webm','.mov','.m4v','.ogg'].includes(ext)?'video':'image';if(e.isDirectory()||(extensions.has(ext)&&(format==='all'||format===kind||ext==='.'+format)))out.push({name:e.name,directory:e.isDirectory(),path:path.join(p,e.name),relative:path.join(rel,e.name)});}out.sort((a,b)=>Number(b.directory)-Number(a.directory)||a.name.localeCompare(b.name,'zh'));const offset=Math.max(0,Number(req.query.offset)||0),limit=400;res.json({entries:out.slice(offset,offset+limit),root,relative:rel,total:out.length,nextOffset:offset+limit<out.length?offset+limit:null});}catch(e){next(e);}});
app.post('/api/mcp-activity',async(req,res)=>{mcpActiveAt=new Date().toISOString();await serialize(()=>{state.lastMcp={at:mcpActiveAt,tool:String(req.body.tool).slice(0,80)};persist();});res.json({ok:true});});
app.get('/api/connections',async(req,res)=>res.json({canvas:{status:'online',url:'http://127.0.0.1:'+PORT},mcp:{lastActivity:state.lastMcp},serpent:await serpent.status()}));
app.get('/api/serpent/roots',async(req,res,next)=>{try{res.json(await serpent.roots(true));}catch(e){next(e);}});
app.post('/api/save',async(req,res,next)=>{try{await serialize(()=>persist());res.json({ok:true,revision:state.revision,savedAt:new Date().toISOString()});}catch(e){next(e);}});
app.use('/api',(req,res)=>res.status(404).json({error:'接口不存在'}));
app.use((err,req,res,next)=>{if(res.headersSent)return next(err);res.status(err.status||400).json({error:err.message||'请求失败'});});
if(process.argv.includes('--dev')){const {createServer}=await import('vite');const vite=await createServer({configFile:path.join(ROOT,'vite.config.mjs'),server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);}else{app.use(express.static(path.join(ROOT,'dist','client')));app.get('/{*path}',(req,res)=>res.sendFile(path.join(ROOT,'dist','client','index.html')));}
app.listen(PORT,'127.0.0.1',()=>console.log(`Canvas http://127.0.0.1:${PORT}`));
