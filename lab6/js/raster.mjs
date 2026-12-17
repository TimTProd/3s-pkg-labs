import { apply, cross, dot, length, mix, planes, screen, sub, times } from './math.mjs';

export function target(width,height,rgba=new Uint8ClampedArray(width*height*4)) {
  const b={width,height,rgba,depth:new Float64Array(width*height)};
  clear(b);
  return b;
}
export function clear(b) {
  b.rgba.fill(0);
  b.depth.fill(Infinity);
}
export function clipPolygon(vertices) {
  for (const plane of planes) {
    if (!vertices.length) break;
    if (vertices.every(v=>plane(v)>=0)) continue;
    const result=[];
    let a=vertices.at(-1), da=plane(a);
    for (const b of vertices) {
      const db=plane(b);
      if ((da<0)!==(db<0)) result.push(mix(a,b,da/(da-db)));
      if (db>=0) result.push(b);
      a=b;
      da=db;
    }
    vertices=result;
  }
  return vertices;
}
const edge=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
const topLeft=(a,b)=>a[1]>b[1] || (a[1]===b[1] && a[0]<b[0]);
export function triangle(buf,a,b,c,color) {
  let area=edge(a,b,c[0],c[1]);
  if (Math.abs(area)<1e-10) return 0;
  if (area<0) { [b,c]=[c,b]; area=-area; }
  const {width,height,depth,rgba}=buf;
  const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-0.5));
  const x1=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0])-0.5));
  const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-0.5));
  const y1=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])-0.5));
  const dx0=b[1]-c[1], dx1=c[1]-a[1], dx2=a[1]-b[1];
  const t0=topLeft(b,c), t1=topLeft(c,a), t2=topLeft(a,b);
  const za=a[2]/area, zb=b[2]/area, zc=c[2]/area;
  let written=0;
  for(let y=y0;y<=y1;y++) {
    let u=edge(b,c,x0+0.5,y+0.5),v=edge(c,a,x0+0.5,y+0.5),w=edge(a,b,x0+0.5,y+0.5);
    for(let x=x0,i=y*width+x;x<=x1;x++,i++,u+=dx0,v+=dx1,w+=dx2) {
      if ((u<0 || (u===0 && !t0)) || (v<0 || (v===0 && !t1)) || (w<0 || (w===0 && !t2))) continue;
      const z=za*u+zb*v+zc*w;
      if (z>=depth[i]) continue;
      depth[i]=z;
      const k=4*i;
      rgba[k]=color[0]; rgba[k+1]=color[1]; rgba[k+2]=color[2]; rgba[k+3]=255;
      written++;
    }
  }
  return written;
}
export function prepareFaces(vertices,triangles,det,light,base) {
  const sign=Math.sign(det);
  return triangles.map((ids)=>{
    const [a,b,c]=ids.map(i=>vertices[i]);
    const raw=cross(sub(b,a),sub(c,a)), n=length(raw);
    const normal=times(raw,n?sign/n:0);
    const k=0.24+0.76*Math.max(0,dot(normal,light));
    return {ids,normal,color:base.map(v=>Math.round(v*k))};
  });
}
export function drawFaces(buf,vertices,faces,pv,eye,cull) {
  clear(buf);
  const clip=vertices.map(v=>apply(pv,v));
  let culled=0, drawn=0, fragments=0;
  for(const {ids,normal,color} of faces) {
    if (cull && dot(normal,sub(eye,vertices[ids[0]]))<=0) { culled++; continue; }
    const polygon=clipPolygon(ids.map(i=>clip[i]));
    if (polygon.length<3) continue;
    const p=polygon.map(v=>screen(v,buf.width,buf.height));
    for(let j=1;j+1<p.length;j++) fragments+=triangle(buf,p[0],p[j],p[j+1],color);
    drawn++;
  }
  return {culled,drawn,fragments};
}
