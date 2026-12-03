import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IDLE_STAGES } from './model';
import { EmptyArt, type EmptyKind, bannerId } from './ScreenArt';

const ROOT = join(__dirname, '..', '..', '..', '..', '..');
const art = JSON.parse(readFileSync(join(ROOT, 'apps', 'client', 'public', 'assets', 'art', 'art.json'), 'utf8')) as { files: Record<string, Record<string, { file: string; w: number; h: number }>> };
const lock = JSON.parse(readFileSync(join(ROOT, 'assets', 'asset-lock.json'), 'utf8')) as { files: Record<string, unknown> };

describe('tranh màn hình Thủy Mặc (art.json banner / stage / empty)', () => {
  it('mọi trang có băng-rôn trỏ vào ảnh có thật, có trong sổ khóa', () => {
    for (const [page, tab] of [['cultivate'], ['challenge', 'boss'], ['challenge', 'tower'], ['challenge', 'arena'], ['challenge', 'sect'], ['forge'], ['stage'], ['shop']] as const) {
      const id = bannerId(page, tab);
      const e = id ? art.files['banner']?.[id] : undefined;
      expect(e, `${page}/${tab ?? ''} → ${id}`).toBeTruthy();
      expect(lock.files['assets/art/' + e!.file], e!.file).toBeTruthy();
      expect(e!.w / e!.h).toBeCloseTo(10 / 3, 2);
    }
    expect(bannerId('settings')).toBeUndefined();
  });
  it('mỗi Ải có thẻ tranh 16:9 theo id Ải', () => {
    for (const s of IDLE_STAGES) {
      const e = art.files['stage']?.[s.id];
      expect(e, s.id).toBeTruthy();
      expect(lock.files['assets/art/' + e!.file], e!.file).toBeTruthy();
      expect(e!.w / e!.h).toBeCloseTo(16 / 9, 2);
    }
  });
  it('mọi kiểu trạng thái trống có minh họa; SSR (chưa có manifest) vẫn giữ dòng chú thích', () => {
    for (const k of ['gear', 'quest', 'locked', 'pvp', 'bag'] satisfies EmptyKind[]) {
      const e = art.files['empty']?.['empty_' + k];
      expect(e, k).toBeTruthy();
      expect(lock.files['assets/art/' + e!.file], e!.file).toBeTruthy();
    }
    const html = renderToStaticMarkup(<EmptyArt kind="quest">x</EmptyArt>);
    expect(html).toContain('<p class="idle-note">x</p>');
    expect(html).toContain('data-empty="quest"');
  });
});
