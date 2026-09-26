import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const id = () => crypto.randomUUID();
export const clone = x => structuredClone(x);
export function initialState(demoDir) {
  const assets = {};
  for (const [key,name,file,kind,w,h] of [['villa','落日海岸','villa.png','image',1672,941],['chair','弧 · 雕塑椅','chair.png','image',1086,1448],['amber','琥珀流动 · 动效示例','amber.mp4','video',1280,720]]) assets[key]={id:key,name,kind,width:w,height:h,path:path.join(demoDir,file),poster:key==='amber'?'amber-poster':undefined,folder:kind==='video'?'视频':'建筑与空间',source:'demo'};
  assets['amber-poster']={id:'amber-poster',name:'琥珀玻璃',kind:'image',width:1280,height:720,path:path.join(demoDir,'amber.png'),folder:'材质',source:'demo'};
  const item=(assetId,x,y,width,height)=>({id:id(),assetId,x,y,width,height,rotation:0,flipX:false,locked:false,crop:{left:0,top:0,right:0,bottom:0},playback:{rate:1,loop:true,muted:true,start:0,end:null}});
  return {schema:1,revision:0,assets,projects:[{id:'studio',name:'未命名工作室',canvases:[{id:'main',name:'空间与光',items:[item('villa',120,90,700,394),item('chair',910,10,300,400),item('amber',1160,470,360,203)],selection:[],view:null,history:[],future:[]}]}],roots:[{id:'demo',name:'示例资产',path:demoDir}],receipts:{},lastMcp:null};
}
export function getCanvas(state,canvasId){for(const p of state.projects){const c=p.canvases.find(c=>c.id===canvasId);if(c)return c;}throw Object.assign(new Error('画布不存在'),{status:404});}
function historyEntry(before,after){
 const a=new Map(after.map(i=>[i.id,i])),b=new Set(before.map(i=>i.id));
 const restore=before.filter(i=>!a.has(i.id)||JSON.stringify(i)!==JSON.stringify(a.get(i.id)));
 const remove=after.filter(i=>!b.has(i.id)).map(i=>i.id);
 const reordered=before.length!==after.length||before.some((i,n)=>i.id!==after[n]?.id);
 return {restore:clone(restore),remove,...(reordered?{order:before.map(i=>i.id)}:{})};
}
function restoreHistory(items,entry){
 if(Array.isArray(entry))return entry; // Existing prototype saves remain readable.
 const removed=new Set(entry.remove),replacements=new Map(entry.restore.map(i=>[i.id,i]));
 let result=items.filter(i=>!removed.has(i.id)).map(i=>{const old=replacements.get(i.id);replacements.delete(i.id);return old||i;});
 result.push(...replacements.values());if(entry.order){const order=new Map(entry.order.map((id,n)=>[id,n]));result.sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity));}return result;
}
function number(v,min,max){return typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;}
export function validatePatch(p){
  const allowed=new Set(['x','y','width','height','rotation','flipX','locked','crop','playback','text']);
  for(const k of Object.keys(p))if(!allowed.has(k))throw new Error(`不支持修改 ${k}`);
  for(const k of ['x','y'])if(k in p&&!number(p[k],-1e7,1e7))throw new Error('位置无效');
  for(const k of ['width','height'])if(k in p&&!number(p[k],24,1e5))throw new Error('尺寸必须在 24–100000 之间');
  if('rotation'in p&&!number(p.rotation,-36000,36000))throw new Error('旋转角度无效');
  for(const k of ['flipX','locked'])if(k in p&&typeof p[k]!=='boolean')throw new Error('开关无效');
  if(p.text!==undefined&&(typeof p.text!=='string'||p.text.length>10000))throw new Error('文字过长');
  if(p.crop){const c=p.crop;for(const k of ['left','top','right','bottom'])if(!number(c[k],0,95))throw new Error('裁剪无效');if(c.left+c.right>95||c.top+c.bottom>95)throw new Error('裁剪后至少保留 5% 画面');}
  if(p.playback){const b=p.playback;if(!number(b.rate,.25,4)||typeof b.loop!=='boolean'||typeof b.muted!=='boolean'||!number(b.start,0,86400)||(b.end!==null&&(!number(b.end,0,86400)||b.end<=b.start)))throw new Error('播放范围或倍速无效');}
}
export function applyCommand(state,cmd){
  const next=clone(state);
  if(cmd.expectedRevision!==undefined&&cmd.expectedRevision!==state.revision)throw Object.assign(new Error('画布刚刚更新，请重试'),{status:409});
  if(cmd.type==='project.rename'||cmd.type==='canvas.rename'){
    const name=String(cmd.name||'').trim();if(!name||name.length>100)throw new Error('名称需要 1–100 个字符');
    const target=cmd.type==='project.rename'?next.projects.find(p=>p.id===cmd.projectId):getCanvas(next,cmd.canvasId);if(!target)throw new Error('项目不存在');target.name=name;next.revision++;return{state:next,result:{}};
  }
  if(cmd.type==='assets.organize'){
    const folder=String(cmd.folder||'').trim();if(!folder||folder.length>100)throw new Error('文件夹名称需要 1–100 个字符');
    if(!Array.isArray(cmd.assetIds)||!cmd.assetIds.length||cmd.assetIds.length>500)throw new Error('请选择 1–500 个素材');
    for(const aid of new Set(cmd.assetIds)){if(!next.assets[aid])throw new Error('素材不存在');next.assets[aid].folder=folder;}
    next.assetFolders=[...new Set([...(next.assetFolders||[]),folder])];next.revision++;return{state:next,result:{count:new Set(cmd.assetIds).size}};
  }
  if(cmd.type==='assets.folder.create'){const name=String(cmd.name||'').trim();if(!name||name.length>100||name==='全部素材')throw new Error('请输入有效文件夹名称');next.assetFolders=[...new Set([...(next.assetFolders||[]),name])];next.revision++;return{state:next,result:{}};}
  if(cmd.type==='project.create'){
    const p={id:id(),name:String(cmd.name||'新项目').slice(0,100),canvases:[{id:id(),name:'主画布',items:[],selection:[],view:null,history:[],future:[]}]};next.projects.push(p);next.revision++;return {state:next,result:{projectId:p.id,canvasId:p.canvases[0].id}};
  }
  if(cmd.type==='canvas.create'){const p=next.projects.find(p=>p.id===cmd.projectId);if(!p)throw new Error('项目不存在');const c={id:id(),name:String(cmd.name||'新画布').slice(0,100),items:[],selection:[],view:null,history:[],future:[]};p.canvases.push(c);next.revision++;return {state:next,result:{canvasId:c.id}};}
  const c=getCanvas(next,cmd.canvasId);
  if(cmd.type==='selection'){c.selection=(cmd.ids||[]).filter(k=>c.items.some(i=>i.id===k));next.revision++;return {state:next,result:{selection:c.selection}};}
  if(cmd.type==='focus'){c.view={ids:cmd.ids||[],nonce:id()};next.revision++;return {state:next,result:{}};}
  if(cmd.type==='undo'||cmd.type==='redo'){
    const from=cmd.type==='undo'?c.history:c.future,to=cmd.type==='undo'?c.future:c.history;
    if(from.length){const restored=restoreHistory(c.items,from.pop());to.push(historyEntry(c.items,restored));c.items=restored;c.selection=c.selection.filter(k=>c.items.some(i=>i.id===k));}next.revision++;return {state:next,result:{}};
  }
  let result={};
  if(cmd.type==='items.add'){
    if(!Array.isArray(cmd.items)||cmd.items.length>200)throw new Error('一次最多添加 200 项');
    const key=cmd.idempotencyKey&&`${c.id}:${cmd.idempotencyKey}`;
    if(key&&next.receipts[key])return {state,result:next.receipts[key]};
    const items=cmd.items.map((i,n)=>{if(i.assetId&&!next.assets[i.assetId])throw new Error('素材不存在');if(!i.assetId&&!i.text)throw new Error('需要素材或文字');const item={id:id(),assetId:i.assetId,x:i.x??120+n*40,y:i.y??100+n*40,width:i.width??360,height:i.height??240,rotation:0,flipX:false,locked:false,crop:{left:0,top:0,right:0,bottom:0},playback:{rate:1,loop:true,muted:true,start:0,end:null},...(i.text?{text:String(i.text)}:{})};validatePatch(Object.fromEntries(Object.entries(item).filter(([k])=>!['id','assetId'].includes(k))));return item;});
    c.items.push(...items);result={ids:items.map(i=>i.id)};if(key)next.receipts[key]=result;
  }else if(cmd.type==='items.update'){
    if(!Array.isArray(cmd.updates)||cmd.updates.length>500)throw new Error('更新数量无效');
    for(const u of cmd.updates){validatePatch(u.patch);const item=c.items.find(i=>i.id===u.id);if(!item)throw new Error('对象已不存在');Object.assign(item,u.patch);}
  }else if(cmd.type==='items.remove'){c.items=c.items.filter(i=>!cmd.ids.includes(i.id));c.selection=c.selection.filter(k=>!cmd.ids.includes(k));}
  else if(cmd.type==='items.duplicate'){const additions=c.items.filter(i=>cmd.ids.includes(i.id)).map(i=>({...clone(i),id:id(),x:i.x+30,y:i.y+30}));c.items.push(...additions);result={ids:additions.map(i=>i.id)};}
  else if(cmd.type==='items.front'){const selected=c.items.filter(i=>cmd.ids.includes(i.id));c.items=c.items.filter(i=>!cmd.ids.includes(i.id)).concat(selected);}
  else throw new Error('未知操作');
  if(c.items.length>5000)throw new Error('单个画布最多 5000 项');
  const entry=historyEntry(getCanvas(state,cmd.canvasId).items,c.items);if(entry.restore.length||entry.remove.length||entry.order){c.history.push(entry);c.history=c.history.slice(-30);c.future=[];}
  next.revision++;return {state:next,result};
}
export function publicState(state){const s=clone(state);for(const a of Object.values(s.assets)){delete a.path;a.url=`/media/${a.id}?v=${encodeURIComponent(a.mediaVersion||'0')}`;}for(const p of s.projects)for(const c of p.canvases){c.canUndo=!!c.history.length;c.canRedo=!!c.future.length;delete c.history;delete c.future;}delete s.receipts;return s;}
export function saveAtomic(file,state){fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state));fs.renameSync(tmp,file);}
