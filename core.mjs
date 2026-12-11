export const TYPES=['rectangle','circle','star','text','button','pattern','icon','emblem'];
const local=new Set(['id','name','x','y','masterId','overrides','groupId']);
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
export function resolve(d,o){const m=d.masters?.find(m=>m.id===o.masterId);if(!m)return o;const overrides=Object.fromEntries(Object.entries(o.overrides||{}).filter(([k])=>!local.has(k)));return {...o,...m.properties,...overrides,id:o.id,name:o.name,x:o.x,y:o.y,masterId:o.masterId,overrides:o.overrides,groupId:o.groupId}}
export function valid(d){if(!safe(d)||d.schemaVersion!=='0.1.0'||!Array.isArray(d.objects)||d.objects.length>2000||!validGroups(d)||(d.motion!==undefined&&!motionValid(d.motion)))return false;const masters=d.masters??[];if(!Array.isArray(masters)||!masters.every(m=>safe(m)&&id(m.id)&&objectValid(m.properties)&&!m.properties.masterId&&!m.properties.overrides&&m.properties.groupId===undefined)||new Set(masters.map(m=>m.id)).size!==masters.length)return false;const ids=new Set(masters.map(m=>m.id));return d.objects.every(o=>objectValid(o)&&(!o.masterId||ids.has(o.masterId))&&(o.overrides===undefined||safe(o.overrides))&&objectValid(resolve(d,o)))&&new Set(d.objects.map(o=>o.id)).size===d.objects.length}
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

/* Group hierarchy is optional, backwards-compatible metadata. Geometry and z-order
   remain in document coordinates, so grouping never changes the artwork. */
export function validGroups(d){
 const groups=d.groups===undefined?[]:d.groups;
 if(!Array.isArray(groups)||groups.length>2000||!groups.every(g=>safe(g)&&id(g.id)&&typeof g.name==='string'&&g.name.trim().length>0&&optional(g,['parentId'],id)))return false;
 const map=new Map(groups.map(g=>[g.id,g]));
 if(map.size!==groups.length||d.objects.some(o=>!safe(o)||map.has(o.id)||(o.groupId!==undefined&&!map.has(o.groupId))))return false;
 for(const g of groups){let p=g;const seen=new Set();while(p){if(seen.has(p.id))return false;seen.add(p.id);if(p.parentId===undefined)break;p=map.get(p.parentId);if(!p)return false}}
 return true;
}
export function groupMembers(d,groupId){
 const ids=new Set([groupId]);let changed=true;
 while(changed){changed=false;for(const g of d.groups||[])if(ids.has(g.parentId)&&!ids.has(g.id)){ids.add(g.id);changed=true}}
 return d.objects.filter(o=>ids.has(o.groupId));
}
export function topGroup(d,object){
 const map=new Map((d.groups||[]).map(g=>[g.id,g]));let g=map.get(object?.groupId);
 while(g?.parentId&&map.has(g.parentId))g=map.get(g.parentId);
 return g?.id;
}
// Represent a selection as complete groups and individual objects, without overlap.
export function selectionUnits(d,ids){
 const chosen=new Set(ids),groups=d.groups||[],complete=new Set(groups.filter(g=>{const members=groupMembers(d,g.id);return members.length&&members.every(o=>chosen.has(o.id))}).map(g=>g.id));
 const units=[];
 function covered(parent){while(parent){if(complete.has(parent))return true;parent=groups.find(g=>g.id===parent)?.parentId}return false}
 for(const g of groups)if(complete.has(g.id)&&!covered(g.parentId))units.push({kind:'group',id:g.id,parentId:g.parentId});
 for(const o of d.objects)if(chosen.has(o.id)&&!covered(o.groupId))units.push({kind:'object',id:o.id,parentId:o.groupId});
 return units;
}
export function groupingPlan(d,ids){
 const units=selectionUnits(d,ids);
 if(units.length<2||units.some(u=>u.parentId!==units[0].parentId))return null;
 return {units,parentId:units[0].parentId};
}
export function createGroup(d,ids,newId,name){
 const plan=groupingPlan(d,ids);
 if(!plan||!id(newId)||!name?.trim()||(d.groups||[]).some(g=>g.id===newId)||d.objects.some(o=>o.id===newId))return null;
 const group={id:newId,name:name.trim()};if(plan.parentId!==undefined)group.parentId=plan.parentId;
 const groupIds=new Set(plan.units.filter(u=>u.kind==='group').map(u=>u.id)),objectIds=new Set(plan.units.filter(u=>u.kind==='object').map(u=>u.id));
 return {...d,groups:[...(d.groups||[]).map(g=>groupIds.has(g.id)?{...g,parentId:newId}:g),group],objects:d.objects.map(o=>objectIds.has(o.id)?{...o,groupId:newId}:o)};
}
export function removeGroup(d,id){
 const group=d.groups?.find(g=>g.id===id);if(!group)return null;
 function reparent(value,key){const result={...value};if(group.parentId===undefined)delete result[key];else result[key]=group.parentId;return result}
 return {...d,groups:d.groups.filter(g=>g.id!==id).map(g=>g.parentId===id?reparent(g,'parentId'):g),objects:d.objects.map(o=>o.groupId===id?reparent(o,'groupId'):o)};
}
export function pruneGroups(d){
 if(!d.groups)return d;
 const used=new Set(d.objects.map(o=>o.groupId).filter(Boolean)),map=new Map(d.groups.map(g=>[g.id,g]));
 for(const id of used){const p=map.get(id)?.parentId;if(p)used.add(p)}
 return {...d,groups:d.groups.filter(g=>used.has(g.id))};
}
// Full selected subtrees are cloned with fresh IDs; partial child selections
// duplicate inside their original parent. Shared masters remain linked.
export function duplicateGrouped(d,ids,newId,offset=20){
 const chosen=new Set(ids),objects=d.objects.filter(o=>chosen.has(o.id)),groups=d.groups||[],map=new Map(),units=selectionUnits(d,chosen);
 const roots=new Set(units.filter(u=>u.kind==='group').map(u=>u.id));
 function inCopy(g){let p=g;while(p){if(roots.has(p.id))return true;p=groups.find(x=>x.id===p.parentId)}return false}
 const copyGroups=groups.filter(inCopy);for(const g of copyGroups)map.set(g.id,newId());
 const addedGroups=copyGroups.map(g=>({...g,id:map.get(g.id),name:roots.has(g.id)?g.name+' copy':g.name,...(g.parentId!==undefined?{parentId:map.get(g.parentId)||g.parentId}:{})}));
 const copies=objects.map(o=>({...JSON.parse(JSON.stringify(o)),id:newId(),name:o.name+' copy',x:o.x+offset,y:o.y+offset,...(o.groupId!==undefined?{groupId:map.get(o.groupId)||o.groupId}:{})}));
 return {document:{...d,...(d.groups||addedGroups.length?{groups:[...groups,...addedGroups]}:{}),objects:[...d.objects,...copies]},ids:copies.map(o=>o.id)};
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
