import {test} from 'node:test';import assert from 'node:assert/strict';import {gridMesh,skinPoint,inverse,transformPoint,insertMeshVertex,deleteMeshVertex,validateMesh,validateSkin,setVertexWeight,deformMesh} from '../src/mesh.js';
test('grid topology and UVs',()=>{const m=gridMesh(100,50,2,2);assert.equal(m.vertices.length,9);assert.equal(m.indices.length,24);assert.deepEqual(m.uvs[8],[1,1]);assert.ok(m.indices.every(i=>i>=0&&i<9));});
test('invalid grid rejected',()=>assert.throws(()=>gridMesh(0,10)));
test('inverse round trip',()=>{const m=[0,1,-1,0,10,20];assert.deepEqual(transformPoint(inverse(m),transformPoint(m,[3,4])),[3,4]);});
test('weighted skinning',()=>{const bind=new Map([['a',[1,0,0,1,0,0]],['b',[1,0,0,1,0,0]]]);const current=new Map([['a',[1,0,0,1,10,0]],['b',[1,0,0,1,0,10]]]);assert.deepEqual(skinPoint([0,0],[{bone:'a',weight:.5},{bone:'b',weight:.5}],bind,current),[5,5]);});

test('inserting and removing a vertex preserves the original triangle and interpolates UVs', () => {
  const mesh = gridMesh(100, 100, 2, 2);
  const original = structuredClone(mesh);
  const index = insertMeshVertex(mesh, [30, -40]);
  validateMesh(mesh);
  assert.ok(Math.abs(mesh.uvs[index][0] - .3) < 1e-12);
  assert.ok(Math.abs(mesh.uvs[index][1] - .1) < 1e-12);
  assert.equal(mesh.indices.length, original.indices.length + 6);
  deleteMeshVertex(mesh, index);
  validateMesh(mesh);
  assert.deepEqual(mesh.vertices, original.vertices);
  assert.deepEqual(mesh.uvs, original.uvs);
  const [a, b, c] = original.indices.slice(0, 3);
  assert.ok([[a, b, c], [b, c, a], [c, a, b]].some(face =>
    face.every((vertex, i) => vertex === mesh.indices.at(i - 3))));
});

test('moving an outline vertex preserves UVs and folded triangles are rejected', () => {
  const mesh = gridMesh(100, 100, 2, 2);
  mesh.vertices[0] = [-10, -60];
  validateMesh(mesh);
  assert.deepEqual(mesh.uvs[0], [0, 0]);
  mesh.vertices[0] = [40, 0];
  assert.throws(() => validateMesh(mesh), /winding/);
});

test('removing an interior or outline grid vertex keeps valid triangle indices', () => {
  for (const index of [0, 1, 4]) {
    const mesh = gridMesh(100, 100, 2, 2);
    deleteMeshVertex(mesh, index);
    validateMesh(mesh);
    assert.equal(mesh.vertices.length, 8);
    assert.equal(new Set(mesh.indices).size, 8);
  }
});

test('bound mesh deforms with two bones and survives a JSON round trip', () => {
  const mesh = gridMesh(100, 100, 2, 2);
  mesh.skin = {
    bind: [
      { bone: 'owner', matrix: [1, 0, 0, 1, 10, 20] },
      { bone: 'child', matrix: [1, 0, 0, 1, 60, 20] },
    ],
    weights: mesh.vertices.map(() => [{ bone: 'owner', weight: 1 }]),
  };
  mesh.skin.weights[4] = setVertexWeight(mesh.skin.weights[4], 'child', .5, 'owner');
  const restored = JSON.parse(JSON.stringify(mesh));
  const bind = new Map(restored.skin.bind.map(({ bone, matrix }) => [bone, matrix]));
  validateSkin(restored, 'owner', new Set(bind.keys()));
  assert.deepEqual(deformMesh(restored, 'owner', bind).vertices[4], [60, 20]);

  const posed = new Map([
    ['owner', [1, 0, 0, 1, 15, 20]],
    ['child', [0, 1, -1, 0, 65, 40]],
  ]);
  assert.deepEqual(deformMesh(restored, 'owner', posed).vertices[4], [65, 30]);
  assert.deepEqual(deformMesh(restored, 'owner', posed).vertices[1], [65, -30]);
  assert.deepEqual(restored.vertices[4], [50, 0]);

  const inserted = insertMeshVertex(restored, [30, -40]);
  validateSkin(restored, 'owner', new Set(bind.keys()));
  assert.ok(Math.abs(restored.skin.weights[inserted].find(entry => entry.bone === 'child').weight - .1) < 1e-12);
  deleteMeshVertex(restored, inserted);
  validateSkin(restored, 'owner', new Set(bind.keys()));
});
