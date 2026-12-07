# AnimationTool 0.1.0
Independent TypeScript skeletal animation prototype. No Spine dependency.

## Windows
Extract into C:\MyWorks\AnimationTool. Install Node.js 22 or newer. In PowerShell run `cd C:\MyWorks\AnimationTool` then `npm start`. Open http://localhost:4173. Compiled JavaScript is included. To develop: `npm install`, `npm run build`, `npm test`.

Select a bone, change rotation, add children, attach an image, set rotation keys at different timeline positions, and play. Export JSON includes embedded images. At time zero while paused the editor shows setup pose; during playback and nonzero scrubbing it evaluates tracks. No project import yet. Canvas 2D is a temporary renderer, not PixiJS. No mesh, IK, AI, physics, atlas, undo, or production runtime yet. Browser UI has not been manually tested.
