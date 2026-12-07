# AnimationTool 0.1.0
Independent TypeScript skeletal animation prototype. No Spine dependency.

## Windows
Extract into C:\MyWorks\AnimationTool. Install Node.js 22 or newer. In PowerShell run `cd C:\MyWorks\AnimationTool` then `npm start`. Open http://localhost:4173. Compiled JavaScript is included. To develop: `npm install`, `npm run build`, `npm test`.

Select a bone, change rotation, add children, attach an image, set rotation keys at different timeline positions, and play. Embedded JSON preserves the original export format. At time zero while paused the editor shows setup pose; during playback and nonzero scrubbing it evaluates tracks. No project import yet. The editor previews with Canvas 2D. The Pixi runtime supports rigid attachments and rotation tracks.

## Export and play in PixiJS v8

Choose **Rig JSON + atlas PNG** to export two files. Save both in the same directory.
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
