import { alphaMesh, automaticSkin, suggestedBones } from './rig-assist.js';
import { exportAtlas } from '../dist/export.js';
import { writePack } from '../dist/pack.js';
import {pose, sample} from '../dist/engine.js';
import {
  gridMesh, transformPoint, inverse, validateMesh,
  insertMeshVertex, deleteMeshVertex, drawTexturedMesh,
  validateSkin, setVertexWeight, deformMesh,
} from './mesh.js';
const $=id=>document.getElementById(id);
const demo=()=>({version:'0.2.0',bones:[{id:'root',parent:null,x:0,y:0,rotation:0,length:65},{id:'arm',parent:'root',x:65,y:0,rotation:35,length:80},{id:'forearm',parent:'arm',x:80,y:0,rotation:-45,length:60}],animations:{default:{duration:2,tracks:[]}},attachments:[]});
let p=demo(),selected='arm',time=0,playing=false,preview=false,last=null,zoom=1,pan=[0,0],drag=null;const past=[],future=[],images=new Map();
let selectedVertex = null;
let insertingVertex = false;
let vertexDrag = null;
const attachment = () => p.attachments.find(item => item.bone === selected);
const activeClip=()=>p.activeAnimation??'default';
const anim=()=>p.animations[activeClip()],bone=()=>p.bones.find(b=>b.id===selected),status=m=>$('status').textContent=m;
function validate(q){if(!q||!['0.1.0','0.2.0'].includes(q.version)||!Array.isArray(q.bones)||!q.bones.length)throw Error('Invalid project');for(const b of q.bones){if(typeof b.id!=='string'||!b.id.trim()||!(b.parent===null||typeof b.parent==='string')||![b.x,b.y,b.rotation,b.length].every(Number.isFinite)||b.length<0)throw Error('Invalid bone');}pose(q.bones);const ids=new Set(q.bones.map(b=>b.id));
  if (!q.animations || typeof q.animations !== 'object' || Array.isArray(q.animations) ||
      !Object.hasOwn(q.animations, 'default') ||
      !Object.hasOwn(q.animations, q.activeAnimation ?? 'default')) throw Error('Invalid animation selection');
  for (const [name, animation] of Object.entries(q.animations)) {
    if (!name.trim() || !animation || !Number.isFinite(animation.duration) ||
        animation.duration <= 0 || animation.duration > 86400 || !Array.isArray(animation.tracks)) {
      throw Error('Invalid animation');
    }
    const seen = new Set();
    for (const track of animation.tracks) {
      if (!track || !ids.has(track.bone) || seen.has(track.bone) || !Array.isArray(track.keys) ||
          track.keys.some(key => !key || !Number.isFinite(key.time) || key.time < 0 ||
            key.time > animation.duration || !Number.isFinite(key.value))) throw Error('Invalid track');
      seen.add(track.bone);
    }
  }
  q.attachments??=[];if(!Array.isArray(q.attachments)||q.attachments.some(a=>!ids.has(a.bone)||typeof a.source!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.source)))throw Error('Invalid attachment');if(new Set(q.attachments.map(x=>x.bone)).size!==q.attachments.length)throw Error('Duplicate bone reference');for(const attachment of q.attachments)if(attachment.mesh!==undefined){
  validateMesh(attachment.mesh);
  if(attachment.mesh.skin!==undefined)validateSkin(attachment.mesh,attachment.bone,ids);
}q.version='0.2.0';return q;}
function pause(){playing=false;last=null;$('play').textContent='Play';}
function edit(fn){const old=structuredClone(p);try{fn();validate(p);past.push(old);if(past.length>100)past.shift();future.length=0;pause();preview=false;refresh();}catch(e){p=old;refresh();status(e.message);}}
function refresh() {
  clearDraft();
  clearVertexSelection();
  if (!bone()) selected = p.bones[0].id;
  $('selected-bone').textContent = selected;
  const children = new Map();
  for (const bone of p.bones) {
    if (!children.has(bone.parent)) children.set(bone.parent, []);
    children.get(bone.parent).push(bone);
  }
  const rows = [];
  function addRows(parent, depth) {
    for (const bone of children.get(parent) ?? []) {
      const button = document.createElement('button');
      button.textContent = bone.id;
      button.title = bone.id;
      button.className = bone.id === selected ? 'active' : '';
      button.setAttribute('aria-pressed', String(bone.id === selected));
      button.style.paddingInlineStart = 10 + Math.min(depth, 5) * 12 + 'px';
      button.onclick = () => { selected = bone.id; refresh(); };
      rows.push(button);
      addRows(bone.id, depth + 1);
    }
  }
  addRows(null, 0);
  $('bones').replaceChildren(...rows);
  for(const f of ['x','y','rotation','length'])$(f).value=bone()[f];$('name').value=selected;$('parent').replaceChildren(new Option('None',''),...p.bones.filter(b=>b.id!==selected).map(b=>new Option(b.id,b.id)));$('parent').value=bone().parent??'';$('duration').value=anim().duration;$('time').max=anim().duration;time=Math.min(time,anim().duration);refreshTimeline();$('undo').disabled=!past.length;$('redo').disabled=!future.length;refreshMeshControls();}
