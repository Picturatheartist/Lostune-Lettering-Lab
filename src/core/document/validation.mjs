import {resolve} from './instances.mjs';
import {DEFAULT_BOARD,artboardsOf,boardOf} from './artboards.mjs';
// Runtime boundary: untrusted JSON is checked before it enters typed document operations.
export const TYPES=['rectangle','circle','star','text','button','pattern','icon','emblem'];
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
export function valid(d){if(!safe(d)||d.schemaVersion!=='0.1.0'||!Array.isArray(d.objects)||d.objects.length>2000||!validGroups(d)||!validArtboards(d)||!validAssets(d)||(d.motion!==undefined&&!motionValid(d.motion)))return false;const masters=d.masters??[];if(!Array.isArray(masters)||!masters.every(m=>safe(m)&&id(m.id)&&objectValid(m.properties)&&!m.properties.masterId&&!m.properties.overrides&&m.properties.groupId===undefined&&m.properties.artboardId===undefined&&m.properties.locked===undefined)||new Set(masters.map(m=>m.id)).size!==masters.length)return false;const ids=new Set(masters.map(m=>m.id));return d.objects.every(o=>objectValid(o)&&(!o.masterId||ids.has(o.masterId))&&(o.overrides===undefined||safe(o.overrides))&&objectValid(resolve(d,o)))&&new Set(d.objects.map(o=>o.id)).size===d.objects.length}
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
// Independent compositions share the document's reusable masters. Legacy files
// have one implicit board and retain their original serialization until edited.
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
