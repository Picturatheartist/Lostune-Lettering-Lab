// @ts-check
/** @typedef {{x:number,y:number}} Point */
/** @typedef {Point & {id:string}} Anchor */
/** @typedef {Anchor & {scale:number,rotation:number}} Transformable */
/** @typedef {{left:number,right:number,top:number,bottom:number}} Bounds */
/** @typedef {Anchor & {bounds:Bounds}} BoundedAnchor */

// Align object anchors, not bounding-box edges. Return patches, never mutate inputs.
/** @param {Anchor[]} objects @param {string} axis @param {string} operation */
export function alignAnchors(objects,axis,operation){
 if((axis!=='x'&&axis!=='y')||objects.length<2)return [];
 const ordered=objects.slice().sort((a,b)=>a[axis]-b[axis]);
 const first=ordered[0][axis],last=ordered[ordered.length-1][axis];
 const center=objects.reduce((sum,o)=>sum+o[axis],0)/objects.length;
 if(operation==='center')return objects.map(o=>({id:o.id,[axis]:center}));
 if(operation==='distribute'&&objects.length>=3)return ordered.map((o,i)=>({id:o.id,[axis]:first+(last-first)*i/(ordered.length-1)}));
 return [];
}

// Transform object anchors around a shared document-space pivot.
// A uniform scale preserves the internal proportions of each object.
/** @param {Transformable[]} objects @param {Point} pivot @param {string} kind @param {number} amount */
export function transformSelection(objects,pivot,kind,amount){
 if(!Number.isFinite(amount)||!Number.isFinite(pivot?.x)||!Number.isFinite(pivot?.y)||!objects.length)return [];
 if(kind==='scale'){
  if(amount<=0||objects.some(o=>!Number.isFinite(o.scale)||o.scale<=0))return [];
  const min=Math.max(...objects.map(o=>.01/o.scale)),max=Math.min(...objects.map(o=>100/o.scale));
  const k=Math.max(Math.min(min,max),Math.min(max,amount));
  return objects.map(o=>({id:o.id,x:pivot.x+(o.x-pivot.x)*k,y:pivot.y+(o.y-pivot.y)*k,scale:o.scale*k}));
 }
 if(kind==='rotate'){
  const rad=amount*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
  return objects.map(o=>({id:o.id,x:pivot.x+(o.x-pivot.x)*c-(o.y-pivot.y)*s,y:pivot.y+(o.x-pivot.x)*s+(o.y-pivot.y)*c,rotation:o.rotation+amount}));
 }
 return [];
}
/** @param {Bounds[]} bounds */
export function unionBounds(bounds){
 if(!bounds.length)return null;
 const left=Math.min(...bounds.map(b=>b.left)),right=Math.max(...bounds.map(b=>b.right));
 const top=Math.min(...bounds.map(b=>b.top)),bottom=Math.max(...bounds.map(b=>b.bottom));
 return {left,right,top,bottom,cx:(left+right)/2,cy:(top+bottom)/2};
}
/** @param {BoundedAnchor[]} items @param {string} axis @param {string} edge */
export function alignBounds(items,axis,edge){
 if(items.length<2||(axis!=='x'&&axis!=='y')||!['min','center','max'].includes(edge))return [];
 const a=axis==='x'?'left':'top',b=axis==='x'?'right':'bottom';
 const union=unionBounds(items.map(i=>i.bounds));if(!union)return [];
 const target=edge==='min'?union[a]:edge==='max'?union[b]:(union[a]+union[b])/2;
 return items.map(o=>{const current=edge==='min'?o.bounds[a]:edge==='max'?o.bounds[b]:(o.bounds[a]+o.bounds[b])/2;return {id:o.id,[axis]:o[axis]+target-current}});
}
/** @param {number} anchor @param {number} delta @param {number} step */
export function snapDelta(anchor,delta,step){
 return Number.isFinite(step)&&step>0?Math.round((anchor+delta)/step)*step-anchor:delta;
}
