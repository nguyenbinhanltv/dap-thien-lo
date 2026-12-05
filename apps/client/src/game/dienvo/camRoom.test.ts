import { describe, expect, it, vi } from 'vitest';
import { CAM_ACTION, CAM_HORDE, FOLLOW, HORDE_FOLLOW } from '../action/followCam';
import { CAM_REPLAY, DIRECTOR_DEFAULT } from '../idle/director';
import { AHEAD_MAX, camBase, DvCamRoom, type CamViewer } from './camRoom';
import { gameCamDist, type GameCam } from './monLab';
import type { DvField } from './field';
import type { DvSel } from './selection';

describe('núm camera game (cam.action / cam.horde / cam.replay)', () => {
  it('mặc định giữ nguyên số của game; camera đọc sống qua getter', () => {
    expect(FOLLOW.dist).toBe(12);
    expect(FOLLOW.pitch).toBe(0.95);
    expect(FOLLOW.fov).toBe(40);
    expect(HORDE_FOLLOW.dist).toBe(26);
    expect(HORDE_FOLLOW.pitch).toBe(1.0);
    expect(DIRECTOR_DEFAULT.baseDist).toBe(20);
    expect(DIRECTOR_DEFAULT.pitch).toBe(0.4);
    expect(camBase('action')).toEqual({ dist: 12, pitch: 0.95, fov: 40 });
    const was = CAM_ACTION.dist;
    try {
      CAM_ACTION.dist = 15;
      expect(FOLLOW.dist).toBe(15);
      expect(camBase('action').dist).toBe(15);
      // Biển Quái có núm riêng, không ăn theo Chơi tay
      expect(HORDE_FOLLOW.dist).toBe(CAM_HORDE.dist);
    } finally {
      CAM_ACTION.dist = was;
    }
    const wasR = CAM_REPLAY.fov;
    try {
      CAM_REPLAY.fov = 50;
      expect(DIRECTOR_DEFAULT.fov).toBe(50);
    } finally {
      CAM_REPLAY.fov = wasR;
    }
  });
});

type FakeViewer = CamViewer & { sel: DvSel; field: DvField };

function setup(shown: DvSel = { kind: 'skill', id: 'kiem_1', owner: 'kiem_tu' }) {
  const v: FakeViewer = {
    active: true,
    busy: false,
    frameOn: false,
    frameCam: 'action',
    frameAhead: 0,
    sel: shown,
    field: 'replay',
    get shown() {
      return this.sel;
    },
    monFor: null,
    setFrame: vi.fn(function (this: FakeViewer, on: boolean, cam?: GameCam) {
      this.frameOn = on;
      if (cam) this.frameCam = cam;
    }),
    setFrameAhead: vi.fn(function (this: FakeViewer, m: number) {
      this.frameAhead = m;
    }),
    remeasure: vi.fn(),
    monBench: null,
  };
  let viewer: FakeViewer | null = v;
  const resume = vi.fn();
  const select = vi.fn(async (kind: DvSel['kind'], id: string) => {
    if (id === 'khong') return false;
    v.sel = { kind, id };
    // đo xong ngay (bàn đo của quái mới; Ải Chủ dùng model quái khác id)
    (v as { monFor: DvSel | null }).monFor = { kind, id };
    (v as { monBench: CamViewer['monBench'] }).monBench = {
      id: kind === 'boss' ? `mon_of_${id}` : id,
      size: { x: 1, y: 6, z: 1 },
      fits: { action: { fits: false, fill: 1.2 } as never, horde: { fits: true, fill: 0.6 } as never, replay: { fits: true, fill: 0.8 } as never },
      dists: { action: 18 },
      fitGround: 0,
      camTop: () => 6,
    };
    return true;
  });
  const room = new DvCamRoom({
    viewer: () => viewer,
    field: () => v.field,
    toSoi: () => {
      v.field = 'soi';
    },
    select,
    sample: async () => ({ kind: 'boss', id: 'ac_mau' }),
    resume,
    wait: async () => undefined,
  });
  return { room, v, select, resume, drop: () => (viewer = null) };
}

describe('phòng camera (__dienvo.camRoom)', () => {
  it('trạng thái khi soi chiêu: chủ thể nhân vật, chưa có số tràn khung', () => {
    const { room } = setup();
    const s = room.state();
    expect(s).toMatchObject({ available: true, on: false, cam: 'action', subject: 'char', mon: null, measured: false, camTop: 0 });
    expect(s.baseDist.action).toBe(gameCamDist('action'));
    expect(s.fits).toEqual({ action: null, horde: null, replay: null });
  });

  it('bật khung: đưa sân sang Soi, chọn camera; camera sai bị từ chối', () => {
    const { room, v } = setup();
    const s = room.set(true, 'horde');
    expect(v.field).toBe('soi');
    expect(s).toMatchObject({ on: true, cam: 'horde' });
    expect(() => room.set(true, 'xx' as GameCam)).toThrow(/không có/);
  });

  it('độ lệch boss kẹp 0–AHEAD_MAX, NaN bị từ chối', () => {
    const { room, v } = setup();
    room.setAhead(99);
    expect(v.frameAhead).toBe(AHEAD_MAX);
    room.setAhead(-3);
    expect(v.frameAhead).toBe(0);
    expect(() => room.setAhead(Number.NaN)).toThrow(/không hợp lệ/);
  });

  it('xem trước khung boss: lấy Ải Chủ mẫu, bật khung, trả tràn khung + khoảng cách đã lùi', async () => {
    const { room, select, v, resume } = setup();
    const s = await room.previewBoss({ cam: 'action', ahead: 6 });
    expect(select).toHaveBeenCalledWith('boss', 'ac_mau');
    // Thanh thời gian đang Dừng thì quái không ra sân: cho chạy tiếp
    expect(resume).toHaveBeenCalled();
    expect(v.field).toBe('soi');
    expect(s).toMatchObject({ on: true, cam: 'action', ahead: 6, subject: 'foe', mon: 'mon_of_ac_mau', measured: true, camTop: 6 });
    expect(s.fits.action).toMatchObject({ fits: false, fill: 1.2, dist: 18 });
    expect(s.fits.horde?.dist).toBe(gameCamDist('horde'));
  });

  it('xem trước với id cho trước; không có trong Thư viện = lỗi rõ', async () => {
    const { room, select } = setup();
    await room.previewBoss({ id: 'soi_xam' });
    expect(select).toHaveBeenLastCalledWith('monster', 'soi_xam');
    await expect(room.previewBoss({ id: 'khong' })).rejects.toThrow(/không có monster 'khong'/);
  });

  it('bàn đo của quái cũ không tính cho lựa chọn mới', async () => {
    const { room, v } = setup();
    await room.previewBoss({ id: 'ac_1' });
    v.sel = { kind: 'monster', id: 'khac' };
    expect(room.state()).toMatchObject({ subject: 'foe', mon: null, measured: false });
  });

  it('không có sân Soi (Chơi tay / gm) = lỗi rõ', async () => {
    const { room, drop } = setup();
    drop();
    expect(room.state().available).toBe(false);
    expect(() => room.set(true)).toThrow(/sân khấu phát lại/);
    await expect(room.previewBoss()).rejects.toThrow(/sân khấu phát lại/);
  });
});
