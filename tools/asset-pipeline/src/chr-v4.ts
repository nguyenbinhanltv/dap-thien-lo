// Nhân vật v4 (Tripo, bộ xương 78 xương kiểu Tripo): dựng GLB thô cho pipeline từ hai file người dùng sinh trên Tripo.
//   pnpm --filter @dtl/asset-pipeline run chr-v4            → assets/build/raw/{chr_v4_nam,chr_v4_nu,anim_tripo_v4_nam,anim_tripo_v4_nu}.glb
//   pnpm --filter @dtl/asset-pipeline run chr-v4 -- --list  → liệt kê clip khác nhau (gộp bản trùng bit) và gợi ý ánh xạ theo tiền tố prompt
// Sau đó: pnpm assets:optimize --only chr_v4_nam (nu, anim_tripo_v4_nam, anim_tripo_v4_nu), pnpm assets:push.
// Nguồn: <DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_{nam,nu}/tripo/rig_v02.glb (mỗi giới một file có rig + clip riêng); ánh xạ clip theo TÊN
// trong tools/asset-pipeline/data/chr-v4-clips.json. Xem docs/handbook/chr-v4.md.
//
// Mỗi giới: model (bỏ clip, giữ lưới + skin gốc) và thư viện clip riêng: cây xương trần + clip chọn lọc đặt tên theo clip game, lấy mẫu lại
// (30 fps), chỉ quay (+ dịch của Hip), bỏ track trùng thế nghỉ, khép vòng cho clip lặp, extras {loop, fps, hitAt, refSpeed}. Không dùng clip
// của giới này cho giới kia (khung quay xương hai giới khác nhau).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { ROOT } from './config.js';
import { TRIPO_FACE_DEG, bakeFacing, yawQ } from './chr-tripo-facing.js';
import { type Q, type V, type Rig, forward, qangle, qinv, qmul, qnorm, qrot, qslerp, vlerp, vsub } from './chr-v4-math.js';

/** Mở đầu prompt Tripo → tên clip game (gợi ý khi `--list`; chỉ clip game còn dùng, 07/12 gỡ nhóm không chế độ nào phát). */
export const PROMPT_PREFIX: Array<[string, string]> = [
  ['Combat ready stance, standing upright', 'base_guard'],
  ['Calm walk cycle', 'base_walk'],
  ['Fast martial artist run', 'base_run'],
  ['Start in combat stance with right hand gripping', 'atk_old_1|atk_old_2'],
  ['Start in combat stance, powerful downward diagonal', 'atk_old_3'],
  ['Start in combat stance, quick compact forward roll', 'move_dodge'],
  ['Start in combat stance, small flinch', 'react_hit'],
  ['Start in combat stance, struck fatally', 'react_death'],
];

/*
 * Tên clip game (08/12): MỘT cấu trúc `<nhóm>_<tên>` cho mọi thư viện. Thư viện theo nhân vật nên tên không chứa giới/nhân vật; clip riêng của model
 * và clip chung cùng vai MANG CÙNG TÊN, clip riêng thắng trong thư viện của model đó. Nhóm: `base_` nền (`base_idle` đứng nghỉ: dành chỗ, chưa có
 * clip; `base_guard` thủ thế, `base_walk`, `base_run`), `atk_` đòn thường (`atk_old_*` = đòn chung cũ, kho mượn tạm), `move_` di chuyển, `skill_` chiêu,
 * `ult_` tuyệt chiêu, `react_` phản ứng, `cue_` vào sân/thắng. Bảng đổi tên: docs/handbook/chr-v4.md mục "Tên clip".
 */
/** Clip lặp (khép vòng) và clip có khoảnh khắc đánh (hitAt). */
export const LOOP_CLIPS = new Set(['base_idle', 'base_guard', 'base_walk', 'base_run', 'react_stun']);
export const HIT_CLIPS = new Set([
  'atk_old_1',
  'atk_old_2',
  'atk_old_3',
  'ult_old',
  'ult_co_chi',
  // clip Tripo P1 của Kiếm tu (08/12, docs/prompts/kiem-tu-anim.md): khung trúng đo ở nhịp 1,0 phải trùng `hitAt` chiêu ± 1/30 s
  'atk_1',
  'atk_2',
  'atk_3',
  'skill_kiem_khi_tram',
  'skill_thien_kiem_vu',
  'skill_phi_kiem_truy_hon',
  'skill_hoanh_kiem',
  'skill_loi_dinh',
  'ult_van_kiem',
]);
/**
 * Lâm Thồn (`lt`): clip riêng sinh bằng Tripo text_to_motion + retarget lên đúng rig của nhân vật, ở `3d/nhan-vat/chr_lam_thon/tripo/clips/<file>`. Tên clip game → file.
 * 07/12 thôi xuất `fly_hover` (hover.glb) và `tam_anh` (tam_anh.glb): game không phát; file nguồn giữ nguyên.
 */
