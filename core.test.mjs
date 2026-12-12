import test from 'node:test';import assert from 'node:assert/strict';import {valid,resolve,pack,unpack} from './core.mjs';
const o={id:'a',type:'rectangle',name:'A',x:1,y:2,w:20,h:20,rotation:0,scale:1,outline:2,depth:0,size:12,points:5,opacity:1,fill:'#FFFFFF',stroke:'#000000'};
const d={schemaVersion:'0.1.0',objects:[o]};
test('round trip',()=>assert.deepEqual(unpack(pack(d,'test')),d));
test('reject duplicate ids and invalid dimensions',()=>{assert.equal(valid({...d,objects:[o,o]}),false);assert.equal(valid({...d,objects:[{...o,w:-1}]}),false)});
test('master inheritance and overrides',()=>{const m={...d,masters:[{id:'m',properties:{...o,fill:'#FFD84A',x:99}}]};let i={...o,masterId:'m',overrides:{stroke:'#5D4ACF'}};assert.equal(resolve(m,i).fill,'#FFD84A');assert.equal(resolve(m,i).x,1);assert.equal(resolve(m,i).stroke,'#5D4ACF')});

test('reject dangling and duplicate masters',()=>{const m={id:'m',properties:o};assert.equal(valid({...d,objects:[{...o,masterId:'missing'}]}),false);assert.equal(valid({...d,masters:[m,m]}),false)});
test('reject invalid effective properties',()=>{const m={id:'m',properties:o};assert.equal(valid({...d,masters:[m],objects:[{...o,masterId:'m',overrides:{w:-1}}]}),false)});
test('preserve local identity despite legacy overrides',()=>{const i={...o,masterId:'m',overrides:{id:'other',x:99,name:'other',fill:'#FFD84A'}};const v=resolve({...d,masters:[{id:'m',properties:o}]},i);assert.equal(v.id,o.id);assert.equal(v.x,o.x);assert.equal(v.name,o.name);assert.equal(v.fill,'#FFD84A')});
test('reject malformed overrides and masters',()=>{assert.equal(valid({...d,masters:[{id:'m',properties:{}}]}),false);assert.equal(valid({...d,objects:[{...o,overrides:[]}]}),false)});

test('reject invalid optional rendering properties in objects and overrides',()=>{
 const m={id:'m',properties:o};
 for(const bad of [{text:42},{visible:'false'},{outerColor:'#bad'},{spacing:'large'},{font:[]},{tier:null}]){
  assert.equal(valid({...d,objects:[{...o,...bad}]}),false);
  assert.equal(valid({...d,masters:[m],objects:[{...o,masterId:'m',overrides:bad}]}),false);
 }
});
test('reject malformed motion and unsupported package versions',()=>{
 for(const motion of [[],{duration:0},{intensity:'high'},{loop:1},{name:{}}])assert.equal(valid({...d,motion}),false);
 assert.throws(()=>unpack({...d,format:'lostune-project',version:2}),/Invalid/);
 assert.throws(()=>unpack({format:'lostune-project',version:2,document:d}),/Invalid/);
});

import {ARTBOARD,zoomView,MIN_ZOOM,MAX_ZOOM} from './core.mjs';
test('canvas zoom preserves the point under the cursor',()=>{
 const anchor={x:240,y:135},v=zoomView(ARTBOARD,2,anchor);
 assert.deepEqual(v,{x:120,y:67.5,width:480,height:270});
 assert.deepEqual(zoomView(v,1,anchor),ARTBOARD);
});
test('canvas zoom is bounded and rejects invalid input',()=>{
 const anchor={x:480,y:270};
 assert.equal(zoomView(ARTBOARD,999,anchor).width,ARTBOARD.width/MAX_ZOOM);
 assert.equal(zoomView(ARTBOARD,.01,anchor).width,ARTBOARD.width/MIN_ZOOM);
 assert.deepEqual(zoomView(ARTBOARD,NaN,anchor),ARTBOARD);
});

