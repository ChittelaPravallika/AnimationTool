import {test} from 'node:test';import assert from 'node:assert/strict';import {gridMesh,skinPoint,inverse,transformPoint} from '../src/mesh.js';
test('grid topology and UVs',()=>{const m=gridMesh(100,50,2,2);assert.equal(m.vertices.length,9);assert.equal(m.indices.length,24);assert.deepEqual(m.uvs[8],[1,1]);assert.ok(m.indices.every(i=>i>=0&&i<9));});
test('invalid grid rejected',()=>assert.throws(()=>gridMesh(0,10)));
test('inverse round trip',()=>{const m=[0,1,-1,0,10,20];assert.deepEqual(transformPoint(inverse(m),transformPoint(m,[3,4])),[3,4]);});
test('weighted skinning',()=>{const bind=new Map([['a',[1,0,0,1,0,0]],['b',[1,0,0,1,0,0]]]);const current=new Map([['a',[1,0,0,1,10,0]],['b',[1,0,0,1,0,10]]]);assert.deepEqual(skinPoint([0,0],[{bone:'a',weight:.5},{bone:'b',weight:.5}],bind,current),[5,5]);});
