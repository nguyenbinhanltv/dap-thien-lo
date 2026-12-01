// Chặn tái phát lỗi "VFX Thủy Mặc mới không thấy trong game idle thật" (30/11): mọi chiêu mà Pháp Lệnh idle dùng phải có timeline Thủy Mặc,
// mỗi hướng có vết đòn thường `fx_basic_*`, mọi atlas sprite phải có trong sổ khóa asset (R2) và đòn thường không phát lại timeline cũ.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { IDLE_PATHS } from '@dtl/shared';
import { SPRITE_GROUPS } from '../../render/vfx/art';
import { skipLegacyFx, LEGACY_FX_SKIP } from '../fx/skillFx';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));

const isTm = (e: { type: string; shape?: string; sprite?: string }): boolean =>
  e.type === 'mesh' && (e.shape === 'brush' || e.shape === 'brush_arc' || /^sh_/.test(e.shape ?? '') || /^tm_/.test(e.sprite ?? ''));

/** Chiêu còn timeline cũ / chưa có timeline: hạ dần về rỗng khi VFX làm xong (không được THÊM chiêu mới vào đây). */
const KNOWN_GAPS = new Set<string>([]);

function idleSkills(): string[] {
  const out = new Set<string>();
  const tactics = JSON.parse(readFileSync(`${ROOT}packages/content/data/idle/tactics.json`, 'utf8')) as { ult?: { skill: string }; rules: { skill: string }[] }[];
  for (const t of tactics) {
    if (t.ult) out.add(t.ult.skill);
    for (const r of t.rules) out.add(r.skill);
  }
  // Chiêu Kiếm tu có bản `<id>__kiem` (bộ VFX Kiếm tu, hình riêng, không qua nét cọ/shader chung) không thuộc phạm vi phủ này.
  return [...out].filter((id) => !FX_TIMELINE.has(`${id}__kiem`)).sort();
}

describe('phủ VFX Thủy Mặc cho game idle', () => {
  it('mọi chiêu của Pháp Lệnh có timeline Thủy Mặc (nét cọ / sprite tm_*) trừ ngoại lệ đã biết', () => {
    const missing = idleSkills().filter((id) => {
      const tl = FX_TIMELINE.get(id);
      return !(tl && [tl.events, ...Object.values(tl.combo ?? {}), ...Object.values(tl.variants ?? {})].flat().some(isTm));
    });
    expect(missing.filter((id) => !KNOWN_GAPS.has(id))).toEqual([]);
    // ngoại lệ đã được vá thì phải gỡ khỏi danh sách
    expect([...KNOWN_GAPS].filter((id) => !missing.includes(id))).toEqual([]);
  });

  it('mỗi hướng tu có fx_basic_<hướng> kèm nét cọ và sự kiện tier 0 (chất lượng thấp vẫn thấy)', () => {
    for (const p of IDLE_PATHS) {
      if (FX_TIMELINE.has(`fx_basic_${p}__kiem`)) continue; // Kiếm tu: bộ VFX Kiếm tu
      const tl = FX_TIMELINE.get(`fx_basic_${p}`);
      expect(tl, `fx_basic_${p}`).toBeTruthy();
      const tm = tl!.events.filter(isTm);
      expect(tm.length, `fx_basic_${p} có nét cọ`).toBeGreaterThan(0);
      expect(tm.some((e) => (e.tier ?? 0) === 0), `fx_basic_${p} tier 0`).toBe(true);
    }
  });

  it('mọi atlas sprite trong art.ts có trong sổ khóa asset (đã push R2) và nhóm tm có mặt', () => {
    expect(SPRITE_GROUPS).toHaveProperty('tm');
    const lock = JSON.parse(readFileSync(`${ROOT}assets/asset-lock.json`, 'utf8')) as { files?: Record<string, unknown> } & Record<string, unknown>;
    const keys = new Set(Object.keys((lock.files ?? lock.assets ?? lock) as Record<string, unknown>));
    const missing: string[] = [];
    for (const [g, v] of Object.entries(SPRITE_GROUPS)) {
      for (const f of [v.file, (v as { ktx2?: string }).ktx2]) if (f && !keys.has(f)) missing.push(`${g}: ${f}`);
    }
    expect(missing).toEqual([]);
    expect(existsSync(`${ROOT}assets/asset-lock.json`)).toBe(true);
  });

  it('đòn thường idle không phát lại timeline cũ khi Thủy Mặc; style gốc vẫn giữ', () => {
    LEGACY_FX_SKIP.add('skl_phi_kiem');
    try {
      expect(skipLegacyFx('skl_phi_kiem', true)).toBe(true);
      expect(skipLegacyFx('skl_phi_kiem', false)).toBe(false);
      expect(skipLegacyFx('skl_kiem_khi_tram', true)).toBe(false);
    } finally {
      LEGACY_FX_SKIP.delete('skl_phi_kiem');
    }
    expect(skipLegacyFx('skl_phi_kiem', true)).toBe(false);
  });
  it('bản chính là shader-first (có mesh `sh_*`): mỗi chiêu Pháp Lệnh dùng shader hoặc nằm trong danh sách giữ-sprite có lý do (và chiêu giữ-sprite không có mesh `sh_*`)', () => {
    const isShader = (id: string) => (FX_TIMELINE.get(id)?.events ?? []).some((e) => e.type === 'mesh' && typeof e.shape === 'string' && e.shape.startsWith('sh_'));
    const keep = JSON.parse(readFileSync(`${ROOT}tools/vfx-forge/fxsh-keep-sprite.json`, 'utf8')) as Record<string, string>;
    for (const [id, why] of Object.entries(keep)) {
      expect(why.trim().length, `${id} cần lý do`).toBeGreaterThan(5);
      expect(isShader(id), `${id} giữ sprite nhưng bản chính có mesh sh_*`).toBe(false);
    }
    const lacking = idleSkills().filter((id) => !isShader(id) && !(id in keep));
    expect(lacking).toEqual([]);
  });
});
