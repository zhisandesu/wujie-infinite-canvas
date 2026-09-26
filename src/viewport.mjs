export function itemBounds(item){
 const a=(item.rotation||0)*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
 const w=item.width*c+item.height*s,h=item.width*s+item.height*c;
 return {left:item.x+item.width/2-w/2,top:item.y+item.height/2-h/2,right:item.x+item.width/2+w/2,bottom:item.y+item.height/2+h/2};
}
export function visibleItems(items,camera,viewport,margin=240){
 const left=(-camera.x-margin)/camera.z,top=(-camera.y-margin)/camera.z,right=(viewport.width-camera.x+margin)/camera.z,bottom=(viewport.height-camera.y+margin)/camera.z;
 return items.filter(i=>{const b=itemBounds(i);return b.right>=left&&b.left<=right&&b.bottom>=top&&b.top<=bottom;});
}
export function gridWindow(count,width,height,scrollTop,tileWidth=143,rowHeight=133,gap=14){
 const columns=Math.max(1,Math.floor((width+gap)/(tileWidth+gap))),rows=Math.ceil(count/columns);
 const first=Math.max(0,Math.floor(scrollTop/rowHeight)-1),last=Math.min(rows,Math.ceil((scrollTop+height)/rowHeight)+1);
 return {columns,start:first*columns,end:Math.min(count,last*columns),height:rows*rowHeight};
}