import {reorderSelection,alignAnchors} from './core.mjs';
test('layer steps preserve selection order and leave source untouched',()=>{
 const items=['a','b','c','d','e'].map(id=>({id})),ids=['b','c'];
 assert.deepEqual(reorderSelection(items,ids,1).map(o=>o.id),['a','d','b','c','e']);
 assert.deepEqual(reorderSelection(items,ids,-1).map(o=>o.id),['b','c','a','d','e']);
 assert.deepEqual(reorderSelection(items,['d','e'],1),items);
 assert.deepEqual(items.map(o=>o.id),['a','b','c','d','e']);
});
test('anchor alignment and distribution are deterministic and non-destructive',()=>{
 const items=[{id:'a',x:0,y:15},{id:'b',x:30,y:0},{id:'c',x:90,y:30}];
 assert.deepEqual(alignAnchors(items,'x','center'),items.map(o=>({id:o.id,x:40})));
 assert.deepEqual(alignAnchors(items,'x','distribute'),[{id:'a',x:0},{id:'b',x:45},{id:'c',x:90}]);
 assert.deepEqual(alignAnchors(items.slice(0,2),'x','distribute'),[]);
 assert.equal(items[1].x,30);
});

import {transformSelection,unionBounds,alignBounds,snapDelta} from './core.mjs';
test('uniform collective scaling uses a shared pivot and preserves relative proportions',()=>{
 const items=[{id:'a',x:0,y:0,scale:1,rotation:0},{id:'b',x:20,y:10,scale:2,rotation:15}];
 assert.deepEqual(transformSelection(items,{x:10,y:5},'scale',2),[{id:'a',x:-10,y:-5,scale:2},{id:'b',x:30,y:15,scale:4}]);
 assert.equal(transformSelection(items,{x:10,y:5},'scale',1000)[1].scale,100);
 assert.equal(items[0].scale,1);
});
test('collective rotation moves anchors and rotates objects by the same angle',()=>{
 const p=transformSelection([{id:'a',x:10,y:0,scale:1,rotation:30}],{x:0,y:0},'rotate',90)[0];
 assert.ok(Math.abs(p.x)<1e-9);assert.equal(p.y,10);assert.equal(p.rotation,120);
});
test('geometry bounds alignment uses edges rather than object anchors',()=>{
 const items=[{id:'a',x:20,y:10,bounds:{left:5,right:35,top:0,bottom:20}},{id:'b',x:70,y:20,bounds:{left:60,right:100,top:5,bottom:35}}];
 assert.deepEqual(unionBounds(items.map(o=>o.bounds)),{left:5,right:100,top:0,bottom:35,cx:52.5,cy:17.5});
 assert.deepEqual(alignBounds(items,'x','min'),[{id:'a',x:20},{id:'b',x:15}]);
 assert.deepEqual(alignBounds(items,'y','max'),[{id:'a',y:25},{id:'b',y:20}]);
});
test('grid snapping computes a common movement delta from the primary anchor',()=>{
 assert.equal(snapDelta(23,6,10),7);assert.equal(snapDelta(23,-9,10),-13);assert.equal(snapDelta(23,6,0),6);
});

import {validGroups,groupMembers,groupingPlan,createGroup,removeGroup,pruneGroups,duplicateGrouped,topGroup} from './core.mjs';
test('nested grouping preserves artwork and original layer order',()=>{
 const items=['a','b','c'].map((id,i)=>({...o,id,x:i*20}));
 const base={...d,objects:items};
 const g1=createGroup(base,['a','b'],'g1','First');
 const g2=createGroup(g1,['a','b','c'],'g2','Outer');
 assert.equal(valid(g2),true);assert.equal(topGroup(g2,g2.objects[0]),'g2');
 assert.deepEqual(groupMembers(g2,'g2').map(o=>o.id),['a','b','c']);
 assert.deepEqual(g2.objects.map(({groupId,...o})=>o),items);
 assert.equal(groupingPlan(g2,['a','c']),null);
 const removed=removeGroup(g2,'g2');assert.deepEqual(removed,g1);
 assert.deepEqual(removeGroup(removed,'g1').objects,items);
});
test('invalid group hierarchies are rejected and empty ancestors pruned',()=>{
 const base={...d,objects:[{...o,groupId:'ga'}]};
 assert.equal(validGroups({...base,groups:[{id:'ga',name:'A',parentId:'b'},{id:'b',name:'B',parentId:'ga'}]}),false);
 assert.equal(validGroups({...base,groups:[{id:'ga',name:'A',parentId:'missing'}]}),false);
 assert.equal(validGroups(base),false);
 const nested={...base,groups:[{id:'ga',name:'A',parentId:'b'},{id:'b',name:'B'}]};
 assert.equal(valid(nested),true);assert.deepEqual(pruneGroups({...nested,objects:[]}).groups,[]);
});
test('duplicating a complete group creates independent hierarchy IDs and retains masters',()=>{
 const base={...d,objects:[{...o,id:'a',groupId:'g',masterId:'m',overrides:{scale:2}},{...o,id:'b',groupId:'g'}],groups:[{id:'g',name:'Group'}],masters:[{id:'m',properties:o}]};
 let n=0;const next=duplicateGrouped(base,['a','b'],()=> 'new'+ ++n);
 assert.equal(valid(next.document),true);assert.equal(next.document.groups.length,2);
 assert.equal(next.document.objects[2].groupId,next.document.objects[3].groupId);
 assert.notEqual(next.document.objects[2].groupId,'g');assert.equal(next.document.objects[2].masterId,'m');
 assert.deepEqual(next.document.masters,base.masters);assert.equal(resolve(next.document,next.document.objects[2]).groupId,next.document.objects[2].groupId);
});

