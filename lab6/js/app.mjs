import { apply, around, det3, identity, length, mul, radians, rotation, scale, sub, translation } from './math.mjs';
import { flange, letter, measure } from './mesh.mjs';
import { prepareFaces } from './raster.mjs';
import { bounds, CameraView, drawOrtho } from './view.mjs';

const el=id=>document.getElementById(id);
const fmt=(n,d=2)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d,useGrouping:false});
const initial={tx:0,ty:0,tz:0,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0,ax:-75,ay:-45,az:-45,bx:65,by:-10,bz:110,angle:0};
const modes=[...document.querySelectorAll('.transform-group')];
const camera=new CameraView(el('perspective'));
const orthos=[['xy',0,1],['xz',0,2],['yz',1,2]].map(([id,i,j])=>({ctx:el(id).getContext('2d'),i,j}));
const cells=Array.from({length:16},(_,i)=>{
  const t=el('matrix');
  if(i%4===0) t.insertRow();
  return t.rows[Math.floor(i/4)].insertCell();
});
let seed=8, mesh=flange(seed), committed=identity(), current=committed, pending=false, draft=null;
let vertices, box, stats, faces, rebuild=true, refreshOrtho=true, queued=false;

function number(id,max=1e5) {
  const n=el(id).valueAsNumber;
  if(!Number.isFinite(n) || Math.abs(n)>max) throw new RangeError(`Введите число по модулю не больше ${max}.`);
  return n;
}
const tuple=(...ids)=>ids.map(id=>number(id));
const axisPoints=()=>[tuple('ax','ay','az'),tuple('bx','by','bz')];
function axisLine() {
  if(!el('showAxis').checked) return null;
  try {
    const [a,b]=axisPoints();
    return length(sub(b,a))>1e-10?[a,b]:null;
  } catch { return null; }
}
function operation() {
  switch(el('operation').value) {
    case 'move': return translation(tuple('tx','ty','tz'));
    case 'scale': {
      const s=tuple('sx','sy','sz');
      if(s.some(v=>Math.abs(v)<0.001||Math.abs(v)>100)) throw new RangeError('Требуется 0,001 ≤ |S| ≤ 100; знак может быть отрицательным.');
      return scale(s);
    }
    case 'coordinate': {
      const [x,y,z]=tuple('rx','ry','rz');
      return mul(rotation([0,0,1],z),mul(rotation([0,1,0],y),rotation([1,0,0],x)));
    }
    case 'axis': {
      const [a,b]=axisPoints();
      if(length(sub(b,a))<=1e-10) throw new RangeError('Точки P₁ и P₂ должны различаться.');
      return around(a,b,number('angle'));
    }
  }
}
function setMatrix() {
  const notice=el('notice');
  try {
    draft=mul(operation(),committed);
    if(draft.some(v=>!Number.isFinite(v)||Math.abs(v)>1e8) || Math.abs(det3(draft))<1e-10) throw new RangeError('Цепочка слишком велика или близка к вырожденной.');
    notice.textContent=pending?'Предпросмотр. Нажмите «Применить», чтобы добавить операцию.':'Преобразования в мировых координатах.';
    notice.classList.remove('error');
  } catch(e) {
    draft=null;
    notice.textContent=e.message;
    notice.classList.add('error');
  }
  current=pending && draft?draft:committed;
  el('preview').textContent=pending && draft?'· предпросмотр':'';
  el('apply').disabled=!draft;
  current.forEach((v,i)=>{
    const a=Math.abs(v);
    cells[i].textContent=(a>=1e5 || (a>=1e-8 && a<0.0001))?v.toExponential(3):fmt(a<5e-9?0:v,4);
    cells[i].title=String(v);
  });
  invalidate();
}
function setMesh() {
  const procedural=el('model').value==='flange';
  el('generator').hidden=!procedural;
  mesh=procedural?flange(seed,Number(el('detail').value)):letter();
  if(procedural) {
    const p=mesh.params;
    el('modelInfo').textContent=`Seed ${seed} · зубья ${p.n} · паз ${p.m}-угольный · H ${fmt(p.height)} · закрутка ${fmt(p.twist)}° · сужение ${fmt(p.taper,3)} · центр паза (${p.center.map(v=>fmt(v)).join('; ')})`;
  } else el('modelInfo').textContent='Призма из первой буквы фамилии. В каркасном режиме показаны рёбра сгиба.';
  invalidate();
}
function refreshScene() {
  vertices=mesh.vertices.map(v=>apply(current,v));
  box=bounds(vertices);
  stats=measure(mesh,vertices);
  const s=stats;
  el('meshStats').dataset.stats=JSON.stringify(s);
  el('vertexCount').textContent=fmt(s.v,0);
  el('edgeCount').textContent=fmt(s.e,0);
  el('faceCount').textContent=fmt(s.f,0);
  el('euler').textContent=`${s.chi} ${s.valid?'✓':'×'}`;
  el('euler').className=s.valid?'good':'bad';
  el('centroid').textContent=`(${s.center.map(v=>fmt(v,3)).join('; ')})`;
  el('area').textContent=fmt(s.area);
  refreshLight();
}
function refreshLight() {
  const a=radians(number('lightAz')), e=radians(number('lightEl'));
  const light=[Math.cos(e)*Math.sin(a),-Math.cos(e)*Math.cos(a),Math.sin(e)];
  faces=prepareFaces(vertices,mesh.triangles,det3(current),light,mesh.genus?[91,208,195]:[132,194,249]);
  for(const id of ['lightAz','lightEl']) el(`${id}Value`).textContent=`${el(id).value}°`;
}
function resize(canvas) {
  const rect=canvas.getBoundingClientRect();
  const f=Math.min(1,900/rect.width,700/rect.height);
  const w=Math.max(1,Math.round(rect.width*f)), h=Math.max(1,Math.round(rect.height*f));
  if(w!==canvas.width || h!==canvas.height) { canvas.width=w; canvas.height=h; }
}
function render() {
  queued=false;
  const start=performance.now();
  if(rebuild) { refreshScene(); rebuild=false; }
  if(refreshOrtho) {
    for(const {ctx,i,j} of orthos) {
      resize(ctx.canvas);
      drawOrtho(ctx,vertices,mesh.wire,box,i,j);
    }
    refreshOrtho=false;
  }
  resize(camera.canvas);
  const drawn=camera.draw(vertices,mesh,faces,box,{showWire:el('wire').checked,cull:el('cull').checked,axis:axisLine()});
  const ms=performance.now()-start;
  el('frame').dataset.ms=ms;
  el('frame').textContent=drawn?`Грани: ${drawn.drawn} видимых / ${drawn.culled} отсечено · ${fmt(ms,1)} мс`:`Каркас · ${fmt(ms,1)} мс`;
}
function schedule() {
  if(!queued) { queued=true; requestAnimationFrame(render); }
}
function invalidate() { rebuild=true; refreshOrtho=true; schedule(); }

