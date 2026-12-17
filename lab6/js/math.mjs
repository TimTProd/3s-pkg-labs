export const radians = degrees => degrees * Math.PI / 180;
export const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
export const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
export const times = (a,s) => [a[0]*s, a[1]*s, a[2]*s];
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const length = a => Math.hypot(a[0],a[1],a[2]);
export function unit(a) {
  const n = length(a);
  if (!(n > 1e-10)) throw new RangeError('Направление должно быть ненулевым.');
  return times(a,1/n);
}

export const identity = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
export const translation = ([x,y,z]) => [1,0,0,x, 0,1,0,y, 0,0,1,z, 0,0,0,1];
export const scale = ([x,y,z]) => [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
export function apply(m,v) {
  return [
    m[0]*v[0]+m[1]*v[1]+m[2]*v[2]+m[3]*v[3],
    m[4]*v[0]+m[5]*v[1]+m[6]*v[2]+m[7]*v[3],
    m[8]*v[0]+m[9]*v[1]+m[10]*v[2]+m[11]*v[3],
    m[12]*v[0]+m[13]*v[1]+m[14]*v[2]+m[15]*v[3]
  ];
}
export function mul(a,b) {
  const out = Array(16).fill(0);
  for (let i=0;i<4;i++) for (let j=0;j<4;j++) {
    for (let k=0;k<4;k++) out[4*i+j] += a[4*i+k]*b[4*k+j];
  }
  return out;
}
export const det3 = m => dot([m[0],m[1],m[2]],cross([m[4],m[5],m[6]],[m[8],m[9],m[10]]));
export function rotation(axis,degrees) {
  const [x,y,z] = unit(axis), a = radians(degrees), c = Math.cos(a), s = Math.sin(a), t = 1-c;
  return [
    c+x*x*t, x*y*t-z*s, x*z*t+y*s, 0,
    y*x*t+z*s, c+y*y*t, y*z*t-x*s, 0,
    z*x*t-y*s, z*y*t+x*s, c+z*z*t, 0,
    0,0,0,1
  ];
}
export const around = (p1,p2,angle) => mul(translation(p1),mul(rotation(sub(p2,p1),angle),translation(times(p1,-1))));

export function lookAt(eye,target,up) {
  const back = unit(sub(eye,target)), right = unit(cross(up,back)), top = cross(back,right);
  return [...right,-dot(right,eye), ...top,-dot(top,eye), ...back,-dot(back,eye), 0,0,0,1];
}
export function perspective(fov,aspect,near,far) {
  const f = 1/Math.tan(radians(fov)/2), d = near-far;
  return [f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)/d,2*far*near/d, 0,0,-1,0];
}
export function orthographic(i,j,center,halfX,halfY) {
  const m = Array(16).fill(0);
  m[i] = 1/halfX;
  m[4+j] = 1/halfY;
  m[3] = -center[i]/halfX;
  m[7] = -center[j]/halfY;
  m[15] = 1;
  return m;
}
export const ndc = ([x,y,z,w]) => [x/w,y/w,z/w];
export function screen(v,width,height) {
  const [x,y,z] = ndc(v);
  return [(x+1)*width/2,(1-y)*height/2,z];
}

export const planes = [v=>v[3]+v[0], v=>v[3]-v[0], v=>v[3]+v[1], v=>v[3]-v[1], v=>v[3]+v[2], v=>v[3]-v[2]];
export const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
export function clipSegment(a,b) {
  for (const plane of planes) {
    const x = plane(a), y = plane(b);
    if (x<0 && y<0) return null;
    if (x<0) a = mix(a,b,x/(x-y));
    else if (y<0) b = mix(a,b,x/(x-y));
  }
  return [a,b];
}
