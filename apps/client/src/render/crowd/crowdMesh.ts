// Biển Quái H0 (spike): vẽ cả bầy quái cùng loại bằng MỘT draw call. Lưới LOD của quái + hoạt ảnh đọc từ VAT (`vatBake.ts`) theo thuộc tính
// từng bản thể (instance): tư thế (x, y, z, yaw), hoạt ảnh (khung đầu, số khung ±, mốc bắt đầu, tốc độ), hiệu ứng (chớp trúng đòn, tan mực, cỡ, hạt giống).
// Không dùng `InstancedMesh.instanceMatrix`: three r178 nhân ma trận bản thể TRƯỚC `positionNode`, mà vị trí ở đây do VAT quyết định, nên tự dựng
// phép quay quanh trục Y + tịnh tiến trong shader (12 float/bản thể thay vì 16 + phụ). Số bản thể đặt qua `mesh.count`.
// Bộ đệm cấp sẵn theo `capacity`, mỗi khung chỉ ghi mảng rồi `needsUpdate` (không đặt usage động: r178 tải lại cả mảng mỗi lần vẽ, xem no-dynamic-usage.test.ts).
import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  Discard,
  dot,
  float,
  floor,
  Fn,
  fract,
  If,
  ivec2,
  materialColor,
  max,
  min,
  mix,
  mod,
  normalLocal,
  normalView,
  output,
  positionView,
  positionViewDirection,
  sin,
  smoothstep,
  step,
  textureLoad,
  uniform,
  uv,
  vec2,
  vec3,
  varying,
  vec4,
  type ShaderNodeObject,
} from 'three/tsl';
import { THUYMAC } from '../style/thuymac/env';
import { TM_HURT_DARKEN, TM_HURT_INK } from '../style/thuymac/hurt';
import { tmMonsterColor } from '../style/thuymac/monsterInk';
import { markVfxMask } from '../post';
import type { Vat } from './vatBake';

/** Độ đậm viền sáng tách từng con trong bầy (0 = tắt). */
export const CROWD_RIM = 0.4;
/**
 * Vùng "nhường chỗ" quanh người chơi (Biển Quái H3, đọc trận): quái lính có TÂM trong bán kính này ngả về màu giấy để người chơi nổi giữa bầy.
 * MỘT uniform chung cho mọi bầy (x, z thế giới; bán kính m; mức 0..1), không tốn gì theo từng con. Mức 0 (mặc định) = tắt.
 */
export const CROWD_FOCUS = uniform(new THREE.Vector4(0, 0, 0, 0));
/**
 * Màu "màn mực nhạt" của vùng nhường chỗ: giấy pha mực theo tỉ lệ này (tuyến tính). Trước #C49 vùng nhường chỗ ngả về GIẤY, nhưng nhân vật thật
 * (Kiếm tu áo trắng, Lâm Thồn) cũng gần màu giấy nên giữa bầy đông người chơi chìm giữa các bóng sói giấy cùng tông. Nay quái lính sát người chơi
 * thành bóng xám trung tính, phẳng vân (mất chi tiết texture): khối nền yên, áo trắng + vòng kim tuyến nổi lên, vẫn thấy rõ con nào đang cắn.
 */
