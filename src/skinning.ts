import { multiply } from './engine.js';
import type { Matrix } from './engine.js';

export type Point = [number, number];
export type MeshData = {
  vertices: Point[];
  uvs: Point[];
  indices: number[];
  skin?: {
    bind: { bone: string; matrix: Matrix }[];
    weights: { bone: string; weight: number }[][];
  };
};

function inverse([a, b, c, d, x, y]: Matrix): Matrix {
  const determinant = a * d - b * c;
  return [d / determinant, -b / determinant, -c / determinant, a / determinant,
    (c * y - d * x) / determinant, (b * x - a * y) / determinant];
}

export function deformMesh(mesh: MeshData, owner: string, current: Map<string, Matrix>): MeshData {
  if (!mesh.skin) return mesh;
  const ownerBind = mesh.skin.bind.find(entry => entry.bone === owner)!.matrix;
  const transforms = new Map(mesh.skin.bind.map(({ bone, matrix }) =>
    [bone, multiply(current.get(bone)!, multiply(inverse(matrix), ownerBind))]));
  const vertices = mesh.vertices.map(([x, y], index): Point => {
    let worldX = 0, worldY = 0, total = 0;
    for (const { bone, weight } of mesh.skin!.weights[index]) {
      const [a, b, c, d, tx, ty] = transforms.get(bone)!;
      worldX += (a * x + c * y + tx) * weight;
      worldY += (b * x + d * y + ty) * weight;
      total += weight;
    }
    return [worldX / total, worldY / total];
  });
  return { ...mesh, vertices };
}
