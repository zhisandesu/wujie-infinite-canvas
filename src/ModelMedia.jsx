import {useEffect,useRef,useState} from 'react';
import {Cube,X,ArrowsOut,ArrowCounterClockwise,Plus,Minus,Polygon} from '@phosphor-icons/react';
import {Button} from './ui.jsx';
export function ModelMedia({asset}){
 const [src,setSrc]=useState(null),[error,setError]=useState(null);
 useEffect(()=>{let live=true,job;setSrc(null);setError(null);import('./model-engine.js').then(engine=>{if(!live)return;job=engine.requestPoster(asset);job.promise.then(url=>live&&setSrc(url)).catch(e=>{if(live&&e.name!=='AbortError')setError(e.message);});});return()=>{live=false;job?.cancel();};},[asset.url]);
 return <div className="model-poster">{src?<img src={src} alt={asset.name} draggable="false"/>:<div><Cube size={30} weight="thin"/><span>{error||'正在预览模型…'}</span></div>}<span className="model-label">3D · {(asset.extension||'MODEL').toUpperCase()}</span></div>;
}
export function ModelViewer({asset,onClose}){
 const ref=useRef(null),actions=useRef(null),[error,setError]=useState(null),[ready,setReady]=useState(false),[wire,setWire]=useState(false);
 useEffect(()=>{let live=true,dispose;import('./model-engine.js').then(async engine=>{try{const cleanup=await engine.mountViewer(asset,ref.current,a=>{if(live){actions.current=a;setReady(true);}});if(live)dispose=cleanup;else cleanup();}catch(e){if(live)setError(e.message);}});return()=>{live=false;dispose?.();};},[asset.url]);
 return <div data-ui className="crop-overlay model-overlay" role="dialog" aria-label="3D 模型预览"><div className="crop-editor glass"><header className="crop-header"><div><Cube size={17}/><b>3D 预览</b><span>{asset.name}</span></div><Button icon={X} label="关闭 3D 预览" onClick={onClose}/></header><div className="model-view-stage"><canvas ref={ref}/>{!ready&&<div className="model-loading">{error||'正在载入模型…'}</div>}</div><footer className="crop-footer"><span className="crop-instruction">拖动旋转 · 滚轮缩放 · 右键拖动平移</span><div className="crop-actions"><Button icon={Polygon} label="显示线框" active={wire} onClick={()=>{actions.current?.wireframe(!wire);setWire(!wire);}}/><Button icon={ArrowCounterClockwise} label="重置视角" onClick={()=>actions.current?.reset()}/><Button icon={Minus} label="缩小模型" onClick={()=>actions.current?.zoom(1.2)}/><Button icon={Plus} label="放大模型" onClick={()=>actions.current?.zoom(1/1.2)}/></div></footer></div></div>;
}
