import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportAtlas } from '../dist/export.js';
import { pose } from '../dist/engine.js';
import { writePack } from '../dist/pack.js';
import { loadAnimPack, loadSeparate } from '../dist/pixi-runtime.js';
import { deformMesh } from '../dist/skinning.js';

test('exports sample clips and loads matching mesh poses from both formats and a legacy rig', async () => {
  const project = JSON.parse(await readFile(new URL('../examples/flexible-arm.json', import.meta.url), 'utf8'));
  const part = project.attachments[0];
  const images = new Map([[part.bone, { naturalWidth: 120, naturalHeight: 48 }]]);
  const png = new Blob([Buffer.from(part.source.split(',')[1], 'base64')], { type: 'image/png' });
  globalThis.document = {
    baseURI: 'https://example.test/game/',
    createElement: () => ({ getContext: () => ({ drawImage() {} }), toBlob: callback => callback(png) }),
  };
  globalThis.ImageBitmap = class {
    width = 120;
    height = 48;
    close() {}
  };
  globalThis.createImageBitmap = async image => {
    assert.deepEqual(await image.arrayBuffer(), await png.arrayBuffer());
    return new ImageBitmap();
  };
  const activeAnimation = 'Gentle';
  const clip = project.animations[activeAnimation];
  const bundle = await exportAtlas(project.bones, clip.tracks, images, clip.duration, {
    animations: project.animations, activeAnimation, meshes: new Map([[part.bone, part.mesh]]),
  });
  const legacy = await exportAtlas(project.bones, clip.tracks, images, clip.duration);
  const pack = writePack({
    'animation.json': new TextEncoder().encode(bundle.json),
    'animation.png': new Uint8Array(await bundle.png.arrayBuffer()),
  });
  const assets = new Map([
    ['https://example.test/game/rig/animation.json', bundle.json],
    ['https://example.test/game/rig/animation.png', bundle.png],
    ['https://example.test/game/rig/animation.animpack', pack],
    ['https://example.test/game/rig/legacy.json', legacy.json],
  ]);
  globalThis.fetch = async url => {
    assert.ok(assets.has(String(url)), String(url));
    return new Response(assets.get(String(url)));
  };
  const expected = time => Float32Array.from(deformMesh(
    part.mesh, part.bone, pose(project.bones, clip.tracks, time),
  ).vertices.flat());
  for (const hero of [
    await loadSeparate('rig/animation.json'),
    await loadAnimPack('https://example.test/game/rig/animation.animpack'),
  ]) {
    const mesh = hero.view.children[0];
    assert.deepEqual(mesh.geometry.indices, Uint32Array.from(part.mesh.indices));
    hero.play();
    hero.update(2.5);
    assert.deepEqual(mesh.vertices, expected(.5));
    hero.pause();
    hero.update(.2);
    assert.deepEqual(mesh.vertices, expected(.5));
    hero.seek(1.5);
    assert.deepEqual(mesh.vertices, expected(1.5));
    hero.play('Gentle', { loop: false });
    hero.update(3);
    assert.deepEqual(mesh.vertices, expected(2));
    hero.destroy();
  }
  const old = await loadSeparate('rig/legacy.json');
  old.play();
  old.update(.5);
  assert.equal(old.view.children[0].anchor.y, .5);
  old.destroy();
});
