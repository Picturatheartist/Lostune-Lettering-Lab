// @ts-check
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @typedef {import('./types.ts').GraphicObject} GraphicObject */
/** @typedef {{kind:'group'|'object',id:string,parentId:string|undefined}} SelectionUnit */
/** @param {DesignDocument} d @param {string} groupId */
export function groupMembers(d,groupId){
 const ids=new Set([groupId]);let changed=true;
 while(changed){changed=false;for(const g of d.groups||[])if(g.parentId!==undefined&&ids.has(g.parentId)&&!ids.has(g.id)){ids.add(g.id);changed=true}}
 return d.objects.filter(o=>o.groupId!==undefined&&ids.has(o.groupId));
}
/** @param {DesignDocument} d @param {GraphicObject|undefined} object */
export function topGroup(d,object){
 const map=new Map((d.groups||[]).map(g=>[g.id,g]));
 let g=object?.groupId===undefined?undefined:map.get(object.groupId);
 while(g?.parentId&&map.has(g.parentId))g=map.get(g.parentId);
 return g?.id;
}
/** Represent a selection as complete groups and individual objects, without overlap.
 * @param {DesignDocument} d @param {Iterable<string>} ids @returns {SelectionUnit[]}
 */
export function selectionUnits(d,ids){
 const chosen=new Set(ids),groups=d.groups||[],complete=new Set(groups.filter(g=>{const members=groupMembers(d,g.id);return members.length&&members.every(o=>chosen.has(o.id))}).map(g=>g.id));
 /** @type {SelectionUnit[]} */
 const units=[];
 /** @param {string|undefined} parent */
 function covered(parent){while(parent){if(complete.has(parent))return true;parent=groups.find(g=>g.id===parent)?.parentId}return false}
 for(const g of groups)if(complete.has(g.id)&&!covered(g.parentId))units.push({kind:'group',id:g.id,parentId:g.parentId});
 for(const o of d.objects)if(chosen.has(o.id)&&!covered(o.groupId))units.push({kind:'object',id:o.id,parentId:o.groupId});
 return units;
}
/** @param {DesignDocument} d @param {Iterable<string>} ids */
export function groupingPlan(d,ids){
 const units=selectionUnits(d,ids);
 if(units.length<2||units.some(u=>u.parentId!==units[0].parentId))return null;
 return {units,parentId:units[0].parentId};
}

/** @typedef {import('./types.ts').GraphicGroup} GraphicGroup */
/** @param {DesignDocument} d @param {Iterable<string>} ids @param {string} newId @param {string} name */
export function createGroup(d,ids,newId,name){
 const plan=groupingPlan(d,ids);
 if(!plan||typeof newId!=='string'||!newId.length||!name?.trim()||(d.groups||[]).some(g=>g.id===newId)||d.objects.some(o=>o.id===newId))return null;
 /** @type {GraphicGroup} */
 const group={id:newId,name:name.trim()};if(plan.parentId!==undefined)group.parentId=plan.parentId;
 const groupIds=new Set(plan.units.filter(u=>u.kind==='group').map(u=>u.id)),objectIds=new Set(plan.units.filter(u=>u.kind==='object').map(u=>u.id));
 return {...d,groups:[...(d.groups||[]).map(g=>groupIds.has(g.id)?{...g,parentId:newId}:g),group],objects:d.objects.map(o=>objectIds.has(o.id)?{...o,groupId:newId}:o)};
}
/** @param {DesignDocument} d @param {string} id */
export function removeGroup(d,id){
 const group=d.groups?.find(g=>g.id===id);if(!group||!d.groups)return null;
 const parent=group.parentId;
 /** @template {object} T @param {T} value @param {keyof T} key @returns {T} */
 function reparent(value,key){const result={...value};if(parent===undefined)delete result[key];else Object.assign(result,{[key]:parent});return result}
 return {...d,groups:d.groups.filter(g=>g.id!==id).map(g=>g.parentId===id?reparent(g,'parentId'):g),objects:d.objects.map(o=>o.groupId===id?reparent(o,'groupId'):o)};
}
/** @param {DesignDocument} d */
export function pruneGroups(d){
 if(!d.groups)return d;
 const used=new Set(d.objects.flatMap(o=>o.groupId?[o.groupId]:[])),map=new Map(d.groups.map(g=>[g.id,g]));
 for(const id of used){const p=map.get(id)?.parentId;if(p)used.add(p)}
 return {...d,groups:d.groups.filter(g=>used.has(g.id))};
}
/** Full selected subtrees are cloned with fresh IDs; shared masters remain linked.
 * @param {DesignDocument} d @param {Iterable<string>} ids @param {()=>string} newId @param {number} offset
 */
export function duplicateGrouped(d,ids,newId,offset=20){
 const chosen=new Set(ids),objects=d.objects.filter(o=>chosen.has(o.id)),groups=d.groups||[],units=selectionUnits(d,chosen);
 /** @type {Map<string,string>} */
 const map=new Map();
 const roots=new Set(units.filter(u=>u.kind==='group').map(u=>u.id));
 /** @param {GraphicGroup} g */
 function inCopy(g){
  /** @type {GraphicGroup|undefined} */
  let current=g;
  while(current){
   if(roots.has(current.id))return true;
   /** @type {string|undefined} */
   const parentId=current.parentId;
   current=groups.find(x=>x.id===parentId);
  }
  return false;
 }
 const copyGroups=groups.filter(inCopy);for(const g of copyGroups)map.set(g.id,newId());
 const addedGroups=copyGroups.map(g=>({...g,id:/** @type {string} */(map.get(g.id)),name:roots.has(g.id)?g.name+' copy':g.name,...(g.parentId!==undefined?{parentId:map.get(g.parentId)||g.parentId}:{})}));
 const copies=objects.map(o=>{
  /** @type {GraphicObject} */
  const clone=JSON.parse(JSON.stringify(o));
  return {...clone,id:newId(),name:o.name+' copy',x:o.x+offset,y:o.y+offset,...(o.groupId!==undefined?{groupId:map.get(o.groupId)||o.groupId}:{})};
 });
 return {document:{...d,...(d.groups||addedGroups.length?{groups:[...groups,...addedGroups]}:{}),objects:[...d.objects,...copies]},ids:copies.map(o=>o.id)};
}
