# AnimationTool 0.3.1
Run npm start and open http://localhost:4173. Run npm install and npm test for engine and mesh tests.

The workspace supports bone editing, JSON import/export, undo/redo, timeline controls and viewport pan/zoom. Attach an image and enable Show grid triangles in the inspector to preview a regular mesh. The mesh module provides UVs, triangle indices and a weighted skinning primitive. Alpha contours, Earcut, weight painting, textured deformation, mesh persistence and GPU rendering are future work. The workspace is currently native JavaScript using the existing compiled TypeScript engine; the original editor remains as a legacy prototype. Project files remain version 0.2.0. Reparenting/deleting bones does not preserve world transforms. Browser verification is pending.
