export function multiply(a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; }
export function local(b) { const r = b.rotation * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, b.x, b.y]; }
export function sample(keys, t, fallback = 0) { if (!keys.length)
    return fallback; const k = [...keys].sort((a, b) => a.time - b.time); if (t <= k[0].time)
    return k[0].value; for (let i = 1; i < k.length; i++) {
    if (t <= k[i].time) {
        const a = k[i - 1], b = k[i];
        return a.value + (b.value - a.value) * (t - a.time) / (b.time - a.time);
    }
} return k[k.length - 1].value; }
export function pose(bones, tracks = [], time = 0) { const by = new Map(bones.map(b => [b.id, b])); if (by.size !== bones.length)
    throw Error('Duplicate bone ID'); const out = new Map(), visiting = new Set(); function visit(id) { const cached = out.get(id); if (cached)
    return cached; if (visiting.has(id))
    throw Error('Bone cycle'); const b = by.get(id); if (!b)
    throw Error('Missing bone ' + id); visiting.add(id); const track = tracks.find(t => t.bone === id); const m = local({ ...b, rotation: sample(track?.keys ?? [], time, b.rotation) }); const world = b.parent ? multiply(visit(b.parent), m) : m; visiting.delete(id); out.set(id, world); return world; } bones.forEach(b => visit(b.id)); return out; }