for(const f of ['x','y','rotation','length'])$(f).onchange=()=>edit(()=>{if(!$(f).value.trim())throw Error('Enter a number');bone()[f]=Number($(f).value);});
$('add').onclick=()=>edit(()=>{let i=1;while(p.bones.some(b=>b.id==='bone'+i))i++;const id='bone'+i;p.bones.push({id,parent:selected,x:bone().length,y:0,rotation:0,length:55});selected=id;});
$('rename').onclick=()=>edit(()=>{const name=$('name').value.trim();if(!name||p.bones.some(b=>b.id===name&&b.id!==selected))throw Error('Invalid or duplicate name');bone().id=name;for(const b of p.bones)if(b.parent===selected)b.parent=name;for(const a of [...p.attachments,...Object.values(p.animations).flatMap(clip=>clip.tracks)])if(a.bone===selected)a.bone=name;for (const { mesh } of p.attachments) {
  if (!mesh?.skin) continue;
  for (const entry of [...mesh.skin.bind, ...mesh.skin.weights.flat()]) {
    if (entry.bone === selected) entry.bone = name;
  }
}
selected=name;});
$('delete').onclick=()=>edit(()=>{if(p.bones.length===1)throw Error('Cannot delete last bone');const old=bone();for(const b of p.bones)if(b.parent===selected)b.parent=old.parent;p.bones=p.bones.filter(b=>b.id!==selected);p.attachments=p.attachments.filter(a=>a.bone!==selected);for(const clip of Object.values(p.animations))clip.tracks=clip.tracks.filter(a=>a.bone!==selected);for (const { mesh, bone: owner } of p.attachments) {
  if (!mesh?.skin) continue;
  mesh.skin.bind = mesh.skin.bind.filter(entry => entry.bone !== selected);
  mesh.skin.weights = mesh.skin.weights.map(influences => {
    const remaining = influences.filter(entry => entry.bone !== selected);
    const total = remaining.reduce((sum, entry) => sum + entry.weight, 0);
    return total ? remaining.map(entry => ({ ...entry, weight: entry.weight / total }))
      : [{ bone: owner, weight: 1 }];
  });
}
selected=old.parent??p.bones[0].id;});
$('parent').onchange=()=>edit(()=>{bone().parent=$('parent').value||null;});
$('duration').onchange=()=>edit(()=>{anim().duration=Number($('duration').value);});
$('new').onclick=()=>edit(()=>{p=demo();time=0;});
$('undo').onclick=()=>{if(past.length){future.push(structuredClone(p));p=past.pop();pause();preview=false;refresh();}};
$('redo').onclick=()=>{if(future.length){past.push(structuredClone(p));p=future.pop();pause();preview=false;refresh();}};
$('open-example').onclick = async () => {
  const button = $('open-example');
  button.disabled = true;
  try {
    const response = await fetch('examples/flexible-arm.json');
    if (!response.ok) throw Error('Could not open the sample');
    const project = validate(await response.json());
    edit(() => { p = project; time = 0; });
    status('Sample project loaded');
  } catch (error) {
    status(error.message);
  } finally {
    button.disabled = false;
  }
};
for (const button of document.querySelectorAll('.inspector-nav button')) {
  button.onclick = () => {
    for (const tab of document.querySelectorAll('.inspector-nav button')) {
      const active = tab === button;
      tab.setAttribute('aria-pressed', String(active));
      $(tab.dataset.section).hidden = !active;
    }
  };
}
$('import').onchange=async()=>{const f=$('import').files[0];if(!f)return;try{if(f.size>25000000)throw Error('File too large');const q=validate(JSON.parse(await f.text()));edit(()=>{p=q;time=0;});status('Project loaded');}catch(e){status(e.message);}finally{$('import').value='';}};
$('export').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='animation.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
const gameDownloads = $('downloads');
const downloadUrls = [];
function gameDownload(name, blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  downloadUrls.push(link.href);
  link.download = name;
  link.textContent = 'Download ' + name;
  gameDownloads.append(link, document.createElement('br'));
}

