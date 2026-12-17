import { add, apply, clipSegment, length, lookAt, mul, orthographic, perspective, radians, screen, sub, times, unit, dot } from './math.mjs';
import { target, drawFaces } from './raster.mjs';

const colors=['#fa9385','#8bdda3','#81bcff'];
const names=['X','Y','Z'];
const hom=p=>[...p,1];
const pixel=(p,w,h)=>screen(p,w,h);
function stroke(ctx,a,b,color,width=1) {
  ctx.beginPath(); ctx.strokeStyle=color; ctx.lineWidth=width;
  ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
}
function wire(ctx,edges,points,color,width) {
  ctx.strokeStyle=color; ctx.lineWidth=width; ctx.beginPath();
  for(const [a,b] of edges) {
    const p=points[a], q=points[b];
    if(p && q) { ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); }
  }
  ctx.stroke();
}
export function bounds(vertices) {
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  for(const v of vertices) for(let j=0;j<3;j++) {
    min[j]=Math.min(min[j],v[j]); max[j]=Math.max(max[j],v[j]);
  }
  const center=times(add(min,max),0.5);
  return {min,max,center,radius:Math.max(...vertices.map(v=>length(sub(v,center))),0.001)};
}
function gridStep(scale) {
  const units=49/scale, base=10**Math.floor(Math.log10(units));
  return base*([1,2,5,10].find(v=>v*base>=units));
}
function number(n) {
  if(Math.abs(n)>1e5 || (n!==0 && Math.abs(n)<0.001)) return n.toExponential(1);
  return Number(n.toPrecision(6)).toLocaleString('ru-RU');
}

export function drawOrtho(ctx,vertices,edges,box,i,j) {
  const {width:w,height:h}=ctx.canvas;
  if(w<2 || h<2) return;
  const span=sub(box.max,box.min);
  const s=Math.min((w-30)/Math.max(span[i],0.001),(h-30)/Math.max(span[j],0.001));
  if(s<=0) return;
  const hx=w/(2*s), hy=h/(2*s), x0=box.center[i]-hx, x1=box.center[i]+hx;
  const y0=box.center[j]-hy, y1=box.center[j]+hy, projection=orthographic(i,j,box.center,hx,hy);
  const map=v=>pixel(apply(projection,v),w,h);
  const step=gridStep(s), x=t=>(t-x0)*s, y=t=>(y1-t)*s;
  ctx.clearRect(0,0,w,h);
  ctx.font='10px ui-monospace, monospace'; ctx.textBaseline='top';
  for(let n=Math.ceil(x0/step);n<=Math.floor(x1/step);n++) {
    const pos=x(n*step);
    stroke(ctx,[pos,0],[pos,h],n===0?colors[j]:'#264454',n===0?1.2:1);
    if(pos>21 && pos<w-24) {
      ctx.fillStyle='#92afb9'; ctx.textAlign='center'; ctx.fillText(number(n*step),pos,h-13);
    }
  }
  for(let n=Math.ceil(y0/step);n<=Math.floor(y1/step);n++) {
    const pos=y(n*step);
    stroke(ctx,[0,pos],[w,pos],n===0?colors[i]:'#264454',n===0?1.2:1);
    if(pos>8 && pos<h-26) {
      ctx.fillStyle='#92afb9'; ctx.textAlign='left'; ctx.fillText(number(n*step),4,pos+2);
    }
  }
  ctx.fillStyle='#b4cbd0'; ctx.textAlign='left';
  ctx.fillText(`шаг ${number(step)}`,4,4);
  ctx.fillStyle=colors[i]; ctx.textAlign='right';
  ctx.fillText(`${names[i]} →`,w-5,Math.max(3,Math.min(h-27,y(0)-13)));
  ctx.fillStyle=colors[j];
  ctx.fillText(`↑ ${names[j]}`,Math.max(26,Math.min(w-6,x(0)+26)),4);
  wire(ctx,edges,vertices.map(map),'#a0e9e1',1.25);
}

