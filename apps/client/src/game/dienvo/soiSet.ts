// Bộ cảnh của chế độ Soi (DV2-0c): sàn trung tính sáng có lưới đo (vạch 1 m, đậm mỗi 5 m, hai trục qua tâm), vòm nền sáng che level,
// bóng đổ thật của nắng (lớp hứng bóng), bệ phẳng dưới quái, bóng người trong suốt cao 1,75 m và thước đứng vạch 0,5 m.
// Chỉ phòng tập dev dùng; không đỏ/cam (đỏ chỉ dành cho vạch báo của địch). Shader TSL, không texture ngoài (nhãn thước vẽ canvas lúc chạy).
import * as THREE from 'three/webgpu';
import { abs, float, fract, fwidth, length, max, mix, positionLocal, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { markVfxMask } from '../../render/post';

/** Bán kính sàn lưới (m) và vòm nền (camera Soi luôn ở trong vòm). */
export const SOI_FLOOR_R = 34;
const DOME_R = 44;
/** Chiều cao bóng người tham chiếu (m). */
export const HUMAN_H = 1.75;

// màu tuyến tính: giấy ngà, mực nhạt, chân trời giấy hơi xám
const PAPER = new THREE.Color(0.80, 0.77, 0.69);
const HORIZON = new THREE.Color(0.86, 0.84, 0.79);
const SKY_TOP = new THREE.Color(0.93, 0.92, 0.89);
const INK = new THREE.Color(0.16, 0.15, 0.13);
const STONE = new THREE.Color(0.55, 0.53, 0.49);
/** Bóng người: lục mực đậm hơn bản DV2-4a (quá mờ trên sàn sáng), vẫn trong suốt (`GHOST_OPACITY`). */
const GHOST = new THREE.Color(0.22, 0.36, 0.33);
export const GHOST_OPACITY = 0.58;
/** Vạch đỉnh model (DV2-4a): kim tuyến (màu số đo/được chọn của kit), không đỏ. */
const GOLD = new THREE.Color(0.62, 0.45, 0.16);

/** Một vạch lưới: 1 ở sát đường kẻ (nửa bề dày `halfW` m), mờ khử răng cưa theo `fwidth`. */
function gridLine(p: ReturnType<typeof positionWorld.xz.sub>, step: number, halfW: number) {
  const d = abs(fract(p.div(step).sub(0.5)).sub(0.5)).mul(step);
  const fw = fwidth(p).mul(1.2);
  const lx = float(1).sub(smoothstep(float(halfW), fw.x.add(halfW), d.x));
  const ly = float(1).sub(smoothstep(float(halfW), fw.y.add(halfW), d.y));
  return max(lx, ly);
}

/** Bóng người đơn giản (chân, thân, tay, đầu) gộp một lưới, đỉnh đầu ở `HUMAN_H`. */
function figureGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number, rz = 0): void => {
    if (rz) g.rotateZ(rz);
    g.translate(x, y, 0);
    parts.push(g.toNonIndexed());
  };
  add(new THREE.CapsuleGeometry(0.075, 0.68, 4, 10), -0.1, 0.44);
  add(new THREE.CapsuleGeometry(0.075, 0.68, 4, 10), 0.1, 0.44);
  add(new THREE.CapsuleGeometry(0.17, 0.36, 4, 12), 0, 1.18);
  add(new THREE.CapsuleGeometry(0.055, 0.52, 4, 8), -0.29, 1.12, 0.12);
  add(new THREE.CapsuleGeometry(0.055, 0.52, 4, 8), 0.29, 1.12, -0.12);
  add(new THREE.SphereGeometry(0.11, 16, 12), 0, HUMAN_H - 0.11);
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** Ảnh thước đứng: thanh, vạch 0,5 m (dài ở mét chẵn) và nhãn mét. Trả ảnh + số điểm ảnh mỗi mét. */
function rulerCanvas(h: number, label: (m: number) => string, font: string): { c: HTMLCanvasElement; pxPerM: number } {
  const pxPerM = Math.min(160, Math.floor(2000 / Math.max(1, h)));
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = Math.ceil(h * pxPerM) + 24;
  const g = c.getContext('2d');
  if (!g) return { c, pxPerM };
  const y0 = c.height - 2;
  g.strokeStyle = '#2b2925';
  g.fillStyle = '#2b2925';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(8, y0);
  g.lineTo(8, y0 - h * pxPerM);
  g.stroke();
  g.font = `600 26px ${font}`;
  g.textBaseline = 'middle';
  for (let i = 0; i <= Math.round(h * 2); i++) {
    const m = i / 2;
    const y = y0 - m * pxPerM;
    const whole = i % 2 === 0;
    g.lineWidth = whole ? 4 : 2;
    g.beginPath();
    g.moveTo(8, y);
    g.lineTo(whole ? 40 : 26, y);
    g.stroke();
    if (whole) g.fillText(label(m), 48, Math.max(14, Math.min(c.height - 14, y)));
  }
  return { c, pxPerM };
}

