export const TYPES=['rectangle','circle','star','text','button','pattern','icon','emblem'];
const local=new Set(['id','name','x','y','masterId','overrides','groupId','artboardId','locked']);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const safe=v=>record(v)&&!Object.keys(v).some(k=>['__proto__','constructor','prototype'].includes(k));
const id=v=>typeof v==='string'&&v.length>0;
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const optional=(o,keys,check)=>keys.every(k=>o[k]===undefined||check(o[k]));
function objectValid(o){return safe(o)&&id(o.id)&&TYPES.includes(o.type)&&['x','y','w','h','rotation','scale','outline','depth','size','points','opacity'].every(k=>Number.isFinite(o[k]))&&o.w>0&&o.h>0&&o.w<=10000&&o.h<=10000&&o.scale>0&&o.scale<=100&&o.opacity>=0&&o.opacity<=1&&['fill','stroke'].every(k=>color(o[k]))
 &&optional(o,['name','text','font','component','state','surface','domain','silhouette','symbol','modifier','pattern','effect'],v=>typeof v==='string')
 &&optional(o,['visible','polygon','locked'],v=>typeof v==='boolean')
 &&optional(o,['outerColor','shadowColor','symbolColor'],color)
 &&optional(o,['spacing','tracking','glyphRotation','glyphScale','curve','skew','weight','outerOutline','radius','progress','tier','metalWidth','relief','symbolScale','symbolRotation','modifierScale','shine'],Number.isFinite)}
const motionValid=m=>safe(m)&&optional(m,['name'],v=>typeof v==='string')&&optional(m,['duration'],v=>Number.isFinite(v)&&v>0)&&optional(m,['intensity','stagger'],v=>Number.isFinite(v)&&v>=0)&&optional(m,['loop'],v=>typeof v==='boolean');
export function resolve(d,o){const m=d.masters?.find(m=>m.id===o.masterId);if(!m)return o;const overrides=Object.fromEntries(Object.entries(o.overrides||{}).filter(([k])=>!local.has(k)));return {...o,...m.properties,...overrides,id:o.id,name:o.name,x:o.x,y:o.y,masterId:o.masterId,overrides:o.overrides,groupId:o.groupId,artboardId:o.artboardId,locked:o.locked}}
export function valid(d){if(!safe(d)||d.schemaVersion!=='0.1.0'||!Array.isArray(d.objects)||d.objects.length>2000||!validGroups(d)||!validArtboards(d)||!validAssets(d)||(d.motion!==undefined&&!motionValid(d.motion)))return false;const masters=d.masters??[];if(!Array.isArray(masters)||!masters.every(m=>safe(m)&&id(m.id)&&objectValid(m.properties)&&!m.properties.masterId&&!m.properties.overrides&&m.properties.groupId===undefined&&m.properties.artboardId===undefined&&m.properties.locked===undefined)||new Set(masters.map(m=>m.id)).size!==masters.length)return false;const ids=new Set(masters.map(m=>m.id));return d.objects.every(o=>objectValid(o)&&(!o.masterId||ids.has(o.masterId))&&(o.overrides===undefined||safe(o.overrides))&&objectValid(resolve(d,o)))&&new Set(d.objects.map(o=>o.id)).size===d.objects.length}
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


// Independent compositions share the document's reusable masters. Legacy files
// have one implicit board and retain their original serialization until edited.
export const DEFAULT_BOARD='default';
export function artboardsOf(d){return d.artboards??[{id:DEFAULT_BOARD,name:'Artboard 1'}]}
export function boardOf(o){return o.artboardId??DEFAULT_BOARD}
export function boardObjects(d,board){return d.objects.filter(o=>boardOf(o)===board)}
export function boardMotion(d,board){return board===DEFAULT_BOARD?d.motion:artboardsOf(d).find(b=>b.id===board)?.motion}
export function setBoardMotion(d,board,motion){
 if(board===DEFAULT_BOARD)d.motion=motion;
 else{const b=artboardsOf(d).find(b=>b.id===board);if(b)b.motion=motion}
}
export function validArtboards(d){
 const boards=artboardsOf(d);
 if(d.artboards===null||!Array.isArray(boards)||!boards.length||boards.length>100||!boards.every(b=>safe(b)&&id(b.id)&&typeof b.name==='string'&&b.name.trim().length>0&&(b.motion===undefined||(b.id!==DEFAULT_BOARD&&motionValid(b.motion)))))return false;
 const ids=new Set(boards.map(b=>b.id));
 if(ids.size!==boards.length||d.objects.some(o=>!optional(o,['artboardId'],id)||!ids.has(boardOf(o))))return false;
 if(d.motion!==undefined&&!ids.has(DEFAULT_BOARD))return false;
 const groupBoards=new Map();
 for(const o of d.objects){let gid=o.groupId;while(gid){const b=boardOf(o);if(groupBoards.has(gid)&&groupBoards.get(gid)!==b)return false;groupBoards.set(gid,b);gid=d.groups?.find(g=>g.id===gid)?.parentId}}
 return true;
}
export function addArtboard(d,newId,name){
 if(!id(newId)||!name?.trim()||artboardsOf(d).length>=100||artboardsOf(d).some(b=>b.id===newId))return null;
 return {...d,artboards:[...artboardsOf(d),{id:newId,name:name.trim()}]};
}
export function deleteArtboard(d,board){
 const boards=artboardsOf(d);if(boards.length<=1||!boards.some(b=>b.id===board))return null;
 const next={...d,artboards:boards.filter(b=>b.id!==board),objects:d.objects.filter(o=>boardOf(o)!==board)};
 if(board===DEFAULT_BOARD)delete next.motion;
 return pruneGroups(next);
}
export function duplicateArtboard(d,board,newId,name,newObjectId){
 if(!artboardsOf(d).some(b=>b.id===board))return null;
 const added=addArtboard(d,newId,name);if(!added)return null;
 const originals=boardObjects(d,board);if(d.objects.length+originals.length>2000)return null;
 const copy=duplicateGrouped(added,originals.map(o=>o.id),newObjectId,0),ids=new Set(copy.ids);
 const next={...copy.document,objects:copy.document.objects.map(o=>ids.has(o.id)?{...o,artboardId:newId}:o)};
 const m=boardMotion(d,board);if(m)next.artboards=next.artboards.map(b=>b.id===newId?{...b,motion:JSON.parse(JSON.stringify(m))}:b);
 return next;
}
export function replaceBoardObjects(d,board,objects){
 const retained=d.objects.filter(o=>boardOf(o)!==board);
 const placed=objects.map(o=>board===DEFAULT_BOARD?o:{...o,artboardId:board});
 return pruneGroups({...d,objects:[...retained,...placed]});
}
export function reorderBoardSelection(d,board,ids,direction){
 const reordered=reorderSelection(boardObjects(d,board),ids,direction);let i=0;
 return d.objects.map(o=>boardOf(o)===board?reordered[i++]:o);
}