$('game-export').onclick = async () => {
  const button = $('game-export');
  const format = $('export-format').value;
  const project = structuredClone(p);
  button.disabled = true;
  for (const url of downloadUrls.splice(0)) URL.revokeObjectURL(url);
  gameDownloads.replaceChildren();
  try {
    const pairs = await Promise.all(project.attachments.map(async ({ bone, source }) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      return [bone, image];
    }));
    const { tracks, duration } = project.animations[project.activeAnimation ?? 'default'];
    const { json, png } = await exportAtlas(project.bones, tracks, new Map(pairs), duration, {
      animations: project.animations,
      activeAnimation: project.activeAnimation ?? 'default',
      meshes: new Map(project.attachments.filter(part => part.mesh).map(part => [part.bone, part.mesh])),
    });
    if (format === 'pack') {
      const bytes = writePack({
        'animation.json': new TextEncoder().encode(json),
        'animation.png': new Uint8Array(await png.arrayBuffer()),
      });
      gameDownload('animation.animpack', new Blob([bytes], { type: 'application/zip' }));
    } else {
      gameDownload('animation.json', new Blob([json], { type: 'application/json' }));
      gameDownload('animation.png', png);
    }
    status('Game export ready');
  } catch (error) {
    status(error instanceof Error ? error.message : 'Game export failed');
  } finally {
    button.disabled = false;
  }
};
$('image').onchange=()=>{const f=$('image').files[0],id=selected;if(!f)return;const reader=new FileReader();reader.onload=()=>{if(!p.bones.some(b=>b.id===id))return;edit(()=>{p.attachments=p.attachments.filter(a=>a.bone!==id);p.attachments.push({bone:id,source:String(reader.result)});});};reader.readAsDataURL(f);$('image').value='';};
const keyTolerance = 1e-7;
const selectedTrack = () => anim().tracks.find(track => track.bone === selected);

function refreshKeyAngle() {
  $('key-angle').value = preview ? sample(selectedTrack()?.keys ?? [], time, bone().rotation) : bone().rotation;
}

