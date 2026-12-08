import { describe, expect, it } from 'vitest';
import { IDLE_C, parseIdleMsg } from './protocol';

describe('idle: giao thức', () => {
  it('nhận tin hợp lệ', () => {
    expect(parseIdleMsg(IDLE_C.STATE, undefined)).toEqual({ t: IDLE_C.STATE });
    expect(parseIdleMsg(IDLE_C.FARM_START, { reqId: 1, stage: 'ai_nk_1', tier: 3 })).toEqual({ t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 3 });
    expect(parseIdleMsg(IDLE_C.FORGE, { reqId: 2, slot: 'weapon', count: 2 })).not.toBeNull();
    expect(parseIdleMsg(IDLE_C.KM, { reqId: 3, line: 'cong' })).not.toBeNull();
    expect(parseIdleMsg(IDLE_C.FARM_STOP, { reqId: 4 })).not.toBeNull();
    expect(parseIdleMsg(IDLE_C.HARVEST_ACK, { reqId: 5, runs: 9 })).toEqual({ t: IDLE_C.HARVEST_ACK, reqId: 5 });
    const t = parseIdleMsg(IDLE_C.TACTICS, {
      reqId: 5,
      tactics: [
        { slot: 0, skill: 'skl_a', when: { kind: 'targets_gte', n: 3 } },
        { slot: 1, skill: 'skl_b', when: { kind: 'ready' } },
      ],
      ult: { skill: 'skl_u', when: { kind: 'hp_below', n: 0.5 } },
    });
    expect(t).not.toBeNull();
  });

  it('từ chối sai kiểu, ngoài miền, id lạ, thừa/thiếu', () => {
    const bad: [string, unknown][] = [
      [IDLE_C.FARM_START, { reqId: -1, stage: 'ai_nk_1', tier: 1 }],
      [IDLE_C.FARM_START, { reqId: 1.5, stage: 'ai_nk_1', tier: 1 }],
      [IDLE_C.FARM_START, { reqId: 1, stage: 'AI NK 1', tier: 1 }],
      [IDLE_C.FARM_START, { reqId: 1, stage: 'ai_nk_1', tier: 0 }],
      [IDLE_C.FARM_START, { reqId: 1, stage: 'ai_nk_1', tier: 1e9 }],
      [IDLE_C.FARM_START, { reqId: 1, stage: 'ai_nk_1', tier: NaN }],
      [IDLE_C.FARM_START, null],
      [IDLE_C.FARM_START, 'x'],
      [IDLE_C.FORGE, { reqId: 1, slot: 'artifact', count: 1 }],
      [IDLE_C.FORGE, { reqId: 1, slot: 'weapon', count: 99 }],
      [IDLE_C.KM, { reqId: 1, line: 'khac' }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: new Array(5).fill({ slot: 0, skill: 'a', when: { kind: 'ready' } }) }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: [{ slot: 0, skill: 'a', when: { kind: 'ready' } }, { slot: 0, skill: 'b', when: { kind: 'ready' } }] }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: [{ slot: 4, skill: 'a', when: { kind: 'ready' } }] }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: [{ slot: 0, skill: 'a', when: { kind: 'targets_gte', n: 1 } }] }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: [{ slot: 0, skill: 'a', when: { kind: 'hp_below', n: 5 } }] }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: [{ slot: 0, skill: 'a', when: { kind: 'mark_has' } }] }],
      [IDLE_C.TACTICS, { reqId: 1, tactics: [], ult: { skill: 'u' } }],
      ['idle.khong_co', { reqId: 1 }],
    ];
    for (const [t, p] of bad) expect(parseIdleMsg(t, p), `${t} ${JSON.stringify(p)}`).toBeNull();
  });

  it('bỏ trường lạ khỏi kết quả (không đưa dữ liệu thừa xuống service)', () => {
    const m = parseIdleMsg(IDLE_C.FARM_START, { reqId: 1, stage: 'ai_nk_1', tier: 1, gold: 9999, extra: { a: 1 } });
    expect(m).toEqual({ t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
  });
  it('idle.model (08/12): chỉ nhận model trong IDLE_MODELS; idle.path cũ không còn', () => {
    expect(parseIdleMsg(IDLE_C.MODEL, { reqId: 1, model: 'lam_thon', level: 99 })).toEqual({ t: IDLE_C.MODEL, reqId: 1, model: 'lam_thon' });
    expect(parseIdleMsg(IDLE_C.MODEL, { reqId: 2, model: 'kiem_tu' })).toEqual({ t: IDLE_C.MODEL, reqId: 2, model: 'kiem_tu' });
    for (const model of ['tuyet_thuc', 'lt', '__proto__', '', 7, null, { $ne: 1 }]) expect(parseIdleMsg(IDLE_C.MODEL, { reqId: 3, model }), String(model)).toBeNull();
    expect(parseIdleMsg('idle.path', { reqId: 4, path: 'tuyet_thuc' })).toBeNull();
  });

  it('idle.gm: chỉ nhận lệnh trong danh sách, n nguyên trong miền, id hợp lệ', () => {
    expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, cmd: 'level', n: 30 })).toEqual({ t: IDLE_C.GM, reqId: 1, cmd: 'level', n: 30 });
    expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, cmd: 'ore', n: 5, id: 'kt_thanh_mach' })).toMatchObject({ id: 'kt_thanh_mach' });
    expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, cmd: 'stage', n: 10, id: 'ai_nk_1' })).toMatchObject({ cmd: 'stage', id: 'ai_nk_1' });
    expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, cmd: 'boss', n: 0, id: 'ac_nk_1' })).toMatchObject({ cmd: 'boss' });
    expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, cmd: 'herb', n: 5 })).toMatchObject({ cmd: 'herb', n: 5 });
    expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, cmd: 'friend', n: 0, id: 'ban_thu' })).toMatchObject({ cmd: 'friend' });
    for (const bad of [{ cmd: 'xoa_het', n: 1 }, { cmd: 'gold', n: -1 }, { cmd: 'gold', n: 1.5 }, { cmd: 'gold', n: 2e9 }, { cmd: 'ore', n: 1, id: '../x' }, { cmd: 5, n: 1 }]) {
      expect(parseIdleMsg(IDLE_C.GM, { reqId: 1, ...bad })).toBeNull();
    }
  });
});

describe('idle.quest.claim (P7-1)', () => {
  it('chỉ nhận kind daily/weekly và bậc 1..3', () => {
    expect(parseIdleMsg(IDLE_C.QUEST_CLAIM, { reqId: 1, kind: 'daily', tier: 2 })).toEqual({ t: IDLE_C.QUEST_CLAIM, reqId: 1, kind: 'daily', tier: 2 });
    for (const p of [{ reqId: 1, kind: 'x', tier: 1 }, { reqId: 1, kind: 'daily', tier: 0 }, { reqId: 1, kind: 'weekly', tier: 4 }, { reqId: 1, kind: 'daily' }]) expect(parseIdleMsg(IDLE_C.QUEST_CLAIM, p)).toBeNull();
  });
});