import {normalizeWorkspace,workspaceLayout,resizeWorkspace} from './core.mjs';
test('workspace sizes are sanitized, bounded and independent of documents',()=>{
 const p=normalizeWorkspace({library:{width:999,hidden:'true'},layers:{width:-1},inspector:{width:NaN,hidden:true}});
 assert.deepEqual(p,{library:{width:420,hidden:false},layers:{width:145,hidden:false},inspector:{width:244,hidden:true}});
 assert.deepEqual(workspaceLayout(p,1440).widths,{library:420,layers:145,inspector:0});
});
test('workspace fitting protects central canvas while keeping preferred sizes',()=>{
 const p=normalizeWorkspace({library:{width:420},layers:{width:350},inspector:{width:440}});
 const actual=workspaceLayout(p,1100).widths;
 assert.ok(Object.values(actual).reduce((a,b)=>a+b,0)+18+340<=1100);
 assert.equal(p.library.width,420);
 const resized=resizeWorkspace(normalizeWorkspace(),1280,'library',1000);
 assert.ok(Object.values(workspaceLayout(resized,1280).widths).reduce((a,b)=>a+b,0)+18+340<=1280);
 assert.equal(workspaceLayout(normalizeWorkspace(),390).wide,false);
});

import {DEFAULT_BOARD,artboardsOf,boardOf,boardObjects,boardMotion,setBoardMotion,addArtboard,deleteArtboard,duplicateArtboard,replaceBoardObjects,reorderBoardSelection} from './core.mjs';
test('legacy documents gain independent artboards without rewriting existing objects',()=>{
 assert.deepEqual(artboardsOf(d),[{id:DEFAULT_BOARD,name:'Artboard 1'}]);
 const next=addArtboard(d,'board2','Second');
 assert.equal(valid(next),true);assert.deepEqual(next.objects,d.objects);assert.equal(d.artboards,undefined);
 const second=replaceBoardObjects(next,'board2',[{...o,id:'b'}]);
 assert.equal(valid(second),true);assert.deepEqual(boardObjects(second,DEFAULT_BOARD),d.objects);
 assert.equal(boardOf(second.objects[1]),'board2');
 assert.deepEqual(boardObjects(deleteArtboard(second,'board2'),DEFAULT_BOARD),d.objects);
 assert.equal(deleteArtboard(d,DEFAULT_BOARD),null);
});
test('artboard duplication retains shared masters and clones groups, geometry and motion',()=>{
 const original={...d,objects:[{...o,groupId:'g',masterId:'m',overrides:{}},{...o,id:'b',groupId:'g'}],groups:[{id:'g',name:'Pair'}],masters:[{id:'m',properties:o}],motion:{name:'Impact Pop',duration:2}};
 let i=0;const next=duplicateArtboard(original,DEFAULT_BOARD,'second','Copy',()=> 'copy'+ ++i);
 assert.equal(valid(next),true);assert.equal(next.groups.length,2);assert.deepEqual(next.masters,original.masters);
 assert.deepEqual(boardObjects(next,'second').map(o=>o.x),original.objects.map(o=>o.x));
 assert.equal(boardObjects(next,'second')[0].masterId,'m');
 assert.notEqual(boardObjects(next,'second')[0].groupId,'g');
 assert.deepEqual(boardMotion(next,'second'),original.motion);
 setBoardMotion(next,'second',{duration:3});assert.equal(boardMotion(next,DEFAULT_BOARD).duration,2);
 assert.equal(valid(deleteArtboard(next,DEFAULT_BOARD)),true);
});
test('reject missing artboards, duplicates and cross-artboard group membership',()=>{
 const next=addArtboard(d,'other','Other');
 assert.equal(valid({...next,objects:[{...o,artboardId:'missing'}]}),false);
 assert.equal(valid({...next,artboards:[...next.artboards,next.artboards[0]]}),false);
 assert.equal(valid({...next,objects:[{...o,groupId:'g'},{...o,id:'b',artboardId:'other',groupId:'g'}],groups:[{id:'g',name:'Invalid'}]}),false);
 assert.equal(valid({...d,artboards:null}),false);
});
test('reordering and template replacement are confined to the current artboard',()=>{
 const next={...addArtboard(d,'other','Other'),objects:[{...o,id:'a'},{...o,id:'b',artboardId:'other'},{...o,id:'c'}]};
 assert.deepEqual(reorderBoardSelection(next,DEFAULT_BOARD,['a'],1).map(o=>o.id),['c','b','a']);
 const replaced=replaceBoardObjects(next,DEFAULT_BOARD,[{...o,id:'new'}]);
 assert.deepEqual(boardObjects(replaced,'other'),[next.objects[1]]);
 assert.deepEqual(boardObjects(replaced,DEFAULT_BOARD).map(o=>o.id),['new']);
});