function refreshTimeline() {
  $('clip').replaceChildren(...Object.keys(p.animations).map(name => new Option(name, name)));
  $('clip').value = activeClip();
  const { duration, tracks } = anim();
  $('ruler').replaceChildren(...Array.from({ length: 5 }, (_, index) => {
    const tick = document.createElement('span');
    tick.textContent = Number((duration * index / 4).toFixed(3)) + 's';
    return tick;
  }));
  const rows = tracks.filter(track => track.keys.length).map(track => {
    const row = document.createElement('div');
    const name = document.createElement('span');
    const lane = document.createElement('div');
    row.className = 'key-track';
    name.className = 'track-name';
    lane.className = 'track-lane';
    name.textContent = track.bone;
    name.title = track.bone;
    lane.append(...track.keys.map(key => {
      const button = document.createElement('button');
      button.textContent = '◆';
      button.title = track.bone + ' · ' + Number(key.time.toFixed(4)) + 's · ' + key.value + '°';
      button.setAttribute('aria-label', button.title);
      button.style.left = key.time / duration * 100 + '%';
      button.onclick = () => {
        pause();
        selected = track.bone;
        time = key.time;
        preview = true;
        refresh();
      };
      return button;
    }));
    row.append(name, lane);
    return row;
  });
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'track-empty';
    empty.textContent = 'Select a bone and set a rotation key to add a track.';
    rows.push(empty);
  }
  $('keys').replaceChildren(...rows);
  refreshKeyAngle();
}

$('add-clip').onclick = () => {
  const name = $('clip-name').value.trim();
  if (!name || Object.hasOwn(p.animations, name)) {
    status('Enter a unique animation name');
    return;
  }
  edit(() => {
    p.animations = { ...p.animations, [name]: { duration: 2, tracks: [] } };
    p.activeAnimation = name;
    time = 0;
  });
  $('clip-name').value = '';
};

$('clip').onchange = () => {
  const name = $('clip').value;
  if (!Object.hasOwn(p.animations, name)) return;
  edit(() => { p.activeAnimation = name; time = 0; });
  preview = true;
  refreshKeyAngle();
};

$('key').onclick = () => {
  const input = $('key-angle').value.trim();
  if (!input || !Number.isFinite(Number(input))) {
    status('Enter a rotation for the key');
    return;
  }
  edit(() => {
    let track = selectedTrack();
    if (!track) {
      track = { bone: selected, keys: [] };
      anim().tracks.push(track);
    }
    track.keys = track.keys.filter(key => Math.abs(key.time - time) > keyTolerance);
    track.keys.push({ time, value: Number(input) });
    track.keys.sort((left, right) => left.time - right.time);
  });
  preview = true;
  refreshKeyAngle();
};

$('delete-key').onclick = () => {
  const track = selectedTrack();
  if (!track?.keys.some(key => Math.abs(key.time - time) <= keyTolerance)) return;
  edit(() => {
    track.keys = track.keys.filter(key => Math.abs(key.time - time) > keyTolerance);
    if (!track.keys.length) anim().tracks = anim().tracks.filter(item => item !== track);
  });
  preview = true;
  refreshKeyAngle();
};

$('setup').onclick = () => {
  pause();
  preview = false;
  refreshKeyAngle();
};
$('play').onclick = () => {
  if (playing) {
    pause();
    refreshKeyAngle();
    return;
  }
  if (time >= anim().duration) time = 0;
  playing = true;
  preview = true;
  last = null;
  $('play').textContent = 'Pause';
};
function seekTimeline(seconds) {
  time = seconds;
  pause();
  preview = true;
  refreshKeyAngle();
}

$('time').oninput = () => seekTimeline(Number($('time').value));

function jumpToKey(direction) {
  const times = anim().tracks.flatMap(track => track.keys.map(key => key.time));
  const candidates = times.filter(seconds => (seconds - time) * direction > keyTolerance);
  if (candidates.length) seekTimeline(direction < 0 ? Math.max(...candidates) : Math.min(...candidates));
}

$('previous-key').onclick = () => jumpToKey(-1);
$('next-key').onclick = () => jumpToKey(1);

const canvas = $('view');
const g = canvas.getContext('2d');

function clearVertexSelection() {
  selectedVertex = null;
  insertingVertex = false;
  vertexDrag = null;
}

