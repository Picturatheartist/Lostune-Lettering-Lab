import test from 'node:test';
import assert from 'node:assert/strict';
import {SnapshotHistory} from './src/core/history/snapshots.mjs';
import {ARTBOARD,zoomView,MIN_ZOOM,MAX_ZOOM} from './src/core/geometry/viewport.mjs';
import {transformedBounds,documentBounds} from './src/core/geometry/bounds.mjs';

test('history snapshots isolate nested edits and support repeated undo and redo',()=>{
 const h=new SnapshotHistory(),doc={objects:[{x:0,overrides:{scale:1}}]};
 assert.equal(h.undo(doc),undefined);assert.equal(h.redo(doc),undefined);
 h.capture(doc);doc.objects[0].x=10;h.capture(doc);doc.objects[0].overrides.scale=2;
 const a=h.undo(doc),b=h.undo(a);
 assert.deepEqual(a,{objects:[{x:10,overrides:{scale:1}}]});
 assert.deepEqual(b,{objects:[{x:0,overrides:{scale:1}}]});
 assert.equal(h.undo(b),undefined);
 const c=h.redo(b),d=h.redo(c);assert.deepEqual(c,a);assert.deepEqual(d,doc);assert.notEqual(d,doc);
});
test('history invalidates redo after a new edit and clears both stacks on project change',()=>{
 const h=new SnapshotHistory();h.capture({n:0});h.capture({n:1});
 const previous=h.undo({n:2});h.capture(previous);assert.equal(h.redo({n:3}),undefined);
 assert.deepEqual(h.undo({n:3}),{n:1});h.clear();assert.equal(h.undo({n:1}),undefined);assert.equal(h.redo({n:1}),undefined);
});
test('history retains the most recent 100 edits',()=>{
 const h=new SnapshotHistory();for(let n=0;n<105;n++)h.capture({n});
 let doc={n:105};for(let n=104;n>=5;n--){doc=h.undo(doc);assert.equal(doc.n,n)}
 assert.equal(h.undo(doc),undefined);
 for(let n=6;n<=105;n++){doc=h.redo(doc);assert.equal(doc.n,n)}
 assert.equal(h.redo(doc),undefined);
});
test('viewport zoom preserves its anchor and clamps zoom independently of artwork',()=>{
 const anchor={x:240,y:135},v=zoomView(ARTBOARD,2,anchor);
 assert.deepEqual(v,{x:120,y:67.5,width:480,height:270});assert.deepEqual(zoomView(v,1,anchor),ARTBOARD);
 assert.equal(zoomView(ARTBOARD,100,anchor).width,960/MAX_ZOOM);assert.equal(zoomView(ARTBOARD,0,anchor).width,960/MIN_ZOOM);
 assert.deepEqual(zoomView(ARTBOARD,NaN,anchor),ARTBOARD);
});
test('transformed bounds contain all four corners including rotation and reflection',()=>{
 const rect={x:0,y:0,width:20,height:10};
 assert.deepEqual(transformedBounds(rect,(x,y)=>({x:5-y,y:10+x})),{left:-5,right:5,top:10,bottom:30});
 assert.deepEqual(transformedBounds(rect,(x,y)=>({x:-2*x+y,y:3*y})),{left:-40,right:10,top:0,bottom:30});
 assert.deepEqual(transformedBounds({x:2,y:3,width:0,height:0},(x,y)=>({x,y})),{left:2,right:2,top:3,bottom:3});
});
test('SVG bounds adapter safely handles unavailable screen matrices',()=>{
 const detached={getScreenCTM:()=>null};
 assert.equal(documentBounds(detached,detached),null);
});
