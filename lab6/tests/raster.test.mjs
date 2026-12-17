import test from 'node:test';
import assert from 'node:assert/strict';
import { target, clear, triangle, clipPolygon, prepareFaces, drawFaces } from '../js/raster.mjs';
import { identity, scale, apply, det3, perspective } from '../js/math.mjs';

const colorAt=(buf,x,y)=>Array.from(buf.rgba.slice(4*(y*buf.width+x),4*(y*buf.width+x)+4));
const red=[255,0,0], blue=[0,0,255];

test('near triangle wins regardless of draw order across an overlap', ()=>{
  const b=target(40,40);
  const far=[[2,2,0.6],[37,2,0.6],[2,37,0.6]], near=[[2,2,-0.5],[37,2,-0.5],[2,37,-0.5]];
  triangle(b,...near,red); triangle(b,...far,blue);
  assert.deepEqual(colorAt(b,10,10),[...red,255]);
  clear(b); triangle(b,...far,blue); triangle(b,...near,red);
  assert.deepEqual(colorAt(b,10,10),[...red,255]);
  assert.deepEqual(colorAt(b,37,37),[0,0,0,0]);
});
test('interpolated NDC depth switches the winner inside overlapping surfaces', ()=>{
  const b=target(40,40);
  triangle(b,[2,2,0],[37,2,0],[2,37,0],blue);
  triangle(b,[2,2,-0.8],[37,2,0.8],[2,37,-0.8],red);
  assert.deepEqual(colorAt(b,6,6),[...red,255]);
  assert.deepEqual(colorAt(b,28,4),[...blue,255]);
});
test('shared edge has neither cracks nor double coverage', ()=>{
  const b=target(12,12);
  let count=0;
  for(const order of [0,1]){
    clear(b);
    const run=[()=>triangle(b,[1,1,0],[9,1,0],[9,9,0],red),()=>triangle(b,[1,1,0],[9,9,0],[1,9,0],blue)];
    const first=run[order](), second=run[1-order]();
    assert.equal(first+second,64);
    const n=b.rgba.filter((a,i)=>i%4===3 && a===255).length;
    assert.equal(n,64);
    if (!order) count=first;
    else assert.equal(second,count);
  }
});
test('clips a triangle crossing the near plane and drops triangles behind the eye', ()=>{
  const p=perspective(90,1,1,30);
  const input=[[-.2,0,-0.5,1],[1,-1,-3,1],[1,1,-3,1]].map(v=>apply(p,v));
  const out=clipPolygon(input);
  assert.equal(out.length,4);
  assert.equal(out.filter(v=>Math.abs(v[2]+v[3])<1e-8).length,2);
  assert.ok(out.every(v=>v[3]>=1-1e-9));
  assert.deepEqual(clipPolygon(input.map(v=>[v[0],v[1],v[2],-5])),[]);
});
test('mirroring preserves exterior orientation and Lambert response to the light', ()=>{
  const points=[[-0.8,-0.8,0,1],[0.8,-0.8,0,1],[0,0.8,0,1]], ts=[[0,1,2],[0,2,1]];
  const m=scale([-1,1,1]), mirror=points.map(v=>apply(m,v));
  const b=target(32,32);
  const light=prepareFaces(mirror,ts,det3(m),[0,0,1],[200,100,50]);
  assert.ok(light[0].normal[2]>0 && light[1].normal[2]<0);
  assert.equal(drawFaces(b,mirror,light,identity(),[0,0,4],true).culled,1);
  assert.deepEqual(colorAt(b,16,16),[200,100,50,255]);
  const dark=prepareFaces(points,ts,1,[0,0,-1],[200,100,50]);
  assert.ok(dark[0].color[0]<light[0].color[0]);
  assert.equal(dark[1].color[0],200);
});