export const CROWD_FOCUS_WASH = 0.6;
/**
 * Nhìn xuyên bầy (polish #C68, như `seeThrough` của Ải Chủ #C38 và dither của `occlusion.ts`): camera Biển Quái nghiêng 57° nên quái lính đứng
 * sát người chơi PHÍA CAMERA đè lên dáng người chơi. Bản thể có tâm trong ~1,2 m quanh người chơi và ở nửa phía camera (cổng theo bản thể, tính ở
 * đỉnh, không đọc `positionLocal`) bị "đục" theo nhiễu ô bám thân (cùng hạt với tan mực; dither như `occlusion.ts` nhưng không trượt / lấp
 * lánh khi bầy chạy), chỉ trong một elip trên màn hình quanh thân người chơi và chỉ phần nằm trước người chơi: ô còn lại nhạt + viền mực mảnh
 * vẫn cho biết có con đứng đó, phần thân ngoài elip (đầu, đuôi) giữ nguyên. Con đang cắn từ phía camera vẫn bị đục (dáng người chơi ưu tiên
 * hơn); chỉ con đang TRÚNG ĐÒN nhường lại `CROWD_SEE_HURT_YIELD`. Bóng chạm đất của con qua cổng nhạt trong cùng elip (`CROWD_SEE_SHADOW`,
 * #C73, lưới `CrowdShadow`). Một uniform chung:
 * xyz = điểm giữa thân người chơi (thế giới), w = độ mạnh 0..1 (sân khấu làm mượt 0,3 s; 0 = tắt, không tốn gì ngoài một nhánh).
 * Vạch báo (`CrowdMarks`) không bị ảnh hưởng; tinh anh (model có xương) có vòng nhìn xuyên riêng (`tmSeeThrough` kênh tinh anh, #C73). Không thêm draw call.
 */
export const CROWD_SEE = uniform(new THREE.Vector4(0, 0, 0, 0));
/** Cổng theo tâm bản thể: khoảng cách ngang tới người chơi (m) ăn hết / hết ăn. */
export const CROWD_SEE_R: readonly [number, number] = [1.2, 1.8];
/** Cổng "phía camera": tâm bản thể chiếu lên hướng người chơi → camera (m, mặt đất) từ đâu bắt đầu / ăn hết. */
export const CROWD_SEE_SIDE: readonly [number, number] = [-0.6, -0.1];
/** Elip trên màn hình quanh thân người chơi (m, đo ở độ sâu người chơi): bán trục ngang / dọc, vòng trong ăn hết (tỉ lệ). */
export const CROWD_SEE_RX = 0.95;
export const CROWD_SEE_RY = 1.25;
export const CROWD_SEE_CORE = 0.5;
/**
 * Phần thân (điểm ảnh) nằm trước điểm giữa thân người chơi bao nhiêu m (dọc trục nhìn) thì bắt đầu / ăn hết. Âm: camera dốc 57° nên chân người
 * chơi sâu hơn điểm giữa thân ~0,7 m, phần quái che chân nằm "sau" điểm giữa; quái hẳn sau lưng đã bị cổng theo bản thể loại.
 */
export const CROWD_SEE_AHEAD: readonly [number, number] = [-0.8, -0.3];
/** Tỉ lệ điểm ảnh bị bỏ ở lõi (còn lại chấm mực thưa để vẫn biết có con đứng đó). */
export const CROWD_SEE_MAX = 0.92;
/** Viền mực mảnh sát ngưỡng đục (độ rộng theo nhiễu, độ phủ), như mép tan mực của bầy. */
export const CROWD_SEE_RIM = 0.12;
export const CROWD_SEE_INK = 0.6;
/** Con đang trúng đòn nhường lại phần này (mực trúng đòn của con đang cắn vẫn đọc được, như vùng nhường chỗ #C49). */
export const CROWD_SEE_HURT_YIELD = 0.4;
/** Thời gian (giây) độ mạnh lên / xuống khi người chơi có mặt / gục. */
export const CROWD_SEE_FADE = 0.3;

