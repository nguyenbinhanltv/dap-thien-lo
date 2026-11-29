// Nhân vật v4 (Tripo, bộ xương 78 xương kiểu Tripo): dựng GLB thô cho pipeline từ hai file người dùng sinh trên Tripo.
//   pnpm --filter @dtl/asset-pipeline run chr-v4            → assets/build/raw/{chr_v4_nam,chr_v4_nu,anim_tripo_v4}.glb
//   pnpm --filter @dtl/asset-pipeline run chr-v4 -- --list  → liệt kê clip khác nhau (gộp bản trùng bit) và gợi ý ánh xạ theo tiền tố prompt
// Sau đó: pnpm assets:optimize --only chr_v4_nam (nu, anim_tripo_v4), pnpm assets:push.
// Nguồn: <DTL_ASSET_SOURCE>/3d/nhan-vat/chr_v4_nam/tripo/rig_v01.glb (có clip) và chr_v4_nu/tripo/rig_v01.glb (chỉ rig); ánh xạ clip:
// tools/asset-pipeline/data/chr-v4-clips.json. Xem docs/handbook/chr-v4.md.
//
// Việc làm:
//  1. Nam: bỏ clip, giữ lưới + skin gốc. Nữ: "đóng lại" khung xương theo quay cục bộ của nam (dịch cục bộ tính lại cho đúng vị trí
//     khớp của nữ, ma trận bind tính lại) → mọi clip của nam áp thẳng lên nữ, không cần retarget lúc chạy. Lưới nữ không đổi.
//  2. anim_tripo_v4: cây xương trần (không mesh) + clip chọn lọc, đặt tên theo tên clip game, lấy mẫu lại (30 fps, idle 15 fps),
//     chỉ quay (+ dịch của Hip), bỏ track trùng thế nghỉ, khép vòng cho clip lặp, extras {loop, fps, hitAt, refSpeed}.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { ROOT } from './config.js';
import { type Q, type V, type Rig, forward, inverseRigid, qangle, qinv, qnorm, qrot, qslerp, vlerp, vsub } from './chr-v4-math.js';

/** Mở đầu prompt Tripo → tên clip game (gợi ý khi `--list`). */
export const PROMPT_PREFIX: Array<[string, string]> = [
  ['Relaxed standing idle', 'idle'],
  ['Combat ready stance', 'idle_combat'],
  ['Calm walk cycle', 'walk'],
  ['Fast martial artist run', 'run'],
  ['Start in combat stance with right hand gripping', 'attack|attack_2'],
  ['Start in combat stance, small leap upward raising', 'attack_3'],
  ['Start in combat stance, bring left hand up forming a two-finger', 'cast'],
  ['Start in combat stance, quick compact forward roll', 'dodge'],
  ['Start in combat stance, small flinch', 'hit_light'],
  ['Start in combat stance, heavy hit to the chest', 'hit_heavy'],
  ['Start in combat stance, struck fatally', 'death'],
  ['Standing vertical jump', 'jump'],
  ['Seated in lotus', 'meditate'],
  ['Standing balanced on a narrow flying sword', 'fly_idle'],
  ['Start relaxed standing, reach right hand over the left hip', 'draw'],
  ['Start in combat stance holding an invisible sword, flick the bl', 'sheathe'],
  ['Start relaxed standing, bring right fist into the open left palm', 'emote_bow'],
];

/** Clip lặp (khép vòng) và clip có khoảnh khắc đánh (hitAt). */
export const LOOP_CLIPS = new Set(['idle', 'idle_combat', 'walk', 'run', 'fly_idle', 'meditate']);
export const HIT_CLIPS = new Set(['attack', 'attack_2', 'attack_3', 'cast']);
const FPS_DEFAULT = 30;
const FPS_BY_CLIP: Record<string, number> = { idle: 15 };
/** Track quay chỉ giữ khi lệch thế nghỉ quá ngưỡng này (độ). */
const REST_EPS_DEG = 0.02;

