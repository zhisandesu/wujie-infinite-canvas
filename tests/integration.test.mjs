import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
await fs.mkdir(path.join(process.cwd(),'.local'),{recursive:true});
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import sharp from 'sharp';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const root=process.cwd(),base='http://127.0.0.1:43128';
test('isolated service: live edits, native-file upload linking, MCP, and saved recovery',async t=>{
 const data=await fs.mkdtemp(path.join(root,'.local','verification-'));let proc,headers;
 const env={...process.env,CANVAS_PORT:'43128',CANVAS_DATA_DIR:data,SERPENT_RECENT_FILE:path.join(data,'no-serpent.json')};
 async function start(){proc=spawn(process.execPath,['server/app.mjs'],{cwd:root,env,windowsHide:true,stdio:'ignore'});for(let i=0;i<80;i++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}headers={Authorization:'Bearer '+(await fs.readFile(path.join(data,'token'),'utf8')).trim(),'Content-Type':'application/json'};}
 async function stop(){if(proc&&proc.exitCode===null){const done=once(proc,'exit');proc.kill();await done;}}
 const api=async(route,body)=>{const r=await fetch(base+route,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});assert.ok(r.ok,await r.clone().text());return r.json();};
 const file=path.join(data,'sync-proof.png');await sharp({create:{width:640,height:360,channels:3,background:'#334455'}}).png().toFile(file);
 try{await start();let assetId,itemId;
  await t.test('import source file and maintain independent linked media',async()=>{const r=await api('/api/import-paths',{paths:[file],canvasId:'main'});[assetId]=r.result.assetIds;[itemId]=r.result.ids;assert.equal(r.state.assets[assetId].source,'local');assert.equal(r.state.assets[assetId].width,640);});
  await t.test('source edit invalidates media and thumbnail URLs automatically',async()=>{const before=(await api('/api/state')).assets[assetId];await sharp({create:{width:720,height:480,channels:3,background:'#997755'}}).png().toFile(file);let after;for(let i=0;i<50;i++){after=(await api('/api/state')).assets[assetId];if(after.url!==before.url)break;await new Promise(r=>setTimeout(r,100));}assert.notEqual(after.url,before.url);assert.equal(after.width,720);assert.equal(after.height,480);const thumb=await fetch(base+after.url+'&thumb=1',{headers});assert.equal(thumb.status,200);});
  await t.test('folder preview does not disconnect an existing canvas source watcher',async()=>{const roots=await api('/api/roots',{path:data}),rootId=roots.roots.find(r=>r.path===data).id;assert.equal((await fetch(base+'/api/folder-media?rootId='+rootId+'&relative=sync-proof.png&thumb=1',{headers})).status,200);const before=(await api('/api/state')).assets[assetId];await sharp({create:{width:800,height:480,channels:3,background:'#775599'}}).png().toFile(file);let after;for(let i=0;i<50;i++){after=(await api('/api/state')).assets[assetId];if(after.url!==before.url)break;await new Promise(r=>setTimeout(r,100));}assert.notEqual(after.url,before.url);assert.equal(after.width,800);});
  await t.test('browser-style dropped bytes resolve to the unique original, not a stale copy',async()=>{const stat=await fs.stat(file),body=new FormData();body.append('files',new Blob([await fs.readFile(file)],{type:'image/png'}),'sync-proof.png');body.append('metadata',JSON.stringify([{lastModified:stat.mtimeMs}]));const r=await fetch(base+'/api/upload',{method:'POST',headers:{Authorization:headers.Authorization},body});const out=await r.json();assert.equal(out.linked,1);assert.deepEqual(out.assetIds,[assetId]);assert.equal(out.copied,0);});
  await t.test('ambiguous or new drops keep a separately saved copy',async()=>{const body=new FormData();body.append('files',new Blob([await fs.readFile(file)],{type:'image/png'}),'new-copy.png');const r=await fetch(base+'/api/upload',{method:'POST',headers:{Authorization:headers.Authorization},body});const out=await r.json();assert.equal(out.copied,1);const media=await fetch(base+out.state.assets[out.assetIds[0]].url,{headers});assert.equal(media.status,200);});
  await t.test('real MCP transport exposes connection and save tools',async()=>{const client=new Client({name:'integration-test',version:'1'}),transport=new StdioClientTransport({command:process.execPath,args:[path.join(root,'server/mcp.mjs')],cwd:root,env,stderr:'pipe'});try{await client.connect(transport);const list=await client.listTools();assert.equal(list.tools.length,10);for(const name of ['canvas_open','canvas_save']){const result=await client.callTool({name,arguments:{}});assert.ok(!result.isError);}}finally{await client.close();}});
  await t.test('editing and saving survive a server restart',async()=>{await api('/api/command',{type:'items.update',canvasId:'main',updates:[{id:itemId,patch:{rotation:90,crop:{left:10,top:5,right:0,bottom:0},playback:{rate:2,loop:true,muted:true,start:1,end:5}}}]});await api('/api/save',{});await stop();await start();const state=await api('/api/state'),i=state.projects[0].canvases[0].items.find(x=>x.id===itemId);assert.equal(i.rotation,90);assert.equal(i.crop.left,10);assert.equal(i.playback.rate,2);assert.equal(i.playback.end,5);});
  await t.test('batch move updates file location and keeps live sync after moving',async()=>{
   const dest=path.join(data,'moved');await fs.mkdir(dest);const roots=await api('/api/roots',{path:dest}),rootId=roots.roots.find(r=>r.path===dest).id;
   const moved=await api('/api/assets/move',{assetIds:[assetId],rootId});assert.equal(moved.count,1);await assert.rejects(fs.access(file));
   const location=await api('/api/assets/location',{assetId});assert.equal(location.directory,dest);
   const before=(await api('/api/state')).assets[assetId];await sharp({create:{width:900,height:500,channels:3,background:'#889977'}}).png().toFile(path.join(dest,'sync-proof.png'));let after;
   for(let i=0;i<50;i++){after=(await api('/api/state')).assets[assetId];if(after.url!==before.url)break;await new Promise(r=>setTimeout(r,100));}assert.equal(after.width,900);assert.equal(after.missing,false);
   assert.equal((await fetch(base+'/api/assets/move',{method:'POST',headers,body:JSON.stringify({assetIds:[assetId],rootId,relative:'..'})})).status,403);
   await stop();await start();assert.equal((await api('/api/assets/location',{assetId})).directory,dest);
  });
  await t.test('protected media and root traversal boundaries',async()=>{assert.equal((await fetch(base+'/api/state')).status,401);assert.equal((await fetch(base+'/api/state',{headers:{...headers,Origin:'https://external.invalid'}})).status,403);const r=await fetch(base+'/api/browse?rootId=demo&relative=..',{headers});assert.equal(r.status,403);assert.equal((await fetch(base+'/media/amber',{headers:{...headers,Range:'bytes=0-255'}})).status,206);});
 }finally{await stop();}
});