export interface SoiFoe {
  x: number;
  y: number;
  z: number;
  /** Cao model (m). */
  height: number;
  /** Bán kính chân (m) cho bệ. */
  radius: number;
  /** Bên phải màn hình (vector đơn vị trên mặt sàn): bóng người và thước đứng ở phía này của quái. */
  right: { x: number; z: number };
  /** Đỉnh model đo từ hộp bao (m trên mặt đất; DV2-4a): vạch kim từ đỉnh quái sang thước. 0 = chưa đo (ẩn vạch). */
  top?: number;
}

export class SoiSet {
  readonly group = new THREE.Group();
  private readonly center = uniform(new THREE.Vector2());
  /** Lưới đo bật (1) / tắt (0): nút lưới ở góc ô sân (DV2-V). Tắt thì sàn giấy trơn, vẫn có hai trục qua tâm mờ. */
  private readonly gridK = uniform(1);
  private readonly floor: THREE.Mesh;
  private readonly catcher: THREE.Mesh;
  private readonly dome: THREE.Mesh;
  private readonly pedestal: THREE.Mesh;
  private readonly figure: THREE.Mesh;
  private ruler: THREE.Sprite | null = null;
  private rulerH = 0;
  /** Vạch đỉnh model: từ đỉnh quái ngang sang thước (2 đỉnh, cập nhật khi đổi). */
  private readonly topLine: THREE.Line;
  private readonly topAt = new THREE.Vector3();
  private topOn = false;
  private readonly owned: { dispose(): void }[] = [];

