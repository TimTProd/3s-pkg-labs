import { cross, length, radians, sub, dot } from './math.mjs';

const tau = 2*Math.PI;
const cycle = a => (a+tau)%tau;
const cross2 = (a,b) => a[0]*b[1]-a[1]*b[0];
const polar = (r,a,x=0,y=0) => [x+r*Math.cos(a),y+r*Math.sin(a)];
const normal = (vertices,[a,b,c]) => cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[a]));
function quad(triangles,a,b,c,d,reverse=false) {
  if (reverse) triangles.push([a,c,b],[a,d,c]);
  else triangles.push([a,b,c],[a,c,d]);
}
function indexMesh(vertices,triangles,genus,wire) {
  const map=new Map();
  for (const [i,t] of triangles.entries()) for (let j=0;j<3;j++) {
    const a=t[j], b=t[(j+1)%3], k=a<b?`${a}:${b}`:`${b}:${a}`;
    if (!map.has(k)) map.set(k,{edge:a<b?[a,b]:[b,a],faces:[],balance:0});
    const e=map.get(k);
    e.faces.push(i);
    e.balance+=a<b?1:-1;
  }
  const links=[...map.values()], edges=links.map(e=>e.edge);
  return {vertices,triangles,edges,wire:wire??edges,genus,oriented:links.every(e=>e.faces.length===2 && e.balance===0)};
}

export function letter() {
  const xs=[-90,-26,26,90], ys=[-84,44,84];
  const cells=[[0,1],[1,1],[2,1],[1,0]], filled=new Set(cells.map(p=>p.join(':')));
  const vertices=[], triangles=[], ids=new Map();
  function id(i,j,k) {
    const key=`${i}:${j}:${k}`;
    if (!ids.has(key)) {
      ids.set(key,vertices.length);
      vertices.push([xs[i],ys[j],k?18:-18,1]);
    }
    return ids.get(key);
  }
  for (const [i,j] of cells) {
    const corners=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];
    const low=corners.map(([x,y])=>id(x,y,0)), high=corners.map(([x,y])=>id(x,y,1));
    quad(triangles,...low,true);
    quad(triangles,...high);
    const neighbors=[[i,j-1],[i+1,j],[i,j+1],[i-1,j]];
    for (let k=0;k<4;k++) if (!filled.has(neighbors[k].join(':'))) {
      const l=(k+1)%4;
      quad(triangles,low[k],low[l],high[l],high[k]);
    }
  }
  const m=indexMesh(vertices,triangles,0), normals=triangles.map(t=>normal(vertices,t));
  const incidence=new Map();
  for (const [i,t] of triangles.entries()) for (let j=0;j<3;j++) {
    const a=t[j],b=t[(j+1)%3], key=a<b?`${a}:${b}`:`${b}:${a}`;
    if (!incidence.has(key)) incidence.set(key,[]);
    incidence.get(key).push(normals[i]);
  }
  m.wire=m.edges.filter(e=>{
    const [a,b]=incidence.get(e.join(':'));
    return dot(a,b)===0;
  });
  return m;
}

function random(seed) {
  let state=seed>>>0;
  return () => {
    state=(state+0x6d2b79f5)>>>0;
    let t=Math.imul(state^(state>>>15),state|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
function rayPoint(polygon,center,angle) {
  const ray=polar(1,angle);
  for(let i=0;i<polygon.length;i++) {
    const a=sub(polygon[i],center), b=sub(polygon[(i+1)%polygon.length],center), e=sub(b,a);
    const den=cross2(ray,e);
    if (Math.abs(den)<1e-12) continue;
    const u=cross2(a,ray)/den, t=cross2(a,e)/den;
    if(u>=-1e-10 && u<=1+1e-10 && t>0) return polar(t,angle,...center);
  }
  throw new Error('Луч не пересёк контур.');
}
export function flange(seed,layers=8) {
  if (!Number.isInteger(seed) || seed< -2147483648 || seed>2147483647) throw new RangeError('Seed: целое от −2147483648 до 2147483647.');
  if (!Number.isInteger(layers) || layers<8 || layers>64) throw new RangeError('Число слоёв: от 8 до 64.');
  const next=random(seed), take=(a,b)=>a+(b-a)*next();
  const n=Math.floor(take(5,9)), m=Math.floor(take(3,7));
  const outer=take(96,110), inner=take(64,74), hole=take(19,24);
  const center=polar(take(7,9),take(0,tau)), phase=take(0,tau);
  const height=take(40,80), twist=take(15,45), taper=take(0.75,0.95);
  const params={n,m,outer,inner,hole,center,height,twist,taper};
  const a=Array.from({length:2*n},(_,i)=>polar(i%2?inner:outer,i*tau/(2*n)));
  const b=Array.from({length:m},(_,i)=>polar(hole,phase+i*tau/m,...center));
  const rays=[...a,...b].map((p,i)=>({angle:cycle(Math.atan2(p[1]-center[1],p[0]-center[0])),outer:i<a.length?p:null,inner:i>=a.length?p:null}));
  rays.sort((x,y)=>x.angle-y.angle);
  const sectors=[];
  for(const ray of rays) {
    const last=sectors.at(-1);
    if (last && ray.angle-last.angle<1e-11) {
      last.outer??=ray.outer;
      last.inner??=ray.inner;
    } else sectors.push(ray);
  }
  const k=sectors.length;
  const front=[...sectors.map(v=>v.outer??rayPoint(a,center,v.angle)),...sectors.map(v=>v.inner??rayPoint(b,center,v.angle))];
  const vertices=[], triangles=[], wire=[], centers=[];
  for (let l=0;l<=layers;l++) {
    const t=l/layers, angle=radians(t*twist), f=1+t*(taper-1), c=f*Math.cos(angle), s=f*Math.sin(angle);
    const turn=([x,y])=>[c*x-s*y,s*x+c*y];
    centers.push(turn(center));
    vertices.push(...front.map(p=>[...turn(p),height*t,1]));
    const start=2*k*l;
    for (let i=0;i<k;i++) {
      const j=(i+1)%k;
      if (l===0 || l===layers) {
        quad(triangles,start+i,start+j,start+k+j,start+k+i,l===0);
        wire.push([start+i,start+j],[start+k+i,start+k+j]);
      }
      if (l===layers) continue;
      quad(triangles,start+i,start+j,start+2*k+j,start+2*k+i);
      quad(triangles,start+k+i,start+k+j,start+3*k+j,start+3*k+i,true);
      if (sectors[i].outer) wire.push([start+i,start+2*k+i]);
      if (sectors[i].inner) wire.push([start+k+i,start+3*k+i]);
    }
  }
  return {...indexMesh(vertices,triangles,1,wire),params,rings:layers+1,sectorCount:k,centers};
}

export function measure(mesh,vertices) {
  const center=[0,0,0];
  for (const p of vertices) for (let k=0;k<3;k++) center[k]+=p[k];
  for (let k=0;k<3;k++) center[k]/=vertices.length;
  let area=0;
  for (const t of mesh.triangles) area+=length(normal(vertices,t))/2;
  const v=vertices.length,e=mesh.edges.length,f=mesh.triangles.length,chi=v-e+f;
  return {v,e,f,chi,center,area,valid:chi===2-2*mesh.genus && mesh.oriented};
}
