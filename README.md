# AnimationTool 0.3.1
Run npm start and open http://localhost:4173. Run npm install and npm test for engine and mesh tests.

The workspace supports bone editing, JSON import/export, undo/redo, timeline controls and viewport pan/zoom. Attach an image and enable Show grid triangles in the inspector to preview a regular mesh. The mesh module provides UVs, triangle indices and a weighted skinning primitive. Alpha contours, Earcut, weight painting, textured deformation, mesh persistence and GPU rendering are future work. The workspace is currently native JavaScript using the existing compiled TypeScript engine; the original editor remains as a legacy prototype. Project files remain version 0.2.0. Reparenting/deleting bones does not preserve world transforms. Browser verification is pending.

## Export and play in PixiJS v8

Use **Save Project JSON** for editable projects. In **Game export**, choose **Rig JSON + atlas PNG** to export two files, then click **Export for Pixi**. Save both in the same directory.
Choose **Single .animpack** to put the same files into one ZIP archive. Atlas rectangles
are stored in the rig JSON. The atlas supports a single page up to 4096 × 4096.

In a Pixi project with a bundler, import the runtime from the compiled distribution.
The host application owns the Pixi application and its ticker.

```js
import { loadAnimPack, loadSeparate } from './dist/pixi-runtime.js';

const hero = await loadAnimPack('/characters/animation.animpack');
// Or use loadSeparate('/characters/animation.json', '/characters/animation.png').
app.stage.addChild(hero.view);
hero.play();

const update = ticker => hero.update(ticker.deltaMS / 1000);
app.ticker.add(update);

// On removal, call app.ticker.remove(update) and hero.destroy().
```
