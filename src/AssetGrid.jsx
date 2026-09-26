import {useEffect,useRef,useState} from 'react';
import {gridWindow} from './viewport.mjs';
export function AssetGrid({entries,renderItem}){
 const ref=useRef(null),[size,setSize]=useState({width:600,height:160}),[scroll,setScroll]=useState(0);
 useEffect(()=>{const o=new ResizeObserver(([e])=>setSize({width:e.contentRect.width,height:e.contentRect.height}));o.observe(ref.current);return()=>o.disconnect();},[]);
 const tileWidth=innerWidth<=800?119:143,rowHeight=innerWidth<=800?119:133;
 const range=gridWindow(entries.length,size.width,size.height,scroll,tileWidth,rowHeight);
 useEffect(()=>{if(ref.current&&scroll>range.height){ref.current.scrollTop=0;setScroll(0);}},[range.height,scroll]);
 return <div className="virtual-assets" ref={ref} onScroll={e=>setScroll(e.currentTarget.scrollTop)}><div style={{height:range.height,position:'relative'}}>{entries.slice(range.start,range.end).map((entry,n)=>{const index=range.start+n;return <div className="virtual-asset-cell" key={entry.id||entry.relative||index} style={{position:'absolute',left:index%range.columns*(tileWidth+14),top:Math.floor(index/range.columns)*rowHeight,width:tileWidth}}>{renderItem(entry)}</div>;})}{!entries.length&&<div className="library-empty">没有匹配的素材</div>}</div></div>;
}
