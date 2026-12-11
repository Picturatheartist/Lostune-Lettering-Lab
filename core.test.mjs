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
