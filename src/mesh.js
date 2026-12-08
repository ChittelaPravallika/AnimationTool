// Regular grid mesh foundation; coordinates are in attachment-local pixels.
export function gridMesh(width,height,columns=8,rows=8){
 if(![width,height].every(n=>Number.isFinite(n)&&n>0)||![columns,rows].every(n=>Number.isInteger(n)&&n>=1&&n<=64))throw Error('Invalid mesh dimensions');
 const vertices=[],uvs=[],indices=[];
 for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++){vertices.push([width*x/columns,height*(y/rows-.5)]);uvs.push([x/columns,y/rows]);}
 for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){const a=y*(columns+1)+x,c=a+columns+1;indices.push(a,a+1,c+1,a,c+1,c);}
 return {vertices,uvs,indices};
}
export function transformPoint(m,p){return [m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];}
export function inverse(m){const d=m[0]*m[3]-m[1]*m[2];if(Math.abs(d)<1e-12)throw Error('Singular matrix');return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];}
export function skinPoint(p,influences,bind,current){let x=0,y=0,total=0;for(const {bone,weight} of influences){if(!Number.isFinite(weight)||weight<0)throw Error('Invalid weight');const q=transformPoint(current.get(bone),transformPoint(inverse(bind.get(bone)),p));x+=q[0]*weight;y+=q[1]*weight;total+=weight;}if(total<=0)throw Error('Missing weights');return [x/total,y/total];}

const area = ([ax, ay], [bx, by], [cx, cy]) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const epsilon = 1e-8;
const triangle = (mesh, offset) => mesh.indices.slice(offset, offset + 3);

export function validateMesh({ vertices, uvs, indices }) {
  if (!Array.isArray(vertices) || !Array.isArray(uvs) || !Array.isArray(indices)
      || vertices.length < 3 || vertices.length > 5000 || vertices.length !== uvs.length
      || indices.length < 3 || indices.length > 30000 || indices.length % 3) {
    throw Error('Invalid mesh');
  }
  for (const point of [...vertices, ...uvs]) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
      throw Error('Invalid mesh point');
    }
  }
  if (uvs.some(uv => uv.some(value => value < 0 || value > 1))
      || indices.some(index => !Number.isInteger(index) || !vertices[index])) {
    throw Error('Invalid mesh indices or texture coordinates');
  }
  for (let offset = 0; offset < indices.length; offset += 3) {
    const [a, b, c] = [indices[offset], indices[offset + 1], indices[offset + 2]];
    if (area(vertices[a], vertices[b], vertices[c]) <= epsilon
        || area(uvs[a], uvs[b], uvs[c]) <= epsilon) {
      throw Error('Mesh triangles must keep their shape and winding');
    }
  }
}

export function insertMeshVertex(mesh, point) {
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const [a, b, c] = triangle(mesh, offset);
    const [p, q, r] = [mesh.vertices[a], mesh.vertices[b], mesh.vertices[c]];
    const total = area(p, q, r);
    const weights = [area(point, q, r), area(p, point, r), area(p, q, point)]
      .map(value => value / total);
    if (weights.some(weight => weight <= epsilon)) continue;
    const index = mesh.vertices.length;
    mesh.vertices.push(point);
    mesh.uvs.push([0, 1].map(axis =>
      weights.reduce((sum, weight, i) => sum + weight * mesh.uvs[[a, b, c][i]][axis], 0)));
    if (mesh.skin) {
      const blended = new Map();
      [a, b, c].forEach((vertex, i) => {
        for (const { bone, weight } of mesh.skin.weights[vertex]) {
          blended.set(bone, (blended.get(bone) ?? 0) + weight * weights[i]);
        }
      });
      mesh.skin.weights.push([...blended].map(([bone, weight]) => ({ bone, weight })));
    }
    mesh.indices.splice(offset, 3, a, b, index, b, c, index, c, a, index);
    return index;
  }
  throw Error('Click inside a triangle to insert a vertex');
}