function refreshMeshControls() {
  const current = attachment();
  $('create-mesh').disabled = !current || !!current.mesh;
  $('auto-mesh').disabled = $('create-mesh').disabled;
  $('auto-weight').disabled = !current?.mesh;
  $('ai-skeleton').disabled = !current || draftPending;
  $('density').disabled = $('create-mesh').disabled;
  $('mesh').disabled = !current?.mesh;
  const editing = !!current?.mesh && $('mesh').checked;
  $('insert-vertex').disabled = !editing;
  $('insert-vertex').setAttribute('aria-pressed', String(insertingVertex));
  $('delete-vertex').disabled = !editing || selectedVertex === null;
  canvas.style.cursor = editing ? 'crosshair' : 'grab';
  refreshSkinControls();
}

function refreshSkinControls() {
  const mesh = attachment()?.mesh;
  const skin = mesh?.skin;
  $('bind-mesh').disabled = !mesh;
  $('bind-mesh').textContent = skin ? 'Update bind pose' : 'Bind mesh';
  const control = $('influence-bone');
  const previous = control.value;
  const ids = skin?.bind.map(entry => entry.bone) ?? [];
  const weights = $('mesh').checked && selectedVertex !== null ? skin?.weights[selectedVertex] : null;
  control.replaceChildren(...ids.map(id => new Option(id, id)));
  control.value = ids.includes(previous) ? previous : selected;
  control.disabled = !weights;
  $('influence-weight').disabled = !weights;
  $('apply-weight').disabled = !weights;
  $('influence-weight').value = weights
    ? Number(((weights.find(entry => entry.bone === control.value)?.weight ?? 0) * 100).toFixed(5)) : '';
  $('vertex-weights').textContent = weights
    ? weights.map(({ bone, weight }) => bone + ' ' + Number((weight * 100).toFixed(2)) + '%').join(', ')
    : '';
}

$('bind-mesh').onclick = () => edit(() => {
  const current = attachment();
  if (!current?.mesh) return;
  const bind = Array.from(pose(p.bones), ([bone, matrix]) => ({ bone, matrix }));
  const weights = current.mesh.skin?.weights ?? current.mesh.vertices.map(() => [{ bone: current.bone, weight: 1 }]);
  current.mesh.skin = { bind, weights };
});
$('influence-bone').onchange = refreshSkinControls;
$('apply-weight').onclick = () => {
  const index = selectedVertex;
  if (index === null || !attachment()?.mesh?.skin) return;
  const input = $('influence-weight').value.trim();
  const influence = $('influence-bone').value;
  edit(() => {
    const current = attachment();
    if (!input) throw Error('Enter a weight from 0 to 100');
    current.mesh.skin.weights[index] = setVertexWeight(
      current.mesh.skin.weights[index], influence, Number(input) / 100, current.bone,
    );
  });
  selectedVertex = index;
  refreshMeshControls();
};

function attachmentImage(source) {
  if (!images.has(source)) {
    const image = new Image();
    image.src = source;
    images.set(source, image);
  }
  return images.get(source);
}

async function createMesh(automatic) {
  const current = attachment();
  if (!current || current.mesh) return;
  const density = Number($('density').value);
  const image = attachmentImage(current.source);
  try {
    await image.decode();
    if (attachment() !== current || current.mesh) return;
    const width = image.naturalWidth, height = image.naturalHeight;
    let mesh;
    if (automatic) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = density;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, density, density);
      mesh = alphaMesh(width, height, density, density, context.getImageData(0, 0, density, density).data);
    } else {
      mesh = gridMesh(width, height, density, density);
    }
    $('mesh').checked = true;
    edit(() => { current.mesh = mesh; });
    status('Mesh created');
  } catch (error) {
    status(error.message || 'Could not create the mesh');
  }
}

