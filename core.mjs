import {valid,validAssets} from './src/core/document/validation.mjs';
export {TYPES,valid,validGroups,validArtboards,validAssets} from './src/core/document/validation.mjs';
export {pack,unpack} from './src/core/document/serialization.mjs';
import {captureAsset as captureAssetInternal,instantiateAsset as instantiateAssetInternal} from './src/core/document/assets.mjs';
import {groupMembers,createGroup,removeGroup,pruneGroups,duplicateGrouped} from './src/core/document/groups.mjs';
export {groupMembers,topGroup,selectionUnits,groupingPlan,createGroup,removeGroup,pruneGroups,duplicateGrouped} from './src/core/document/groups.mjs';
import {resolve} from './src/core/document/instances.mjs';
export {resolve,selectionLocked} from './src/core/document/instances.mjs';
import {DEFAULT_BOARD,artboardsOf,boardOf,boardObjects,boardMotion} from './src/core/document/artboards.mjs';
export {DEFAULT_BOARD,artboardsOf,boardOf,boardObjects,boardMotion,setBoardMotion,addArtboard,deleteArtboard,duplicateArtboard,replaceBoardObjects} from './src/core/document/artboards.mjs';
// Canvas navigation is editor state, never serialized into artwork documents.
export const ARTBOARD=Object.freeze({x:0,y:0,width:960,height:540});
export const MIN_ZOOM=.25,MAX_ZOOM=8;
export function zoomView(view,requested,anchor){
 const zoom=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,requested));
 if(!Number.isFinite(zoom)||!Number.isFinite(anchor?.x)||!Number.isFinite(anchor?.y))return {...view};
 const width=ARTBOARD.width/zoom,height=ARTBOARD.height/zoom;
 return {x:anchor.x-(anchor.x-view.x)*width/view.width,y:anchor.y-(anchor.y-view.y)*height/view.height,width,height};
}

// Move selected objects one layer step without changing their relative order.
export function reorderSelection(objects,ids,direction){
 const result=objects.slice(),selected=new Set(ids);
 if(direction>0){
  for(let i=result.length-2;i>=0;i--)if(selected.has(result[i].id)&&!selected.has(result[i+1].id))[result[i],result[i+1]]=[result[i+1],result[i]];
 }else if(direction<0){
  for(let i=1;i<result.length;i++)if(selected.has(result[i].id)&&!selected.has(result[i-1].id))[result[i],result[i-1]]=[result[i-1],result[i]];
 }
 return result;
}
// Align object anchors, not bounding-box edges. Return patches, never mutate inputs.
export function alignAnchors(objects,axis,operation){
 if(!['x','y'].includes(axis)||objects.length<2)return [];
 const ordered=objects.slice().sort((a,b)=>a[axis]-b[axis]);
 const first=ordered[0][axis],last=ordered.at(-1)[axis];
 const center=objects.reduce((sum,o)=>sum+o[axis],0)/objects.length;
 if(operation==='center')return objects.map(o=>({id:o.id,[axis]:center}));
 if(operation==='distribute'&&objects.length>=3)return ordered.map((o,i)=>({id:o.id,[axis]:first+(last-first)*i/(ordered.length-1)}));
 return [];
}

// Transform object anchors around a shared document-space pivot.
// A uniform scale preserves the internal proportions of each object.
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
export function unionBounds(bounds){
 if(!bounds.length)return null;
 const left=Math.min(...bounds.map(b=>b.left)),right=Math.max(...bounds.map(b=>b.right));
 const top=Math.min(...bounds.map(b=>b.top)),bottom=Math.max(...bounds.map(b=>b.bottom));
 return {left,right,top,bottom,cx:(left+right)/2,cy:(top+bottom)/2};
}
export function alignBounds(items,axis,edge){
 if(items.length<2||!['x','y'].includes(axis)||!['min','center','max'].includes(edge))return [];
 const a=axis==='x'?'left':'top',b=axis==='x'?'right':'bottom';
 const union=unionBounds(items.map(i=>i.bounds));
 const target=edge==='min'?union[a]:edge==='max'?union[b]:(union[a]+union[b])/2;
 return items.map(o=>{const current=edge==='min'?o.bounds[a]:edge==='max'?o.bounds[b]:(o.bounds[a]+o.bounds[b])/2;return {id:o.id,[axis]:o[axis]+target-current}});
}
export function snapDelta(anchor,delta,step){
 return Number.isFinite(step)&&step>0?Math.round((anchor+delta)/step)*step-anchor:delta;
}

