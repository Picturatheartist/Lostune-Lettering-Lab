import test from 'node:test';import assert from 'node:assert/strict';import {valid,resolve,pack,unpack} from './core.mjs';
const o={id:'a',type:'rectangle',name:'A',x:1,y:2,w:20,h:20,rotation:0,scale:1,outline:2,depth:0,size:12,points:5,opacity:1,fill:'#FFFFFF',stroke:'#000000'};
const d={schemaVersion:'0.1.0',objects:[o]};
test('round trip',()=>assert.deepEqual(unpack(pack(d,'test')),d));
test('reject duplicate ids and invalid dimensions',()=>{assert.equal(valid({...d,objects:[o,o]}),false);assert.equal(valid({...d,objects:[{...o,w:-1}]}),false)});
test('master inheritance and overrides',()=>{const m={...d,masters:[{id:'m',properties:{...o,fill:'#FFD84A',x:99}}]};let i={...o,masterId:'m',overrides:{stroke:'#5D4ACF'}};assert.equal(resolve(m,i).fill,'#FFD84A');assert.equal(resolve(m,i).x,1);assert.equal(resolve(m,i).stroke,'#5D4ACF')});
