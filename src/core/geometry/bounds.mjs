// @ts-check
/** @typedef {{x:number,y:number}} Point */
/** @typedef {Point & {width:number,height:number}} Rect */
/** Conservative axis-aligned bounds of a transformed local rectangle.
 * @param {Rect} box @param {(x:number,y:number)=>Point} mapPoint
 */
export function transformedBounds(box,mapPoint){
 const corners=[mapPoint(box.x,box.y),mapPoint(box.x+box.width,box.y),mapPoint(box.x,box.y+box.height),mapPoint(box.x+box.width,box.y+box.height)];
 return {left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
}
/** SVG adapter: excludes viewport zoom and pan from document-space bounds.
 * @param {SVGGraphicsElement} g @param {SVGGraphicsElement} stage
 */
export function documentBounds(g,stage){
 const stageMatrix=stage.getScreenCTM(),objectMatrix=g.getScreenCTM();
 if(!stageMatrix||!objectMatrix)return null;
 const box=g.getBBox(),matrix=stageMatrix.inverse().multiply(objectMatrix);
 const bounds=transformedBounds(box,(x,y)=>new DOMPoint(x,y).matrixTransform(matrix));
 return Object.values(bounds).every(Number.isFinite)?bounds:null;
}
