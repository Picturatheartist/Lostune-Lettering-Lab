// @ts-check
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @typedef {import('./types.ts').GraphicObject} GraphicObject */
const local=new Set(['id','name','x','y','masterId','overrides','groupId','artboardId','locked']);
/** Resolve inherited properties without allowing master or override data to replace local identity.
 * @param {DesignDocument} d
 * @param {GraphicObject} o
 * @returns {GraphicObject}
 */
export function resolve(d,o){const m=d.masters?.find(m=>m.id===o.masterId);if(!m)return o;const overrides=Object.fromEntries(Object.entries(o.overrides||{}).filter(([k])=>!local.has(k)));return {...o,...m.properties,...overrides,id:o.id,name:o.name,x:o.x,y:o.y,masterId:o.masterId,overrides:o.overrides,groupId:o.groupId,artboardId:o.artboardId,locked:o.locked}}
/** @param {DesignDocument} d @param {Iterable<string>} ids */
export function selectionLocked(d,ids){
 const chosen=new Set(ids);return d.objects.some(o=>chosen.has(o.id)&&o.locked===true);
}