  constructor(
    private readonly label: (m: number) => string,
    private readonly font = 'serif',
  ) {
    this.group.name = 'dv-soi';
    // sàn: lưới đo theo tọa độ thế giới (tâm = điểm soi làm tròn mét), mờ dần ra chân trời ở mép
    const p = positionWorld.xz.sub(this.center);
    const r = length(p);
    const g1 = gridLine(p, 1, 0.012);
    const g5 = gridLine(p, 5, 0.026);
    const ax = max(float(1).sub(smoothstep(float(0.03), float(0.07), abs(p.x))), float(1).sub(smoothstep(float(0.03), float(0.07), abs(p.y))));
    const ink = max(max(g1.mul(0.22), g5.mul(0.45)).mul(this.gridK), ax.mul(mix(float(0.25), float(0.6), this.gridK)));
    const near = mix(vec3(PAPER.r, PAPER.g, PAPER.b), vec3(INK.r, INK.g, INK.b), ink);
    const fm = new THREE.MeshBasicNodeMaterial({ fog: false });
    fm.colorNode = mix(near, vec3(HORIZON.r, HORIZON.g, HORIZON.b), smoothstep(float(SOI_FLOOR_R * 0.45), float(SOI_FLOOR_R * 0.95), r));
    markVfxMask(fm); // Họa Cảnh: Kuwahara không nhòe vạch đo
    const fg = new THREE.CircleGeometry(SOI_FLOOR_R, 96).rotateX(-Math.PI / 2);
    this.floor = new THREE.Mesh(fg, fm);
    this.floor.renderOrder = -2;
    // bóng đổ của nắng: sàn vẽ không chiếu sáng (màu đo đúng), lớp hứng bóng phủ lên ngay trên
    const sm = new THREE.ShadowNodeMaterial({ opacity: 0.32, depthWrite: false });
    this.catcher = new THREE.Mesh(new THREE.CircleGeometry(SOI_FLOOR_R * 0.6, 64).rotateX(-Math.PI / 2), sm);
    this.catcher.receiveShadow = true;
    this.catcher.position.y = 0.004;
    // vòm nền: chân trời trùng màu mép sàn, sáng dần lên đỉnh; che toàn bộ level phía xa
    const dm = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: true });
    dm.colorNode = mix(vec3(HORIZON.r, HORIZON.g, HORIZON.b), vec3(SKY_TOP.r, SKY_TOP.g, SKY_TOP.b), smoothstep(float(0), float(0.6), abs(positionLocal.y).div(DOME_R)));
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R, 32, 16), dm);
    this.dome.renderOrder = -3;
    // bệ phẳng dưới quái: đĩa đá nhạt + viền mực (không đỏ)
    const pm = new THREE.MeshBasicNodeMaterial({ fog: false });
    pm.color = STONE;
    this.pedestal = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), pm);
    this.pedestal.position.y = 0.006;
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicNodeMaterial({ color: INK, fog: false }));
    rim.position.y = 0.002;
    this.pedestal.add(rim);
    this.owned.push(rim.geometry, rim.material as THREE.Material);
    // bóng người trong suốt đúng tỉ lệ (DV2-4b: rõ hơn, vẫn thấy sàn/lưới qua)
    const gm = new THREE.MeshBasicNodeMaterial({ color: GHOST, transparent: true, opacity: GHOST_OPACITY, depthWrite: false, fog: false });
    this.figure = new THREE.Mesh(figureGeometry(), gm);
    this.figure.renderOrder = 3;
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.topLine = new THREE.Line(lg, new THREE.LineBasicNodeMaterial({ color: GOLD, transparent: true, opacity: 0.95, depthTest: false, fog: false }));
    this.topLine.renderOrder = 5;
    this.topLine.frustumCulled = false;
    this.group.add(this.dome, this.floor, this.catcher, this.pedestal, this.figure, this.topLine);
    this.pedestal.visible = false;
    this.figure.visible = false;
    this.topLine.visible = false;
    for (const m of [this.floor, this.catcher, this.dome, this.pedestal, this.figure]) this.owned.push(m.geometry, m.material as THREE.Material);
    this.owned.push(lg, this.topLine.material as THREE.Material);
  }

  /** Bật/tắt lưới đo trên sàn. */
  setGrid(on: boolean): void {
    this.gridK.value = on ? 1 : 0;
  }

  /** Đặt tâm bộ cảnh (sàn, vòm) ở điểm soi; lưới neo theo mét chẵn. */
  place(x: number, y: number, z: number): void {
    const cx = Math.round(x);
    const cz = Math.round(z);
    this.center.value.set(cx, cz);
    for (const m of [this.floor, this.catcher, this.dome]) m.position.set(cx, y + (m === this.catcher ? 0.004 : 0), cz);
  }

  /** Quái đang soi: bệ dưới chân, bóng người bên cạnh, thước đứng sau bóng người; null = ẩn cả ba. */
  setFoe(f: SoiFoe | null): void {
    this.pedestal.visible = this.figure.visible = !!f;
    if (this.ruler) this.ruler.visible = !!f;
    this.topOn = !!f && (f.top ?? 0) > 0;
    this.topLine.visible = this.topOn;
    if (!f) return;
    this.pedestal.position.set(f.x, f.y + 0.006, f.z);
    this.pedestal.scale.setScalar(f.radius);
    const d = f.radius + 0.9;
    this.figure.position.set(f.x + f.right.x * d, f.y, f.z + f.right.z * d);
    this.figure.rotation.y = Math.atan2(f.right.x, f.right.z) + Math.PI / 2;
    const h = Math.ceil(Math.max(f.height, HUMAN_H) * 2) / 2 + 0.5;
    if (h !== this.rulerH) this.buildRuler(h);
    this.ruler!.position.set(f.x + f.right.x * (d + 0.55), f.y, f.z + f.right.z * (d + 0.55));
    this.ruler!.visible = true;
    if (this.topOn) {
      const y = f.y + f.top!;
      const a = this.topLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const ex = f.x + f.right.x * (d + 0.55);
      const ez = f.z + f.right.z * (d + 0.55);
      if (a.getX(1) !== ex || a.getY(1) !== y || a.getZ(1) !== ez || a.getX(0) !== f.x || a.getZ(0) !== f.z) {
        a.setXYZ(0, f.x, y, f.z);
        a.setXYZ(1, ex, y, ez);
        a.needsUpdate = true;
      }
      this.topAt.set(ex, y, ez);
    }
  }

  /** Điểm cuối vạch đỉnh (ở thước, thế giới) để đặt nhãn DOM "x,xx m"; null khi chưa đo/ẩn. */
  topAnchor(): THREE.Vector3 | null {
    return this.topOn ? this.topAt.clone() : null;
  }

  private buildRuler(h: number): void {
    if (this.ruler) {
      this.group.remove(this.ruler);
      const m = this.ruler.material as THREE.SpriteNodeMaterial;
      m.map?.dispose();
      m.dispose();
    }
    const { c: cv, pxPerM } = rulerCanvas(h, this.label, this.font);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteNodeMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
    const s = new THREE.Sprite(mat);
    // gốc ở chân thước (cạnh trái, đáy ảnh): kích thước thế giới = điểm ảnh / (điểm ảnh mỗi mét)
    s.center.set(8 / cv.width, 2 / cv.height);
    s.scale.set(cv.width / pxPerM, cv.height / pxPerM, 1);
    s.renderOrder = 4;
    this.ruler = s;
    this.rulerH = h;
    this.group.add(s);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.owned) o.dispose();
    if (this.ruler) {
      const m = this.ruler.material as THREE.SpriteNodeMaterial;
      m.map?.dispose();
      m.dispose();
    }
  }
}
