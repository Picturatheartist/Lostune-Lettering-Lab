import {valid,validAssets} from './src/core/document/validation.mjs';
export {TYPES,valid,validGroups,validArtboards,validAssets} from './src/core/document/validation.mjs';
export {pack,unpack} from './src/core/document/serialization.mjs';
import {captureAsset as captureAssetInternal,instantiateAsset as instantiateAssetInternal} from './src/core/document/assets.mjs';
export {groupMembers,topGroup,selectionUnits,groupingPlan,createGroup,removeGroup,pruneGroups,duplicateGrouped} from './src/core/document/groups.mjs';
export {resolve,selectionLocked} from './src/core/document/instances.mjs';
export {DEFAULT_BOARD,artboardsOf,boardOf,boardObjects,boardMotion,setBoardMotion,addArtboard,deleteArtboard,duplicateArtboard,replaceBoardObjects} from './src/core/document/artboards.mjs';
// Canvas navigation is editor state, never serialized into artwork documents.
export const ARTBOARD=Object.freeze({x:0,y:0,width:960,height:540});
export const MIN_ZOOM=.25,MAX_ZOOM=8;
export function zoomView(view,requested,anchor){
 const zoom=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,requested));
 if(!Number.isFinite(zoom)||!Number.isFinite(anchor?.x)||!Number.isFinite(anchor?.y))return {...view};
 const width=ARTBOARD.width/zoom,height=ARTBOARD.height/zoom;
 return {x:anchor.x-(anchor.x-view.x)*width/view.width,y:anchor.y-(anchor.y-view.y)*height/view.height,width,height};
}

export {reorderSelection,reorderBoardSelection,appendBoardObjects} from './src/core/document/layers.mjs';
export {alignAnchors,transformSelection,unionBounds,alignBounds,snapDelta} from './src/core/geometry/selection.mjs';

// Workspace preferences never belong to the artwork document.
export const PANEL_LIMITS=Object.freeze({library:[160,420,244],layers:[145,350,174],inspector:[185,440,244]});
export function normalizeWorkspace(value){
 const panels={};for(const [name,[min,max,initial]] of Object.entries(PANEL_LIMITS)){
  const raw=value?.[name];panels[name]={width:Number.isFinite(raw?.width)?Math.round(Math.max(min,Math.min(max,raw.width))):initial,hidden:raw?.hidden===true};
 }
 return panels;
}
export function workspaceLayout(value,viewportWidth){
 const prefs=normalizeWorkspace(value),wide=viewportWidth>=1100,medium=viewportWidth>=701;
 const keys=Object.keys(PANEL_LIMITS),active=keys.filter(k=>!prefs[k].hidden&&(wide||(medium&&k!=='library')));
 const widths=Object.fromEntries(keys.map(k=>[k,prefs[k].hidden?0:prefs[k].width]));
 const minCanvas=wide?340:260,splitter=wide?6:0;
 if(medium){
  const budget=Math.max(0,viewportWidth-minCanvas-active.length*splitter);
  const total=active.reduce((n,k)=>n+widths[k],0),minimum=active.reduce((n,k)=>n+PANEL_LIMITS[k][0],0);
  if(total>budget&&total>minimum){
   const fraction=Math.max(0,Math.min(1,(budget-minimum)/(total-minimum)));
   for(const k of active)widths[k]=Math.floor(PANEL_LIMITS[k][0]+(widths[k]-PANEL_LIMITS[k][0])*fraction);
  }
 }
 return {widths,wide,medium};
}
export function resizeWorkspace(value,viewportWidth,key,requested){
 const prefs=normalizeWorkspace(value),layout=workspaceLayout(prefs,viewportWidth);
 if(!PANEL_LIMITS[key]||prefs[key].hidden||!layout.wide||!Number.isFinite(requested))return prefs;
 const others=Object.keys(PANEL_LIMITS).filter(k=>k!==key&&!prefs[k].hidden);
 const budget=viewportWidth-340-(others.length+1)*6-others.reduce((n,k)=>n+layout.widths[k],0);
 const [min,max]=PANEL_LIMITS[key];prefs[key].width=Math.round(Math.max(min,Math.min(max,budget,requested)));
 // Freeze other panels at their current effective widths during the explicit resize.
 for(const k of others)prefs[k].width=layout.widths[k];
 return prefs;
}


export function captureAsset(d,ids,newId,name){return captureAssetInternal(d,ids,newId,name,validAssets)}
export function instantiateAsset(d,assetId,board,newId,anchor={x:480,y:270}){return instantiateAssetInternal(d,assetId,board,newId,anchor,valid)}