import {validAssets,captureAsset,instantiateAsset,appendBoardObjects,selectionLocked} from './core.mjs';
test('assets snapshot effective linked artwork and clone complete groups across artboards',()=>{
 const base={...d,objects:[{...o,id:'a',groupId:'g',masterId:'m',locked:true,overrides:{fill:'#FFD84A'}},{...o,id:'b',x:41,groupId:'g'}],groups:[{id:'g',name:'Pair'}],masters:[{id:'m',properties:o}]};
 const saved=captureAsset(base,['a','b'],'asset','Pair asset');assert.equal(valid(saved),true);
 const asset=saved.assets[0];assert.equal(asset.objects[0].fill,'#FFD84A');assert.equal(asset.objects[0].masterId,undefined);assert.equal(asset.objects[0].locked,undefined);
 assert.deepEqual(saved.objects,base.objects);const other=addArtboard(saved,'other','Other');
 let i=0;const added=instantiateAsset(other,'asset','other',()=> 'fresh'+ ++i);
 assert.equal(valid(added.document),true);assert.deepEqual(added.document.objects.slice(0,2),base.objects);
 const copies=boardObjects(added.document,'other');assert.equal(copies[1].x-copies[0].x,40);assert.equal((copies[0].x+copies[1].x)/2,480);
 assert.notEqual(copies[0].groupId,'g');assert.equal(copies[0].groupId,copies[1].groupId);
 assert.deepEqual(added.document.assets,saved.assets);assert.deepEqual(added.document.masters,base.masters);
});
test('partial group assets detach from incomplete hierarchy and malformed assets are rejected',()=>{
 const base={...d,objects:[{...o,groupId:'g'},{...o,id:'b',groupId:'g'}],groups:[{id:'g',name:'Pair'}]};
 const saved=captureAsset(base,['a'],'asset','Single');
 assert.equal(saved.assets[0].objects[0].groupId,undefined);assert.deepEqual(saved.assets[0].groups,[]);
 assert.equal(validAssets({...saved,assets:[{...saved.assets[0],objects:[{...o,masterId:'m'}]}]}),false);
 assert.equal(valid({...saved,assets:[saved.assets[0],saved.assets[0]]}),false);
 assert.equal(captureAsset(base,[],'empty','Empty'),null);
});
test('non-destructive template append preserves other boards and existing layers',()=>{
 const next=addArtboard(d,'other','Other'),added=appendBoardObjects(next,'other',[{...o,id:'new'}]);
 assert.deepEqual(added.objects[0],o);assert.equal(added.objects[1].artboardId,'other');
 assert.equal(appendBoardObjects(next,'other',[o]),null);
});
test('layer locks are local, optional and excluded from masters and overrides',()=>{
 const linked={...o,masterId:'m',locked:true,overrides:{locked:false}},base={...d,objects:[linked],masters:[{id:'m',properties:o}]};
 assert.equal(valid(base),true);assert.equal(resolve(base,linked).locked,true);assert.equal(selectionLocked(base,['a']),true);
 assert.equal(selectionLocked(base,[]),false);assert.equal(valid({...d,objects:[{...o,locked:'true'}]}),false);
 assert.equal(valid({...d,masters:[{id:'m',properties:{...o,locked:true}}]}),false);
});

