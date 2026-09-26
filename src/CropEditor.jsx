import {useEffect,useRef,useState} from 'react';
import {X,Crop,ArrowCounterClockwise,Eye,Check} from '@phosphor-icons/react';
import {Button} from './ui.jsx';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const initial={left:0,top:0,right:0,bottom:0};

// Keep the source's scale and the opposite edges in place when cropping,
// including items that have been rotated on the canvas.
export function cropPatch(item,crop){
 const old=item.crop,fw=1-(old.left+old.right)/100,fh=1-(old.top+old.bottom)/100;
 const width=Math.max(24,item.width*(1-(crop.left+crop.right)/100)/fw);
 const height=Math.max(24,item.height*(1-(crop.top+crop.bottom)/100)/fh);
 const dx=item.width*((crop.left-old.left)-(crop.right-old.right))/200/fw;
 const dy=item.height*((crop.top-old.top)-(crop.bottom-old.bottom))/200/fh;
 const a=item.rotation*Math.PI/180;
 return {crop,width,height,x:item.x+(item.width-width)/2+dx*Math.cos(a)-dy*Math.sin(a),y:item.y+(item.height-height)/2+dx*Math.sin(a)+dy*Math.cos(a)};
}

export function CropEditor({item,asset,onClose,onApply}){
 const [crop,setCrop]=useState({...item.crop}),[preview,setPreview]=useState(false),[size,setSize]=useState({width:800,height:500});
 const stage=useRef(null),media=useRef(null),drag=useRef(null);
 const fw=1-(crop.left+crop.right)/100,fh=1-(crop.top+crop.bottom)/100;
 const ratio=asset.width/asset.height;
 useEffect(()=>{const o=new ResizeObserver(([entry])=>setSize({width:entry.contentRect.width,height:entry.contentRect.height}));o.observe(stage.current);return()=>o.disconnect();},[]);
 const availableW=Math.max(120,size.width-80),availableH=Math.max(120,size.height-60),w=Math.min(availableW,availableH*ratio),h=w/ratio;
 const previewW=Math.min(availableW,availableH*ratio*fw/fh),previewH=previewW/(ratio*fw/fh);
 function start(e,handle){if(e.button!==0||preview)return;e.preventDefault();e.stopPropagation();const rect=media.current.getBoundingClientRect();drag.current={sx:e.clientX,sy:e.clientY,rect,handle,crop:{...crop}};e.currentTarget.setPointerCapture(e.pointerId);}
 function move(e){const g=drag.current;if(!g)return;const dx=(e.clientX-g.sx)/g.rect.width*100,dy=(e.clientY-g.sy)/g.rect.height*100,c=g.crop;let next={...c};
  if(g.handle==='move'){const mx=clamp(dx,-c.left,c.right),my=clamp(dy,-c.top,c.bottom);next={left:c.left+mx,right:c.right-mx,top:c.top+my,bottom:c.bottom-my};}
  else{if(g.handle.includes('w'))next.left=clamp(c.left+dx,0,95-c.right);if(g.handle.includes('e'))next.right=clamp(c.right-dx,0,95-c.left);if(g.handle.includes('n'))next.top=clamp(c.top+dy,0,95-c.bottom);if(g.handle.includes('s'))next.bottom=clamp(c.bottom-dy,0,95-c.top);}
  setCrop(next);
 }
 function preset(r){if(!r){setCrop(initial);return;}let nw=fw,nh=fh;if(ratio*nw/nh>r)nw=nh*r/ratio;else nh=nw*ratio/r;const cx=(crop.left+100-crop.right)/2,cy=(crop.top+100-crop.bottom)/2;setCrop({left:cx-nw*50,right:100-cx-nw*50,top:cy-nh*50,bottom:100-cy-nh*50});}
 const imageStyle=preview?{width:`${100/fw}%`,height:`${100/fh}%`,left:`${-crop.left/fw}%`,top:`${-crop.top/fh}%`,transform:item.flipX?'scaleX(-1)':undefined}:{width:'100%',height:'100%',transform:item.flipX?'scaleX(-1)':undefined};
 return <div data-ui className="crop-overlay" role="dialog" aria-modal="true" aria-label="裁剪素材">
  <div className="crop-editor glass"><header className="crop-header"><div><Crop size={17} weight="light"/><b>裁剪</b><span>{asset.name}</span></div><Button icon={X} label="关闭裁剪" onClick={onClose}/></header>
   <div className="crop-stage" ref={stage}>
    <div className={`crop-source ${preview?'is-preview':''}`} ref={media} style={{width:preview?previewW:w,height:preview?previewH:h}} onPointerMove={move} onPointerUp={()=>drag.current=null} onLostPointerCapture={()=>drag.current=null}>
     {asset.kind==='video'?<video src={asset.url} poster={asset.poster?`/media/${asset.poster}`:undefined} muted preload="metadata" style={imageStyle}/>:<img src={asset.url} alt="放大裁剪预览" draggable="false" style={imageStyle}/>}
     {!preview&&<div className="crop-frame" aria-label="移动裁剪框" style={{left:`${crop.left}%`,top:`${crop.top}%`,right:`${crop.right}%`,bottom:`${crop.bottom}%`}} onPointerDown={e=>start(e,'move')}>
      <div className="crop-thirds"><i/><i/><i/><i/></div>
      {['nw','n','ne','e','se','s','sw','w'].map(k=><div key={k} role="button" aria-label={`裁剪边框 ${k}`} className={`crop-grip ${k}`} onPointerDown={e=>start(e,k)}/>)}
      <span className="crop-dimensions">{Math.round(asset.width*fw)} × {Math.round(asset.height*fh)}</span>
     </div>}
    </div>
   </div>
   <footer className="crop-footer"><div className="crop-presets"><button onClick={()=>preset(null)}>完整画面</button><button onClick={()=>preset(1)}>1:1</button><button onClick={()=>preset(4/3)}>4:3</button><button onClick={()=>preset(16/9)}>16:9</button><button onClick={()=>preset(9/16)}>9:16</button></div><span className="crop-instruction">{preview?'裁剪后的效果':'拖动边框选取范围 · 拖动框内调整位置'}</span><div className="crop-actions"><Button icon={ArrowCounterClockwise} label="重置裁剪" onClick={()=>{setCrop(initial);setPreview(false);}}/><Button icon={Eye} label="预览裁剪结果" active={preview} onClick={()=>setPreview(!preview)}/><button className="primary" onClick={()=>onApply(crop)}><Check size={14}/>完成</button></div></footer>
  </div>
 </div>;
}