export class CameraView {
  constructor(canvas) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.reset();
  }
  reset() { this.azimuth=24; this.elevation=52; this.zoom=1; }
  orbit(dx,dy) {
    this.azimuth=(this.azimuth+dx)%360;
    this.elevation=Math.max(-85,Math.min(85,this.elevation+dy));
  }
  dolly(f) { this.zoom=Math.max(0.65,Math.min(3.2,this.zoom*f)); }
  draw(vertices,mesh,faces,box,{showWire,cull,axis}) {
    const {ctx}=this, {width:w,height:h}=this.canvas;
    if(w<2 || h<2) return null;
    const a=radians(this.azimuth), e=radians(this.elevation), fov=46, aspect=w/h;
    const r=box.radius, direction=[Math.cos(e)*Math.sin(a),-Math.cos(e)*Math.cos(a),Math.sin(e)];
    const half=Math.atan(Math.tan(radians(fov/2))*Math.min(1,aspect));
    const distance=Math.max(1.13*r,1.08*r*this.zoom/Math.sin(half));
    const eye=add(box.center,times(direction,distance));
    const pv=mul(perspective(fov,aspect,Math.max(0.001,r*0.025),distance+8*r),lookAt(eye,box.center,[0,0,1]));
    const clip=p=>apply(pv,p), toPixel=p=>pixel(p,w,h);
    const segment=(a,b)=>clipSegment(clip(hom(a)),clip(hom(b)))?.map(toPixel);
    let stats=null;
    if(showWire) {
      ctx.clearRect(0,0,w,h);
      const p=vertices.map(clip);
      ctx.beginPath(); ctx.lineWidth=1.1; ctx.strokeStyle='#a0e9e1';
      for(const [i,j] of mesh.wire) {
        const line=clipSegment(p[i],p[j]);
        if(!line) continue;
        ctx.moveTo(...toPixel(line[0]).slice(0,2)); ctx.lineTo(...toPixel(line[1]).slice(0,2));
      }
      ctx.stroke();
    } else {
      if(!this.buffer || this.buffer.width!==w || this.buffer.height!==h) {
        this.image=ctx.createImageData(w,h);
        this.buffer=target(w,h,this.image.data);
      }
      stats=drawFaces(this.buffer,vertices,faces,pv,eye,cull);
      ctx.putImageData(this.image,0,0);
    }
    ctx.font='11px ui-monospace, monospace'; ctx.textAlign='left'; ctx.textBaseline='bottom';
    const origin=[0,0,0];
    for(let i=0;i<3;i++) {
      const q=[0,0,0]; q[i]=r*1.17;
      const line=segment(origin,q);
      if(!line) continue;
      stroke(ctx,...line,colors[i],1.2);
      ctx.fillStyle=colors[i];
      ctx.fillText(names[i],Math.max(2,Math.min(w-10,line[1][0]+3)),Math.max(14,Math.min(h-3,line[1][1]-3)));
    }
    if(axis) {
      const [a,b]=axis, d=unit(sub(b,a)), t=dot(sub(box.center,a),d);
      const p=add(a,times(d,Math.min(0,t-3*r)));
      const q=add(a,times(d,Math.max(length(sub(b,a)),t+3*r)));
      const line=segment(p,q);
      if(line) {
        ctx.setLineDash([6,5]); stroke(ctx,...line,'#ffca73',1.5); ctx.setLineDash([]);
      }
      for(const [i,point] of axis.entries()) {
        const v=clip(hom(point));
        if(v[3]<=0 || Math.abs(v[2])>v[3]) continue;
        const [x,y]=toPixel(v);
        ctx.fillStyle='#ffca73'; ctx.beginPath(); ctx.arc(x,y,3.3,0,2*Math.PI); ctx.fill();
        ctx.fillText(i?'P₂':'P₁',x+6,y-4);
      }
    }
    return stats;
  }
}