export const LT_EXTRA_CLIPS: Record<string, string> = { ult_co_chi: 'co_chi.glb' };
/**
 * Clip Tripo riêng của Kiếm tu (nhóm `lp`): Tripo text_to_motion + retarget thẳng lên rig `rig_lp.glb` (cùng rig với model, khung chưa xoay hướng nên retarget
 * sang rig đã `bakeFacing`), ở `3d/nhan-vat/chr_v4_nam/tripo/clips/<file>` (tên file nguồn giữ như lúc tải, không theo tên clip game). `from`/`to`: cắt đoạn
 * (giây); `from` âm = giữ khung đầu thêm |from| giây (đẩy khung trúng về `hitAt` của chiêu khi Tripo ra đòn sớm); `noRoot`: bỏ chuyển dịch ngang của Hip;
 * `hitMin`: chỉ tìm khung trúng từ giây này (theo trục đã cắt) khi clip có nhiều đỉnh tốc độ tay gần bằng nhau.
 * Xuất sang `lp`, `nam` (hi) và hai nhóm nữ `nu`/`nulp` (retarget theo góc thế giới; nhóm nữ giữ clip nữ cùng tên nếu có); `lpOnly`: chỉ nhóm `lp`.
 * Clip P1 (08/12): cắt sao cho khung trúng đo = `hitAt` chiêu ± 1/30 s, độ dài = độ dài đích (+1 khung). 08/12 bỏ `kt_idle.glb` (lỗi; file nguồn giữ
 * nguyên): đứng nghỉ dùng thế thủ `base_guard` cho tới khi có `base_idle` mới.
 * `atk_2`, `skill_phi_kiem_truy_hon` dùng bản v03 (08/12, prompt ngắn): `atk_2_v03.glb` giơ kiếm qua đầu + bước dài rồi quét ngang (đỉnh tay phải 0,83 s),
 * `phi_kiem_truy_hon_v03.glb` kéo tay trái rồi đâm kiếm chỉ thẳng trước ngang vai (đỉnh 0,53 s). Bản v01 (`kt_atk_2.glb`, `kt_phi_kiem_truy_hon.glb`) và
 * v02 (bị loại) còn trong thư mục nguồn.
 * Cắt lại 08/12 sau sửa hướng rig nguồn (`loadSource(..., TRIPO_FACE_DEG)`): khung trúng đo dời nên `atk_3`, `skill_thien_kiem_vu`, `skill_loi_dinh` dời `from`/`to`
 * (giữ độ dài) để `hitAt` lại trùng chiêu ± 1/30 s.
 */
export const KT_EXTRA_CLIPS: Record<string, { file: string; from?: number; to?: number; noRoot?: boolean; lpOnly?: boolean; hitMin?: number }> = {
  // 07/12 thôi xuất `kt_run.glb` (Kiếm tu chạy bằng `base_run` từ #C54) và `kt_meditate.glb` (game idle không thiền).
  atk_1: { file: 'kt_atk_1.glb', from: -0.06, to: 0.69, noRoot: true },
  atk_2: { file: 'atk_2_v03.glb', from: 0.57, to: 1.32, noRoot: true },
  atk_3: { file: 'kt_atk_3.glb', from: 0.11, to: 1.01, noRoot: true },
  skill_kiem_khi_tram: { file: 'kt_kiem_khi_tram.glb', from: -0.06, to: 1.04, noRoot: true },
  skill_thien_kiem_vu: { file: 'kt_thien_kiem_vu.glb', from: 0.16, to: 1.31, noRoot: true },
  skill_phi_kiem_truy_hon: { file: 'phi_kiem_truy_hon_v03.glb', from: 0.23, to: 1.33, noRoot: true },
  skill_hoanh_kiem: { file: 'kt_hoanh_kiem.glb', from: -0.03, to: 1.17, noRoot: true },
  // Lôi Đình: tay phải có ba đỉnh tốc độ gần bằng nhau (~1,2 / 1,37 / 1,5 s sau cắt); nhát chém là đỉnh cuối, `hitMin` bỏ hai đỉnh đầu (nữ hi chọn nhầm 1,2 s).
  skill_loi_dinh: { file: 'kt_loi_dinh.glb', from: 0.06, to: 2.26, noRoot: true, hitMin: 1.4 },
  ult_van_kiem: { file: 'kt_ult_van_kiem.glb', from: -0.32, to: 0.88, noRoot: true },
};
export const KT_RIG = '3d/nhan-vat/chr_v4_nam/tripo/rig_lp.glb';
/**
 * Clip riêng của Kiếm tu nữ: Tripo text_to_motion + retarget lên rig nữ low-poly `NU_RIG`, ở `3d/nhan-vat/chr_v4_nu/tripo/clips/<file>`; nếu có thì dùng
 * cho cả hai nhóm nữ (`nulp`, `nu`), THAY clip chung CÙNG TÊN (cùng vai) của thư viện. 08/12 TRỐNG: người dùng thấy các clip nữ riêng lỗi, nên
 * `base_guard`, `base_walk`, `react_hit`, `react_death`, `cue_enter`, `cue_win` của nữ dùng clip chung như nam (retarget từ `rig_v04.glb`). File nguồn
 * (`kt_idle_combat.glb`, `walk.glb`, `kt_hit_l.glb`, `kt_death.glb`, `kt_enter.glb`, `kt_win.glb`; `kt_run.glb`, `kt_idle.glb` thôi xuất trước đó) giữ nguyên
 * trong thư mục nguồn; khai báo cũ xem lịch sử của file này.
 */
