// @ts-check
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
