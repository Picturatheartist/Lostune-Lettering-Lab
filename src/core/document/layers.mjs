// @ts-check
import {DEFAULT_BOARD,artboardsOf,boardOf,boardObjects} from './artboards.mjs';
import {valid} from './validation.mjs';
/** @typedef {import('./types.ts').DesignDocument} DesignDocument */
/** @typedef {import('./types.ts').GraphicObject} GraphicObject */

// Move selected objects one layer step without changing their relative order.
/** @template {{id:string}} T @param {T[]} objects @param {Iterable<string>} ids @param {number} direction */
export function reorderSelection(objects,ids,direction){
 const result=objects.slice(),selected=new Set(ids);
 if(direction>0){
  for(let i=result.length-2;i>=0;i--)if(selected.has(result[i].id)&&!selected.has(result[i+1].id))[result[i],result[i+1]]=[result[i+1],result[i]];
 }else if(direction<0){
  for(let i=1;i<result.length;i++)if(selected.has(result[i].id)&&!selected.has(result[i-1].id))[result[i],result[i-1]]=[result[i-1],result[i]];
 }
 return result;
}
/** @param {DesignDocument} d @param {string} board @param {Iterable<string>} ids @param {number} direction */
export function reorderBoardSelection(d,board,ids,direction){
 const reordered=reorderSelection(boardObjects(d,board),ids,direction);let i=0;
 return d.objects.map(o=>boardOf(o)===board?reordered[i++]:o);
}
/** @param {DesignDocument} d @param {string} board @param {GraphicObject[]} objects */
export function appendBoardObjects(d,board,objects){
 if(!artboardsOf(d).some(b=>b.id===board)||!objects.length||d.objects.length+objects.length>2000)return null;
 const placed=objects.map(raw=>{const o={...raw};delete o.artboardId;if(board!==DEFAULT_BOARD)o.artboardId=board;return o});
 const next={...d,objects:[...d.objects,...placed]};return valid(next)?next:null;
}
