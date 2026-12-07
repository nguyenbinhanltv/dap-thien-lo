import { describe, expect, it, vi } from 'vitest';
import { SKILLS } from '@dtl/content';
import { IkRig, type PoseVec, probeClip } from './ikpose';
import { buildMixamoFixture, fixtureMoves, holdClip } from './mixamoFixture';
import { BASIC_HIT } from './skillClips';
import { overlayWeight, SkinnedCharacter } from './skinned';
import type { AnimState, CharacterView } from './view';
import { FX_LEAD, moveOf, releaseAt, SkillPoses } from '../combat/skillPose';

const dist = (a: PoseVec, b: PoseVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const STILL: AnimState = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };
const RUN: AnimState = { ...STILL, speed: 6 };

describe('động tác perform của chiêu (07/12: chỉ đòn thường, clip Tripo)', () => {
  it('chuỗi đòn thường → phi_kiem / phi_kiem_2 / phi_kiem_3; chiêu khác không có động tác (sân khấu phát clip mượn qua clipApi)', () => {
    const phi = SKILLS.find((s) => s.id === 'skl_phi_kiem')!;
    expect([0, 1, 2, 3].map((n) => moveOf(phi, n))).toEqual(['phi_kiem', 'phi_kiem_2', 'phi_kiem_3', 'phi_kiem']);
    expect(moveOf(phi)).toBe('phi_kiem');
    expect(releaseAt(phi)).toBe(BASIC_HIT);
    for (const s of SKILLS.filter((x) => !x.combo)) {
      expect(moveOf(s), s.id).toBeUndefined();
      expect(releaseAt(s), s.id).toBe(0);
    }
  });
});

/** Đòn thường giả (thay clip `attack` Tripo đã cắt): tay phải đâm về trước, tấn bộ rộng; khung trúng `BASIC_HIT`. */
const STRIKE_FOOT_R: PoseVec = [-0.25, 0, 0.2];

/** Nhân vật fixture có clip nền: đứng (tư thế nghỉ tay buông) và chạy (bước dài), cùng thư viện động tác đòn thường. */
function makeChar() {
  const scene = buildMixamoFixture({ mesh: true });
  const rig = IkRig.from(scene)!;
  const idle = holdClip(rig, 'idle', 1, { handR: [-0.25, -0.05, 0.02], handL: [0.25, -0.05, 0.02] });
  const run = holdClip(rig, 'run', 1, { footR: [-0.1, 0.05, 0.3], footL: [0.1, 0, -0.3], handR: [-0.3, -0.1, -0.15], handL: [0.3, -0.1, 0.15] });
  const atk = (id: string, duration: number) => ({
    def: { id, duration, hit: [BASIC_HIT, BASIC_HIT + 0.16] as [number, number] },
    clip: holdClip(rig, `move_${id}`, duration, { footR: STRIKE_FOOT_R, footL: [0.2, 0, -0.15], handR: [-0.05, 0.35, 0.5], handL: [0.3, 0, 0.1] }),
  });
  const moves = fixtureMoves(rig, [atk('phi_kiem', 0.8), atk('phi_kiem_2', 0.8), atk('phi_kiem_3', 1)]);
  const ch = new SkinnedCharacter({ scene, clips: [idle, run], clipMap: { idle: 'idle', run: 'run' }, height: 1.75, refSpeed: 5, performs: moves });
  return { ch, rig, moves };
}

const step = (ch: SkinnedCharacter, a: AnimState, secs: number) => {
  for (let t = 0; t < secs - 1e-9; t += 1 / 60) ch.update(1 / 60, a);
};

