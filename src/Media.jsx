import {ModelMedia} from './ModelMedia.jsx';
import {useRef,useState,useEffect} from 'react';
import {Play,Pause,CornersOut} from '@phosphor-icons/react';
export const stamp=s=>`${String(Math.floor((s||0)/60)).padStart(2,'0')}:${String(Math.floor((s||0)%60)).padStart(2,'0')}`;
export function Media({item,asset,selected,onDuration,onError}){
 const ref=useRef(null),[duration,setDuration]=useState(0),[time,setTime]=useState(0),[playing,setPlaying]=useState(false),[failed,setFailed]=useState(false);
 const b=item.playback,c=item.crop;
 useEffect(()=>setFailed(false),[asset?.url]);
 useEffect(()=>{const v=ref.current;if(!v)return;v.playbackRate=b.rate;v.muted=b.muted;if(v.currentTime<b.start||b.end&&v.currentTime>b.end)v.currentTime=b.start;},[b.rate,b.muted,b.start,b.end,asset?.url]);
 useEffect(()=>{const v=ref.current;if(!v)return;const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)v.pause();});observer.observe(v);return()=>observer.disconnect();},[]);
 const style={position:'absolute',width:`${10000/(100-c.left-c.right)}%`,height:`${10000/(100-c.top-c.bottom)}%`,left:`${-c.left*100/(100-c.left-c.right)}%`,top:`${-c.top*100/(100-c.top-c.bottom)}%`,transform:item.flipX?'scaleX(-1)':undefined,objectFit:'fill'};
 function toggle(){const v=ref.current;if(v.paused){if(v.currentTime<b.start||v.currentTime>=(b.end||duration)-.05)v.currentTime=b.start;v.play().catch(()=>onError('无法播放此格式，请使用 MP4/H.264 或 WebM'));}else v.pause();}
 if(asset?.kind==='model')return <ModelMedia asset={asset}/>;
 return <><div className="media-crop">{item.text?<div className="text-object">{item.text}</div>:failed?<div className="missing-media">源文件不可用</div>:asset?.kind==='video'?<video ref={ref} src={asset.url} poster={asset.poster?`/media/${asset.poster}`:undefined} style={style} preload="metadata" playsInline muted={b.muted} onLoadedMetadata={e=>{setDuration(e.currentTarget.duration);onDuration(e.currentTarget.duration);if(b.start)e.currentTarget.currentTime=b.start;}} onError={()=>setFailed(true)} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>{if(b.loop){ref.current.currentTime=b.start;ref.current.play().catch(()=>{});}}} onTimeUpdate={e=>{const v=e.currentTarget;setTime(v.currentTime);if(b.end&&v.currentTime>=b.end){if(b.loop)v.currentTime=b.start;else{v.pause();v.currentTime=b.end;}}}}/>:<img style={style} src={asset?.url} alt={asset?.name||''} draggable="false" onError={()=>setFailed(true)}/>}</div>
 {asset?.kind==='video'&&!failed&&<div className={`video-controls ${selected?'visible':''}`} onPointerDown={e=>e.stopPropagation()}><button aria-label={playing?'暂停视频':'播放视频'} onClick={toggle}>{playing?<Pause size={14} weight="fill"/>:<Play size={14} weight="fill"/>}</button><span>{stamp(time)}</span><input aria-label="视频进度" type="range" min={b.start} max={b.end||duration||12} step=".01" value={Math.max(b.start,Math.min(time,b.end||duration||12))} onChange={e=>{ref.current.currentTime=Number(e.target.value);setTime(Number(e.target.value));}}/><span>{stamp(b.end||duration)}</span><button aria-label="全屏视频" onClick={()=>ref.current.requestFullscreen?.()}><CornersOut size={15}/></button></div>}</>;
}
