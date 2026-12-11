// @ts-check
import {pruneGroups,duplicateGrouped} from './groups.mjs';
/** Artboard queries shared by the legacy editor and future typed consumers. */
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @typedef {import('./types.ts').GraphicObject} GraphicObject */
/** @typedef {import('./types.ts').MotionSettings} MotionSettings */
export const DEFAULT_BOARD='default';
/** @param {DesignDocument} d */
export function artboardsOf(d){return d.artboards??[{id:DEFAULT_BOARD,name:'Artboard 1'}]}
/** @param {GraphicObject} o */
export function boardOf(o){return o.artboardId??DEFAULT_BOARD}
/** @param {DesignDocument} d @param {string} board */
export function boardObjects(d,board){return d.objects.filter(o=>boardOf(o)===board)}
/** @param {DesignDocument} d @param {string} board */
export function boardMotion(d,board){return board===DEFAULT_BOARD?d.motion:artboardsOf(d).find(b=>b.id===board)?.motion}
/** @param {DesignDocument} d @param {string} board @param {MotionSettings|undefined} motion */
export function setBoardMotion(d,board,motion){
 if(board===DEFAULT_BOARD)d.motion=motion;
 else{const b=artboardsOf(d).find(b=>b.id===board);if(b)b.motion=motion}
}

/** @param {DesignDocument} d @param {string} newId @param {string} name */
export function addArtboard(d,newId,name){
 if(typeof newId!=='string'||!newId.length||!name?.trim()||artboardsOf(d).length>=100||artboardsOf(d).some(b=>b.id===newId))return null;
 return {...d,artboards:[...artboardsOf(d),{id:newId,name:name.trim()}]};
}
/** @param {DesignDocument} d @param {string} board */
export function deleteArtboard(d,board){
 const boards=artboardsOf(d);if(boards.length<=1||!boards.some(b=>b.id===board))return null;
 const next={...d,artboards:boards.filter(b=>b.id!==board),objects:d.objects.filter(o=>boardOf(o)!==board)};
 if(board===DEFAULT_BOARD)delete next.motion;
 return pruneGroups(next);
}
/** @param {DesignDocument} d @param {string} board @param {string} newId @param {string} name @param {()=>string} newObjectId */
export function duplicateArtboard(d,board,newId,name,newObjectId){
 if(!artboardsOf(d).some(b=>b.id===board))return null;
 const added=addArtboard(d,newId,name);if(!added)return null;
 const originals=boardObjects(d,board);if(d.objects.length+originals.length>2000)return null;
 const copy=duplicateGrouped(added,originals.map(o=>o.id),newObjectId,0),ids=new Set(copy.ids);
 const next={...copy.document,objects:copy.document.objects.map(o=>ids.has(o.id)?{...o,artboardId:newId}:o)};
 const m=boardMotion(d,board);if(m)next.artboards=artboardsOf(next).map(b=>b.id===newId?{...b,motion:JSON.parse(JSON.stringify(m))}:b);
 return next;
}
/** @param {DesignDocument} d @param {string} board @param {GraphicObject[]} objects */
export function replaceBoardObjects(d,board,objects){
 const retained=d.objects.filter(o=>boardOf(o)!==board);
 const placed=objects.map(o=>board===DEFAULT_BOARD?o:{...o,artboardId:board});
 return pruneGroups({...d,objects:[...retained,...placed]});
}