describe('SkinnedCharacter.perform', () => {
  it('trọng số đè: mixer lấy trung bình nên b/(1−b) cho đúng b phần động tác', () => {
    for (const b of [0.1, 0.5, 0.9]) expect(overlayWeight(b) / (1 + overlayWeight(b))).toBeCloseTo(b, 6);
    expect(overlayWeight(0)).toBe(0);
    expect(overlayWeight(1)).toBeGreaterThan(100);
  });

  it('đứng yên: cả người theo động tác lúc ra đòn', () => {
    const { ch, rig, moves } = makeChar();
    step(ch, STILL, 0.3);
    const def = moves.get('phi_kiem_3')!.def;
    expect(ch.perform('phi_kiem_3')).toBe(true);
    expect(ch.performing('phi_kiem_3')).toBe(true);
    const n = Math.round((def.hit![0] + 0.2) * 60);
    for (let i = 0; i < n; i++) ch.update(1 / 60, STILL);
    const got = rig.probe();
    const want = probeClip(rig, moves.get('phi_kiem_3')!.full, n / 60);
    expect(dist(got.handR, want.handR)).toBeLessThan(0.02);
    expect(dist(got.footR, want.footR)).toBeLessThan(0.02);
    // Hết clip thì về nền.
    step(ch, STILL, def.duration);
    expect(ch.performing('phi_kiem_3')).toBe(false);
    expect(dist(rig.probe().handR, [-0.25, -0.05, 0.02])).toBeLessThan(0.02);
    ch.dispose();
  });

  it('đang chạy: chân theo clip chạy, tay theo động tác', () => {
    const { ch, rig, moves } = makeChar();
    step(ch, RUN, 0.4);
    ch.perform('phi_kiem');
    const t = BASIC_HIT + 0.2;
    step(ch, RUN, t);
    const got = rig.probe();
    expect(dist(got.footR, [-0.1, 0.05, 0.3])).toBeLessThan(0.02);
    const want = probeClip(rig, moves.get('phi_kiem')!.upper, t);
    // Thân trên theo động tác so với vai.
    expect(Math.abs(Math.hypot(...got.handLFromShoulder) - Math.hypot(...want.handLFromShoulder))).toBeLessThan(0.02);
    ch.dispose();
  });

  it('không ra đòn khi trên không / ngự kiếm / chết; bay lên giữa chừng thì tắt', () => {
    const { ch } = makeChar();
    for (const a of [
      { ...STILL, airborne: true },
      { ...STILL, flying: true },
      { ...STILL, dead: true },
    ]) {
      step(ch, a, 0.1);
      expect(ch.perform('phi_kiem')).toBe(true);
      expect(ch.performing('phi_kiem')).toBe(false);
    }
    step(ch, STILL, 0.3);
    ch.perform('phi_kiem_3');
    step(ch, STILL, 0.1);
    expect(ch.performing('phi_kiem_3')).toBe(true);
    step(ch, { ...STILL, airborne: true }, 0.15);
    expect(ch.performing('phi_kiem_3')).toBe(false);
    ch.dispose();
  });

  it('xếp lịch rồi hủy trước lúc ra đòn (chú bị phá)', () => {
    const { ch } = makeChar();
    step(ch, STILL, 0.1);
    ch.perform('phi_kiem_3', { delay: 0.5 });
    expect(ch.performing('phi_kiem_3')).toBe(true);
    step(ch, STILL, 0.3);
    ch.cancelPerform();
    step(ch, STILL, 0.5);
    expect(ch.performing('phi_kiem_3')).toBe(false);
    // Hủy sau lúc ra đòn thì để chạy hết.
    ch.perform('phi_kiem_3');
    step(ch, STILL, BASIC_HIT + 0.05);
    ch.cancelPerform();
    step(ch, STILL, 0.2);
    expect(ch.performing('phi_kiem_3')).toBe(true);
    ch.dispose();
  });

  it('động tác không có trong thư viện thì trả false (gọi attack thay)', () => {
    const { ch } = makeChar();
    expect(ch.perform('khong_co')).toBe(false);
    ch.dispose();
  });
});

