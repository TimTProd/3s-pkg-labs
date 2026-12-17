import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, mul, identity, translation, scale, rotation, around, lookAt, perspective, orthographic, ndc, det3, clipSegment } from '../js/math.mjs';

const close = (a,b) => assert.ok(a.length === b.length && a.every((v,i) => Math.abs(v-b[i]) < 1e-9), `${a} ≠ ${b}`);

test('offset Rodrigues fixes its axis and rotates right-handed', () => {
  const r = around([5,2,0],[5,2,4],90);
  close(apply(r,[5,2,0,1]),[5,2,0,1]);
  close(apply(r,[5,2,4,1]),[5,2,4,1]);
  close(apply(r,[6,2,0,1]),[5,3,0,1]);
  assert.throws(() => around([1,2,3],[1,2,3],0));
});
test('world transforms compose in application order and do not commute', () => {
  const t = translation([3,0,0]), r = rotation([0,0,1],90), p = [1,0,0,1];
  close(apply(mul(r,t),p),[0,4,0,1]);
  close(apply(mul(t,r),p),[3,1,0,1]);
  close(mul(identity(),r),r);
  assert.equal(det3(mul(scale([-2,3,4]),r)), -24);
});
test('axis rotations preserve the intended handedness', () => {
  close(apply(rotation([1,0,0],90),[0,1,0,1]),[0,0,1,1]);
  close(apply(rotation([0,1,0],90),[0,0,1,1]),[1,0,0,1]);
});
test('three orthographic projections select and scale the intended axes', () => {
  close(apply(orthographic(0,1,[1,2,3],2,4),[3,6,9,1]),[1,1,0,1]);
  close(apply(orthographic(0,2,[1,2,3],2,6),[3,6,9,1]),[1,1,0,1]);
  close(apply(orthographic(1,2,[1,2,3],4,6),[3,6,9,1]),[1,1,0,1]);
});
test('LookAt and perspective produce correct homogeneous w, aspect and depth', () => {
  const view = lookAt([0,0,5],[0,0,0],[0,1,0]);
  close(apply(view,[0,0,5,1]),[0,0,0,1]);
  const pv = mul(perspective(90,2,1,9),view);
  close(apply(pv,[2,1,4,1]),[1,1,-1,1]);
  close(ndc(apply(pv,[2,1,3,1])),[0.5,0.5,0.125]);
  close(ndc(apply(pv,[0,0,-4,1])),[0,0,1]);
});
test('homogeneous line clipping keeps the visible part only', () => {
  const line = clipSegment([-3,0,0,1],[0,0,0,1]);
  close(line[0],[-1,0,0,1]);
  close(line[1],[0,0,0,1]);
  assert.equal(clipSegment([0,0,-3,1],[0,0,-2,1]),null);
});
