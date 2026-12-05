// Khung nhỏ nhìn bên hông của phòng di chuyển (DV2-2c): camera phụ trực giao đặt vuông góc với hướng nhân vật, vẽ RIÊNG nhân vật + thước sàn
// (lớp `SIDE_LAYER`, hai đèn riêng không đổ bóng) vào một RenderTarget nhỏ, rồi một quad đưa ảnh đó lên góc trên phải ô sân (viewport + scissor của
// canvas, không xóa phần còn lại). Chỉ chạy khi bật, ngay SAU khi cảnh chính vẽ xong và số đo đã chốt (`Game.devPostRender`): draw call của khung nhỏ
// không lẫn vào số đo game; chi phí riêng ở `stats()`. Tờ ảnh bên hông (`sheet`): chép vùng khung nhỏ của canvas mỗi n khung vào lưới ô, xuất PNG
// (data URL) cho agent/Playwright lưu ra ngoài repo (thay `sheet.py` của harness polish). Không đỏ/cam.
import * as THREE from 'three/webgpu';
import { acesFilmicToneMapping, float, mrt, output, sRGBTransferOETF, texture, uv, vec4 } from 'three/tsl';
import { FLAGS } from '../../base/flags';
import type { Game } from '../engine';
import type { CharacterView } from '../character/view';

/** Lớp three.js chỉ camera phụ thấy (nhân vật được bật thêm lớp này khi khung nhỏ bật; camera game chỉ thấy lớp 0). */
export const SIDE_LAYER = 5;
/** Kích thước khung nhỏ (px CSS) và lề trong ô sân. */
export const SIDE_W = 300;
export const SIDE_H = 200;
const MARGIN = 12;
/** Nửa chiều cao khung nhìn trực giao (m): người 1,8 m + chừa đầu/chân. */
const HALF_H = 1.25;
/** Khoảng cách camera phụ (m) và độ mượt quay theo hướng nhân vật (1/s). */
const DIST = 7;
const YAW_RATE = 6;
/** Bước vạch thước sàn (m), số vạch mỗi bên. */
const TICK = 0.5;
const TICKS = 8;
/**
 * Thủy Mặc (`FLAGS.painted`): vật liệu nhân vật mang `mrtNode` ghi mặt nạ vào đích phụ `aux`; vẽ vào đích MỘT màu không có MRT thì shader mất đầu ra
 * (WGSL "structures must have at least one member", như `charPreview.ts`). Nên khung nhỏ vẽ vào đích hai màu cùng bố cục MRT của pass cảnh.
 */
const SIDE_MRT = FLAGS.painted ? mrt({ output, aux: vec4(0, 0, 0, 0) }) : null;
/** Giấy ngà của khung nhỏ (tuyến tính) và mực của thước. */
const PAPER = new THREE.Color(0xe9dfc8);
const INK: readonly [number, number, number] = [0.12, 0.11, 0.1];

export interface SideStats {
  on: boolean;
  /** Draw call / tam giác của khung nhỏ ở khung gần nhất (RenderTarget + quad). */
  draws: number;
  tris: number;
  /** ms CPU của lượt vẽ khung nhỏ (khung gần nhất). */
  ms: number;
}

/** Ô khung nhỏ trên màn (px CSS, gốc trên trái). */
export interface SideRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Ô mặc định: góc trên phải ô sân (dưới hàng chế độ sân); không có ô sân thì góc trên phải cửa sổ. */
export function sideRect(cell: DOMRect | null, vw: number, top = 56): SideRect {
  const right = cell ? cell.right : vw;
  const y = cell ? cell.top + top : MARGIN;
  return { x: Math.max(0, right - SIDE_W - MARGIN), y, w: SIDE_W, h: SIDE_H };
}

/** Tờ ảnh: lưới ô chép từ khung nhỏ. */
interface Sheet {
  cv: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  every: number;
  cols: number;
  max: number;
  n: number;
  k: number;
  label: (i: number) => string;
}

export class DvSideView {
  on = false;
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  private rt: THREE.RenderTarget | null = null;
  private quad: THREE.QuadMesh | null = null;
  private readonly ruler: THREE.LineSegments;
  private readonly rulerPos: Float32Array;
  private readonly lights: THREE.Light[];
  private tagged: THREE.Object3D | null = null;
  private yaw = NaN;
  private readonly last: SideStats = { on: false, draws: 0, tris: 0, ms: 0 };
  private sheet: Sheet | null = null;
  /** Cổng chép của tờ ảnh (phòng di chuyển: chỉ khung đang lái); null = mọi khung. */
  sheetGate: (() => boolean) | null = null;
  private readonly subs = new Set<() => void>();
  /** Màu xóa trước đó của renderer (Color4 của three: Color + a). */
  private readonly paperPrev = Object.assign(new THREE.Color(), { a: 1 });

