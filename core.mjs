export const TYPES=['rectangle','circle','star','text','button','pattern','icon','emblem'];
const local=new Set(['id','name','x','y','masterId','overrides']);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const safe=v=>record(v)&&!Object.keys(v).some(k=>['__proto__','constructor','prototype'].includes(k));
const id=v=>typeof v==='string'&&v.length>0;
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const optional=(o,keys,check)=>keys.every(k=>o[k]===undefined||check(o[k]));
function objectValid(o){return safe(o)&&id(o.id)&&TYPES.includes(o.type)&&['x','y','w','h','rotation','scale','outline','depth','size','points','opacity'].every(k=>Number.isFinite(o[k]))&&o.w>0&&o.h>0&&o.w<=10000&&o.h<=10000&&o.scale>0&&o.scale<=100&&o.opacity>=0&&o.opacity<=1&&['fill','stroke'].every(k=>color(o[k]))
 &&optional(o,['name','text','font','component','state','surface','domain','silhouette','symbol','modifier','pattern','effect'],v=>typeof v==='string')
 &&optional(o,['visible','polygon'],v=>typeof v==='boolean')
 &&optional(o,['outerColor','shadowColor','symbolColor'],color)
 &&optional(o,['spacing','tracking','glyphRotation','glyphScale','curve','skew','weight','outerOutline','radius','progress','tier','metalWidth','relief','symbolScale','symbolRotation','modifierScale','shine'],Number.isFinite)}
const motionValid=m=>safe(m)&&optional(m,['name'],v=>typeof v==='string')&&optional(m,['duration'],v=>Number.isFinite(v)&&v>0)&&optional(m,['intensity','stagger'],v=>Number.isFinite(v)&&v>=0)&&optional(m,['loop'],v=>typeof v==='boolean');
export function resolve(d,o){const m=d.masters?.find(m=>m.id===o.masterId);if(!m)return o;const overrides=Object.fromEntries(Object.entries(o.overrides||{}).filter(([k])=>!local.has(k)));return {...o,...m.properties,...overrides,id:o.id,name:o.name,x:o.x,y:o.y,masterId:o.masterId,overrides:o.overrides}}
export function valid(d){if(!safe(d)||d.schemaVersion!=='0.1.0'||!Array.isArray(d.objects)||d.objects.length>2000||(d.motion!==undefined&&!motionValid(d.motion)))return false;const masters=d.masters??[];if(!Array.isArray(masters)||!masters.every(m=>safe(m)&&id(m.id)&&objectValid(m.properties)&&!m.properties.masterId&&!m.properties.overrides)||new Set(masters.map(m=>m.id)).size!==masters.length)return false;const ids=new Set(masters.map(m=>m.id));return d.objects.every(o=>objectValid(o)&&(!o.masterId||ids.has(o.masterId))&&(o.overrides===undefined||safe(o.overrides))&&objectValid(resolve(d,o)))&&new Set(d.objects.map(o=>o.id)).size===d.objects.length}
export function pack(d,name){if(!valid(d))throw Error('Invalid document');return {format:'lostune-project',version:1,name,document:d}}
export function unpack(d){if(d?.format!==undefined&&(d.format!=='lostune-project'||d.version!==1))throw Error('Invalid or unsupported document');const v=d?.format==='lostune-project'?d.document:d;if(!valid(v))throw Error('Invalid or unsupported document');return v}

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