// Workspace preferences never belong to the artwork document.
export const PANEL_LIMITS=Object.freeze({library:[160,420,244],layers:[145,350,174],inspector:[185,440,244]});
export function normalizeWorkspace(value){
 const panels={};for(const [name,[min,max,initial]] of Object.entries(PANEL_LIMITS)){
  const raw=value?.[name];panels[name]={width:Number.isFinite(raw?.width)?Math.round(Math.max(min,Math.min(max,raw.width))):initial,hidden:raw?.hidden===true};
 }
 return panels;
}
export function workspaceLayout(value,viewportWidth){
 const prefs=normalizeWorkspace(value),wide=viewportWidth>=1100,medium=viewportWidth>=701;
 const keys=Object.keys(PANEL_LIMITS),active=keys.filter(k=>!prefs[k].hidden&&(wide||(medium&&k!=='library')));
 const widths=Object.fromEntries(keys.map(k=>[k,prefs[k].hidden?0:prefs[k].width]));
 const minCanvas=wide?340:260,splitter=wide?6:0;
 if(medium){
  const budget=Math.max(0,viewportWidth-minCanvas-active.length*splitter);
  const total=active.reduce((n,k)=>n+widths[k],0),minimum=active.reduce((n,k)=>n+PANEL_LIMITS[k][0],0);
  if(total>budget&&total>minimum){
   const fraction=Math.max(0,Math.min(1,(budget-minimum)/(total-minimum)));
   for(const k of active)widths[k]=Math.floor(PANEL_LIMITS[k][0]+(widths[k]-PANEL_LIMITS[k][0])*fraction);
  }
 }
 return {widths,wide,medium};
}
export function resizeWorkspace(value,viewportWidth,key,requested){
 const prefs=normalizeWorkspace(value),layout=workspaceLayout(prefs,viewportWidth);
 if(!PANEL_LIMITS[key]||prefs[key].hidden||!layout.wide||!Number.isFinite(requested))return prefs;
 const others=Object.keys(PANEL_LIMITS).filter(k=>k!==key&&!prefs[k].hidden);
 const budget=viewportWidth-340-(others.length+1)*6-others.reduce((n,k)=>n+layout.widths[k],0);
 const [min,max]=PANEL_LIMITS[key];prefs[key].width=Math.round(Math.max(min,Math.min(max,budget,requested)));
 // Freeze other panels at their current effective widths during the explicit resize.
 for(const k of others)prefs[k].width=layout.widths[k];
 return prefs;
}


export function reorderBoardSelection(d,board,ids,direction){
 const reordered=reorderSelection(boardObjects(d,board),ids,direction);let i=0;
 return d.objects.map(o=>boardOf(o)===board?reordered[i++]:o);
}


export function captureAsset(d,ids,newId,name){return captureAssetInternal(d,ids,newId,name,validAssets)}
export function instantiateAsset(d,assetId,board,newId,anchor={x:480,y:270}){return instantiateAssetInternal(d,assetId,board,newId,anchor,valid)}
export function appendBoardObjects(d,board,objects){
 if(!artboardsOf(d).some(b=>b.id===board)||!objects.length||d.objects.length+objects.length>2000)return null;
 const placed=objects.map(raw=>{const o={...raw};delete o.artboardId;if(board!==DEFAULT_BOARD)o.artboardId=board;return o});
 const next={...d,objects:[...d.objects,...placed]};return valid(next)?next:null;
}