import {resolve as resolveInstance,selectionLocked as isSelectionLocked} from './src/core/document/instances.mjs';
test('instance module preserves legacy facade and local placement metadata',()=>{
 assert.equal(resolveInstance,resolve);
 const original={...o,masterId:'m',locked:true,groupId:'g',artboardId:'b',overrides:{locked:false,groupId:'other',artboardId:'other',fill:'#FFD84A'}};
 const document={...d,objects:[original],masters:[{id:'m',properties:{...o,fill:'#5D4ACF'}}]};
 const before=JSON.stringify(document);
 const resolved=resolveInstance(document,original);
 assert.equal(resolved.locked,true);assert.equal(resolved.groupId,'g');assert.equal(resolved.artboardId,'b');assert.equal(resolved.fill,'#FFD84A');
 assert.equal(isSelectionLocked(document,new Set([original.id])),true);assert.equal(isSelectionLocked(document,[]),false);
 assert.equal(JSON.stringify(document),before);
});

import {groupMembers as membersFromModule,topGroup as rootFromModule,selectionUnits as unitsFromModule,groupingPlan as planFromModule} from './src/core/document/groups.mjs';
test('group query module handles nested and partial selections without mutation',()=>{
 const document={...d,groups:[{id:'outer',name:'Outer'},{id:'inner',name:'Inner',parentId:'outer'}],objects:[{...o,groupId:'inner'},{...o,id:'b',groupId:'outer'},{...o,id:'c'}]};
 const before=JSON.stringify(document);
 assert.deepEqual(membersFromModule(document,'outer').map(o=>o.id),['a','b']);
 assert.equal(rootFromModule(document,document.objects[0]),'outer');
 assert.deepEqual(unitsFromModule(document,['a','b','c']),[{kind:'group',id:'outer',parentId:undefined},{kind:'object',id:'c',parentId:undefined}]);
 assert.equal(planFromModule(document,['a','c']),null);
 assert.equal(planFromModule(document,['a','b','c']).units.length,2);
 assert.equal(JSON.stringify(document),before);
});

import {createGroup as createFromModule,removeGroup as removeFromModule,pruneGroups as pruneFromModule,duplicateGrouped as duplicateFromModule} from './src/core/document/groups.mjs';
test('group mutation module preserves source and nested hierarchy across duplicate and ungroup',()=>{
 const source={...d,objects:[o,{...o,id:'b'},{...o,id:'c'}]};
 const before=JSON.stringify(source);
 const inner=createFromModule(source,['a','b'],'inner','Inner');
 const outer=createFromModule(inner,['a','b','c'],'outer','Outer');
 let sequence=0;
 const copy=duplicateFromModule(outer,['a','b','c'],()=>`copy-${++sequence}`,0);
 assert.equal(valid(copy.document),true);
 assert.equal(copy.ids.length,3);
 const ungrouped=removeFromModule(outer,'outer');
 assert.equal(valid(ungrouped),true);
 assert.equal(ungrouped.groups[0].parentId,undefined);
 assert.equal(pruneFromModule({...outer,objects:[]}).groups.length,0);
 assert.equal(JSON.stringify(source),before);
});

