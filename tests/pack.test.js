import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPack, writePack } from '../dist/pack.js';

test('an animpack preserves the separate export files byte for byte', () => {
  const files = {
    'animation.json': new TextEncoder().encode('{"version":1,"image":"animation.png"}'),
    'animation.png': Uint8Array.of(137, 80, 78, 71, 0, 255),
  };
  assert.deepEqual(Object.fromEntries(readPack(writePack(files))), files);
});

test('a damaged pack is rejected', () => {
  const pack = writePack({ 'animation.png': Uint8Array.of(137) });
  pack[30 + 'animation.png'.length] ^= 1;
  assert.throws(() => readPack(pack), /Invalid AnimationTool pack/);
});
