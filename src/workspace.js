import { exportAtlas } from '../dist/export.js';
import { writePack } from '../dist/pack.js';
import {pose} from '../dist/engine.js';
import {gridMesh,transformPoint,skinPoint} from './mesh.js';
const $=id=>document.getElementById(id);
const demo=()=>({version:'0.2.0',bones:[{id:'root',parent:null,x:0,y:0,rotation:0,length:65},{id:'arm',parent:'root',x:65,y:0,rotation:35,length:80},{id:'forearm',parent:'arm',x:80,y:0,rotation:-45,length:60}],animations:{default:{duration:2,tracks:[]}},attachments:[]});
let p=demo(),selected='arm',time=0,playing=false,preview=false,last=0,zoom=1,pan=[0,0],drag=null;const past=[],future=[],images=new Map();
const anim=()=>p.animations.default,bone=()=>p.bones.find(b=>b.id===selected),status=m=>$('status').textContent=m;
function validate(q){if(!q||!['0.1.0','0.2.0'].includes(q.version)||!Array.isArray(q.bones)||!q.bones.length)throw Error('Invalid project');for(const b of q.bones){if(typeof b.id!=='string'||!b.id.trim()||!(b.parent===null||typeof b.parent==='string')||![b.x,b.y,b.rotation,b.length].every(Number.isFinite)||b.length<0)throw Error('Invalid bone');}pose(q.bones);const a=q.animations?.default;if(!a||!Number.isFinite(a.duration)||a.duration<=0||a.duration>86400||!Array.isArray(a.tracks))throw Error('Invalid animation');const ids=new Set(q.bones.map(b=>b.id));for(const t of a.tracks){if(!ids.has(t.bone)||!Array.isArray(t.keys)||t.keys.some(k=>!Number.isFinite(k.time)||k.time<0||k.time>a.duration||!Number.isFinite(k.value)))throw Error('Invalid track');}q.attachments??=[];if(!Array.isArray(q.attachments)||q.attachments.some(a=>!ids.has(a.bone)||typeof a.source!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.source)))throw Error('Invalid attachment');for(const list of [a.tracks,q.attachments])if(new Set(list.map(x=>x.bone)).size!==list.length)throw Error('Duplicate bone reference');q.version='0.2.0';return q;}
function pause(){playing=false;$('play').textContent='Play';}
function edit(fn){const old=structuredClone(p);try{fn();validate(p);past.push(old);if(past.length>100)past.shift();future.length=0;pause();preview=false;refresh();}catch(e){p=old;refresh();status(e.message);}}
function refresh(){if(!bone())selected=p.bones[0].id;$('bones').replaceChildren();for(const b of p.bones){const el=document.createElement('button');el.textContent=b.id;el.className=b.id===selected?'active':'';el.onclick=()=>{selected=b.id;refresh()};$('bones').append(el);}for(const f of ['x','y','rotation','length'])$(f).value=bone()[f];$('name').value=selected;$('parent').replaceChildren(new Option('None',''),...p.bones.filter(b=>b.id!==selected).map(b=>new Option(b.id,b.id)));$('parent').value=bone().parent??'';$('duration').value=anim().duration;$('time').max=anim().duration;time=Math.min(time,anim().duration);$('keys').textContent=anim().tracks.map(t=>t.bone+': '+t.keys.map(k=>k.time.toFixed(2)+'s / '+k.value+'°').join(', ')).join(' | ');$('undo').disabled=!past.length;$('redo').disabled=!future.length;}
for(const f of ['x','y','rotation','length'])$(f).onchange=()=>edit(()=>{if(!$(f).value.trim())throw Error('Enter a number');bone()[f]=Number($(f).value);});
$('add').onclick=()=>edit(()=>{let i=1;while(p.bones.some(b=>b.id==='bone'+i))i++;const id='bone'+i;p.bones.push({id,parent:selected,x:bone().length,y:0,rotation:0,length:55});selected=id;});
$('rename').onclick=()=>edit(()=>{const name=$('name').value.trim();if(!name||p.bones.some(b=>b.id===name&&b.id!==selected))throw Error('Invalid or duplicate name');bone().id=name;for(const b of p.bones)if(b.parent===selected)b.parent=name;for(const a of [...p.attachments,...anim().tracks])if(a.bone===selected)a.bone=name;selected=name;});
$('delete').onclick=()=>edit(()=>{if(p.bones.length===1)throw Error('Cannot delete last bone');const old=bone();for(const b of p.bones)if(b.parent===selected)b.parent=old.parent;p.bones=p.bones.filter(b=>b.id!==selected);p.attachments=p.attachments.filter(a=>a.bone!==selected);anim().tracks=anim().tracks.filter(a=>a.bone!==selected);selected=old.parent??p.bones[0].id;});
$('parent').onchange=()=>edit(()=>{bone().parent=$('parent').value||null;});
$('duration').onchange=()=>edit(()=>{anim().duration=Number($('duration').value);});
$('new').onclick=()=>edit(()=>{p=demo();time=0;});
$('undo').onclick=()=>{if(past.length){future.push(structuredClone(p));p=past.pop();pause();preview=false;refresh();}};
$('redo').onclick=()=>{if(future.length){past.push(structuredClone(p));p=future.pop();pause();preview=false;refresh();}};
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
    const { tracks, duration } = project.animations.default;
    const { json, png } = await exportAtlas(project.bones, tracks, new Map(pairs), duration);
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
$('key').onclick=()=>edit(()=>{let t=anim().tracks.find(t=>t.bone===selected);if(!t){t={bone:selected,keys:[]};anim().tracks.push(t);}t.keys=t.keys.filter(k=>Math.abs(k.time-time)>.0001);t.keys.push({time,value:bone().rotation});t.keys.sort((a,b)=>a.time-b.time);});
$('delete-key').onclick=()=>edit(()=>{const t=anim().tracks.find(t=>t.bone===selected);if(t)t.keys=t.keys.filter(k=>Math.abs(k.time-time)>.0001);});
$('play').onclick=()=>{playing=!playing;preview=true;$('play').textContent=playing?'Pause':'Play';};$('time').oninput=()=>{time=Number($('time').value);pause();preview=true;};
const canvas=$('view'),g=canvas.getContext('2d');$('reset-view').onclick=()=>{zoom=1;pan=[0,0];};canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.2,Math.min(5,zoom*(e.deltaY<0?1.1:1/1.1)));};canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(drag){pan[0]+=e.clientX-drag[0];pan[1]+=e.clientY-drag[1];drag=[e.clientX,e.clientY];}};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
function frame(now){if(playing)time=(time+Math.min(.05,(now-last)/1000))%anim().duration;last=now;const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio||1;if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);g.translate(w*.35+pan[0],h*.5+pan[1]);g.scale(zoom,zoom);const matrices=pose(p.bones,preview?anim().tracks:[],time);for(const b of p.bones){g.save();g.transform(...matrices.get(b.id));const a=p.attachments.find(a=>a.bone===b.id);if(a){if(!images.has(a.source)){const im=new Image();im.src=a.source;images.set(a.source,im);}const im=images.get(a.source);if(im.complete&&im.naturalWidth){g.drawImage(im,0,-im.height/2);if($('mesh').checked&&b.id===selected){const n=Number($('density').value),m=gridMesh(im.width,im.height,n,n);g.strokeStyle='#a7f3d0';g.lineWidth=1/zoom;for(let i=0;i<m.indices.length;i+=3){g.beginPath();for(let j=0;j<3;j++){const v=m.vertices[m.indices[i+j]];j?g.lineTo(...v):g.moveTo(...v);}g.closePath();g.stroke();}}}}g.strokeStyle=b.id===selected?'#fbbf24':'#2dd4bf';g.lineWidth=3/zoom;g.beginPath();g.moveTo(0,0);g.lineTo(b.length,0);g.stroke();g.fillStyle=g.strokeStyle;g.beginPath();g.arc(0,0,4/zoom,0,Math.PI*2);g.fill();g.restore();}$('time').value=time;$('clock').textContent=time.toFixed(2)+'s';$('zoom').textContent=Math.round(zoom*100)+'%';requestAnimationFrame(frame);}
refresh();requestAnimationFrame(frame);
