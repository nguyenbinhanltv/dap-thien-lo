// Phòng thử shader-first (`/fxsh-lab.html?bg=paper|night&gl=1`): lưới 3 chiêu × 6 mốc tiến độ k trên nền phẳng, để chỉnh hình mà không cần cả phòng Diễn Võ.
// Chỉ dùng khi phát triển (không có trong bản build chính: html không nằm trong lối vào của `vite build`).
import * as THREE from 'three/webgpu';
import { FxMesh, fxMaterial, type FxKind } from '../materials/vfx';
import { brushGeometry } from './brush';

const q = new URLSearchParams(location.search);
const KS = [0.08, 0.2, 0.35, 0.5, 0.7, 0.9];
const ROWS: { kind: FxKind; body: number; rim: number; seed: number; geo: THREE.BufferGeometry; rag: number; sc?: number }[] = [
  { kind: 'shArc', body: 0x316a87, rim: 0x1b3b4c, seed: 3.37, geo: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), rag: 0.55 },
  { kind: 'shRing', body: 0x786a49, rim: 0x3c3524, seed: 5.37, geo: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), rag: 0.55 },
  { kind: 'shBolt', body: 0x6b5391, rim: 0x372b4a, seed: 7.37, geo: new THREE.PlaneGeometry(2, 2), rag: 0.55 },
  { kind: 'shArray', body: 0x527658, rim: 0x2a3b2c, seed: 9.37, geo: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), rag: 0.55 },
  { kind: 'shShield', body: 0x786a49, rim: 0x3c3524, seed: 11.37, geo: new THREE.PlaneGeometry(2, 2), rag: 0.55 },
  { kind: 'shStreak', body: 0x316a87, rim: 0x1b3b4c, seed: 13.37, geo: brushGeometry(0).translate(0, 0, -0.5), rag: 0.5, sc: 1.8 },
  { kind: 'shCore', body: 0xd9d2b8, rim: 0x2a3340, seed: 17.37, geo: new THREE.PlaneGeometry(2, 2), rag: 0.4, sc: 0.45 },
  { kind: 'shBlade', body: 0x4a5a66, rim: 0x232d35, seed: 15.37, geo: new THREE.PlaneGeometry(2, 2), rag: 0.5 },
];
async function main(): Promise<void> {
  const W = 1800;
  const H = 2400;
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: q.get('gl') === '1' });
  renderer.setSize(W, H);
  renderer.setPixelRatio(1);
  document.body.appendChild(renderer.domElement);
  await renderer.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(q.get('bg') === 'night' ? 0x1b2536 : 0xdcd5c2);
  const cam = new THREE.OrthographicCamera(0, 6, 0, -8, -10, 10);
  cam.position.z = 5;
  ROWS.forEach((r, ri) =>
    KS.forEach((k, ci) => {
      const m = new FxMesh(r.geo, fxMaterial(r.kind));
      m.fxKind = r.kind;
      m.fxColor.setHex(r.body);
      m.fxOpacity = 0.95;
      m.fxK = k;
      const ph = Math.min(1.1, Math.max(0, (k - 0.55) / 0.45) * 1.1);
      m.fxA.set(k, ph, r.seed, 0);
      const c = new THREE.Color(r.rim);
      m.fxB.set(c.r, c.g, c.b, r.rag);
      m.position.set(ci + 0.5, -ri - 0.5, 0);
      m.scale.setScalar(r.sc ?? 0.5);
      m.rotation.x = r.kind === 'shBolt' ? 0 : 0;
      scene.add(m);
    }),
  );
  // tấm XZ nằm ngang: nhìn từ trên xuống (camera ortho nhìn -Z) thì phải dựng lại thành mặt XY → xoay trục X +90° cho hai hàng đầu.
  scene.traverse((o) => {
    if (o instanceof FxMesh && o.fxKind !== 'shBolt' && o.fxKind !== 'shShield' && o.fxKind !== 'shBlade' && o.fxKind !== 'shCore') o.rotation.x = Math.PI / 2;
  });
  renderer.render(scene, cam);
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  renderer.render(scene, cam);
  (window as unknown as { __done: boolean }).__done = true;
}
void main();