export interface ClipEntry {
  /** Chỉ số trong danh sách clip của file nam (bản đầu của nhóm trùng bit). */
  index: number;
  /** Tên đầy đủ của clip lúc chọn; lệch tên (file đã đổi thứ tự) thì dừng với lỗi. */
  name: string;
}
export interface ClipsFile {
  clips: Record<string, ClipEntry>;
  note?: string;
}

interface Source {
  doc: Document;
  joints: GNode[];
  rig: Rig;
}

function loadSource(doc: Document): Source {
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
  return { doc, joints, rig };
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

/** Lấy mẫu một clip nguồn tại t (giây): quay mọi xương + dịch Hip. */
function samplePose(src: Source, anim: import('@gltf-transform/core').Animation, t: number, hipIdx: number): Frame {
  const q = src.rig.q.map((x) => x) as Q[];
  let hip = src.rig.t[hipIdx];
  for (const ch of anim.listChannels()) {
    const j = src.joints.indexOf(ch.getTargetNode() as GNode);
    if (j < 0) continue;
    if (ch.getTargetPath() === 'rotation') q[j] = sampleChannel(ch, t, 4) as Q;
    else if (ch.getTargetPath() === 'translation' && j === hipIdx) hip = sampleChannel(ch, t, 3) as V;
  }
  return { q, hip: hip! };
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

export function pickMap(clipsFile: ClipsFile, names: string[]): Array<[string, ClipEntry]> {
  const out: Array<[string, ClipEntry]> = [];
  for (const [game, e] of Object.entries(clipsFile.clips)) {
    if (names[e.index] !== e.name) {
      throw new Error(`clips.json: clip "${game}" trỏ chỉ số ${e.index} nhưng tên là "${names[e.index]}" (đã ghi "${e.name}"). File GLB đã đổi, chạy --list để chọn lại.`);
    }
    out.push([game, e]);
  }
  return out;
}

/** Dựng lại nữ trên quay cục bộ của nam (xem đầu file). Trả về hip dịch cục bộ mới để kiểm tra. */
export function rebindToRig(female: Source, male: Rig): void {
  const fr = female.rig;
  if (fr.names.join() !== male.names.join()) throw new Error('hai model khác cây xương, không đóng lại được');
  const own = forward(fr, fr.q, fr.t); // vị trí khớp thật của nữ
  const mWq = forward(male, male.q, male.t).Wq; // quay thế giới của nam (chuỗi quay cục bộ của nam)
  const ibm: number[] = [];
  for (let i = 0; i < fr.names.length; i++) {
    const p = fr.parent[i];
    const newT: V = p! < 0 ? own.Wp[i]! : qrot(qinv(mWq[p!]!), vsub(own.Wp[i]!, own.Wp[p!]!));
    female.joints[i]!.setRotation(male.q[i]!).setTranslation(newT);
    ibm.push(...inverseRigid(mWq[i]!, own.Wp[i]!));
  }
  const skin = female.doc.getRoot().listSkins()[0];
  skin!.getInverseBindMatrices()!.setArray(new Float32Array(ibm));
  fr.q = male.q.map((q) => q);
  fr.t = female.joints.map((j) => j.getTranslation() as V);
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

export interface BuildResult {
  report: string[];
}

export async function buildChrV4(opts: { srcRoot: string; outDir: string; clipsPath: string; infoPath?: string; list?: boolean }): Promise<BuildResult> {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const nam = path.join(opts.srcRoot, '3d/nhan-vat/chr_v4_nam/tripo/rig_v01.glb');
  const nu = path.join(opts.srcRoot, '3d/nhan-vat/chr_v4_nu/tripo/rig_v01.glb');
  const report: string[] = [];
  const male = loadSource(await io.read(nam));
  const anims = male.doc.getRoot().listAnimations();
  const names = anims.map((a) => a.getName());

  if (opts.list) {
    const groups = new Map<string, number[]>();
    anims.forEach((a, i) => {
      const h = clipHash(a);
      groups.set(h, [...(groups.get(h) ?? []), i]);
    });
    for (const g of groups.values()) {
      const nm = names[g[0]!];
      const sug = PROMPT_PREFIX.find(([p]) => nm!.startsWith(p.slice(0, 63)))?.[1] ?? '?';
      report.push(`#${g[0]}${g.length > 1 ? ' (trùng bit với ' + g.slice(1).map((x) => '#' + x).join(',') + ')' : ''} ${duration(anims[g[0]!]!).toFixed(2)}s → ${sug}: ${nm}`);
    }
    return { report };
  }

  const clipsFile = JSON.parse(fs.readFileSync(opts.clipsPath, 'utf8')) as ClipsFile;
  const chosen = pickMap(clipsFile, names);
  const hipIdx = male.rig.names.indexOf('Hip');
  const rHand = male.rig.names.indexOf('R_Hand');
  const lHand = male.rig.names.indexOf('L_Hand');
  const lFoot = male.rig.names.indexOf('L_Foot');
  const rFoot = male.rig.names.indexOf('R_Foot');
  if (hipIdx < 0 || rHand < 0 || lFoot < 0) throw new Error('thiếu xương Hip/R_Hand/L_Foot');
  const restQ = male.rig.q;

  // ---- thư viện clip
  const lib = new Document();
  const buf = lib.createBuffer();
  const scene = lib.createScene('scene');
  const armature = lib.createNode('Armature');
  armature.addChild(copyTree(lib, male.rig));
  scene.addChild(armature);
  const clipInfo: Record<string, Record<string, number | boolean>> = {};
  const libNodes = new Map<string, GNode>();
  const walk = (n: GNode) => {
    libNodes.set(n.getName(), n);
    n.listChildren().forEach(walk);
  };
  walk(armature);

  for (const [game, e] of chosen) {
    const src = anims[e.index];
    const D = duration(src!);
    const loop = LOOP_CLIPS.has(game);
    const fps = FPS_BY_CLIP[game] ?? FPS_DEFAULT;
    const n = Math.round(D * fps) + (loop ? 0 : 1);
    let frames: Frame[] = [];
    for (let i = 0; i < n; i++) frames.push(samplePose(male, src!, Math.min(D, i / fps), hipIdx));
    const seam = qangle(frames[0]!.q[hipIdx]!, frames[n - 1]!.q[hipIdx]!); // chỉ để in; số liệu đầy đủ ở V0
    if (loop) frames = closeLoop(frames, Math.max(6, Math.round(n * 0.25)));

    // số liệu từ FK: tốc độ chân chạm đất, khoảnh khắc đánh
    const W = frames.map((f) => forward(male.rig, f.q, male.rig.t.map((t, i) => (i === hipIdx ? f.hip : t))));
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
      const hands = game === 'cast' ? [rHand, lHand] : [rHand];
      let best = -1;
      for (let i = 2; i < n - 2; i++) {
        if (i / fps < D * 0.15) continue;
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

    const anim = lib.createAnimation(game);
    const times = new Float32Array(n).map((_, i) => i / fps);
    const tin = lib.createAccessor().setArray(times).setType('SCALAR').setBuffer(buf);
    let kept = 0;
    for (let b = 0; b < male.rig.names.length; b++) {
      const moving = frames.some((f) => qangle(f.q[b]!, restQ[b]!) > REST_EPS_DEG);
      if (moving) {
        const arr = new Float32Array(n * 4);
        frames.forEach((f, k) => arr.set(qnorm(f.q[b]!), k * 4));
        const out = lib.createAccessor().setArray(arr).setType('VEC4').setBuffer(buf);
        const s = lib.createAnimationSampler().setInput(tin).setOutput(out).setInterpolation('LINEAR');
        anim.addSampler(s);
        anim.addChannel(lib.createAnimationChannel().setTargetNode(libNodes.get(male.rig.names[b]!)!).setTargetPath('rotation').setSampler(s));
        kept++;
      }
    }
    const harr = new Float32Array(n * 3);
    frames.forEach((f, k) => harr.set(f.hip, k * 3));
    const hout = lib.createAccessor().setArray(harr).setType('VEC3').setBuffer(buf);
    const hs = lib.createAnimationSampler().setInput(tin).setOutput(hout).setInterpolation('LINEAR');
    anim.addSampler(hs);
    anim.addChannel(lib.createAnimationChannel().setTargetNode(libNodes.get('Hip')!).setTargetPath('translation').setSampler(hs));
    const info = { duration: +(n / fps).toFixed(3), loop, fps, refSpeed: +refSpeed.toFixed(3), ...(loop && refSpeed > 0.2 ? { steps } : {}), ...(hitAt !== undefined ? { hitAt: +hitAt.toFixed(3) } : {}) };
    clipInfo[game] = info;
    anim.setExtras(info);
    report.push(`${game}: #${e.index} ${D.toFixed(2)}s ${n} khung ${fps}fps, ${kept} track quay${loop ? `, khép vòng (seam gốc ${seam.toFixed(1)}° Hip)` : ''}${hitAt !== undefined ? `, hitAt ${hitAt.toFixed(2)}s` : ''}${refSpeed ? `, refSpeed ${refSpeed.toFixed(2)}` : ''}`);
  }
  fs.mkdirSync(opts.outDir, { recursive: true });
  await io.write(path.join(opts.outDir, 'anim_tripo_v4.glb'), lib);
  if (opts.infoPath) fs.writeFileSync(opts.infoPath, JSON.stringify({ _doc: 'Sinh bởi tools/asset-pipeline/src/chr-v4.ts, đừng sửa tay. hitAt/refSpeed ở tỉ lệ model gốc (cao ~0,98 m).', clips: clipInfo }, null, 2) + '\n');

  // ---- nam: bỏ clip
  const maleRig: Rig = { ...male.rig, q: male.rig.q.map((q) => q), t: male.rig.t.map((t) => t) };
  for (const a of anims) a.dispose();
  for (const n of male.doc.getRoot().listNodes()) if (n.getMesh()) n.setName('body');
  await io.write(path.join(opts.outDir, 'chr_v4_nam.glb'), male.doc);

  // ---- nữ: đóng lại khung xương
  const female = loadSource(await io.read(nu));
  for (const a of female.doc.getRoot().listAnimations()) a.dispose();
  const before = forward(female.rig, female.rig.q, female.rig.t).Wp;
  rebindToRig(female, maleRig);
  const after = forward(female.rig, female.rig.q, female.rig.t).Wp;
  let drift = 0;
  before.forEach((p, i) => (drift = Math.max(drift, Math.hypot(p[0] - after[i]![0]!, p[1] - after[i]![1]!, p[2] - after[i]![2]!))));
  report.push(`nữ: đóng lại theo quay xương của nam, lệch vị trí khớp tối đa ${drift.toExponential(1)} m`);
  for (const n of female.doc.getRoot().listNodes()) if (n.getMesh()) n.setName('body');
  await io.write(path.join(opts.outDir, 'chr_v4_nu.glb'), female.doc);
  return { report };
}

export function findSourceRoot(): string {
  const c = [process.env.DTL_ASSET_SOURCE, path.resolve(ROOT, '../dtl-asset-source')].filter(Boolean) as string[];
  const hit = c.find((p) => fs.existsSync(path.join(p, '3d/nhan-vat/chr_v4_nam/tripo/rig_v01.glb')));
  if (!hit) throw new Error('không thấy thư mục nguồn chứa 3d/nhan-vat/chr_v4_nam/tripo/rig_v01.glb (đặt DTL_ASSET_SOURCE)');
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