import {addArtboard as addBoardModule,duplicateArtboard as duplicateBoardModule,deleteArtboard as deleteBoardModule,replaceBoardObjects as replaceBoardModule} from './src/core/document/artboards.mjs';
test('artboard mutation module preserves motion, local metadata and source document',()=>{
 const source={...d,motion:{name:'Impact Pop',duration:2},objects:[{...o,locked:true}]};
 const before=JSON.stringify(source);
 let sequence=0;
 const copy=duplicateBoardModule(source,'default','second','Second',()=>`board-copy-${++sequence}`);
 assert.equal(valid(copy),true);
 assert.deepEqual(copy.artboards[1].motion,source.motion);
 assert.notEqual(copy.artboards[1].motion,source.motion);
 assert.equal(copy.objects[1].locked,true);
 assert.equal(copy.objects[1].artboardId,'second');
 assert.equal(addBoardModule(copy,'second','Duplicate'),null);
 const replaced=replaceBoardModule(copy,'second',[{...o,id:'replacement'}]);
 assert.equal(valid(replaced),true);
 assert.equal(replaced.objects[0].id,o.id);
 const remaining=deleteBoardModule(replaced,'default');
 assert.equal(valid(remaining),true);
 assert.equal(remaining.motion,undefined);
 assert.equal(remaining.objects[0].artboardId,'second');
 assert.equal(JSON.stringify(source),before);
});

import {captureAsset as captureAssetFromModule,instantiateAsset as instantiateAssetFromModule} from './src/core/document/assets.mjs';
test('asset module uses explicit validation boundary and preserves independent snapshots',()=>{
 const source={...d,objects:[{...o,locked:true}]};
 const before=JSON.stringify(source);
 assert.equal(captureAssetFromModule(source,['a'],'asset','Asset',()=>false),null);
 const captured=captureAssetFromModule(source,['a'],'asset','Asset',valid);
 assert.equal(valid(captured),true);
 assert.equal(captured.assets[0].objects[0].locked,undefined);
 let i=0;
 const inserted=instantiateAssetFromModule(captured,'asset','default',()=>`asset-copy-${++i}`,{x:100,y:200},valid);
 assert.equal(valid(inserted.document),true);
 assert.equal(inserted.document.objects[1].x,100);
 assert.equal(inserted.document.objects[1].y,200);
 assert.notEqual(inserted.document.objects[1].id,o.id);
 assert.equal(JSON.stringify(source),before);
 assert.equal(instantiateAssetFromModule(captured,'asset','default',()=> 'rejected',{x:100,y:200},()=>false),null);
});

import {valid as validateFromModule} from './src/core/document/validation.mjs';
import {pack as packFromModule,unpack as unpackFromModule} from './src/core/document/serialization.mjs';
test('document validation and serialization modules retain facade and legacy format',()=>{
 assert.equal(validateFromModule,valid);assert.equal(packFromModule,pack);assert.equal(unpackFromModule,unpack);
 const before=JSON.stringify(d);
 assert.equal(unpackFromModule(d),d);
 assert.deepEqual(packFromModule(d,'Legacy'),{format:'lostune-project',version:1,name:'Legacy',document:d});
 for(const input of [null,undefined,42,'invalid',[],{format:'lostune-project',version:2,document:d}])assert.throws(()=>unpackFromModule(input),/Invalid/);
 assert.equal(JSON.stringify(d),before);
});

import {validGroups as checkUnknownGroups,validArtboards as checkUnknownBoards,validAssets as checkUnknownAssets} from './src/core/document/validation.mjs';
test('unknown validator inputs fail safely and cyclic board groups terminate',()=>{
 for(const fn of [valid,checkUnknownGroups,checkUnknownBoards,checkUnknownAssets]){
  for(const input of [null,undefined,42,'invalid',[]])assert.equal(fn(input),false);
 }
 const cyclic={...d,objects:[{...o,groupId:'g'}],groups:[{id:'g',name:'G',parentId:'g'}]};
 assert.equal(checkUnknownBoards(cyclic),false);
 assert.equal(valid(cyclic),false);
 assert.equal(checkUnknownGroups({objects:[null]}),false);
 assert.equal(checkUnknownAssets({...d,assets:[null]}),false);
 assert.equal(valid(d),true);
});

import * as migratedGeometryEngine from './src/core/geometry/selection.mjs';
import * as migratedLayerEngine from './src/core/document/layers.mjs';
import * as migratedLegacyFacade from './core.mjs';
test('geometry and layer modules preserve all legacy facade function identities',()=>{
 for(const engine of [migratedGeometryEngine,migratedLayerEngine])
  for(const [name,fn] of Object.entries(engine))assert.equal(migratedLegacyFacade[name],fn,name);
});

import * as migratedViewportEngine from './src/core/geometry/viewport.mjs';
test('viewport module preserves legacy facade identities',()=>{
 for(const [name,value] of Object.entries(migratedViewportEngine))assert.equal(migratedLegacyFacade[name],value,name);
});
