import { gridMesh, transformPoint } from './mesh.js';

export function alphaMesh(width, height, columns, rows, pixels) {
  const grid = gridMesh(width, height, columns, rows);
  const mesh = { vertices: [], uvs: [], indices: [] };
  const remap = new Map();
  for (let cell = 0; cell < columns * rows; cell++) {
    if (!pixels[cell * 4 + 3]) continue;
    for (const index of grid.indices.slice(cell * 6, cell * 6 + 6)) {
      if (!remap.has(index)) {
        remap.set(index, mesh.vertices.length);
        mesh.vertices.push(grid.vertices[index]);
        mesh.uvs.push(grid.uvs[index]);
      }
      mesh.indices.push(remap.get(index));
    }
  }
  if (!mesh.indices.length) throw Error('The image has no visible pixels');
  return mesh;
}

export function automaticSkin(mesh, owner, bones, matrices) {
  const descendants = new Set([owner]);
  const byId = new Map(bones.map(bone => [bone.id, bone]));
  for (const bone of bones) {
    for (let parent = bone.parent; parent !== null; parent = byId.get(parent).parent) {
      if (parent === owner) descendants.add(bone.id);
    }
  }
  const bind = bones.filter(bone => descendants.has(bone.id))
    .map(({ id }) => ({ bone: id, matrix: matrices.get(id) }));
  const segments = bind.map(({ bone, matrix }) => ({
    bone, start: transformPoint(matrix, [0, 0]),
    end: transformPoint(matrix, [byId.get(bone).length, 0]),
  }));
  const weights = mesh.vertices.map(vertex => {
    const [x, y] = transformPoint(matrices.get(owner), vertex);
    const nearest = segments.map(({ bone, start: [sx, sy], end: [ex, ey] }) => {
      const dx = ex - sx, dy = ey - sy;
      const t = Math.max(0, Math.min(1, ((x - sx) * dx + (y - sy) * dy) / (dx * dx + dy * dy || 1)));
      return { bone, distance: Math.hypot(x - sx - t * dx, y - sy - t * dy) };
    }).sort((a, b) => a.distance - b.distance).slice(0, 2);
    const scores = nearest.map(entry => 1 / (entry.distance + 1) ** 2);
    const total = scores.reduce((sum, value) => sum + value, 0);
    return nearest.map(({ bone }, i) => ({ bone, weight: scores[i] / total }));
  });
  return { bind, weights };
}

export function suggestedBones(segments, owner, ids, width, height) {
  if (!Array.isArray(segments) || !segments.length || segments.length > 24) throw Error('Invalid skeleton draft');
  const frames = [];
  return segments.map(({ name, parent, x, y, endX, endY }, index) => {
    if (typeof name !== 'string' || !name.trim() || name.length > 60 ||
        !Number.isInteger(parent) || parent < -1 || parent >= index ||
        ![x, y, endX, endY].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      throw Error('Invalid skeleton draft');
    }
    const label = name.trim();
    let id = label;
    for (let suffix = 2; ids.has(id); suffix++) id = label + ' ' + suffix;
    ids.add(id);
    const px = x * width, py = (y - .5) * height;
    const dx = endX * width - px, dy = (endY - y) * height;
    if (Math.hypot(dx, dy) < 1) throw Error('A suggested bone is too short');
    const angle = Math.atan2(dy, dx);
    const frame = frames[parent] ?? { id: owner, x: 0, y: 0, angle: 0 };
    const localX = px - frame.x, localY = py - frame.y;
    frames.push({ id, x: px, y: py, angle });
    return { id, parent: frame.id, x: localX * Math.cos(frame.angle) + localY * Math.sin(frame.angle),
      y: -localX * Math.sin(frame.angle) + localY * Math.cos(frame.angle),
      rotation: (angle - frame.angle) * 180 / Math.PI, length: Math.hypot(dx, dy) };
  });
}