export const NU_EXTRA_CLIPS: Record<string, { file: string; from?: number; to?: number; noRoot?: boolean }> = {};
export const NU_RIG = '3d/nhan-vat/chr_v4_nu/tripo/rig_lp.glb';
/** Clip đánh bằng hai tay: hitAt lấy theo tay nhanh nhất trong hai tay (còn lại: chỉ tay phải). Phi Kiếm Truy Hồn: đỉnh là kiếm chỉ tay trái. */
export const TWO_HAND_HITS = new Set<string>(['skill_phi_kiem_truy_hon']);
const FPS_DEFAULT = 30;
const FPS_BY_CLIP: Record<string, number> = {};
/** Track quay chỉ giữ khi lệch thế nghỉ quá ngưỡng này (độ). */
const REST_EPS_DEG = 0.02;

export interface ClipEntry {
  /** Tên đầy đủ của clip nguồn (Tripo cắt prompt ở 63 ký tự; bản trùng tên có hậu tố `.001`). */
  name: string;
  /** Giới nguồn thiếu clip này thì mượn clip cùng tên của giới kia (retarget theo quay thế giới). */
  retargetFrom?: 'nam' | 'nu';
  /** Đảo thời gian clip (Tripo trả `get_up` chạy ngược: đứng → nằm, trái prompt). */
  reverse?: boolean;
}
export interface ClipsFile {
  clips: Record<string, ClipEntry>;
  note?: string;
}

export interface Source {
  doc: Document;
  joints: GNode[];
  rig: Rig;
  /**
   * Quay Y đã nướng vào xương gốc của `rig` (`bakeFacing`). Clip Tripo riêng (GLB cùng cây xương, CHƯA nướng) có kênh quay của xương gốc
   * ghi đè thế nghỉ đã nướng, nên `samplePose` nhân trước quay này vào mẫu của xương gốc: tư thế clip nằm trong cùng khung thế giới (+Z) với rig.
   */
  yaw?: Q;
}

export function loadSource(doc: Document, faceDeg = 0): Source {
  bakeFacing(doc, faceDeg);
  const joints = doc.getRoot().listSkins()[0]!.listJoints();
  const idx = new Map(joints.map((j, i) => [j, i]));
  const rig: Rig = {
    names: joints.map((j) => j.getName()),
    parent: joints.map((j) => idx.get(j.getParentNode() as GNode) ?? -1),
    q: joints.map((j) => j.getRotation() as Q),
    t: joints.map((j) => j.getTranslation() as V),
  };
  for (let i = 0; i < joints.length; i++) {
    const s = joints[i]!.getScale();
    if (Math.abs(s[0] - 1) + Math.abs(s[1] - 1) + Math.abs(s[2] - 1) > 1e-4) throw new Error(`xương ${rig.names[i]} có scale ≠ 1`);
    if (rig.parent[i]! >= i) throw new Error(`xương ${rig.names[i]} đứng trước cha`);
  }
  return { doc, joints, rig, ...(faceDeg ? { yaw: yawQ(faceDeg) } : {}) };
}

/** Băm dữ liệu một clip (tên xương + đường + giá trị) để gộp các bản sinh lại trùng bit. */
export function clipHash(a: import('@gltf-transform/core').Animation): string {
  const h = crypto.createHash('md5');
  for (const c of a.listChannels()) {
    h.update(`${c.getTargetNode()?.getName()}|${c.getTargetPath()}`);
    const arr = c.getSampler()!.getOutput()!.getArray()!;
    h.update(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength));
  }
  return h.digest('hex');
}

function duration(a: import('@gltf-transform/core').Animation): number {
  let d = 0;
  for (const s of a.listSamplers()) d = Math.max(d, s.getInput()!.getMax([])[0]!);
  return d;
}

function sampleChannel(ch: import('@gltf-transform/core').AnimationChannel, t: number, n: number): number[] {
  const s = ch.getSampler()!;
  const inp = s.getInput()!.getArray()!;
  const out = s.getOutput()!.getArray()!;
  let i = 0;
  while (i < inp.length - 2 && inp[i + 1]! <= t) i++;
  const j = Math.min(i + 1, inp.length - 1);
  const f = inp[j]! > inp[i]! ? Math.min(1, Math.max(0, (t - inp[i]!) / (inp[j]! - inp[i]!))) : 0;
  const a = Array.from(out.slice(i * n, i * n + n));
  const b = Array.from(out.slice(j * n, j * n + n));
  if (n === 4) return qslerp(a as Q, b as Q, f);
  return vlerp(a as V, b as V, f);
}

interface Frame {
  q: Q[];
  hip: V;
}

/**
 * Lấy mẫu một clip nguồn tại t (giây): quay mọi xương + dịch Hip. `src.yaw` (rig đã `bakeFacing`): nhân trước vào quay (và dịch, nếu Hip là gốc) của
 * xương gốc lấy từ kênh clip, vì kênh clip mang khung CHƯA nướng.
 */