$('create-mesh').onclick = () => createMesh(false);
$('auto-mesh').onclick = () => createMesh(true);
$('auto-weight').onclick = () => {
  const current = attachment();
  if (!current?.mesh) return;
  edit(() => { current.mesh.skin = automaticSkin(current.mesh, current.bone, p.bones, pose(p.bones)); });
};

let draftPending = false;
let draftRevision = 0;
let draftToApply = null;
function clearDraft() {
  draftRevision++;
  draftToApply = null;
  $('ai-summary').textContent = '';
  $('ai-apply').disabled = true;
}

function animationDraft(result) {
  const { name, duration, tracks } = result;
  if (typeof name !== 'string' || !name.trim() || name.length > 60 ||
      !Number.isFinite(duration) || duration < .1 || duration > 30 ||
      !Array.isArray(tracks) || !tracks.length || tracks.length > p.bones.length ||
      tracks.some(track => !Array.isArray(track.keys) || !track.keys.length || track.keys.length > 32 ||
        track.keys.some((key, i) => i > 0 && key.time <= track.keys[i - 1].time))) {
    throw Error('Invalid animation draft');
  }
  let label = name.trim();
  for (let suffix = 2; Object.hasOwn(p.animations, label); suffix++) label = name.trim() + ' ' + suffix;
  const animations = { ...p.animations, [label]: { duration, tracks } };
  validate({ ...p, animations });
  return { label, animations };
}

async function generateDraft(kind) {
  if (draftPending) return;
  const current = attachment();
  const prompt = $('ai-prompt').value.trim();
  if (kind === 'skeleton' ? !current : !prompt) {
    status(kind === 'skeleton' ? 'Select a bone with an image' : 'Enter a motion prompt');
    return;
  }
  clearDraft();
  const revision = draftRevision;
  draftPending = true;
  $('ai-animation').disabled = true;
  refreshMeshControls();
  status('Generating draft…');
  try {
    let input;
    let image;
    if (kind === 'skeleton') {
      image = attachmentImage(current.source);
      await image.decode();
      if (revision !== draftRevision) return;
      const previewCanvas = document.createElement('canvas');
      const scale = Math.min(1, 768 / Math.max(image.naturalWidth, image.naturalHeight));
      previewCanvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      previewCanvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      previewCanvas.getContext('2d').drawImage(image, 0, 0, previewCanvas.width, previewCanvas.height);
      input = { kind, image: previewCanvas.toDataURL('image/webp', .85) };
    } else {
      input = { kind, prompt, bones: p.bones };
    }
    const response = await fetch('/api/draft', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Could not generate draft');
    if (revision !== draftRevision) return;
    if (kind === 'skeleton') {
      const added = suggestedBones(result.bones, current.bone, new Set(p.bones.map(b => b.id)),
        image.naturalWidth, image.naturalHeight);
      $('ai-summary').textContent = 'Add bones: ' + added.map(b => b.id).join(', ');
      draftToApply = () => { p.bones.push(...added); };
    } else {
      const { label, animations } = animationDraft(result);
      $('ai-summary').textContent = 'Add animation “' + label + '” (' + result.duration + 's)';
      draftToApply = () => { p.animations = animations; p.activeAnimation = label; time = 0; };
    }
    $('ai-apply').disabled = false;
    status('Draft ready for review');
  } catch (error) {
    if (revision === draftRevision) status(error.message);
  } finally {
    draftPending = false;
    $('ai-animation').disabled = false;
    refreshMeshControls();
  }
}

$('ai-skeleton').onclick = () => generateDraft('skeleton');
$('ai-animation').onclick = () => generateDraft('animation');
$('ai-apply').onclick = () => {
  if (draftToApply) edit(draftToApply);
};

$('mesh').onchange = () => {
  if ($('mesh').checked) {
    pause();
    preview = false;
  }
  clearVertexSelection();
  refreshMeshControls();
};
$('insert-vertex').onclick = () => {
  insertingVertex = !insertingVertex;
  refreshMeshControls();
};
$('delete-vertex').onclick = () => {
  if (selectedVertex !== null) edit(() => deleteMeshVertex(attachment().mesh, selectedVertex));
};

function pointerInAttachment(event, matrix) {
  const rect = canvas.getBoundingClientRect();
  return transformPoint(inverse(matrix), [
    (event.clientX - rect.left - canvas.clientWidth * .35 - pan[0]) / zoom,
    (event.clientY - rect.top - canvas.clientHeight * .5 - pan[1]) / zoom,
  ]);
}

$('reset-view').onclick = () => { zoom = 1; pan = [0, 0]; };

function zoomAt(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
  if (vertexDrag) return;
  const next = Math.max(.2, Math.min(5, zoom * factor));
  const factorApplied = next / zoom;
  const dx = x - canvas.clientWidth * .35;
  const dy = y - canvas.clientHeight * .5;
  pan = [dx - (dx - pan[0]) * factorApplied, dy - (dy - pan[1]) * factorApplied];
  zoom = next;
}

$('zoom-in').onclick = () => zoomAt(1.2);
$('zoom-out').onclick = () => zoomAt(1 / 1.2);
canvas.onwheel = event => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  zoomAt(event.deltaY < 0 ? 1.1 : 1 / 1.1, event.clientX - rect.left, event.clientY - rect.top);
};

