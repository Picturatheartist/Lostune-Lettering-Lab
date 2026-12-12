// @ts-check
/** @typedef {{x:number,y:number}} Point */
/** @typedef {Point & {width:number,height:number}} View */
// Canvas navigation is editor state, never serialized into artwork documents.
export const ARTBOARD=Object.freeze({x:0,y:0,width:960,height:540});
export const MIN_ZOOM=.25,MAX_ZOOM=8;
/** @param {View} view @param {number} requested @param {Point} anchor */
export function zoomView(view,requested,anchor){
 const zoom=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,requested));
 if(!Number.isFinite(zoom)||!Number.isFinite(anchor?.x)||!Number.isFinite(anchor?.y))return {...view};
 const width=ARTBOARD.width/zoom,height=ARTBOARD.height/zoom;
 return {x:anchor.x-(anchor.x-view.x)*width/view.width,y:anchor.y-(anchor.y-view.y)*height/view.height,width,height};
}