// Saved assets are editable, detached snapshots, not live master references.
export function validAssets(d){
 if(d.assets===undefined)return true;
 const a=d.assets;
 if(!Array.isArray(a)||a.length>100||new Set(a.map(x=>x?.id)).size!==a.length)return false;
 let total=0;
 for(const asset of a){
  if(!safe(asset)||!id(asset.id)||typeof asset.name!=='string'||!asset.name.trim()||!Array.isArray(asset.objects)||!asset.objects.length||asset.objects.length>200||!Array.isArray(asset.groups))return false;
  total+=asset.objects.length;if(total>2000)return false;
  if(!asset.objects.every(o=>objectValid(o)&&o.masterId===undefined&&o.overrides===undefined&&o.artboardId===undefined&&o.locked===undefined))return false;
  if(new Set(asset.objects.map(o=>o.id)).size!==asset.objects.length||!validGroups({objects:asset.objects,groups:asset.groups}))return false;
 }
 return true;
}
export function captureAsset(d,ids,newId,name){
 const chosen=new Set(ids),source=d.objects.filter(o=>chosen.has(o.id));
 if(!source.length||source.length>200||!id(newId)||typeof name!=='string'||!name.trim()||new Set(source.map(boardOf)).size!==1)return null;
 const complete=(d.groups||[]).filter(g=>{const members=groupMembers(d,g.id);return members.length&&members.every(o=>chosen.has(o.id))});
 const groups=new Set(complete.map(g=>g.id));
 const groupCopies=complete.map(g=>{const copy={...g};if(!groups.has(copy.parentId))delete copy.parentId;return copy});
 const objects=source.map(raw=>{
  const o=JSON.parse(JSON.stringify(resolve(d,raw)));
  delete o.masterId;delete o.overrides;delete o.artboardId;delete o.locked;
  if(!groups.has(o.groupId))delete o.groupId;
  return o;
 });
 const asset={id:newId,name:name.trim(),objects,groups:groupCopies};
 const next={...d,assets:[...(d.assets||[]),asset]};
 return validAssets(next)?next:null;
}
export function instantiateAsset(d,assetId,board,newId,anchor={x:480,y:270}){
 const asset=d.assets?.find(a=>a.id===assetId);
 if(!asset||!artboardsOf(d).some(b=>b.id===board)||!Number.isFinite(anchor.x)||!Number.isFinite(anchor.y)||d.objects.length+asset.objects.length>2000)return null;
 const map=new Map(asset.groups.map(g=>[g.id,newId()]));
 const groups=asset.groups.map(g=>{const copy={...g,id:map.get(g.id)};if(g.parentId!==undefined)copy.parentId=map.get(g.parentId);return copy});
 const cx=asset.objects.reduce((s,o)=>s+o.x,0)/asset.objects.length,cy=asset.objects.reduce((s,o)=>s+o.y,0)/asset.objects.length;
 const copies=asset.objects.map(raw=>{
  const o={...JSON.parse(JSON.stringify(raw)),id:newId(),x:raw.x+anchor.x-cx,y:raw.y+anchor.y-cy};
  if(raw.groupId!==undefined)o.groupId=map.get(raw.groupId);
  if(board!==DEFAULT_BOARD)o.artboardId=board;
  return o;
 });
 const next={...d,objects:[...d.objects,...copies],...(groups.length?{groups:[...(d.groups||[]),...groups]}:{})};
 return valid(next)?{document:next,ids:copies.map(o=>o.id)}:null;
}
export function appendBoardObjects(d,board,objects){
 if(!artboardsOf(d).some(b=>b.id===board)||!objects.length||d.objects.length+objects.length>2000)return null;
 const placed=objects.map(raw=>{const o={...raw};delete o.artboardId;if(board!==DEFAULT_BOARD)o.artboardId=board;return o});
 const next={...d,objects:[...d.objects,...placed]};return valid(next)?next:null;
}
export function selectionLocked(d,ids){
 const chosen=new Set(ids);return d.objects.some(o=>chosen.has(o.id)&&o.locked===true);
}
