import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InkMountains } from './Deco';
import { InkArt } from './DecoArt';

const art = (f: string) => new URL(`../../../../public/assets/art/${f}`, import.meta.url);
const manifest = JSON.parse(fs.readFileSync(art('dienvo.json'), 'utf8')) as { files: Record<string, { file: string; w: number; h: number; bytes: number }> };
const css = fs.readFileSync(new URL('./shell.css', import.meta.url), 'utf8');

describe('tranh mực vẽ tay của vỏ Diễn Võ (DV2-V2)', () => {
  it('manifest riêng có đủ 5 tranh, tên có hash nội dung, tổng ≤ 400 KB; art.json của game không nhắc tới tranh phòng tập', () => {
    expect(Object.keys(manifest.files).sort()).toEqual(['bamboo', 'corner', 'mountains', 'paper', 'pine']);
    let total = 0;
    for (const [id, e] of Object.entries(manifest.files)) {
      expect(e.file).toMatch(new RegExp(`^dienvo/${id}\\.[0-9a-f]{10}\\.webp$`));
      total += e.bytes;
    }
    expect(total).toBeLessThanOrEqual(400 * 1024);
    expect(manifest.files.paper).toMatchObject({ w: 512, h: 512 });
    expect(fs.readFileSync(art('art.json'), 'utf8')).not.toContain('dienvo');
  });
  it('chưa có manifest/ảnh thì vẽ SVG thủ tục dự phòng (không thẻ img)', () => {
    const html = renderToStaticMarkup(<InkArt id="mountains" artClass="dv-bar-mtn-art" fallback={<InkMountains className="dv-deco dv-bar-mtn" />} />);
    expect(html).toContain('<svg class="dv-deco dv-bar-mtn"');
    expect(html).not.toContain('<img');
  });
  it('CSS: mỗi tranh có lớp vị trí, ẩn tới khi tải xong, giấy vẽ tay nhân lên màu giấy token', () => {
    for (const c of ['dv-bar-pine-art', 'dv-bar-mtn-art', 'dv-lib-mtn-art', 'dv-lib-bamboo-art', 'dv-insp-corner-art']) expect(css).toContain(`.${c} {`);
    expect(css).toMatch(/\.dv-art \{[^}]*opacity: 0;/);
    expect(css).toMatch(/\[data-paper='art'\][^{]*\{[^}]*background-blend-mode: normal, normal, multiply/);
  });
});
