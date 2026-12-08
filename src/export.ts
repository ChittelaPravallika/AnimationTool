import type { Bone, Track } from './engine.js';
import type { MeshData } from './skinning.js';

export type Rig = {
  version: 1 | 2;
  image: string;
  bones: Bone[];
  animations: Record<string, { duration: number; tracks: Track[] }>;
  activeAnimation?: string;
  attachments: { bone: string; x: number; y: number; width: number; height: number; mesh?: MeshData }[];
};

type ProjectExport = {
  animations: Rig['animations'];
  activeAnimation: string;
  meshes: Map<string, MeshData>;
};

export async function exportAtlas(
  bones: Bone[], tracks: Track[], images: Map<string, HTMLImageElement>, duration = 2,
  project?: ProjectExport,
) {
  const rig: Rig = {
    version: project ? 2 : 1,
    image: 'animation.png',
    bones,
    animations: project?.animations ?? { default: { duration, tracks } },
    activeAnimation: project?.activeAnimation,
    attachments: [],
  };
  const limit = 4096;
  const canvas = document.createElement('canvas');
  let x = 0, y = 0, rowHeight = 0, width = 1, height = 1;
  for (const bone of bones) {
    const image = images.get(bone.id);
    if (!image) continue;
    const { naturalWidth: w, naturalHeight: h } = image;
    if (x + w > limit) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    if (w > limit || y + h > limit) throw new Error('Artwork exceeds the 4096 × 4096 atlas limit');
    rig.attachments.push({ bone: bone.id, x, y, width: w, height: h, mesh: project?.meshes.get(bone.id) });
    width = Math.max(width, x + w);
    height = Math.max(height, y + h);
    x += w;
    rowHeight = Math.max(rowHeight, h);
  }
  const json = JSON.stringify(rig, null, 2);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create the atlas canvas');
  for (const part of rig.attachments) {
    context.drawImage(images.get(part.bone)!, part.x, part.y);
  }
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode atlas PNG')));
  });
  return { json, png };
}
