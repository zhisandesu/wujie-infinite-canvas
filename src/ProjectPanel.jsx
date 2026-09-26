import {useState,useRef,useLayoutEffect} from 'react';
import {FolderSimple,ImageSquare,Plus,Check,X} from '@phosphor-icons/react';
import {Button} from './ui.jsx';

export function ProjectPanel({projects,cid,onSelect,onCommand,onCreate,onClose}){
 const ref=useRef(null),drag=useRef(null),[pos,setPos]=useState(()=>{try{return JSON.parse(localStorage.getItem('canvas.projects.position'))||{x:77,y:100};}catch{return{x:77,y:100};}}),[editing,setEditing]=useState(null),[name,setName]=useState('');
 const bound=p=>{const r=ref.current?.getBoundingClientRect();return{x:Math.max(8,Math.min(innerWidth-(r?.width||278)-8,p.x)),y:Math.max(8,Math.min(innerHeight-(r?.height||300)-8,p.y))};};
 useLayoutEffect(()=>{const adjust=()=>setPos(p=>bound(p));const observer=new ResizeObserver(adjust);observer.observe(ref.current);window.addEventListener('resize',adjust);return()=>{observer.disconnect();window.removeEventListener('resize',adjust);};},[]);
 useLayoutEffect(()=>{localStorage.setItem('canvas.projects.position',JSON.stringify(pos));},[pos]);
 const start=(type,id,value)=>{setEditing({type,id});setName(value);};
 const finish=async()=>{if(!editing)return;const target=editing;setEditing(null);if(name.trim())await onCommand(target.type+'.rename',{[target.type==='project'?'projectId':'canvasId']:target.id,name:name.trim()});};
 const field=(type,id,value)=>editing?.id===id?<input className="rename-input" autoFocus aria-label={type==='project'?'项目名称':'画布名称'} value={name} onFocus={e=>e.target.select()} onChange={e=>setName(e.target.value)} onBlur={finish} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){setEditing(null);}}}/>:<span className="rename-label" title="双击重新命名" onClick={()=>{if(type==='canvas')onSelect(id);}} onDoubleClick={e=>{e.stopPropagation();start(type,id,value);}}>{value}</span>;
 return <aside data-ui ref={ref} className="side-panel glass project-panel" style={{left:pos.x,top:pos.y}} onPointerDown={e=>{if(e.button!==0||e.target.closest('button,input,.rename-label'))return;drag.current={x:e.clientX,y:e.clientY,pos};e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();}} onPointerMove={e=>{if(drag.current)setPos(bound({x:drag.current.pos.x+e.clientX-drag.current.x,y:drag.current.pos.y+e.clientY-drag.current.y}));}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
 <header><b>项目与画布</b><Button icon={X} label="关闭项目面板" onClick={onClose}/></header>
 <div className="project-list">{projects?.map(p=><section key={p.id}><div className="section-label"><FolderSimple size={15}/>{field('project',p.id,p.name)}</div>{p.canvases.map(c=><div key={c.id} className={`canvas-row ${c.id===cid?'chosen':''}`}><button className="canvas-select" aria-label={'打开画布 '+c.name} onClick={()=>onSelect(c.id)}><ImageSquare size={15}/></button>{field('canvas',c.id,c.name)}{c.id===cid&&<Check size={12}/>}</div>)}</section>)}</div>
 <button className="quiet-row" onClick={()=>onCreate('canvas')}><Plus size={14}/>为当前项目新建画布</button><button className="primary subtle" onClick={()=>onCreate('project')}><Plus size={14}/>新建项目</button><p className="panel-hint">双击名称改名 · 拖动空白处移动面板</p>
 </aside>;
}