export function samplePose(src: Source, anim: import('@gltf-transform/core').Animation, t: number, hipIdx: number): Frame {
  const q = src.rig.q.map((x) => x) as Q[];
  let hip = src.rig.t[hipIdx];
  const isRoot = (j: number): boolean => src.rig.parent[j]! < 0;
  for (const ch of anim.listChannels()) {
    const j = src.joints.indexOf(ch.getTargetNode() as GNode);
    if (j < 0) continue;
    if (ch.getTargetPath() === 'rotation') {
      const r = sampleChannel(ch, t, 4) as Q;
      q[j] = src.yaw && isRoot(j) ? qnorm(qmul(src.yaw, r)) : r;
    } else if (ch.getTargetPath() === 'translation' && j === hipIdx) {
      const h = sampleChannel(ch, t, 3) as V;
      hip = src.yaw && isRoot(j) ? qrot(src.yaw, h) : h;
    }
  }
  return { q, hip: hip! };
}

/**
 * Retarget một khung từ rig `from` sang rig `to` (cùng tên/thứ tự xương, khác quay cục bộ): quay thế giới của xương = (lệch thế giới so với thế nghỉ của
 * `from`) × quay thế giới nghỉ của `to`, đổi lại về quay cục bộ; dịch Hip theo tỉ lệ độ cao Hip lúc nghỉ.
 */
export function retargetFrame(from: Rig, to: Rig, f: Frame, hipIdx: number): Frame {
  const restFrom = forward(from, from.q, from.t).Wq;
  const restTo = forward(to, to.q, to.t).Wq;
  const pose = forward(from, f.q, from.t).Wq;
  const Wto: Q[] = [];
  const q: Q[] = [];
  for (let i = 0; i < to.names.length; i++) {
    const delta = qmul(pose[i]!, qinv(restFrom[i]!));
    Wto[i] = qnorm(qmul(delta, restTo[i]!));
    const p = to.parent[i]!;
    q[i] = p < 0 ? Wto[i]! : qnorm(qmul(qinv(Wto[p]!), Wto[i]!));
  }
  // Dịch Hip nằm trong khung xương cha (BoneRoot) vốn khác nhau giữa hai giới: đổi qua thế giới rồi về khung cha của `to`, nhân tỉ lệ độ cao Hip.
  const k = to.t[hipIdx]![1]! / (from.t[hipIdx]![1]! || 1);
  const pf = from.parent[hipIdx]!;
  const pt = to.parent[hipIdx]!;
  const dLocal = vsub(f.hip, from.t[hipIdx]!);
  const dWorld = pf < 0 ? dLocal : qrot(forward(from, f.q, from.t).Wq[pf]!, dLocal);
  const dTo = pt < 0 ? dWorld : qrot(qinv(Wto[pt]!), dWorld);
  const hip: V = [to.t[hipIdx]![0]! + dTo[0]! * k, to.t[hipIdx]![1]! + dTo[1]! * k, to.t[hipIdx]![2]! + dTo[2]! * k];
  return { q, hip };
}

/** Khép vòng: K khung cuối trượt dần về khung 0 (khung "N" ảo = khung 0). */
export function closeLoop(frames: Frame[], k: number): Frame[] {
  const n = frames.length;
  const f0 = frames[0];
  return frames.map((f, i) => {
    if (i < n - k) return f;
    const x = (i - (n - k) + 1) / (k + 1);
    const w = x * x * (3 - 2 * x);
    return { q: f.q.map((q, b) => qslerp(q, f0!.q[b]!, w)), hip: vlerp(f.hip, f0!.hip, w) };
  });
}

/** Giữ độ cao Hip nhưng bỏ chuyển dịch ngang (hệ thế giới của rig) so với khung đầu: clip chạy thành tại chỗ. */
export function lockHipHorizontal(rig: Rig, f: Frame, f0: Frame, hipIdx: number): Frame {
  const pt = rig.parent[hipIdx]!;
  if (pt < 0) return f;
  const rest = rig.t[hipIdx]!;
  const Wp = forward(rig, f.q, rig.t.map((t, i) => (i === hipIdx ? f.hip : t))).Wq[pt]!;
  const Wp0 = forward(rig, f0.q, rig.t.map((t, i) => (i === hipIdx ? f0.hip : t))).Wq[pt]!;
  const d = qrot(Wp, vsub(f.hip, rest));
  const d0 = qrot(Wp0, vsub(f0.hip, rest));
  const w: V = [d0[0]!, d[1]!, d0[2]!];
  const l = qrot(qinv(Wp), w);
  return { q: f.q, hip: [rest[0]! + l[0]!, rest[1]! + l[1]!, rest[2]! + l[2]!] };
}

export function pickMap(clipsFile: ClipsFile, names: string[]): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  for (const [game, e] of Object.entries(clipsFile.clips)) {
    const index = names.indexOf(e.name);
    if (index < 0 && e.retargetFrom) {
      out.push([game, -1]);
      continue;
    }
    if (index < 0) throw new Error(`chr-v4-clips.json: clip "${game}" không có trong file nguồn (tên "${e.name}"). Chạy --list để chọn lại.`);
    out.push([game, index]);
  }
  return out;
}

function copyTree(doc: Document, rig: Rig): GNode {
  const nodes: GNode[] = rig.names.map((name, i) => doc.createNode(name).setTranslation(rig.t[i]!).setRotation(rig.q[i]!));
  let root: GNode | null = null;
  rig.parent.forEach((p, i) => {
    if (p < 0) root = nodes[i]!;
    else nodes[p]!.addChild(nodes[i]!);
  });
  return root!;
}

