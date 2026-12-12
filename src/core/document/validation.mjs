// @ts-check
import {resolve} from './instances.mjs';
import {DEFAULT_BOARD} from './artboards.mjs';
/** @typedef {Record<string,unknown>} UnknownRecord */
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @typedef {import('./types.ts').GraphicObject} GraphicObject */
export const TYPES=['rectangle','circle','star','text','button','pattern','icon','emblem'];
/** @param {unknown} v @returns {v is UnknownRecord} */
const safe=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).some(k=>['__proto__','constructor','prototype'].includes(k));
/** @param {unknown} v @returns {v is unknown[]} */
const array=v=>Array.isArray(v);
/** @param {unknown} v @returns {v is string} */
const id=v=>typeof v==='string'&&v.length>0;
/** @param {unknown} v */
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
/** @param {unknown} v @returns {v is number} */
const finite=v=>typeof v==='number'&&Number.isFinite(v);
/** @param {UnknownRecord} o @param {string[]} keys @param {(v:unknown)=>boolean} check */
const optional=(o,keys,check)=>keys.every(k=>o[k]===undefined||check(o[k]));
/** @param {unknown} o */
function objectValid(o){
 if(!safe(o)||!id(o.id)||typeof o.type!=='string'||!TYPES.includes(o.type))return false;
 const {w,h,scale,opacity}=o;
 return finite(w)&&finite(h)&&finite(scale)&&finite(opacity)&&['x','y','rotation','outline','depth','size','points'].every(k=>finite(o[k]))&&w>0&&h>0&&w<=10000&&h<=10000&&scale>0&&scale<=100&&opacity>=0&&opacity<=1&&['fill','stroke'].every(k=>color(o[k]))
 &&optional(o,['name','text','font','component','state','surface','domain','silhouette','symbol','modifier','pattern','effect'],v=>typeof v==='string')
 &&optional(o,['visible','polygon','locked'],v=>typeof v==='boolean')
 &&optional(o,['outerColor','shadowColor','symbolColor'],color)
 &&optional(o,['spacing','tracking','glyphRotation','glyphScale','curve','skew','weight','outerOutline','radius','progress','tier','metalWidth','relief','symbolScale','symbolRotation','modifierScale','shine'],finite);
}
/** @param {unknown} m */
const motionValid=m=>safe(m)&&optional(m,['name'],v=>typeof v==='string')&&optional(m,['duration'],v=>finite(v)&&v>0)&&optional(m,['intensity','stagger'],v=>finite(v)&&v>=0)&&optional(m,['loop'],v=>typeof v==='boolean');
/** @param {unknown} d */
export function valid(d){
 if(!safe(d)||d.schemaVersion!=='0.1.0'||!array(d.objects)||d.objects.length>2000||!validGroups(d)||!validArtboards(d)||!validAssets(d)||(d.motion!==undefined&&!motionValid(d.motion)))return false;
 const masters=d.masters??[];
 if(!array(masters)||!masters.every(safe)||!masters.every(m=>id(m.id)&&safe(m.properties)&&objectValid(m.properties)&&!m.properties.masterId&&!m.properties.overrides&&m.properties.groupId===undefined&&m.properties.artboardId===undefined&&m.properties.locked===undefined)||new Set(masters.map(m=>m.id)).size!==masters.length)return false;
 const ids=new Set(masters.map(m=>m.id));
 if(!d.objects.every(safe))return false;
 // Legacy resolution accepts the already structurally checked document and object.
 // Keep the assertion local: the legacy schema does not validate every optional field.
 const document=/** @type {DesignDocument} */(/** @type {unknown} */(d));
 return d.objects.every(o=>objectValid(o)&&(!o.masterId||ids.has(o.masterId))&&(o.overrides===undefined||safe(o.overrides))&&objectValid(resolve(document,/** @type {GraphicObject} */(/** @type {unknown} */(o)))))&&new Set(d.objects.map(o=>o.id)).size===d.objects.length;
}
/** @param {unknown} d */
export function validGroups(d){
 if(!safe(d)||!array(d.objects)||!d.objects.every(safe))return false;
 const groups=d.groups===undefined?[]:d.groups;
 if(!array(groups)||groups.length>2000||!groups.every(safe)||!groups.every(g=>id(g.id)&&typeof g.name==='string'&&g.name.trim().length>0&&optional(g,['parentId'],id)))return false;
 const map=new Map(groups.map(g=>[g.id,g]));
 if(map.size!==groups.length||d.objects.some(o=>map.has(o.id)||(o.groupId!==undefined&&!map.has(o.groupId))))return false;
 for(const g of groups){
  /** @type {UnknownRecord|undefined} */
  let p=g;
  const seen=new Set();
  while(p){if(seen.has(p.id))return false;seen.add(p.id);if(p.parentId===undefined)break;p=map.get(p.parentId);if(!p)return false}
 }
 return true;
}
/** @param {unknown} d */
export function validArtboards(d){
 if(!safe(d)||!array(d.objects)||!d.objects.every(safe))return false;
 const boards=d.artboards??[{id:DEFAULT_BOARD,name:'Artboard 1'}];
 if(d.artboards===null||!array(boards)||!boards.length||boards.length>100||!boards.every(safe)||!boards.every(b=>id(b.id)&&typeof b.name==='string'&&b.name.trim().length>0&&(b.motion===undefined||(b.id!==DEFAULT_BOARD&&motionValid(b.motion)))))return false;
 const ids=new Set(boards.map(b=>b.id));
 if(ids.size!==boards.length||d.objects.some(o=>!optional(o,['artboardId'],id)||!ids.has(o.artboardId??DEFAULT_BOARD)))return false;
 if(d.motion!==undefined&&!ids.has(DEFAULT_BOARD))return false;
 const groups=d.groups===undefined?[]:d.groups;
 if(!array(groups)||!groups.every(safe))return false;
 const groupBoards=new Map();
 for(const o of d.objects){
  let gid=o.groupId;
  const seen=new Set();
  while(gid){
   if(seen.has(gid))return false;seen.add(gid);
   const b=o.artboardId??DEFAULT_BOARD;
   if(groupBoards.has(gid)&&groupBoards.get(gid)!==b)return false;
   groupBoards.set(gid,b);gid=groups.find(g=>g.id===gid)?.parentId;
  }
 }
 return true;
}
/** @param {unknown} d */
export function validAssets(d){
 if(!safe(d))return false;
 if(d.assets===undefined)return true;
 const a=d.assets;
 if(!array(a)||a.length>100||!a.every(safe)||new Set(a.map(x=>x.id)).size!==a.length)return false;
 let total=0;
 for(const asset of a){
  if(!id(asset.id)||typeof asset.name!=='string'||!asset.name.trim()||!array(asset.objects)||!asset.objects.length||asset.objects.length>200||!array(asset.groups)||!asset.objects.every(safe))return false;
  total+=asset.objects.length;if(total>2000)return false;
  if(!asset.objects.every(o=>objectValid(o)&&o.masterId===undefined&&o.overrides===undefined&&o.artboardId===undefined&&o.locked===undefined))return false;
  if(new Set(asset.objects.map(o=>o.id)).size!==asset.objects.length||!validGroups({objects:asset.objects,groups:asset.groups}))return false;
 }
 return true;
}
