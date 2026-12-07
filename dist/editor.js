import { exportAtlas } from './export.js';
import { writePack } from './pack.js';
import { pose } from './engine.js';
const $ = (id) => document.getElementById(id);
const bones = [{ id: 'root', parent: null, x: 0, y: 0, rotation: 0, length: 65 }, { id: 'arm', parent: 'root', x: 65, y: 0, rotation: 35, length: 80 }, { id: 'forearm', parent: 'arm', x: 80, y: 0, rotation: -45, length: 60 }];
const tracks = [];
const images = new Map();
let selected = 'arm', time = 0, playing = false, last = 0;
const canvas = $('view'), g = canvas.getContext('2d');
const rot = $('rotation');
function refresh() { const list = $('bones'); list.replaceChildren(); for (const b of bones) {
    const button = document.createElement('button');
    button.textContent = b.id;
    button.className = b.id === selected ? 'active' : '';
    button.onclick = () => { selected = b.id; refresh(); };
    list.append(button);
} const b = bones.find(b => b.id === selected); rot.value = String(b.rotation); $('angle').textContent = rot.value + '°'; $('keys').textContent = tracks.map(t => t.bone + ': ' + t.keys.map(k => k.time.toFixed(2) + 's / ' + k.value + '°').join(', ')).join(' | '); }
rot.oninput = () => { bones.find(b => b.id === selected).rotation = +rot.value; $('angle').textContent = rot.value + '°'; playing = false; $('play').textContent = 'Play'; };
$('add').onclick = () => { const parent = bones.find(b => b.id === selected); const id = 'bone' + bones.length; bones.push({ id, parent: selected, x: parent.length, y: 0, rotation: 0, length: 55 }); selected = id; refresh(); };
$('image').onchange = async (e) => { const f = e.target.files?.[0]; if (!f)
    return; const id = selected; const reader = new FileReader(); reader.onload = () => { const im = new Image(); im.onload = () => { images.set(id, im); $('status').textContent = 'Image attached to ' + id; }; im.onerror = () => { $('status').textContent = 'Invalid image'; }; im.src = String(reader.result); }; reader.readAsDataURL(f); };
$('key').onclick = () => { let t = tracks.find(t => t.bone === selected); if (!t) {
    t = { bone: selected, keys: [] };
    tracks.push(t);
} t.keys = t.keys.filter(k => Math.abs(k.time - time) > .0001); t.keys.push({ time, value: +rot.value }); t.keys.sort((a, b) => a.time - b.time); refresh(); $('status').textContent = 'Keyframe saved'; };
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play'; };
$('time').oninput = e => { time = +e.target.value; playing = false; $('play').textContent = 'Play'; };
const downloadUrls = [];
const modelJson = (data) => new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
function addDownload(name, data) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(data);
    downloadUrls.push(link.href);
    link.download = name;
    link.textContent = 'Download ' + name;
    link.style.display = 'block';
    $('downloads').append(link);
}
$('export').onclick = async () => {
    const button = $('export');
    const format = $('export-format').value;
    button.disabled = true;
    for (const url of downloadUrls.splice(0))
        URL.revokeObjectURL(url);
    $('downloads').replaceChildren();
    try {
        if (format === 'embedded') {
            addDownload('animation.json', modelJson({
                version: '0.1.0', bones, animations: { default: { duration: 2, tracks } },
                attachments: [...images].map(([bone, image]) => ({ bone, source: image.src })),
            }));
        }
        else {
            const { json, png } = await exportAtlas(bones, tracks, images);
            if (format === 'pack') {
                const bytes = writePack({
                    'animation.json': new TextEncoder().encode(json),
                    'animation.png': new Uint8Array(await png.arrayBuffer()),
                });
                addDownload('animation.animpack', new Blob([Uint8Array.from(bytes)], { type: 'application/zip' }));
            }
            else {
                addDownload('animation.json', new Blob([json], { type: 'application/json' }));
                addDownload('animation.png', png);
            }
        }
        $('status').textContent = 'Export ready';
    }
    catch (error) {
        $('status').textContent = error instanceof Error ? error.message : 'Export failed';
    }
    finally {
        button.disabled = false;
    }
};
function frame(now) { if (playing)
    time = (time + Math.min((now - last) / 1000, .05)) % 2; last = now; const w = canvas.clientWidth, h = canvas.clientHeight, d = devicePixelRatio || 1; if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
} g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.strokeStyle = '#263449'; for (let x = 0; x < w; x += 24) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h);
    g.stroke();
} for (let y = 0; y < h; y += 24) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
} const matrices = pose(bones, playing || time > 0 ? tracks : [], time); for (const b of bones) {
    g.save();
    g.translate(w * .3, h * .5);
    g.transform(...matrices.get(b.id));
    const im = images.get(b.id);
    if (im)
        g.drawImage(im, 0, -im.height / 2);
    g.strokeStyle = b.id === selected ? '#fbbf24' : '#2dd4bf';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(b.length, 0);
    g.stroke();
    g.fillStyle = g.strokeStyle;
    g.beginPath();
    g.arc(0, 0, 5, 0, Math.PI * 2);
    g.fill();
    g.restore();
} $('time').value = String(time); $('clock').textContent = time.toFixed(2) + 's'; requestAnimationFrame(frame); }
refresh();
requestAnimationFrame(frame);