el('model').addEventListener('change',setMesh);
el('detail').addEventListener('change',setMesh);
el('generator').addEventListener('submit',e=>{
  e.preventDefault();
  seed=el('seed').valueAsNumber;
  setMesh();
});
el('operation').addEventListener('change',()=>{
  for(const group of modes) group.hidden=group.dataset.op!==el('operation').value;
  pending=false;
  setMatrix();
});
el('transform').addEventListener('input',()=>{ pending=true; setMatrix(); });
el('transform').addEventListener('submit',e=>{
  e.preventDefault();
  if(!draft) return;
  committed=draft;
  pending=false;
  setMatrix();
});
el('reset').addEventListener('click',()=>{
  for(const [id,value] of Object.entries(initial)) el(id).value=value;
  committed=identity(); pending=false; setMatrix();
});
for(const id of ['wire','cull','showAxis']) el(id).addEventListener('change',schedule);
for(const id of ['lightAz','lightEl']) el(id).addEventListener('input',()=>{
  if(!rebuild) refreshLight();
  schedule();
});
el('cameraReset').addEventListener('click',()=>{ camera.reset(); schedule(); });
let drag=null;
camera.canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0 || drag) return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  camera.canvas.setPointerCapture(e.pointerId);
});
camera.canvas.addEventListener('pointermove',e=>{
  if(!drag || drag.id!==e.pointerId) return;
  camera.orbit((e.clientX-drag.x)*0.45,(e.clientY-drag.y)*0.45);
  drag.x=e.clientX; drag.y=e.clientY;
  schedule();
});
for(const event of ['pointerup','pointercancel','lostpointercapture']) camera.canvas.addEventListener(event,e=>{
  if(drag?.id===e.pointerId) drag=null;
});
camera.canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  const unit=e.deltaMode===1?16:e.deltaMode===2?400:1;
  camera.dolly(Math.exp(Math.max(-1,Math.min(1,e.deltaY*unit*0.0014))));
  schedule();
},{passive:false});
camera.canvas.addEventListener('keydown',e=>{
  switch(e.key) {
    case 'ArrowLeft': camera.orbit(-4,0); break;
    case 'ArrowRight': camera.orbit(4,0); break;
    case 'ArrowUp': camera.orbit(0,-4); break;
    case 'ArrowDown': camera.orbit(0,4); break;
    case '+': case '=': camera.dolly(0.9); break;
    case '-': camera.dolly(1/0.9); break;
    default: return;
  }
  e.preventDefault(); schedule();
});
new ResizeObserver(()=>{ refreshOrtho=true; schedule(); }).observe(el('views'));
setMesh();
setMatrix();
