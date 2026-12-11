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
