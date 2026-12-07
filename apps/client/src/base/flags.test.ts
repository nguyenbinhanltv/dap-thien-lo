import { describe, expect, it } from 'vitest';
import { FLAG_DOCS, isDienvoPath, readFlags } from './flags';

describe('cờ ?style (mặc định Thủy Mặc)', () => {
  it('mặc định thuymac; goc = không style; giá trị lạ (kể cả dahoa đã bỏ) = mặc định', () => {
    expect(readFlags('').style).toBe('thuymac');
    expect(readFlags('?style=goc').style).toBeNull();
    expect(readFlags('?style=painted').style).toBe('thuymac');
    expect(readFlags('?style=PAINTED').style).toBe('thuymac');
    expect(readFlags('?style=').style).toBe('thuymac');
    expect(readFlags('?style=dahoa').style).toBe('thuymac');
  });

  it('?style=da (Dạ Cảnh đứng riêng) đã bỏ: giá trị lạ = mặc định', () => {
    expect(readFlags('?style=da').style).toBe('thuymac');
    expect(readFlags('?procfx=trial').procFx).toBe(true);
  });

  it('hai thành phần painted/da suy từ style', () => {
    const pick = (q: string) => [readFlags(q).painted, readFlags(q).da];
    expect(pick('')).toEqual([true, true]);
    expect(pick('?style=goc')).toEqual([false, false]);
    expect(readFlags('?style=thuymac').thuymac).toBe(true);
    expect(readFlags('').thuymac).toBe(true);
    expect(readFlags('?style=goc').thuymac).toBe(false);
  });

  it('có mô tả trong FLAG_DOCS', () => {
    expect(FLAG_DOCS.style?.scope).toBe('diag');
  });
});

describe('cờ Sandbox v2 (luôn v2; ?room=v1 đã bỏ ở D5)', () => {
  it('cờ chết loco/skills/labui đã gỡ; ?room đã gỡ', () => {
    const f = readFlags('?loco=v2&skills=v2&labui=v2') as unknown as Record<string, unknown>;
    for (const k of ['locoV2', 'skillsV2', 'labuiV2']) expect(k in f).toBe(false);
    for (const k of ['loco', 'skills', 'labui']) expect(FLAG_DOCS[k]).toBeUndefined();
    expect(FLAG_DOCS.room).toBeUndefined();
  });
});

describe('cờ đã bỏ', () => {
  it('?kiemfx=0 không còn tác dụng (bộ VFX Kiếm tu là bộ duy nhất, PR-A1)', () => {
    expect('kiemfx' in readFlags('?kiemfx=0')).toBe(false);
  });
});

describe('bản VFX AAA (mặc định BẬT từ 01/12)', () => {
  it('mặc định bật; ?fxq=0 lùi về bản chính; ?fxq=aaa cũ và ?fxq=high không tắt', () => {
    expect(readFlags('').fxAaa).toBe(true);
    expect(readFlags('?fxq=0').fxAaa).toBe(false);
    expect(readFlags('?fxq=aaa').fxAaa).toBe(true);
    expect(readFlags('?fxq=high').fxAaa).toBe(true);
  });
  it('làm mềm chạm sàn đi theo bản AAA: mặc định 1, tắt AAA thì 0, ?fxsoft ghi đè', () => {
    expect(readFlags('').fxsoft).toBe(1);
    expect(readFlags('?fxq=0').fxsoft).toBe(0);
    expect(readFlags('?fxq=0&fxsoft=2').fxsoft).toBe(2);
    expect(readFlags('?fxsoft=0').fxsoft).toBe(0);
  });
});


describe('cờ ?chr (low-poly mặc định, ?chr=hi bản thường)', () => {
  it('chỉ =hi bật chrHi; mặc định, =lp và giá trị lạ giữ low-poly', () => {
    expect(readFlags('').chrHi).toBe(false);
    expect(readFlags('?chr=hi').chrHi).toBe(true);
    expect(readFlags('?chr=lp').chrHi).toBe(false);
    expect(readFlags('?chr=v4').chrHi).toBe(false);
    expect(FLAG_DOCS.chr?.scope).toBe('diag');
  });
});

describe('trang Diễn Võ Trường /dienvo (phòng tập, chỉ dev)', () => {
  const DV = '/dienvo';
  it('?crowd (spike Biển Quái H0) chỉ có hiệu lực trên trang /dienvo, kẹp 0–1000', () => {
    expect(readFlags('?crowd=300')).toMatchObject({ crowd: 0, crowdMon: null, crowdLod: 1 });
    expect(readFlags('?dienvo=1&crowd=300')).toMatchObject({ crowd: 0, crowdMon: null, crowdLod: 1 });
    expect(readFlags('?crowd=300&crowdMon=mon_soi_xam&crowdLod=2', DV)).toMatchObject({ crowd: 300, crowdMon: 'mon_soi_xam', crowdLod: 2 });
    expect(readFlags('?crowd=99999', DV).crowd).toBe(1000);
    expect(readFlags('?crowd=abc&crowdLod=7', DV)).toMatchObject({ crowd: 0, crowdLod: 1 });
  });

  it('chỉ đường dẫn /dienvo bật phòng tập (ngầm bật idleMock); ?dienvo=1 / ?lab=dienvo trên trang game không bật gì', () => {
    expect(readFlags('').dienvo).toBe(false);
    expect(readFlags('').idleMock).toBe(false);
    expect(readFlags('?dienvo=1').dienvo).toBe(false);
    expect(readFlags('?dienvo=1').idleMock).toBe(false);
    expect(readFlags('?lab=dienvo').dienvo).toBe(false);
    expect(readFlags('?dienvo=gm').dienvoGm).toBe(false);
    for (const p of ['/dienvo', '/dienvo/', '/dienvo.html']) expect(readFlags('', p)).toMatchObject({ dienvo: true, dienvoGm: false, idleMock: true });
    for (const p of ['/', '/index.html', '/dienvox', '/a/dienvo']) expect(readFlags('', p).dienvo).toBe(false);
    expect(isDienvoPath('/dienvo')).toBe(true);
    expect(isDienvoPath('/')).toBe(false);
  });
  it('phòng tập phát lại, trừ đấu trường Chơi tay (?play=action); ?gm=1 nối server thật, luôn phát lại', () => {
    expect(readFlags('', DV).play).toBe('idle');
    expect(readFlags('?play=action', DV).play).toBe('action');
    expect(readFlags('?play=action', DV).idleMock).toBe(true);
    expect(readFlags('?gm=1', DV)).toMatchObject({ dienvo: true, dienvoGm: true, idleMock: false, play: 'idle' });
    expect(readFlags('?gm=1&play=action', DV).play).toBe('idle');
    expect(readFlags('?gm=1&play=horde', DV).horde).toBe(false);
    expect(readFlags('?lab=x&play=action', DV).play).toBe('action');
    expect(readFlags('?play=horde', DV)).toMatchObject({ horde: true, play: 'action', idleMock: true });
  });
});
