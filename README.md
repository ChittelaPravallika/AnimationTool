# AnimationTool

A 2D skeletal animation editor with project JSON and a PixiJS v8 runtime.

## Quick start

Install Node.js 22 or later. Extract the release ZIP, open its folder in a terminal, and run `npm start`. Open [http://localhost:4173](http://localhost:4173).

1. Click **Open JSON** and choose `examples/flexible-arm.json`.
2. Click **Play** to see the two-bone mesh deform. Try **Gentle** in the animation selector or scrub to a different time.
3. Click **Setup pose**, select **base**, and turn on **Edit mesh** to select vertices and inspect their bone weights.
4. Use **Save Project JSON** to keep editing later. Use **Export for Pixi** to create game assets.

To create a mesh from your own artwork, select a bone, attach a PNG, JPEG, or WebP, then choose **Create mesh**. Click **Bind mesh** in the setup pose. Select a vertex in **Edit mesh**, choose an influence bone, and apply its weight percentage. Turn off **Edit mesh** to preview the resulting deformation.

## Play an export in PixiJS v8

Choose **Rig JSON + atlas PNG** and place both files in the same folder, or choose **Single .animpack** for a single download. The atlas can be up to 4096 × 4096. The export includes all project clips, mesh geometry, bind poses, and weights. Exports created with the earlier rigid-only format also work with this runtime.

In a Pixi project with a bundler and `pixi.js` installed, copy the `dist` folder and import the runtime. The host application owns the Pixi application and its ticker.

```js
import { loadAnimPack, loadSeparate } from './dist/pixi-runtime.js';

const hero = await loadAnimPack('/characters/animation.animpack');
// Or use loadSeparate('/characters/animation.json').
app.stage.addChild(hero.view);
hero.play(); // Starts the animation selected at export.
const update = ticker => hero.update(ticker.deltaMS / 1000);
app.ticker.add(update);

// To play a specific clip once:
// hero.play('Gentle', { loop: false });

// On removal:
// app.ticker.remove(update);
// hero.destroy();
```

## Develop

Run `npm install` followed by `npm test` to compile TypeScript and run the checks.
