import test from 'node:test';
import assert from 'node:assert/strict';
import { letter, flange, measure } from '../js/mesh.mjs';
import { apply, scale } from '../js/math.mjs';

const xy = ([x,y])=>[x,y];
const minus = (a,b)=>a.map((v,i)=>v-b[i]);
const cross = (a,b)=>a[0]*b[1]-a[1]*b[0];
const area2 = p=>p.reduce((s,v,i)=>s+cross(v,p[(i+1)%p.length]),0);
const near = (a,b)=>assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),`${a} ≠ ${b}`);

function topology(mesh,chi) {
  const { vertices, triangles, edges } = mesh;
  assert.equal(new Set(vertices.map(v=>v.join(','))).size,vertices.length);
  assert.ok(vertices.every(v=>v[3]===1 && v.every(Number.isFinite)));
  assert.equal(vertices.length-edges.length+triangles.length,chi);
  const counts=new Map(), links=vertices.map(()=>new Map()), adj=vertices.map(()=>new Set());
  let volume=0, minArea=Infinity;
  for (const [a,b,c] of triangles) {
    const [p,q,r]=[a,b,c].map(i=>vertices[i]);
    const u=minus(q,p), v=minus(r,p);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],cross(u,v)];
    minArea=Math.min(minArea,Math.hypot(...n)/2);
    volume+=(p[0]*(q[1]*r[2]-q[2]*r[1])+p[1]*(q[2]*r[0]-q[0]*r[2])+p[2]*cross(q,r))/6;
    for (const [x,y,z] of [[a,b,c],[b,c,a],[c,a,b]]) {
      const key=x<y?`${x}:${y}`:`${y}:${x}`;
      const pair=counts.get(key)??[0,0];
      pair[x<y?0:1]++;
      counts.set(key,pair);
      assert.ok(!links[x].has(y));
      links[x].set(y,z);
      adj[x].add(y); adj[y].add(x);
    }
  }
  assert.ok(minArea>1e-9 && volume>0);
  assert.equal(counts.size,edges.length);
  for (const [a,b] of edges) assert.deepEqual(counts.get(`${a}:${b}`),[1,1]);
  const reached=new Set([0]);
  for (const i of reached) for (const j of adj[i]) reached.add(j);
  assert.equal(reached.size,vertices.length);
  for (const ring of links) {
    const first=ring.keys().next().value;
    let next=ring.get(first), n=1;
    while(next!==first && n<=ring.size) { next=ring.get(next); n++; }
    assert.equal(next,first);
    assert.equal(n,ring.size);
  }
  return minArea;
}

function certifySlabs({vertices,rings,sectorCount:k,centers,triangles}) {
  assert.equal(rings,centers.length);
  for (let l=0;l<rings-1;l++) {
    const lo=2*k*l, hi=lo+2*k;
    let maxInner=0, minOuter=Infinity;
    for (let j=0;j<2*k;j++) {
      const i=(j+1)%k+(j>=k?k:0);
      const [a,b,c,d]=[minus(xy(vertices[lo+j]),centers[l]),minus(xy(vertices[lo+i]),centers[l]),minus(xy(vertices[hi+j]),centers[l+1]),minus(xy(vertices[hi+i]),centers[l+1])];
      assert.ok(cross(a,minus(d,c))>0 && cross(c,minus(d,c))>0);
      assert.ok(cross(a,minus(b,a))>0 && cross(d,minus(b,a))>0);
      if(j>=k) maxInner=Math.max(maxInner,Math.hypot(...a),Math.hypot(...c));
      else {
        const e=minus(b,a), s=Math.hypot(...e), n=[e[1]/s,-e[0]/s];
        minOuter=Math.min(minOuter,...[a,b,c,d].map(u=>u[0]*n[0]+u[1]*n[1]));
      }
    }
    assert.ok(minOuter>maxInner,`${minOuter} ≤ ${maxInner}`);
  }
  for (const l of [0,rings-1]) {
    const s=l*2*k;
    const ring=vertices.slice(s,s+2*k);
    const expected=area2(ring.slice(0,k))-area2(ring.slice(k));
    let signed=0, num=0;
    for (const indices of triangles) if (indices.every(i=>i>=s && i<s+2*k)) {
      const [a,b,c]=indices.map(i=>vertices[i]);
      const z=cross(minus(b,a),minus(c,a));
      assert.ok(l===0?z<0:z>0);
      signed+=Math.abs(z);
      num++;
    }
    near(signed,expected);
    assert.equal(num,2*k);
  }
}

test('Т is a closed connected genus-0 prism with analytic surface area', () => {
  const m=letter();
  topology(m,2);
  assert.equal(m.wire.length,28);
  const s=measure(m,m.vertices);
  near(s.area,2*(180*40+52*128)+36*(2*180+2*168));
  const t=measure(m,m.vertices.map(v=>apply(scale([-1,1,1]),v)));
  near(s.area,t.area);
  near(s.center[0],-t.center[0]);
});

test('same signed Seed reproduces parameters, vertices and indexes', () => {
  assert.deepEqual(flange(-42,8),flange(-42,8));
  assert.notDeepEqual(flange(-42,8),flange(42,8));
  for(const seed of [0.5,-2147483649,2147483648,NaN]) assert.throws(()=>flange(seed,8));
});

test('flange topology, winding, cap area and continuous slab separation across 2052 seeds', t => {
  const seeds=[...Array.from({length:2048},(_,i)=>i-1024),-2147483648,2147483647,0x12345678,31415926];
  let min=Infinity;
  const combinations=new Set();
  for (const seed of seeds) {
    const m=flange(seed,8);
    min=Math.min(min,topology(m,0));
    certifySlabs(m);
    const p=m.params;
    assert.ok(p.n>=5 && p.n<=8 && p.m>=3 && p.m<=6);
    assert.ok(p.outer>p.inner && p.hole<0.6*p.inner && p.height>=40 && p.height<=80);
    assert.ok(p.twist>=15 && p.twist<=45 && p.taper>=0.75 && p.taper<=0.95);
    combinations.add(`${p.n}:${p.m}`);
  }
  assert.equal(combinations.size,16);
  t.diagnostic(`Минимальная площадь треугольника: ${min}; пары N/M: ${combinations.size}`);
});

test('detail refines walls without changing the contours or creating intersections', () => {
  for (const seed of [8,-42,0,81,31415926,-2147483648,2147483647]) {
    const low=flange(seed,8), high=flange(seed,64);
    topology(high,0);
    certifySlabs(high);
    assert.deepEqual(low.params,high.params);
    const slice=2*low.sectorCount;
    assert.deepEqual(low.vertices.slice(0,slice),high.vertices.slice(0,slice));
    assert.deepEqual(low.vertices.slice(-slice),high.vertices.slice(-slice));
    assert.ok(high.triangles.length>low.triangles.length);
  }
});