function ss(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Cổng theo bản thể (bản JS khớp shader, để kiểm): `dx, dz` = tâm bản thể − người chơi, `cx, cz` = hướng người chơi → camera (chưa chuẩn hóa),
 * `w` = độ mạnh. Sửa công thức một bên thì sửa cả bên kia.
 */
export function crowdSeeGate(dx: number, dz: number, cx: number, cz: number, w: number): number {
  const cl = Math.max(1e-4, Math.hypot(cx, cz));
  const ahead = (dx * cx + dz * cz) / cl;
  return (1 - ss(CROWD_SEE_R[0], CROWD_SEE_R[1], Math.hypot(dx, dz))) * ss(CROWD_SEE_SIDE[0], CROWD_SEE_SIDE[1], ahead) * w;
}

/** Bước làm mượt độ mạnh về đích `want` trong `CROWD_SEE_FADE` giây (hàm thuần). */
export function crowdSeeStep(cur: number, want: number, dt: number): number {
  const k = dt / CROWD_SEE_FADE;
  return want > cur ? Math.min(want, cur + k) : Math.max(want, cur - k);
}
/**
 * Bóng chạm đất của con bị đục (#C73): bóng của bản thể qua cổng nhạt đi phần này trong elip quanh thân người chơi (`CrowdShadow`), để không còn
 * "bóng ma" sói nằm dưới chân người chơi khi thân nó đã bị đục. Còn lại một vệt mực rất nhạt (đất vẫn có chỗ con quái đứng).
 */
export const CROWD_SEE_SHADOW = 0.85;

/** Hệ số nhân độ đậm bóng (bản JS khớp shader `CrowdShadow`): `q` = khoảng cách elip tới thân người chơi (1 = mép), `gate` = cổng bản thể. */
export function crowdSeeShadowFade(q: number, gate: number): number {
  return 1 - (1 - ss(CROWD_SEE_CORE, 1, q)) * gate * CROWD_SEE_SHADOW;
}

/** Cổng theo bản thể trên GPU (khớp `crowdSeeGate`): `cxz` = tâm bản thể (thế giới, xz). Gọi ở đỉnh rồi bọc `varying`. Dùng chung cho bầy và bóng bầy. */
export function crowdSeeGateNode(cxz: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const dxz = (cxz as ReturnType<typeof vec2>).sub(CROWD_SEE.xz);
  const camXz = cameraPosition.xz.sub(CROWD_SEE.xz);
  const ahead = dot(dxz, camXz).div(camXz.length().max(1e-4));
  return float(1)
    .sub(smoothstep(CROWD_SEE_R[0], CROWD_SEE_R[1], dxz.length()))
    .mul(smoothstep(CROWD_SEE_SIDE[0], CROWD_SEE_SIDE[1], ahead))
    .mul(CROWD_SEE.w);
}

/** Điểm giữa thân người chơi trong không gian nhìn của lượt vẽ (điểm ảnh). */
export function crowdSeeTargetView(): ShaderNodeObject<Node> {
  return cameraViewMatrix.mul(vec4(CROWD_SEE.xyz, 1)).xyz;
}

/**
 * Khoảng cách elip (1 = mép) của điểm ảnh hiện tại tới thân người chơi trên màn hình, quy về mét ở độ sâu người chơi (camera phối cảnh nhìn về −z;
 * bán trục `CROWD_SEE_RX` × `CROWD_SEE_RY`). `tV` = `crowdSeeTargetView()`.
 */
export function crowdSeeEllipse(tV: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const dpt = tV.z.negate().max(0.05);
  const off = positionView.xy.div(positionView.z.negate().max(0.05)).sub(tV.xy.div(dpt)).mul(dpt);
  return off.div(vec2(CROWD_SEE_RX, CROWD_SEE_RY)).length();
}

/** Số float mỗi bản thể của từng bộ đệm. */
export const CROWD_STRIDE = 4;

export interface CrowdMeshOpts {
  vat: Vat;
  /** Texture màu của quái (dùng chung với model thật, KHÔNG thuộc về bầy). */
  map: THREE.Texture | null;
  /** Số bản thể tối đa (bộ đệm cấp một lần). */
  capacity: number;
  /** Màu nhân vào texture (sRGB hex), đã qua quy tắc Thủy Mặc ở nơi gọi nếu cần. */
  tint?: string;
  /**
   * Đổi hẳn bảng màu (biến thể cùng model, như `MonsterSkin.palette` của model thật): độ sáng texture ánh xạ sang dải `dark` → `light`
   * (sRGB, đã qua quy tắc Thủy Mặc ở nơi gọi), `glow` là ánh nhỏ ở mép nhìn nghiêng + vùng sáng nhất. Cùng công thức `applyPalette`
   * (game/character/monsterSkins.ts) nên bầy Biển Quái cùng màu với con quái thật ở chơi tay. Không thêm texture hay draw call.
   */
  palette?: { dark: string; light: string; glow?: string };
  roughness?: number;
  /** Thủy Mặc: màu hòa mực (`tmMonsterColor`), trúng đòn thấm mực, tan thành mực. Tắt = hình gốc (`?style=goc`): chớp sáng, tan tối. */
  thuymac: boolean;
  /** Loại khỏi bút Kuwahara của hậu kỳ (như quái thật khi `FLAGS.da`). */
  vfxMask?: boolean;
}

/** Bầy quái một loại: một `Mesh` vẽ `count` bản thể. Gọi `commit()` sau khi ghi mảng, `dispose()` khi bỏ. */
export class CrowdMesh {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  /** x, y, z, yaw (rad, quy ước game: hướng = (sin yaw, 0, cos yaw)). */
  readonly pose: Float32Array;
  /** khung đầu, số khung (âm = phát một lần rồi giữ), mốc bắt đầu (giây theo `time`), tốc độ phát. */
  readonly anim: Float32Array;
  /** chớp trúng đòn 0..1, tan mực 0..1, cỡ, hạt giống 0..1. */
  readonly fx: Float32Array;
  /** Đồng hồ hoạt ảnh của bầy (giây); tăng bằng `advance(dt)` nên chậm/dừng theo thời gian phòng tập. */
  time = 0;
  private readonly aPose: THREE.InstancedBufferAttribute;
  private readonly aAnim: THREE.InstancedBufferAttribute;
  private readonly aFx: THREE.InstancedBufferAttribute;
  private readonly uTime = uniform(0);
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshStandardNodeMaterial;
  private animDirty = true;
  private n = 0;

  constructor(private readonly o: CrowdMeshOpts) {
    const { vat } = o;
    const L = vat.layout;
    this.capacity = Math.max(2, o.capacity);
    this.pose = new Float32Array(this.capacity * CROWD_STRIDE);
    this.anim = new Float32Array(this.capacity * CROWD_STRIDE);
    this.fx = new Float32Array(this.capacity * CROWD_STRIDE);
    for (let i = 0; i < this.capacity; i++) this.fx[i * 4 + 2] = 1;

    const src = vat.geometry;
    const geo = new THREE.BufferGeometry();
    // bản sao riêng: dispose bầy không được giải phóng bộ đệm của model thật đang dùng chung qua AssetCache
    geo.setAttribute('position', src.getAttribute('position').clone());
    if (src.getAttribute('normal')) geo.setAttribute('normal', src.getAttribute('normal').clone());
    if (src.getAttribute('uv')) geo.setAttribute('uv', src.getAttribute('uv').clone());
    if (src.index) geo.setIndex(src.index.clone());
    const av = new Float32Array(L.verts * 2);
    for (let i = 0; i < L.verts; i++) {
      av[i * 2] = i % L.width;
      av[i * 2 + 1] = Math.floor(i / L.width);
    }
    geo.setAttribute('aVat', new THREE.BufferAttribute(av, 2));
    this.aPose = new THREE.InstancedBufferAttribute(this.pose, CROWD_STRIDE);
    this.aAnim = new THREE.InstancedBufferAttribute(this.anim, CROWD_STRIDE);
    this.aFx = new THREE.InstancedBufferAttribute(this.fx, CROWD_STRIDE);
    geo.setAttribute('iPose', this.aPose);
    geo.setAttribute('iAnim', this.aAnim);
    geo.setAttribute('iFx', this.aFx);
    this.geo = geo;

    this.mat = this.material();
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'crowd';
    // bầy bao quanh người chơi nên luôn trong khung hình; khung bao của một lưới không nói gì về cả bầy
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    this.count = 0;
  }

  get count(): number {
    return this.n;
  }
  /** Số bản thể đang vẽ (0 = ẩn hẳn, không tốn draw call). */
  set count(v: number) {
    this.n = Math.max(0, Math.min(this.capacity, Math.floor(v)));
    // r178 chỉ bật đường vẽ instanced khi count > 1: giữ ≥ 2 (bản thể thừa có cỡ 0) hoặc ẩn
    if (this.n === 1) this.fx[CROWD_STRIDE + 2] = 0;
    (this.mesh as THREE.Mesh & { count: number }).count = Math.max(2, this.n);
    this.mesh.visible = this.n > 0;
  }

  /** Đổi clip của bản thể `i`: bắt đầu từ `time` hiện tại lùi `phase` giây. */
  setClip(i: number, clip: number, speed = 1, phase = 0): void {
    const c = this.o.vat.layout.clips[clip]!;
    const k = i * CROWD_STRIDE;
    this.anim[k] = c.first;
    this.anim[k + 1] = c.loop ? c.frames : -c.frames;
    this.anim[k + 2] = this.time - phase;
    this.anim[k + 3] = speed;
    this.animDirty = true;
  }

  /** Chép trọn bản thể `from` sang ô `to` (dồn mảng khi một bản thể giữa chừng bị bỏ). */
  move(from: number, to: number): void {
    const a = from * CROWD_STRIDE;
    const b = to * CROWD_STRIDE;
    for (let k = 0; k < CROWD_STRIDE; k++) {
      this.pose[b + k] = this.pose[a + k]!;
      this.anim[b + k] = this.anim[a + k]!;
      this.fx[b + k] = this.fx[a + k]!;
    }
    this.animDirty = true;
  }

  advance(dt: number): void {
    this.time += dt;
    this.uTime.value = this.time;
  }

  /** Đẩy mảng lên GPU (tư thế + hiệu ứng mỗi khung; hoạt ảnh chỉ khi có đổi clip). */
  commit(): void {
    this.aPose.needsUpdate = true;
    this.aFx.needsUpdate = true;
    if (this.animDirty) {
      this.aAnim.needsUpdate = true;
      this.animDirty = false;
    }
  }

  /** Byte tải lên GPU mỗi khung khi cả bầy di chuyển (tư thế + hiệu ứng, cả `capacity`). */
  get uploadBytes(): number {
    return this.capacity * CROWD_STRIDE * 4 * 2;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }

  private material(): THREE.MeshStandardNodeMaterial {
    const { vat, thuymac } = this.o;
    const L = vat.layout;
    const m = new THREE.MeshStandardNodeMaterial({ map: this.o.map, roughness: this.o.roughness ?? 0.9, metalness: 0 });
    m.name = 'crowd';
    if (this.o.tint) m.color.multiply(new THREE.Color(this.o.tint));
    const aVat = attribute('aVat', 'vec2');
    const iPose = attribute('iPose', 'vec4');
    const iAnim = attribute('iAnim', 'vec4');
    const iFx = attribute('iFx', 'vec4');
    const time = this.uTime;
    const rows = float(L.rows);

    m.positionNode = Fn(() => {
      const n = abs(iAnim.y);
      const loop = step(0, iAnim.y);
      const cyc = max(time.sub(iAnim.z), 0).mul(iAnim.w).mul(L.fps);
      const f = mix(min(cyc, n.sub(1)), mod(cyc, n), loop);
      const i0 = floor(f);
      const k = f.sub(i0);
      const i1 = mix(min(i0.add(1), n.sub(1)), mod(i0.add(1), n), loop);
      const y0 = iAnim.x.add(i0).mul(rows).add(aVat.y);
      const y1 = iAnim.x.add(i1).mul(rows).add(aVat.y);
      // textureLoad (texelFetch): không lọc, không mip; vertex stage của WebGPU không được dùng textureSample
      const p0 = textureLoad(vat.pos, ivec2(vec2(aVat.x, y0))).xyz;
      const p1 = textureLoad(vat.pos, ivec2(vec2(aVat.x, y1))).xyz;
      const p = mix(p0, p1, k).mul(iFx.z);
      const s = sin(iPose.w);
      const c = cos(iPose.w);
      const rot = (v: ShaderNodeObject<THREE.Node>) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
      if (vat.nrm) {
        const nr = textureLoad(vat.nrm, ivec2(vec2(aVat.x, mix(y0, y1, step(0.5, k))))).xyz.mul(2).sub(1);
        normalLocal.assign(rot(nr));
      }
      return rot(p).add(iPose.xyz);
    })();

    // màu thân: texture × tint × lệch sáng nhẹ theo hạt giống (bầy không đều tăm tắp); Thủy Mặc hòa mực theo quy tắc chung của quái.
    // Có bảng màu: dải dark → light theo độ sáng texture (bảng đã ở dải Thủy Mặc nên không hòa mực lần nữa, như model thật).
    const vary = mix(float(0.82), float(1.06), fract(iFx.w.mul(7.31)));
    const pal = this.o.palette;
    if (pal) {
      const t = smoothstep(0.02, 0.6, dot(materialColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
      const ramp = mix(color(srgb(pal.dark)), color(srgb(pal.light)), t);
      m.colorNode = vec4(ramp.mul(vary), materialColor.a);
      if (pal.glow) {
        const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
        m.emissiveNode = color(srgb(pal.glow)).mul(float(1).sub(facing).pow(3).mul(0.6).add(t.pow(4).mul(0.25)));
      }
    } else {
      const base = materialColor.rgb.mul(vary);
      m.colorNode = vec4(thuymac ? tmMonsterColor(base) : base, materialColor.a);
    }

    // nhiễu ô theo uv (rẻ: một phép băm, không texture): dùng cho mép mực trúng đòn và hạt tan
    const cell = floor(uv().mul(48));
    const noise = fract(sin(dot(cell, vec2(12.9898, 78.233)).add(iFx.w.mul(17))).mul(43758.5453));
    const d = iFx.y;
    // tan: bỏ điểm ảnh có nhiễu < mức tan (alphaTest), mép còn lại ngả mực
    m.opacityNode = step(d, noise.mul(0.98).add(0.01));
    m.alphaTest = 0.5;
    const ink = color(thuymac ? THUYMAC.ink : '#15120f');
    const rim = color(thuymac ? THUYMAC.paper : '#cfd6dc');
    const wash = color(srgb(thuymac ? THUYMAC.paper : '#cfd6dc').lerp(srgb(thuymac ? THUYMAC.ink : '#15120f'), CROWD_FOCUS_WASH));
    // cổng nhìn xuyên theo bản thể (khớp `crowdSeeGate`): tính ở đỉnh từ tâm bản thể + uniform, chuyển xuống điểm ảnh qua varying (cả con một mức)
    const seeGate = varying(crowdSeeGateNode(iPose.xz), 'vCrowdSee');
    m.outputNode = Fn(() => {
      const h = iFx.x;
      const col = output.rgb.toVar();
      // viền sáng ở mép nhìn nghiêng: tách từng con khỏi khối bầy (bầy đông không bóng đổ dễ thành một mảng bùn); Thủy Mặc dùng màu giấy
      const rimK = float(1).sub(normalView.dot(positionViewDirection).abs().clamp(0, 1)).pow(3).mul(CROWD_RIM);
      col.assign(mix(col, rim, rimK));
      if (thuymac) {
        // bản gọn của `tmHurtInk` (render/style/thuymac/hurt.ts): mực thấm từ viền thân, thân tối nhẹ; mức lấy theo bản thể thay vì uniform theo vật thể
        const fres = float(1).sub(normalView.dot(positionViewDirection).abs().clamp(0, 1));
        const v = fres.mul(0.9).add(noise.mul(0.35));
        const thr = float(1.02).sub(h.mul(0.58));
        const amt = smoothstep(thr, thr.add(0.1), v).mul(h.mul(3).min(1)).mul(TM_HURT_INK);
        col.assign(mix(col.mul(float(1).sub(h.mul(TM_HURT_DARKEN))), ink, amt));
      } else {
        col.addAssign(vec3(1, 0.94, 0.82).mul(h.mul(0.55)));
      }
      const edge = step(0.001, d).mul(float(1).sub(smoothstep(d, d.add(0.2), noise)));
      col.assign(mix(col, ink, edge.mul(0.85)));
      // vùng nhường chỗ quanh người chơi: theo tâm bản thể (cả con cùng một mức, không cắt ngang thân), sau mực trúng đòn/tan để mép tan cũng nhạt theo.
      // Ngả về màn mực nhạt (`CROWD_FOCUS_WASH`): màu gần phẳng, nhân 0,75–1,25 theo độ sáng của chính con đó (sói tối Thủy Mặc ≈ 0,75–0,85).
      // Con đang trúng đòn nhường lại tới 60% (mực trúng đòn của con đang cắn người chơi vẫn đọc được).
      const fk = float(1)
        .sub(smoothstep(CROWD_FOCUS.z.mul(0.55), CROWD_FOCUS.z.max(0.001), iPose.xz.sub(CROWD_FOCUS.xy).length()))
        .mul(CROWD_FOCUS.w)
        .mul(float(1).sub(h.mul(2).min(1).mul(0.6)));
      const lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      const shade = smoothstep(0.0, 0.35, lum).mul(0.5).add(0.75);
      col.assign(mix(col, wash.mul(shade), fk));
      // nhìn xuyên bầy (#C68): chỉ bản thể qua cổng (sát người chơi, phía camera) mới chiếu điểm người chơi + bỏ điểm ảnh theo nhiễu ô bám thân
      If(seeGate.greaterThan(0.001), () => {
        const tV = crowdSeeTargetView().toVar();
        const cut = float(1)
          .sub(smoothstep(CROWD_SEE_CORE, 1, crowdSeeEllipse(tV)))
          .mul(smoothstep(CROWD_SEE_AHEAD[0], CROWD_SEE_AHEAD[1], positionView.z.sub(tV.z)))
          .mul(seeGate)
          .mul(float(1).sub(h.mul(2).min(1).mul(CROWD_SEE_HURT_YIELD)))
          .mul(CROWD_SEE_MAX)
          .toVar();
        // ngưỡng = nhiễu ô bám thân (cùng hạt với tan mực): lỗ đọc như mực tan, không lưới màn hình trượt / lấp lánh khi bầy chạy qua
        Discard(noise.lessThan(cut));
        // ô còn lại: sát ngưỡng thành viền mực mảnh (như mép tan), phần còn lại nhạt về màn mực nhạt để không lốm đốm tối trên dáng người chơi
        const seeRim = float(1).sub(smoothstep(cut, cut.add(CROWD_SEE_RIM), noise)).mul(step(0.05, cut));
        col.assign(mix(mix(col, wash, cut.mul(0.5)), ink, seeRim.mul(CROWD_SEE_INK)));
      });
      return vec4(col, output.a);
    })();
    if (this.o.vfxMask) markVfxMask(m);
    return m;
  }
}

/** Màu hex sRGB → `THREE.Color` (không gian làm việc tuyến tính), cho hằng màu trong nút TSL. */
function srgb(hex: string): THREE.Color {
  return new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
}
