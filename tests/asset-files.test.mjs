import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
await fs.mkdir(path.join(process.cwd(),'.local'),{recursive:true});
import {moveAssetFiles} from '../server/asset-files.mjs';
const make=async()=>{const root=await fs.mkdtemp(path.join(process.cwd(),'.local','move-test-'));const dest=path.join(root,'target');await fs.mkdir(dest);return{root,dest};};
test('batch migration preserves bytes and updates references before removing originals',async()=>{
 const {root,dest}=await make(),assets=[];for(const name of ['a.png','b.mp4']){const file=path.join(root,name);await fs.writeFile(file,name);assets.push({id:name,path:file});}
 let committed=false;const r=await moveAssetFiles(assets,dest,async updates=>{for(const u of updates){assert.equal(await fs.readFile(u.path,'utf8'),u.asset.id);await fs.access(u.asset.path);}committed=true;});
 assert.equal(r.count,2);assert.ok(committed);for(const a of assets)await assert.rejects(fs.access(a.path));
});
test('collision or failed metadata save never removes sources',async()=>{
 const {root,dest}=await make(),file=path.join(root,'a.png');await fs.writeFile(file,'original');await fs.writeFile(path.join(dest,'a.png'),'existing');
 await assert.rejects(moveAssetFiles([{id:'a',path:file}],dest,()=>{}),/同名/);assert.equal(await fs.readFile(file,'utf8'),'original');assert.equal(await fs.readFile(path.join(dest,'a.png'),'utf8'),'existing');
 const other=path.join(root,'b.png');await fs.writeFile(other,'b');await assert.rejects(moveAssetFiles([{id:'b',path:other}],dest,()=>{throw new Error('disk full');}),/disk full/);assert.equal(await fs.readFile(other,'utf8'),'b');await assert.rejects(fs.access(path.join(dest,'b.png')));
});
test('glTF migration carries local dependencies without deleting shared originals',async()=>{
 const {root,dest}=await make(),file=path.join(root,'model.gltf');await fs.mkdir(path.join(root,'textures'));await fs.writeFile(path.join(root,'mesh.bin'),'mesh');await fs.writeFile(path.join(root,'textures','color.png'),'texture');await fs.writeFile(file,JSON.stringify({buffers:[{uri:'mesh.bin'}],images:[{uri:'textures/color.png'}]}));
 await moveAssetFiles([{id:'model',path:file}],dest,()=>{});assert.equal(await fs.readFile(path.join(dest,'mesh.bin'),'utf8'),'mesh');await fs.access(path.join(root,'mesh.bin'));await fs.access(path.join(dest,'textures','color.png'));await assert.rejects(fs.access(file));
});
test('an external edit arriving during commit is retained at the original path',async()=>{
 const {root,dest}=await make(),file=path.join(root,'live.png');await fs.writeFile(file,'before');
 const result=await moveAssetFiles([{id:'live',path:file}],dest,async()=>{await fs.writeFile(file,'new external edit');});
 assert.equal(result.retained,1);assert.equal(await fs.readFile(file,'utf8'),'new external edit');assert.equal(await fs.readFile(path.join(dest,'live.png'),'utf8'),'before');
});
