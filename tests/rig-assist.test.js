import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pose } from '../dist/engine.js';
import { validateMesh, validateSkin } from '../src/mesh.js';
import { alphaMesh, automaticSkin, suggestedBones } from '../src/rig-assist.js';
import { requestDraft } from '../src/ai-server.js';

test('auto-mesh removes transparent cells and auto-weight excludes unrelated bones', () => {
  const pixels = new Uint8Array(16);
  pixels[3] = pixels[7] = 255;
  const mesh = alphaMesh(100, 80, 2, 2, pixels);
  validateMesh(mesh);
  assert.equal(mesh.indices.length, 12);
  assert.equal(mesh.vertices.length, 6);
  assert.ok(mesh.vertices.every(([, y]) => y <= 0));
  assert.throws(() => alphaMesh(100, 80, 2, 2, new Uint8Array(16)), /no visible/);
  const bones = [
    { id: 'base', parent: null, x: 0, y: 0, rotation: 0, length: 40 },
    { id: 'tip', parent: 'base', x: 40, y: 0, rotation: 0, length: 60 },
    { id: 'unrelated', parent: null, x: 0, y: 0, rotation: 0, length: 100 },
  ];
  mesh.skin = automaticSkin(mesh, 'base', bones, pose(bones));
  validateSkin(mesh, 'base', new Set(bones.map(b => b.id)));
  assert.deepEqual(mesh.skin.bind.map(entry => entry.bone), ['base', 'tip']);
  assert.equal(mesh.skin.weights[mesh.vertices.findIndex(([x, y]) => x === 100 && y === 0)][0].bone, 'tip');
});

test('skeleton proposals convert coordinates into rotated parent space', () => {
  const root = { id: 'base', parent: null, x: 0, y: 0, rotation: 0, length: 10 };
  const added = suggestedBones([
    { name: 'base', parent: -1, x: .5, y: .25, endX: .5, endY: .5 },
    { name: 'tip', parent: 0, x: .5, y: .5, endX: .75, endY: .5 },
  ], 'base', new Set(['base']), 100, 100);
  assert.equal(added[0].id, 'base 2');
  assert.equal(added[1].parent, 'base 2');
  const tip = pose([root, ...added]).get('tip');
  assert.ok(Math.abs(tip[4] - 50) < 1e-9 && Math.abs(tip[5]) < 1e-9);
  assert.ok(Math.abs(tip[0] - 1) < 1e-9);
});

test('AI drafts use structured vision and animation requests and report a missing key', async () => {
  const inputs = [
    { kind: 'skeleton', image: 'data:image/png;base64,AAAA' },
    { kind: 'animation', prompt: 'Bend the tip', bones: [{ id: 'tip' }] },
  ];
  for (const input of inputs) {
    await assert.rejects(requestDraft(input, ''), /OPENAI_API_KEY/);
    const mock = async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.text.format.name, input.kind);
      assert.equal(body.input[0].content[0].type, input.kind === 'skeleton' ? 'input_image' : 'input_text');
      return Response.json({ status: 'completed', output: [
        { type: 'message', content: [{ type: 'output_text', text: '{"draft":true}' }] },
      ] });
    };
    assert.deepEqual(await requestDraft(input, 'test-key', 'test-model', mock), { draft: true });
  }
});