describe('SkillPoses (khớp động tác với FX)', () => {
  const fake = () => {
    const calls: { pose: string; o?: Record<string, unknown> }[] = [];
    let current = '';
    const m = {
      attack: vi.fn(),
      perform: (pose: string, o?: Record<string, unknown>) => {
        calls.push({ pose, o });
        current = pose;
        return true;
      },
      performing: (p: string) => p === current,
      cancelPerform: vi.fn(),
    } as unknown as CharacterView;
    return { m, calls };
  };
  const phi = SKILLS.find((s) => s.fx === 'sword')!;

  it('đòn của mình: vào thế khi bấm; FX về sớm thì giữ hiệu ứng tới lúc ra đòn', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    sp.predict(m, phi, 1000);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.pose).toBe('phi_kiem');
    // Thời gian lấy từ dữ liệu chiêu, không viết cứng trong code.
    expect((calls[0]!.o as { timing?: { hitAt: number[] } }).timing?.hitAt).toEqual([phi.combo!.hits[0]!.hitAt]);
    const hold = sp.onFx('sword', m, true, 1060);
    expect(hold).toBeCloseTo(releaseAt(phi) - 0.06, 5);
    expect(sp.holdLeft(1060)).toBeCloseTo(hold, 5);
    expect(calls.length).toBe(1);
    // FX về sau lúc ra đòn: phát ngay, không chạy lại động tác.
    sp.predict(m, phi, 5000);
    expect(sp.onFx('sword', m, true, 5000 + releaseAt(phi) * 1000 + 50)).toBe(0);
    expect(calls.length).toBe(2);
  });

  it('người khác: bắt đầu gần lúc ra đòn; chiêu không có động tác hoặc model khối thì attack()', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    expect(sp.onFx('sword', m, false, 0)).toBe(0);
    expect(calls[0]!.pose).toBe('phi_kiem');
    expect(calls[0]!.o?.from).toBeCloseTo(releaseAt(phi) - FX_LEAD, 6);
    // chiêu thường (không chuỗi): không có động tác perform, model gọi attack() (sân khấu đè clip mượn qua clipApi)
    sp.onFx('slash', m, false, 0);
    expect(calls).toHaveLength(1);
    expect(m.attack).toHaveBeenCalledTimes(1);
    const block = { attack: vi.fn() } as unknown as CharacterView;
    sp.onFx('rain', block, false, 0);
    sp.onFx('heal', block, false, 0);
    expect(block.attack).toHaveBeenCalledTimes(1);
  });

  it('niệm chú: chiêu niệm không có động tác perform nên không xếp lịch; FX tới thì attack(); chú phá thì hủy', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    const thunder = SKILLS.find((s) => s.cast > 0)!;
    sp.onCast(m, thunder.id, 1.2);
    expect(calls.length).toBe(0);
    sp.onFx(thunder.fx, m, false, 0);
    expect(calls.length).toBe(0);
    expect(m.attack).toHaveBeenCalledTimes(1);
    sp.onCastEnd(m);
    expect(m.cancelPerform).toHaveBeenCalled();
  });

  it('FX cast không có id chiêu hoặc id lạ: không xếp lịch (không đoán theo thời lượng)', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    const thunder = SKILLS.find((s) => s.cast > 0)!;
    sp.onCast(m, undefined, thunder.cast);
    sp.onCast(m, 'skl_khong_co', thunder.cast);
    expect(calls.length).toBe(0);
  });
  it('đòn liên hoàn: bấm lặp trong cửa sổ thì đòn 1 → 2 → 3 (đòn 3 đẩy lùi), hết cửa sổ về đòn 1', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    const combos = () => calls.map((c) => c.o?.combo);
    sp.predict(m, phi, 1000);
    sp.predict(m, phi, 2050);
    sp.predict(m, phi, 3100);
    sp.predict(m, phi, 4150);
    expect(combos()).toEqual([0, 1, 2, 0]);
    sp.predict(m, phi, 4150 + (phi.combo!.window + 0.5) * 1000);
    expect(combos()[4]).toBe(0);
    expect((calls[2]!.o?.timing as { kb: boolean }).kb).toBe(true);
  });

  it('gửi lặp trong lúc còn khóa của đòn (đòn chuỗi khóa 0,42 s) không dự đoán lại: không khởi động lại động tác, không tăng đòn liên hoàn', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    for (let t = 1000; t < 1300; t += 100) sp.predict(m, phi, t);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.o?.combo).toBe(0);
    // Hết khóa của đòn 1 (0,42 s, trừ dung sai 100 ms) thì đòn kế (đòn 2) mới được đoán; đòn 3 khóa 0,6 s.
    sp.predict(m, phi, 1420);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.o?.combo).toBe(1);
    sp.predict(m, phi, 1840);
    expect(calls).toHaveLength(3);
    expect(calls[2]!.o?.combo).toBe(2);
    sp.predict(m, phi, 2260);
    expect(calls).toHaveLength(3);
    sp.predict(m, phi, 2440);
    expect(calls).toHaveLength(4);
    expect(calls[3]!.o?.combo).toBe(0);
  });

  it('lao người: chỉ chuỗi đánh thường, có mục tiêu, và không vượt chỗ đứng sát', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    sp.predict(m, phi, 1000, 6);
    sp.predict(m, phi, 2050, 6);
    sp.predict(m, phi, 3100, 6);
    sp.predict(m, phi, 5000, 1.5);
    sp.predict(m, phi, 9000);
    const r = calls.map((c) => c.o?.reach as number);
    expect(r[0]).toBeGreaterThan(0);
    expect(r[2]).toBeGreaterThan(r[0]!);
    expect(r[3]).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(r[4]).toBe(0);
  });

  it('FX của người khác mang đòn thứ n', () => {
    const sp = new SkillPoses();
    const { m, calls } = fake();
    sp.onFx('sword', m, false, 0, { n: 2, gap: 5 });
    expect(calls[0]!.pose).toBe('phi_kiem_3');
    expect(calls[0]!.o?.combo).toBe(2);
    expect(calls[0]!.o?.from).toBeGreaterThan(0);
  });
});

describe('dự đoán theo trạng thái thật của model', () => {
  const phi = SKILLS.find((s) => s.fx === 'sword')!;

  it('đang thiền vẫn ra chiêu (server tự dừng thiền): động tác phát, FX về sớm thì giữ tới lúc ra đòn', () => {
    const { ch } = makeChar();
    step(ch, { ...STILL, meditating: true }, 0.3);
    const sp = new SkillPoses();
    sp.predict(ch, phi, 1000);
    expect(ch.performing('phi_kiem')).toBe(true);
    expect(sp.onFx('sword', ch, true, 1050)).toBeGreaterThan(0.1);
    ch.dispose();
  });

  it('trên không / ngự kiếm: không ghi dự đoán, FX về thì phát ngay (không giữ hiệu ứng, không trễ sát thương)', () => {
    for (const a of [
      { ...STILL, airborne: true },
      { ...STILL, flying: true },
    ]) {
      const { ch } = makeChar();
      step(ch, a, 0.2);
      const sp = new SkillPoses();
      sp.predict(ch, phi, 1000);
      expect(ch.performing('phi_kiem')).toBe(false);
      expect(sp.onFx('sword', ch, true, 1050)).toBe(0);
      expect(sp.holdLeft(1050)).toBe(0);
      ch.dispose();
    }
  });
});