$('fit-view').onclick = () => {
  if (vertexDrag) return;
  const matrices = pose(p.bones, preview ? anim().tracks : [], time);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const include = ([x, y]) => {
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  };
  for (const { id, length } of p.bones) {
    const matrix = matrices.get(id);
    include(transformPoint(matrix, [0, 0]));
    include(transformPoint(matrix, [length, 0]));
    const part = p.attachments.find(item => item.bone === id);
    if (!part) continue;
    if (part.mesh) {
      const editing = id === selected && $('mesh').checked && !preview;
      const skinned = part.mesh.skin && !editing;
      const mesh = skinned ? deformMesh(part.mesh, id, matrices) : part.mesh;
      for (const vertex of mesh.vertices) include(skinned ? vertex : transformPoint(matrix, vertex));
    } else {
      const image = attachmentImage(part.source);
      const width = image.naturalWidth, halfHeight = image.naturalHeight / 2;
      for (const x of [0, width]) {
        for (const y of [-halfHeight, halfHeight]) include(transformPoint(matrix, [x, y]));
      }
    }
  }
  const width = canvas.clientWidth, height = canvas.clientHeight;
  zoom = Math.max(.2, Math.min(5, .82 * width / Math.max(1, right - left),
    .82 * height / Math.max(1, bottom - top)));
  pan = [width * .15 - (left + right) * zoom / 2, -(top + bottom) * zoom / 2];
};

canvas.onpointerdown = event => {
  if (event.button !== 0 || drag || vertexDrag) return;
  const mesh = attachment()?.mesh;
  if (!mesh || !$('mesh').checked || preview) {
    drag = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
    return;
  }

  pause();
  const matrix = pose(p.bones, preview ? anim().tracks : [], time).get(selected);
  const point = pointerInAttachment(event, matrix);
  if (insertingVertex) {
    let index;
    edit(() => { index = insertMeshVertex(mesh, point); });
    selectedVertex = index ?? null;
  } else {
    let distance = 8 / zoom;
    selectedVertex = null;
    mesh.vertices.forEach(([x, y], index) => {
      const candidate = Math.hypot(x - point[0], y - point[1]);
      if (candidate >= distance) return;
      distance = candidate;
      selectedVertex = index;
    });
    if (selectedVertex !== null) {
      vertexDrag = { matrix, start: point, origin: mesh.vertices[selectedVertex], point: null };
      canvas.setPointerCapture(event.pointerId);
    } else {
      drag = [event.clientX, event.clientY];
      canvas.setPointerCapture(event.pointerId);
    }
  }
  refreshMeshControls();
};
canvas.onpointermove = event => {
  if (vertexDrag) {
    const point = pointerInAttachment(event, vertexDrag.matrix);
    vertexDrag.point = vertexDrag.origin.map((value, axis) => value + point[axis] - vertexDrag.start[axis]);
  } else if (drag) {
    pan[0] += event.clientX - drag[0];
    pan[1] += event.clientY - drag[1];
    drag = [event.clientX, event.clientY];
  }
};
canvas.onpointerup = () => {
  drag = null;
  if (!vertexDrag) return;
  const { point, origin } = vertexDrag;
  vertexDrag = null;
  if (point?.some((value, axis) => value !== origin[axis])) {
    const index = selectedVertex;
    edit(() => { attachment().mesh.vertices[index] = point; });
    selectedVertex = index;
    refreshMeshControls();
  }
};
canvas.onpointercancel = canvas.onlostpointercapture = () => {
  drag = null;
  vertexDrag = null;
};