  constructor(
    private readonly eng: Game,
    /** Nhân vật cần nhìn (người chơi của trận). */
    private readonly subject: () => CharacterView | null,
    /** Ô khung nhỏ trên màn (px CSS). */
    private readonly rect: () => SideRect,
  ) {
    this.cam.layers.set(SIDE_LAYER);
    // thước sàn: một đường dài + vạch mỗi 0,5 m cố định theo thế giới (trôi theo khi nhân vật chạy: thấy chân trượt so với sàn)
    this.rulerPos = new Float32Array((1 + (TICKS * 2 + 1)) * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.rulerPos, 3));
    const mat = new THREE.LineBasicNodeMaterial({ color: new THREE.Color(...INK), toneMapped: false, fog: false });
    this.ruler = new THREE.LineSegments(g, mat);
    this.ruler.name = 'dv-side-ruler';
    this.ruler.frustumCulled = false;
    this.ruler.layers.set(SIDE_LAYER);
    this.ruler.visible = false;
    this.ruler.userData.dvDebug = true;
    eng.scene.add(this.ruler);
    // đèn riêng của khung nhỏ (chỉ lớp SIDE_LAYER: camera game không thấy, không đổ bóng → không vẽ lại bản đồ bóng)
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2, 4, 3);
    const sky = new THREE.HemisphereLight(0xfff4e0, 0x6b6255, 1.1);
    this.lights = [sun, sky];
    for (const l of this.lights) {
      l.layers.set(SIDE_LAYER);
      l.visible = false;
      l.userData.dvDebug = true;
      eng.scene.add(l);
    }
    eng.scene.add(sun.target);
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  set(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    this.ruler.visible = on;
    for (const l of this.lights) l.visible = on;
    if (!on) this.untag();
    this.yaw = NaN;
    this.last.on = on;
    if (!on) {
      this.last.draws = this.last.tris = this.last.ms = 0;
    }
    this.emit();
  }

  stats(): SideStats {
    return { ...this.last };
  }

  /** Ô khung nhỏ hiện tại (cho khung DOM viền + nhãn). */
  where(): SideRect {
    return this.rect();
  }

  /** Bật lớp SIDE_LAYER cho cây vật của nhân vật (một lần mỗi nhân vật); đổi nhân vật thì gỡ cái cũ. */
  private tag(root: THREE.Object3D): void {
    if (this.tagged === root) return;
    this.untag();
    root.traverse((o) => o.layers.enable(SIDE_LAYER));
    this.tagged = root;
  }
  private untag(): void {
    this.tagged?.traverse((o) => o.layers.disable(SIDE_LAYER));
    this.tagged = null;
  }

  private ensure(w: number, h: number, pr: number): { rt: THREE.RenderTarget; quad: THREE.QuadMesh } {
    const W = Math.max(1, Math.round(w * pr));
    const H = Math.max(1, Math.round(h * pr));
    if (!this.rt || this.rt.width !== W || this.rt.height !== H) {
      this.rt?.dispose();
      this.rt = new THREE.RenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: false, count: SIDE_MRT ? 2 : 1 });
      this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.LinearFilter;
      // đích MRT tìm đầu ra theo TÊN texture: thiếu tên thì shader không có đầu ra nào (như `charPreview.ts`); `aux` 8 bit như pass cảnh
      // (`render/post.ts`): pipeline đã dựng cho pass cảnh được dùng lại, khác định dạng đích là WebGPU báo "attachment state not compatible"
      if (SIDE_MRT) {
        this.rt.textures[0]!.name = 'output';
        this.rt.textures[1]!.name = 'aux';
        this.rt.textures[1]!.type = THREE.UnsignedByteType;
      }
      if (this.quad) (this.quad.material as THREE.MeshBasicNodeMaterial).dispose();
      this.quad = null;
    }
    if (!this.quad) {
      const m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fog: false });
      // ảnh tuyến tính của RenderTarget → ánh xạ tông ACES (như game) + mã sRGB, vì lượt quad vẽ thẳng lên canvas không qua đầu ra của renderer
      const c = texture(this.rt.texture, uv());
      m.colorNode = vec4(sRGBTransferOETF(acesFilmicToneMapping(c.rgb, float(1.05))), 1);
      this.quad = new THREE.QuadMesh(m);
    }
    return { rt: this.rt, quad: this.quad };
  }

  /** Đặt camera phụ vuông góc với hướng nhân vật (mượt theo yaw), nhìn ngang chậu; thước sàn dưới chân. */
  private place(v: CharacterView, aspect: number, dt: number): void {
    const p = v.root.position;
    const target = v.root.rotation.y;
    if (!Number.isFinite(this.yaw)) this.yaw = target;
    else {
      let d = target - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * YAW_RATE);
    }
    const y = this.yaw;
    // bên phải của hướng nhìn nhân vật (như harness SIDE=1: (cos y, −sin y))
    const sx = Math.cos(y);
    const sz = -Math.sin(y);
    const cy = p.y + 0.95;
    this.cam.position.set(p.x + sx * DIST, cy, p.z + sz * DIST);
    this.cam.lookAt(p.x, cy, p.z);
    this.cam.top = HALF_H;
    this.cam.bottom = -HALF_H;
    this.cam.left = -HALF_H * aspect;
    this.cam.right = HALF_H * aspect;
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    // thước: trục dọc theo hướng nhân vật (ngang màn của camera phụ), vạch cố định theo thế giới
    const fx = Math.sin(y);
    const fz = Math.cos(y);
    const s0 = p.x * fx + p.z * fz;
    const base = Math.floor(s0 / TICK) * TICK;
    const gy = p.y + 0.004;
    const a = this.rulerPos;
    const half = TICKS * TICK + TICK;
    // điểm trên trục: p + (s − s0)·f
    const pt = (s: number, i: number, yy: number): void => {
      a[i] = p.x + (s - s0) * fx;
      a[i + 1] = yy;
      a[i + 2] = p.z + (s - s0) * fz;
    };
    pt(s0 - half, 0, gy);
    pt(s0 + half, 3, gy);
    let k = 6;
    for (let j = -TICKS; j <= TICKS; j++) {
      const s = base + j * TICK;
      const big = Math.abs(Math.round(s / TICK)) % 2 === 0;
      pt(s, k, gy);
      pt(s, k + 3, gy + (big ? 0.09 : 0.045));
      k += 6;
    }
    const attr = this.ruler.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    const sun = this.lights[0] as THREE.DirectionalLight;
    sun.position.set(p.x + sx * 3 - fx * 2, p.y + 4, p.z + sz * 3 - fz * 2);
    sun.target.position.set(p.x, p.y + 1, p.z);
    sun.target.updateMatrixWorld();
  }

  /** Mỗi khung sau khi cảnh chính vẽ xong (`Game.devPostRender`). */
  render(dt: number): void {
    if (!this.on) return;
    const v = this.subject();
    if (!v || !v.root.visible) return;
    const t0 = performance.now();
    const r = this.eng.renderer;
    const box = this.rect();
    const pr = r.getPixelRatio();
    const { rt, quad } = this.ensure(box.w, box.h, pr);
    this.tag(v.root);
    this.place(v, box.w / box.h, dt);
    const info = r.info.render;
    const dc0 = info.drawCalls ?? info.calls;
    const tri0 = info.triangles;
    const scene = this.eng.scene;
    const bg = scene.background;
    const prevRT = r.getRenderTarget();
    const prevMrt = r.getMRT();
    const prevAlpha = r.getClearAlpha();
    r.getClearColor(this.paperPrev);
    const prevAuto = r.autoClear;
    const tm = r.toneMapping;
    const cs = r.outputColorSpace;
    const size = r.getSize(new THREE.Vector2());
    try {
      // 1) nhân vật + thước vào RenderTarget (nền giấy; nền trời của cảnh tạm tắt để không ép màu xóa)
      scene.background = null;
      r.setRenderTarget(rt);
      r.setMRT(SIDE_MRT);
      r.setClearColor(PAPER, 1);
      r.autoClear = true;
      r.render(scene, this.cam);
      scene.background = bg;
      // 2) quad lên canvas trong ô khung nhỏ (không xóa phần còn lại, không qua đầu ra tông/màu của renderer)
      r.setMRT(null);
      r.setRenderTarget(null);
      r.toneMapping = THREE.NoToneMapping;
      r.outputColorSpace = THREE.LinearSRGBColorSpace;
      r.autoClear = false;
      // viewport/scissor của Renderer (WebGPU và WebGL2) tính từ góc TRÊN trái, cùng hệ px CSS với ô DOM
      r.setViewport(box.x, box.y, box.w, box.h);
      r.setScissor(box.x, box.y, box.w, box.h);
      r.setScissorTest(true);
      quad.render(r);
      this.capture(box, pr);
    } finally {
      scene.background = bg;
      r.setScissorTest(false);
      r.setViewport(0, 0, size.x, size.y);
      r.setScissor(0, 0, size.x, size.y);
      r.autoClear = prevAuto;
      r.toneMapping = tm;
      r.outputColorSpace = cs;
      r.setClearColor(this.paperPrev, prevAlpha);
      r.setMRT(prevMrt);
      r.setRenderTarget(prevRT);
    }
    this.last.draws = (info.drawCalls ?? info.calls) - dc0;
    this.last.tris = info.triangles - tri0;
    this.last.ms = performance.now() - t0;
  }

  // ---- tờ ảnh bên hông ----

  /** Bắt đầu chép khung nhỏ mỗi `every` khung vào lưới `cols` cột, tối đa `max` ô (bật khung nhỏ nếu đang tắt). `label(i)` = chữ góc ô (số khung). */
  sheetStart(o: { every?: number; cols?: number; max?: number; label?: (i: number) => string } = {}): void {
    const cols = Math.max(1, o.cols ?? 6);
    const max = Math.max(1, o.max ?? 24);
    const rows = Math.ceil(max / cols);
    const cv = document.createElement('canvas');
    cv.width = cols * SIDE_W;
    cv.height = rows * SIDE_H;
    const g = cv.getContext('2d');
    if (!g) return;
    g.fillStyle = '#e9dfc8';
    g.fillRect(0, 0, cv.width, cv.height);
    this.sheet = { cv, g, every: Math.max(1, o.every ?? 4), cols, max, n: 0, k: 0, label: o.label ?? ((i) => `f${i}`) };
    this.set(true);
  }

  /** Số ô đã chép của tờ ảnh đang mở (−1 = không có). */
  get sheetCount(): number {
    return this.sheet ? this.sheet.n : -1;
  }

  /** Đóng tờ ảnh, trả PNG (data URL); null nếu chưa chép ô nào. */
  sheetEnd(): string | null {
    const s = this.sheet;
    this.sheet = null;
    if (!s || !s.n) return null;
    const rows = Math.ceil(s.n / s.cols);
    if (rows * SIDE_H === s.cv.height) return s.cv.toDataURL('image/png');
    const out = document.createElement('canvas');
    out.width = s.cv.width;
    out.height = rows * SIDE_H;
    out.getContext('2d')?.drawImage(s.cv, 0, 0);
    return out.toDataURL('image/png');
  }

  /** Chép vùng khung nhỏ của canvas ngay sau khi vẽ (cùng lượt task: canvas WebGPU/WebGL2 còn nội dung) vào ô kế của tờ ảnh. */
  private capture(box: SideRect, pr: number): void {
    const s = this.sheet;
    if (!s || s.n >= s.max || (this.sheetGate && !this.sheetGate())) return;
    const i = s.k++;
    if (i % s.every) return;
    const col = s.n % s.cols;
    const row = Math.floor(s.n / s.cols);
    const cv = this.eng.renderer.domElement;
    s.g.drawImage(cv, box.x * pr, box.y * pr, box.w * pr, box.h * pr, col * SIDE_W, row * SIDE_H, SIDE_W, SIDE_H);
    s.g.fillStyle = '#1f1c19';
    s.g.font = '14px sans-serif';
    s.g.fillText(s.label(i), col * SIDE_W + 6, row * SIDE_H + 18);
    s.n++;
  }

  dispose(): void {
    this.set(false);
    this.sheet = null;
    this.ruler.removeFromParent();
    this.ruler.geometry.dispose();
    (this.ruler.material as THREE.Material).dispose();
    for (const l of this.lights) {
      l.removeFromParent();
      (l as THREE.DirectionalLight).target?.removeFromParent();
    }
    this.rt?.dispose();
    if (this.quad) (this.quad.material as THREE.Material).dispose();
    this.subs.clear();
  }
}
