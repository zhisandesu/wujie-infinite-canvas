import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,applyCommand,getCanvas,publicState} from '../server/store.mjs';
const fresh=()=>initialState('D:/demo');
test('project and canvas names and asset groups save atomically',()=>{
 let s=fresh();s=applyCommand(s,{type:'project.rename',projectId:'studio',name:'设计项目'}).state;
 s=applyCommand(s,{type:'canvas.rename',canvasId:'main',name:'主视觉'}).state;
 s=applyCommand(s,{type:'assets.organize',assetIds:['villa','chair'],folder:'已选方案'}).state;
 assert.equal(s.projects[0].name,'设计项目');assert.equal(getCanvas(s,'main').name,'主视觉');assert.equal(s.assets.chair.folder,'已选方案');
 assert.throws(()=>applyCommand(s,{type:'assets.organize',assetIds:['villa','missing'],folder:'失败分组'}));assert.equal(s.assets.villa.folder,'已选方案');
 assert.throws(()=>applyCommand(s,{type:'canvas.rename',canvasId:'main',name:'   '}));
});
test('a failed batch leaves every original item untouched',()=>{
 const s=fresh(),before=structuredClone(s),i=getCanvas(s,'main').items[0];
 assert.throws(()=>applyCommand(s,{type:'items.update',canvasId:'main',updates:[{id:i.id,patch:{x:500}},{id:'missing',patch:{x:200}}]}));
 assert.deepEqual(s,before);
});
test('edits support batch undo and redo without modifying media',()=>{
 const s=fresh(),i=getCanvas(s,'main').items[0];
 const edited=applyCommand(s,{type:'items.update',canvasId:'main',updates:[{id:i.id,patch:{rotation:90,crop:{left:10,right:10,top:0,bottom:0}}}]}).state;
 assert.equal(getCanvas(edited,'main').items[0].rotation,90);
 const undone=applyCommand(edited,{type:'undo',canvasId:'main'}).state;
 assert.deepEqual(getCanvas(undone,'main').items,getCanvas(s,'main').items);
 const redone=applyCommand(undone,{type:'redo',canvasId:'main'}).state;
 assert.deepEqual(getCanvas(redone,'main').items,getCanvas(edited,'main').items);
 assert.deepEqual(redone.assets,s.assets);
});
test('replayed MCP imports do not duplicate objects',()=>{
 const cmd={type:'items.add',canvasId:'main',idempotencyKey:'generation-123',items:[{assetId:'villa'}]};
 const once=applyCommand(fresh(),cmd),twice=applyCommand(once.state,cmd);
 assert.equal(getCanvas(twice.state,'main').items.length,4);
 assert.equal(twice.state.revision,once.state.revision);
 assert.deepEqual(twice.result,once.result);
});
test('stale AI edits are rejected after the user changes the canvas',()=>{
 const s=fresh(); const changed=applyCommand(s,{type:'selection',canvasId:'main',ids:[]}).state;
 assert.throws(()=>applyCommand(changed,{type:'items.update',canvasId:'main',expectedRevision:0,updates:[]}),{status:409});
});
test('crop and video playback validation preserve usable ranges',()=>{
 const s=fresh(),id=getCanvas(s,'main').items[0].id;
 for(const patch of [{width:0},{crop:{left:60,right:60,top:0,bottom:0}},{playback:{rate:2,loop:true,muted:true,start:6,end:2}},{x:NaN}])
 assert.throws(()=>applyCommand(s,{type:'items.update',canvasId:'main',updates:[{id,patch}]}));
});
test('public state hides original asset paths and undo payloads',()=>{
 const s=publicState(fresh());assert.equal(s.assets.villa.path,undefined);assert.equal(s.assets.villa.url,'/media/villa?v=0');assert.equal(s.projects[0].canvases[0].history,undefined);
});
import {visibleItems,gridWindow} from '../src/viewport.mjs';
test('5000 canvas objects mount only visible media and a small overscan region',()=>{
 const items=Array.from({length:5000},(_,n)=>({id:n,x:n%100*600,y:Math.floor(n/100)*500,width:450,height:300,rotation:0}));
 const shown=visibleItems(items,{x:0,y:0,z:1},{width:1440,height:900});
 assert.ok(shown.length<20);assert.ok(shown.length>0);
 assert.equal(visibleItems(items,{x:-100000,y:-100000,z:1},{width:1440,height:900}).length,0);
});
test('thumbnail DOM count stays bounded for a 10000-item library',()=>{
 const top=gridWindow(10000,1000,220,0),bottom=gridWindow(10000,1000,220,180000);
 assert.ok(top.end-top.start<30);assert.ok(bottom.end-bottom.start<=30);assert.ok(bottom.start>1000);
});