/** File rig của một thư mục nguồn: bản mới nhất có mặt (`rig_v04.glb` > `rig_v03.glb` > `rig_v02.glb`; thư mục nguồn chỉ thêm, không đè). */
export function rigPath(srcRoot: string, dir: string): string {
  const d = path.join(srcRoot, '3d/nhan-vat', dir, 'tripo');
  const hit = ['rig_v04.glb', 'rig_v03.glb', 'rig_v02.glb', 'rig_v01.glb'].find((f) => fs.existsSync(path.join(d, f)));
  return path.join(d, hit ?? 'rig_v02.glb');
}

/** Rig v4 nam cũ (51 clip Tripo do người dùng sinh): nguồn clip cho mọi rig Tripo mới (nam 01/12, lp, Lâm Thồn), retarget theo quay thế giới. */
export const NAM_DONOR = 'rig_v04.glb';
/** Rig Lâm Thồn cũ (v01): các clip riêng `LT_EXTRA_CLIPS` được Tripo retarget lên đúng rig này. */
export const LT_OLD_RIG = '3d/nhan-vat/chr_lam_thon/tripo/rig_v01.glb';
/** Nhóm model người chơi dựng thư viện clip: khóa → file rig (tương đối `3d/nhan-vat`), góc xoay Y về +Z, thư viện clip và khóa số đo trong tripoV4Clips.json. */
export const GROUPS = {
  nam: { file: 'chr_v4_nam/tripo/rig_v05.glb', face: TRIPO_FACE_DEG, lib: 'anim_tripo_v4_nam', retarget: true },
  lp: { file: 'chr_v4_nam/tripo/rig_lp.glb', face: TRIPO_FACE_DEG, lib: 'anim_tripo_v4_nam_lp', retarget: true },
  lt: { file: 'chr_lam_thon/tripo/rig_v02.glb', face: TRIPO_FACE_DEG, lib: 'anim_tripo_lt', retarget: true },
  ltlp: { file: 'chr_lam_thon/tripo/rig_lp.glb', face: TRIPO_FACE_DEG, lib: 'anim_tripo_lt_lp', retarget: true },
  // Kiếm tu nữ low-poly (02/12): rig Tripo 78 xương cùng tên với nam lp; clip retarget từ rig nam như `lp`, gồm cả clip Tripo riêng Kiếm tu (`KT_EXTRA_CLIPS`).
  nulp: { file: 'chr_v4_nu/tripo/rig_lp.glb', face: TRIPO_FACE_DEG, lib: 'anim_tripo_v4_nu_lp', retarget: true },
  // Kiếm tu nữ bản thường (`?chr=hi`, 02/12): HD v3.1 từ cùng concept với nữ lp, thay rig v03 cũ; clip như `nulp`.
  nu: { file: 'chr_v4_nu/tripo/rig_hd.glb', face: TRIPO_FACE_DEG, lib: 'anim_tripo_v4_nu', retarget: true },
} as const;

/** Clip riêng của Lâm Thồn (GLB retarget của Tripo: cây xương cùng tên, không skin): dựng `Source` giả để `samplePose` đọc thẳng theo tên xương, không cần retargetFrame. */
async function loadLtExtra(io: NodeIO, srcRoot: string, game: string, base: Source): Promise<{ source: Source; anim: import('@gltf-transform/core').Animation }> {
  // `base` = rig Lâm Thồn cũ (khung của các clip riêng); retarget sang rig mới ở nơi gọi
  const file = path.join(srcRoot, '3d/nhan-vat/chr_lam_thon/tripo/clips', LT_EXTRA_CLIPS[game]!);
  const doc = await io.read(file);
  const byName = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
  const joints = base.rig.names.map((n) => byName.get(n) as GNode);
  const miss = base.rig.names.filter((_, i) => !joints[i]);
  if (miss.length) throw new Error(`clip ${game}: thiếu xương ${miss.slice(0, 4).join(', ')}`);
  const anim = doc.getRoot().listAnimations()[0];
  if (!anim) throw new Error(`clip ${game}: không có animation`);
  return { source: { doc, joints, rig: base.rig, ...(base.yaw ? { yaw: base.yaw } : {}) }, anim };
}

async function loadKtExtra(io: NodeIO, srcRoot: string, game: string, base: Source, nu = false): Promise<{ source: Source; anim: import('@gltf-transform/core').Animation }> {
  const doc = await io.read(path.join(srcRoot, '3d/nhan-vat', nu ? 'chr_v4_nu' : 'chr_v4_nam', 'tripo/clips', (nu ? NU_EXTRA_CLIPS : KT_EXTRA_CLIPS)[game]!.file));
  const byName = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
  const joints = base.rig.names.map((n) => byName.get(n) as GNode);
  const miss = base.rig.names.filter((_, i) => !joints[i]);
  if (miss.length) throw new Error(`clip ${game}: thiếu xương ${miss.slice(0, 4).join(', ')}`);
  const anim = doc.getRoot().listAnimations()[0];
  if (!anim) throw new Error(`clip ${game}: không có animation`);
  return { source: { doc, joints, rig: base.rig, ...(base.yaw ? { yaw: base.yaw } : {}) }, anim };
}

export interface BuildResult {
  report: string[];
}

