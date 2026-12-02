// DOM order may group teams by division rather than by their visual rows.
export function spatialNeighbor(items,current,key) {
 const origin=items[current];if(!origin)return -1;
 const horizontal=key==='ArrowLeft'||key==='ArrowRight';
 if(!horizontal&&key!=='ArrowUp'&&key!=='ArrowDown')return -1;
 const sign=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
 const center=r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2});
 const a=center(origin);
 return items.map((r,index)=>{
  const b=center(r),distance=sign*(horizontal?b.x-a.x:b.y-a.y);
  const aligned=horizontal?r.top<origin.bottom&&r.bottom>origin.top:r.left<origin.right&&r.right>origin.left;
  return {index,distance,aligned,offset:Math.abs(horizontal?b.y-a.y:b.x-a.x),disabled:r.disabled};
 }).filter(r=>r.index!==current&&!r.disabled&&r.distance>1)
 .sort((a,b)=>Number(b.aligned)-Number(a.aligned)||Math.hypot(a.distance,a.offset)-Math.hypot(b.distance,b.offset))[0]?.index ?? -1;
}
