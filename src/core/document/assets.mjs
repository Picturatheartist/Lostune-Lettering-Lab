// @ts-check
import {artboardsOf,boardOf,DEFAULT_BOARD} from './artboards.mjs';
import {groupMembers} from './groups.mjs';
import {resolve} from './instances.mjs';
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @typedef {import('./types.ts').GraphicObject} GraphicObject */
/** @typedef {import('./types.ts').GraphicGroup} GraphicGroup */
/** @param {DesignDocument} d @param {Iterable<string>} ids @param {string} newId @param {string} name @param {(document:DesignDocument)=>boolean} validateAssets */
export function captureAsset(d,ids,newId,name,validateAssets){
 const chosen=new Set(ids),source=d.objects.filter(o=>chosen.has(o.id));
 if(!source.length||source.length>200||typeof newId!=='string'||!newId.length||typeof name!=='string'||!name.trim()||new Set(source.map(boardOf)).size!==1)return null;
 const complete=(d.groups||[]).filter(g=>{const members=groupMembers(d,g.id);return members.length&&members.every(o=>chosen.has(o.id))});
 const groups=new Set(complete.map(g=>g.id));
 const groupCopies=complete.map(g=>{const copy={...g};if(copy.parentId===undefined||!groups.has(copy.parentId))delete copy.parentId;return copy});
 const objects=source.map(raw=>{
  /** @type {GraphicObject} */
  const o=JSON.parse(JSON.stringify(resolve(d,raw)));
  delete o.masterId;delete o.overrides;delete o.artboardId;delete o.locked;
  if(o.groupId===undefined||!groups.has(o.groupId))delete o.groupId;
  return o;
 });
 const asset={id:newId,name:name.trim(),objects,groups:groupCopies};
 const next={...d,assets:[...(d.assets||[]),asset]};
 return validateAssets(next)?next:null;
}
/** @param {DesignDocument} d @param {string} assetId @param {string} board @param {()=>string} newId @param {{x:number,y:number}} anchor @param {(document:DesignDocument)=>boolean} validate */
export function instantiateAsset(d,assetId,board,newId,anchor,validate){
 const asset=d.assets?.find(a=>a.id===assetId);
 if(!asset||!artboardsOf(d).some(b=>b.id===board)||!Number.isFinite(anchor.x)||!Number.isFinite(anchor.y)||d.objects.length+asset.objects.length>2000)return null;
 const map=new Map(asset.groups.map(g=>[g.id,newId()]));
 const groups=asset.groups.map(g=>{
  /** @type {GraphicGroup} */
  const copy={...g,id:/** @type {string} */(map.get(g.id))};
  if(g.parentId!==undefined)copy.parentId=map.get(g.parentId);
  return copy;
 });
 const cx=asset.objects.reduce((s,o)=>s+o.x,0)/asset.objects.length,cy=asset.objects.reduce((s,o)=>s+o.y,0)/asset.objects.length;
 const copies=asset.objects.map(raw=>{
  /** @type {GraphicObject} */
  const clone=JSON.parse(JSON.stringify(raw));
  const o={...clone,id:newId(),x:raw.x+anchor.x-cx,y:raw.y+anchor.y-cy};
  if(raw.groupId!==undefined)o.groupId=map.get(raw.groupId);
  if(board!==DEFAULT_BOARD)o.artboardId=board;
  return o;
 });
 const next={...d,objects:[...d.objects,...copies],...(groups.length?{groups:[...(d.groups||[]),...groups]}:{})};
 return validate(next)?{document:next,ids:copies.map(o=>o.id)}:null;
}