export function deleteMeshVertex(mesh, index) {
  const edges = new Map();
  const remaining = [];
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const face = triangle(mesh, offset);
    const position = face.indexOf(index);
    if (position === -1) remaining.push(...face);
    else edges.set(face[(position + 1) % 3], face[(position + 2) % 3]);
  }

  const ends = new Set(edges.values());
  const start = [...edges.keys()].find(vertex => !ends.has(vertex)) ?? edges.keys().next().value;
  const polygon = [];
  let vertex = start;
  while (vertex !== undefined && !polygon.includes(vertex)) {
    polygon.push(vertex);
    vertex = edges.get(vertex);
  }

  // An open chain marks an outline vertex. Close the chain only where it
  // encloses a positive-area region in both mesh and texture coordinates.
  const inside = (point, a, b, c) =>
    area(a, b, point) >= -epsilon && area(b, c, point) >= -epsilon && area(c, a, point) >= -epsilon;
  const canClip = (a, b, c, points) => area(points[a], points[b], points[c]) > epsilon
    && !polygon.some(other => other !== a && other !== b && other !== c
      && inside(points[other], points[a], points[b], points[c]));

  while (polygon.length >= 3) {
    const ear = polygon.findIndex((b, i) => {
      const a = polygon.at(i - 1);
      const c = polygon[(i + 1) % polygon.length];
      return canClip(a, b, c, mesh.vertices) && canClip(a, b, c, mesh.uvs);
    });
    if (ear < 0) {
      const flat = vertex === undefined && [mesh.vertices, mesh.uvs].every(points =>
        polygon.slice(2).every(i => Math.abs(area(points[polygon[0]], points[polygon[1]], points[i])) <= epsilon));
      if (flat) break;
      throw Error('This vertex cannot be removed without folding the mesh');
    }
    remaining.push(polygon.at(ear - 1), polygon[ear], polygon[(ear + 1) % polygon.length]);
    polygon.splice(ear, 1);
  }
  mesh.vertices.splice(index, 1);
  mesh.uvs.splice(index, 1);
  mesh.skin?.weights.splice(index, 1);
  mesh.indices = remaining.map(value => value > index ? value - 1 : value);
}

export function drawTexturedMesh(context, image, mesh) {
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const face = triangle(mesh, offset);
    const [p, q, r] = face.map(index => mesh.vertices[index]);
    const [a, b, c] = face.map(index => {
      const [u, v] = mesh.uvs[index];
      return [u * image.width, v * image.height];
    });
    const fromTexture = inverse([b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]]);
    context.save();
    context.beginPath();
    context.moveTo(...p);
    context.lineTo(...q);
    context.lineTo(...r);
    context.closePath();
    context.clip();
    context.transform(q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1], p[0], p[1]);
    context.transform(...fromTexture);
    context.drawImage(image, 0, 0);
    context.restore();
  }
}

export function validateSkin(mesh, owner, bones) {
  const { bind, weights } = mesh.skin;
  if (!Array.isArray(bind) || !Array.isArray(weights) || weights.length !== mesh.vertices.length) {
    throw Error('Invalid mesh binding');
  }
  const ids = new Set();
  for (const { bone, matrix } of bind) {
    if (!bones.has(bone) || ids.has(bone) || !Array.isArray(matrix) ||
        matrix.length !== 6 || !matrix.every(Number.isFinite)) throw Error('Invalid bind pose');
    inverse(matrix);
    ids.add(bone);
  }
  if (!ids.has(owner)) throw Error('Missing attachment bind pose');
  for (const influences of weights) {
    if (!Array.isArray(influences) || !influences.length ||
        new Set(influences.map(entry => entry.bone)).size !== influences.length ||
        influences.some(({ bone, weight }) => !ids.has(bone) || !Number.isFinite(weight) || weight <= 0) ||
        Math.abs(influences.reduce((sum, entry) => sum + entry.weight, 0) - 1) > 1e-6) {
      throw Error('Invalid vertex weights');
    }
  }
}

export function setVertexWeight(influences, bone, weight, fallback) {
  if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw Error('Enter a weight from 0 to 100');
  const others = influences.filter(entry => entry.bone !== bone);
  const total = others.reduce((sum, entry) => sum + entry.weight, 0);
  const next = weight > 0 ? [{ bone, weight }] : [];
  if (weight < 1) {
    if (total) next.push(...others.map(entry => ({ ...entry, weight: entry.weight / total * (1 - weight) })));
    else if (fallback !== bone) next.push({ bone: fallback, weight: 1 - weight });
    else throw Error('Give another bone a weight before reducing the attachment bone');
  }
  return next;
}

export function deformMesh(mesh, owner, current) {
  const bind = new Map(mesh.skin.bind.map(({ bone, matrix }) => [bone, matrix]));
  const ownerBind = bind.get(owner);
  return {
    ...mesh,
    vertices: mesh.vertices.map((point, index) =>
      skinPoint(transformPoint(ownerBind, point), mesh.skin.weights[index], bind, current)),
  };
}