function meshOverlay(mesh) {
  g.strokeStyle = '#a7f3d0';
  g.lineWidth = 1 / zoom;
  g.beginPath();
  for (let i = 0; i < mesh.indices.length; i += 3) {
    g.moveTo(...mesh.vertices[mesh.indices[i]]);
    g.lineTo(...mesh.vertices[mesh.indices[i + 1]]);
    g.lineTo(...mesh.vertices[mesh.indices[i + 2]]);
    g.closePath();
  }
  g.stroke();
  mesh.vertices.forEach((point, index) => {
    g.fillStyle = index === selectedVertex ? '#fbbf24' : '#a7f3d0';
    g.beginPath();
    g.arc(...point, (index === selectedVertex ? 5 : 3) / zoom, 0, Math.PI * 2);
    g.fill();
  });
}

function frame(now) {
  if (playing) {
    if (last !== null) time += (now - last) / 1000;
    last = now;
    if (time >= anim().duration) {
      if ($('loop').checked) time %= anim().duration;
      else {
        time = anim().duration;
        pause();
        refreshKeyAngle();
      }
    }
  }
  const w = canvas.clientWidth, h = canvas.clientHeight, d = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  g.translate(w * .35 + pan[0], h * .5 + pan[1]);
  g.scale(zoom, zoom);
  const matrices = pose(p.bones, preview ? anim().tracks : [], time);
  for (const b of p.bones) {
    g.save();
    const current = p.attachments.find(item => item.bone === b.id);
    const editing = b.id === selected && $('mesh').checked && !preview;
    const skinned = current?.mesh?.skin && !editing;
    if (!skinned) g.transform(...matrices.get(b.id));
    if (current) {
      const image = attachmentImage(current.source);
      if (image.complete && image.naturalWidth) {
        let mesh = current.mesh;
        if (mesh && editing && vertexDrag?.point) {
          const vertices = mesh.vertices.slice();
          vertices[selectedVertex] = vertexDrag.point;
          mesh = { ...mesh, vertices };
        }
        if (mesh) drawTexturedMesh(g, image, skinned ? deformMesh(mesh, b.id, matrices) : mesh);
        else g.drawImage(image, 0, -image.height / 2);
        if (mesh && editing) meshOverlay(mesh);
      }
    }
    if ($('show-bones').checked) {
      if (skinned) g.transform(...matrices.get(b.id));
      g.strokeStyle = b.id === selected ? '#d8caff' : '#7764ad';
      g.lineWidth = 3 / zoom;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(b.length, 0);
      g.stroke();
      g.fillStyle = g.strokeStyle;
      g.beginPath();
      g.arc(0, 0, 4 / zoom, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  $('time').value = time;
  $('clock').textContent = time.toFixed(2) + 's';
  $('keys').style.setProperty('--playhead', time / anim().duration * 100 + '%');
  $('zoom').textContent = Math.round(zoom * 100) + '%';
  requestAnimationFrame(frame);
}

refresh();
requestAnimationFrame(frame);
