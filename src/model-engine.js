import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export async function loadModel(asset,signal){
 const manager=new THREE.LoadingManager();
 manager.setURLModifier(url=>{if(url.startsWith('blob:')||url.startsWith('data:'))return url;if(/^(https?:|file:|\/\/)/i.test(url))throw new Error('模型的外部网络引用暂不加载');return '/api/model-resource?assetId='+encodeURIComponent(asset.id)+'&relative='+encodeURIComponent(url)+'&v='+encodeURIComponent(asset.mediaVersion||'0');});
 const response=await fetch(asset.url,{signal});if(!response.ok)throw new Error('模型源文件不可用');
 const bytes=await response.arrayBuffer(),extension=asset.extension||asset.name.split('.').pop().toLowerCase();let model;
 if(extension==='glb'||extension==='gltf'){const gltf=await new Promise((resolve,reject)=>new GLTFLoader(manager).parse(bytes,'',resolve,reject));model=gltf.scene;}
 else if(extension==='obj')model=new OBJLoader(manager).parse(new TextDecoder().decode(bytes));
 else if(extension==='stl')model=new THREE.Mesh(new STLLoader(manager).parse(bytes),new THREE.MeshStandardMaterial({color:0xbab9b1,metalness:.35,roughness:.38}));
 else throw new Error('支持 GLB、glTF、OBJ 和 STL');
 model.traverse(o=>{if(o.isMesh){if(extension==='obj')o.material=new THREE.MeshStandardMaterial({color:0xc3afa0,metalness:.25,roughness:.32});o.castShadow=false;o.frustumCulled=true;}});
 return model;
}
export function createStage(model,width,height,canvas){
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});renderer.setPixelRatio(1);renderer.setSize(width,height);renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xe3efff,0x4e4035,2.3));const key=new THREE.DirectionalLight(0xffe8d4,4);key.position.set(4,6,5);scene.add(key);const rim=new THREE.DirectionalLight(0xc2e4ff,3);rim.position.set(-4,2,-3);scene.add(rim);scene.add(model);
 const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3()),extent=bounds.getSize(new THREE.Vector3());if(!Number.isFinite(center.x)||extent.length()===0)throw new Error('模型中没有可显示的几何体');model.position.sub(center);
 const radius=Math.max(extent.length()/2,.01),camera=new THREE.PerspectiveCamera(36,width/height,radius/100,radius*100);const distance=radius/(Math.sin(THREE.MathUtils.degToRad(18)))*1.08;camera.position.set(.9,.55,1).normalize().multiplyScalar(distance);camera.lookAt(0,0,0);
 const initial=camera.position.clone(),render=()=>renderer.render(scene,camera);
 function dispose(){scene.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});renderer.dispose();renderer.forceContextLoss();}
 return {renderer,scene,camera,render,dispose,initial,radius};
}
const cache=new Map(),jobs=[];let running=false;
async function next(){if(running)return;running=true;while(jobs.length){const job=jobs.shift();if(job.cancelled)continue;let stage;try{const model=await loadModel(job.asset,job.controller.signal);if(job.cancelled){model.traverse(o=>o.geometry?.dispose());continue;}stage=createStage(model,640,480);stage.render();const poster=stage.renderer.domElement.toDataURL('image/webp',.84);cache.set(job.asset.url,poster);if(cache.size>80)cache.delete(cache.keys().next().value);job.resolve(poster);}catch(e){job.reject(e);}finally{stage?.dispose();}}running=false;}
export function requestPoster(asset){const known=cache.get(asset.url);if(known)return{promise:Promise.resolve(known),cancel(){}};const job={asset,controller:new AbortController()};const promise=new Promise((resolve,reject)=>Object.assign(job,{resolve,reject}));jobs.push(job);next();return{promise,cancel(){job.cancelled=true;job.controller.abort();}};}
export async function mountViewer(asset,canvas,onReady){const model=await loadModel(asset);const stage=createStage(model,canvas.clientWidth||800,canvas.clientHeight||600,canvas);const controls=new OrbitControls(stage.camera,canvas);controls.enableDamping=false;controls.target.set(0,0,0);controls.addEventListener('change',stage.render);controls.update();const resize=new ResizeObserver(([e])=>{const w=e.contentRect.width,h=e.contentRect.height;if(w&&h){stage.camera.aspect=w/h;stage.camera.updateProjectionMatrix();stage.renderer.setSize(w,h,false);stage.render();}});resize.observe(canvas);stage.render();const actions={reset(){stage.camera.position.copy(stage.initial);controls.target.set(0,0,0);controls.update();stage.render();},wireframe(value){stage.scene.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)m.wireframe=value;});stage.render();},zoom(factor){stage.camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);controls.update();stage.render();}};onReady(actions);return()=>{resize.disconnect();controls.dispose();stage.dispose();};}
