import test from 'node:test';
import assert from 'node:assert/strict';
import * as geometryEngine from './src/core/geometry/selection.mjs';
import * as layerEngine from './src/core/document/layers.mjs';

test('geometry selection operations remain deterministic and non-destructive',()=>{
 const items=Object.freeze([Object.freeze({id:'a',x:0,y:0,scale:1,rotation:0,bounds:{left:-5,right:5,top:-5,bottom:5}}),Object.freeze({id:'b',x:20,y:10,scale:2,rotation:30,bounds:{left:10,right:30,top:0,bottom:20}})]);
 assert.deepEqual(geometryEngine.alignAnchors(items,'x','center'),[{id:'a',x:10},{id:'b',x:10}]);
 assert.deepEqual(geometryEngine.alignAnchors(items,'invalid','center'),[]);
 assert.deepEqual(geometryEngine.transformSelection(items,{x:10,y:5},'scale',2),[{id:'a',x:-10,y:-5,scale:2},{id:'b',x:30,y:15,scale:4}]);
 assert.equal(geometryEngine.transformSelection(items,{x:0,y:0},'scale',1000)[1].scale,100);
 assert.deepEqual(geometryEngine.transformSelection(items,{x:0,y:0},'scale',0),[]);
 const rotated=geometryEngine.transformSelection(items,{x:0,y:0},'rotate',90)[1];
 assert.ok(Math.abs(rotated.x+10)<1e-9&&Math.abs(rotated.y-20)<1e-9);assert.equal(rotated.rotation,120);
 assert.equal(geometryEngine.unionBounds([]),null);
 assert.deepEqual(geometryEngine.unionBounds(items.map(o=>o.bounds)),{left:-5,right:30,top:-5,bottom:20,cx:12.5,cy:7.5});
 assert.deepEqual(geometryEngine.alignBounds(items,'x','min'),[{id:'a',x:0},{id:'b',x:5}]);
 assert.equal(geometryEngine.snapDelta(23,-9,10),-13);assert.equal(geometryEngine.snapDelta(23,6,0),6);
});

test('layer operations preserve artboard boundaries, validate additions and do not mutate inputs',()=>{
 const base={type:'rectangle',x:0,y:0,w:20,h:20,rotation:0,scale:1,outline:2,depth:0,size:12,points:5,opacity:1,fill:'#FFFFFF',stroke:'#000000'};
 const a=Object.freeze({...base,id:'a'}),b=Object.freeze({...base,id:'b',artboardId:'other'}),c=Object.freeze({...base,id:'c'});
 const doc=Object.freeze({schemaVersion:'0.1.0',artboards:[{id:'default',name:'Default'},{id:'other',name:'Other'}],objects:Object.freeze([a,b,c])});
 assert.deepEqual(layerEngine.reorderBoardSelection(doc,'default',['a'],1),[c,b,a]);
 assert.deepEqual(layerEngine.reorderSelection(doc.objects,['a','b'],1),[c,a,b]);
 const input=Object.freeze({...base,id:'new',artboardId:'default'}),next=layerEngine.appendBoardObjects(doc,'other',[input]);
 assert.deepEqual(next.objects.slice(0,3),doc.objects);assert.equal(next.objects[3].artboardId,'other');assert.equal(input.artboardId,'default');
 assert.equal(layerEngine.appendBoardObjects(doc,'missing',[input]),null);
 assert.equal(layerEngine.appendBoardObjects(doc,'default',[a]),null);
 assert.equal(layerEngine.appendBoardObjects(doc,'default',[{...input,w:-1}]),null);
 assert.equal(doc.objects.length,3);
});