export async function buildChrV4(opts: { srcRoot: string; outDir: string; clipsPath: string; infoPath?: string; list?: boolean }): Promise<BuildResult> {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); // rig/clip Tripo có thể nén meshopt
  await MeshoptDecoder.ready;
  const report: string[] = [];
  const infoAll: Record<string, Record<string, Record<string, number | boolean>>> = {};
  const clipsFile = opts.list ? null : (JSON.parse(fs.readFileSync(opts.clipsPath, 'utf8')) as ClipsFile);
  fs.mkdirSync(opts.outDir, { recursive: true });
  // Mọi nhóm: rig Tripo bake xoay về +Z, clip retarget từ rig v4 nam cũ (`NAM_DONOR`) + clip riêng (Tu Tiên nam, Lâm Thồn, nữ).
  const have = (k: keyof typeof GROUPS): boolean => fs.existsSync(path.join(opts.srcRoot, '3d/nhan-vat', GROUPS[k].file));
  const donorFile = path.join(opts.srcRoot, '3d/nhan-vat/chr_v4_nam/tripo', NAM_DONOR);
  for (const g of (['nam', 'lp', 'lt', 'ltlp', 'nulp', 'nu'] as const).filter(have)) {
    const lt = g === 'lt' || g === 'ltlp'; // Lâm Thồn (thường và low-poly) có thêm clip riêng `LT_EXTRA_CLIPS`
    const G = GROUPS[g];
    const nu = g === 'nu' || g === 'nulp'; // Kiếm tu nữ: thêm clip riêng `NU_EXTRA_CLIPS`
    const src0 = loadSource(await io.read(path.join(opts.srcRoot, '3d/nhan-vat', G.file)), G.face);
    const anims: import('@gltf-transform/core').Animation[] = [];
    const names = anims.map((a) => a.getName());
    if (opts.list) {
      if (g !== 'nam') continue;
      const lister = loadSource(await io.read(donorFile));
      const la = lister.doc.getRoot().listAnimations();
      const groups = new Map<string, number[]>();
      la.forEach((a, i) => {
        const h = clipHash(a);
        groups.set(h, [...(groups.get(h) ?? []), i]);
      });
      report.push(`== nam (nguồn clip): ${la.length} clip, ${groups.size} khác nhau`);
      for (const grp of groups.values()) {
        const nm = la[grp[0]!]!.getName();
        const sug = PROMPT_PREFIX.find(([p]) => nm.startsWith(p.slice(0, 63)))?.[1] ?? '?';
        report.push(`#${grp[0]}${grp.length > 1 ? ' (trùng bit với ' + grp.slice(1).map((x) => '#' + x).join(',') + ')' : ''} ${duration(la[grp[0]!]!).toFixed(2)}s → ${sug}: ${nm}`);
      }
      continue;
    }
    const donor = loadSource(await io.read(donorFile));
    const cfile: ClipsFile = { ...clipsFile!, clips: Object.fromEntries(Object.entries(clipsFile!.clips).map(([k, v]) => [k, { ...v, retargetFrom: 'nam' as const }])) };
    const own = nu ? new Set(Object.keys(NU_EXTRA_CLIPS)) : new Set<string>();
    const chosen = pickMap(cfile, names).filter(([k]) => !own.has(k));
    if (lt) for (const k of Object.keys(LT_EXTRA_CLIPS)) chosen.push([k, -2]);
    if (g === 'lp' || g === 'nam' || nu) for (const [k, v] of Object.entries(KT_EXTRA_CLIPS)) if (!own.has(k) && (g === 'lp' || !v.lpOnly)) chosen.push([k, -3]);
    if (nu) for (const k of own) chosen.push([k, -4]);
    report.push(`== ${g}`);
  const hipIdx = src0.rig.names.indexOf('Hip');
  const rHand = src0.rig.names.indexOf('R_Hand');
  const lHand = src0.rig.names.indexOf('L_Hand');
  const lFoot = src0.rig.names.indexOf('L_Foot');
  const rFoot = src0.rig.names.indexOf('R_Foot');
  if (hipIdx < 0 || rHand < 0 || lFoot < 0) throw new Error('thiếu xương Hip/R_Hand/L_Foot');
  const restQ = src0.rig.q;

  // ---- thư viện clip
  const lib = new Document();
  const buf = lib.createBuffer();
  const scene = lib.createScene('scene');
  const armature = lib.createNode('Armature');
  armature.addChild(copyTree(lib, src0.rig));
  scene.addChild(armature);
  const clipInfo: Record<string, Record<string, number | boolean>> = {};
  const libNodes = new Map<string, GNode>();
  const walk = (n: GNode) => {
    libNodes.set(n.getName(), n);
    n.listChildren().forEach(walk);
  };
  walk(armature);
  /** Khung đầu/cuối từng clip: đo độ lệch tư thế vào/ra của clip Tripo riêng Kiếm tu so với thế thủ (cổng G-khớp). */
  const ends = new Map<string, [Frame, Frame]>();

  for (const [game, e] of chosen) {
    // Rig nguồn của clip riêng (Kiếm tu `KT_RIG`, nữ `NU_RIG`, Lâm Thồn cũ `LT_OLD_RIG`) là rig Tripo mới, CHƯA nướng nhìn +X: phải nướng cùng góc
    // `TRIPO_FACE_DEG` như rig đích (`src0`) để `retargetFrame` tính lệch quay thế giới trong CÙNG một khung. Trước 08/12 nạp không nướng (khung lệch 90°
    // quanh Y): mọi động tác gập/vung của clip riêng quay quanh sai trục (cúi về trước thành nghiêng ngang, tay vặn), clip chung từ `rig_v04.glb` (vốn +Z) không bị.
    const ex =
      e === -2
        ? await loadLtExtra(io, opts.srcRoot, game, loadSource(await io.read(path.join(opts.srcRoot, LT_OLD_RIG)), TRIPO_FACE_DEG))
        : e === -3
          ? await loadKtExtra(io, opts.srcRoot, game, loadSource(await io.read(path.join(opts.srcRoot, KT_RIG)), TRIPO_FACE_DEG))
          : e === -4
            ? await loadKtExtra(io, opts.srcRoot, game, loadSource(await io.read(path.join(opts.srcRoot, NU_RIG)), TRIPO_FACE_DEG), true)
            : undefined;
    const kt = e === -3 ? KT_EXTRA_CLIPS[game] : e === -4 ? NU_EXTRA_CLIPS[game] : undefined;
    const rt = e === -1 ? cfile.clips[game]!.retargetFrom! : undefined;
    let other: Source | undefined = ex?.source; // clip riêng Lâm Thồn: khung của rig cũ → retarget sang rig mới
    if (rt) other = donor;
    if (other && (other.rig.names.length !== src0.rig.names.length || other.rig.names.some((x, i) => x !== src0.rig.names[i]))) throw new Error(`retarget ${game}: bộ xương hai rig không khớp`);
    const src = ex ? ex.anim : rt ? other!.doc.getRoot().listAnimations().find((a) => a.getName() === cfile.clips[game]!.name) : anims[e];
    if (!src) throw new Error(`retarget ${game}: giới ${rt} cũng không có clip "${cfile.clips[game]?.name}"`);
    const t0 = kt?.from ?? 0;
    const D = (kt?.to ?? duration(src!)) - t0;
    const loop = LOOP_CLIPS.has(game);
    const fps = FPS_BY_CLIP[game] ?? FPS_DEFAULT;
    const n = Math.round(D * fps) + (loop ? 0 : 1);
    let frames: Frame[] = [];
    for (let i = 0; i < n; i++)
      frames.push(other ? retargetFrame(other.rig, src0.rig, samplePose(other, src!, t0 + Math.min(D, i / fps), hipIdx), hipIdx) : samplePose(src0, src!, Math.min(D, i / fps), hipIdx));
    if (cfile.clips[game]?.reverse) frames.reverse();
    if (kt?.noRoot) frames = frames.map((f, _i, all) => lockHipHorizontal(src0.rig, f, all[0]!, hipIdx));
    const seam = qangle(frames[0]!.q[hipIdx]!, frames[n - 1]!.q[hipIdx]!); // chỉ để in; số liệu đầy đủ ở V0
    if (loop) frames = closeLoop(frames, Math.max(6, Math.round(n * 0.25)));

    // số liệu từ FK: tốc độ chân chạm đất, khoảnh khắc đánh
    const W = frames.map((f) => forward(src0.rig, f.q, src0.rig.t.map((t, i) => (i === hipIdx ? f.hip : t))));
    let refSpeed = 0;
    let cnt = 0;
    const minY = Math.min(...W.flatMap((w) => [w.Wp[lFoot]![1]!, w.Wp[rFoot]![1]!]));
    for (const foot of [lFoot, rFoot])
      for (let i = 1; i < n; i++) {
        const a = W[i - 1]!.Wp[foot]!;
        const b = W[i]!.Wp[foot]!;
        if (a[1]! < minY + 0.03 && b[1]! < minY + 0.03) {
          refSpeed += Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) * fps;
          cnt++;
        }
      }
    refSpeed = cnt ? refSpeed / cnt : 0;
    // Số lần bàn chân chạm đất mỗi vòng (clip lặp): cả hai chân, đếm chuyển từ trên sát đất xuống.
    let steps = 0;
    for (const foot of [lFoot, rFoot])
      for (let i = 0; i < n; i++) {
        const prev = W[(i + n - 1) % n]!.Wp[foot]![1]! < minY + 0.03;
        if (!prev && W[i]!.Wp[foot]![1]! < minY + 0.03) steps++;
      }
    let hitAt: number | undefined;
    if (HIT_CLIPS.has(game)) {
      const hands = TWO_HAND_HITS.has(game) ? [rHand, lHand] : [rHand];
      const hitMin = e === -3 ? (KT_EXTRA_CLIPS[game]?.hitMin ?? 0) : 0;
      let best = -1;
      for (let i = 2; i < n - 2; i++) {
        if (i / fps < D * 0.15 || i / fps < hitMin) continue;
        let sp = 0;
        for (const h of hands) {
          const a = W[i - 1]!.Wp[h]!;
          const b = W[i + 1]!.Wp[h]!;
          const hipA = W[i - 1]!.Wp[hipIdx]!;
          const hipB = W[i + 1]!.Wp[hipIdx]!;
          sp = Math.max(sp, Math.hypot(b[0]! - hipB[0]! - (a[0]! - hipA[0]!), b[1]! - hipB[1]! - (a[1]! - hipA[1]!), b[2]! - hipB[2]! - (a[2]! - hipA[2]!)) * fps * 0.5);
        }
        if (sp > best) {
          best = sp;
          hitAt = i / fps;
        }
      }
    }

    ends.set(game, [frames[0]!, frames[n - 1]!]);
    const anim = lib.createAnimation(game);
    const times = new Float32Array(n).map((_, i) => i / fps);
    const tin = lib.createAccessor().setArray(times).setType('SCALAR').setBuffer(buf);
    let kept = 0;
    for (let b = 0; b < src0.rig.names.length; b++) {
      const moving = frames.some((f) => qangle(f.q[b]!, restQ[b]!) > REST_EPS_DEG);
      if (moving) {
        const arr = new Float32Array(n * 4);
        frames.forEach((f, k) => arr.set(qnorm(f.q[b]!), k * 4));
        const out = lib.createAccessor().setArray(arr).setType('VEC4').setBuffer(buf);
        const s = lib.createAnimationSampler().setInput(tin).setOutput(out).setInterpolation('LINEAR');
        anim.addSampler(s);
        anim.addChannel(lib.createAnimationChannel().setTargetNode(libNodes.get(src0.rig.names[b]!)!).setTargetPath('rotation').setSampler(s));
        kept++;
      }
    }
    const harr = new Float32Array(n * 3);
    frames.forEach((f, k) => harr.set(f.hip, k * 3));
    const hout = lib.createAccessor().setArray(harr).setType('VEC3').setBuffer(buf);
    const hs = lib.createAnimationSampler().setInput(tin).setOutput(hout).setInterpolation('LINEAR');
    anim.addSampler(hs);
    anim.addChannel(lib.createAnimationChannel().setTargetNode(libNodes.get('Hip')!).setTargetPath('translation').setSampler(hs));
    const info = { duration: +(n / fps).toFixed(3), loop, fps, refSpeed: +refSpeed.toFixed(3), ...(loop && refSpeed > 0.2 ? { steps } : {}), ...(hitAt !== undefined ? { hitAt: +hitAt.toFixed(3) } : {}), ...(ex ? { own: true } : {}) };
    clipInfo[game] = info;
    anim.setExtras(info);
    report.push(`${game}: ${rt ? `retarget từ ${rt}` : '#' + e} ${D.toFixed(2)}s ${n} khung ${fps}fps, ${kept} track quay${loop ? `, khép vòng (seam gốc ${seam.toFixed(1)}° Hip)` : ''}${hitAt !== undefined ? `, hitAt ${hitAt.toFixed(2)}s` : ''}${refSpeed ? `, refSpeed ${refSpeed.toFixed(2)}` : ''}`);
  }
  // G-khớp: độ lệch quay trung bình (độ, mọi xương) của khung đầu/cuối clip đánh Tripo riêng Kiếm tu so với khung đầu thế thủ của thư viện
  const stance = ends.get('base_guard')?.[0];
  if (stance)
    for (const [game, [f0, f1]] of ends) {
      if (!(game in KT_EXTRA_CLIPS) || !HIT_CLIPS.has(game)) continue;
      const dev = (f: Frame) => f.q.reduce((a, q, b) => a + qangle(q, stance.q[b]!), 0) / f.q.length;
      report.push(`  G-khớp ${game}: vào ${dev(f0).toFixed(1)}°, ra ${dev(f1).toFixed(1)}° so với base_guard${nu ? ' (nữ)' : ''}`);
    }
  fs.mkdirSync(opts.outDir, { recursive: true });
  await io.write(path.join(opts.outDir, `${G.lib}.glb`), lib);
    infoAll[g] = clipInfo;


    for (const a of anims) a.dispose();
    // model của mọi nhóm do chr-tripo-model.ts dựng (xoay +Z, giảm lưới)
  }
  if (opts.infoPath && !opts.list)
    fs.writeFileSync(opts.infoPath, JSON.stringify({ _doc: 'Sinh bởi tools/asset-pipeline/src/chr-v4.ts, đừng sửa tay. hitAt/refSpeed ở tỉ lệ model gốc (cao ~0,98 m).', clips: infoAll }, null, 2) + '\n');
  return { report };
}

export function findSourceRoot(): string {
  const c = [process.env.DTL_ASSET_SOURCE, path.resolve(ROOT, '../dtl-asset-source')].filter(Boolean) as string[];
  const hit = c.find((p) => fs.existsSync(path.join(p, '3d/nhan-vat/chr_v4_nam/tripo/rig_v02.glb')));
  if (!hit) throw new Error('không thấy thư mục nguồn chứa 3d/nhan-vat/chr_v4_nam/tripo/rig_v02.glb (đặt DTL_ASSET_SOURCE)');
  return hit;
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const list = process.argv.includes('--list');
  const r = await buildChrV4({
    srcRoot: findSourceRoot(),
    outDir: path.join(ROOT, 'assets/build/raw'),
    clipsPath: path.join(ROOT, 'tools/asset-pipeline/data/chr-v4-clips.json'),
    infoPath: path.join(ROOT, 'apps/client/src/game/character/tripoV4Clips.json'),
    list,
  });
  console.log(r.report.map((l) => '[chr-v4] ' + l).join('\n'));
}
