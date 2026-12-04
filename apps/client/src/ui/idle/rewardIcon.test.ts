// Icon thưởng đọc được với tranh thật (vòng #C57): cuộn thư `scroll` 16 px xiên trong đĩa mực của nút "Nhận" / "Nhận Hết" / Mốc Thưởng
// đọc như con bướm → nút NHẬN THƯỞNG dùng túi quà `bag`; `scroll` chỉ còn cho nút mở bảng / sổ (Nhiệm Vụ, bảng Tháp, Đồ Phổ).
// Nút chữ "Công Trạng Bảng" của Tông Môn đổi sang ấn `seal` (vòng #C64).
// Linh Thạch pha lê nhạt trên ấn giá giấy của Bảo Các có đĩa mực nhạt + viền mực phía sau.
// Vòng #C71: nút tròn Đồ Phổ Lục đổi `scroll` → `bp`; ấn giá Luyện Bảo có cùng đĩa mực sau Linh Thạch; ô Tín Vật Tặng Lễ một dòng ở màn hẹp.
// Vòng #C77: nút mở Nhật Khóa (Nhiệm Vụ) trang chủ, nút bảng Tháp và nút mẫu ở bảng kit đổi `scroll` → ấn `seal`: không còn nút nào dùng cuộn thư xiên.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = (f: string): string => readFileSync(join(__dirname, f), 'utf8');
const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '');

/** Mọi thẻ mở nút (BrushButton / InkIconButton) có `icon=` trong file (mỗi thẻ mở nằm trên một dòng; thân có `=>` nên không cắt theo `>`). */
const buttons = (code: string): string[] => code.split('\n').filter((l) => /<(?:BrushButton|InkIconButton)\b/.test(l) && /\bicon="[a-z_]+"/.test(l));

describe('icon nút nhận thưởng', () => {
  const files = ['QuestPanel.tsx', 'gift/GiftPanel.tsx', 'sect/SectPanel.tsx', 'HomeHud.tsx'];

  it('nút nhận thưởng dùng túi quà, không dùng cuộn thư', () => {
    let claims = 0;
    for (const f of files) {
      for (const b of buttons(src(f))) {
        const isClaim = /claim(All)?\(|hud2\.ms/.test(b);
        if (!isClaim) continue;
        claims++;
        expect(b, f).toMatch(/icon="bag"/);
      }
    }
    // Rương Nhiệm Vụ, Nhận + Nhận Hết thư quà, 2 nút Tông Môn, Mốc Thưởng
    expect(claims).toBe(6);
  });

  it('nút mở Nhật Khóa dùng ấn `seal` (cuộn thư xiên 20 px trong đĩa mực đọc như con bướm; ấn vẫn khác hình túi quà Mốc Thưởng cạnh nó, vòng #C77)', () => {
    const quest = buttons(src('HomeHud.tsx')).find((b) => b.includes('idle-quest-open'));
    expect(quest).toMatch(/icon="seal"/);
  });

  it('nút bảng Tháp dùng ấn `seal` như Công Trạng Bảng (vòng #C77)', () => {
    const code = src('tower/TowerBoard.tsx');
    const at = code.indexOf('idle-tower-board-toggle');
    const open = code.lastIndexOf('<BrushButton', at);
    expect(open).toBeGreaterThan(-1);
    expect(code.slice(open, at)).toMatch(/icon="seal"/);
  });

  it('không nút nào của UI idle còn dùng tranh cuộn thư `scroll` (vòng #C77)', () => {
    const files = (readdirSync(__dirname, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !/\.test\.tsx$/.test(f));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) expect(src(f), f).not.toMatch(/icon=(?:"scroll"|\{[^}]*'scroll')/);
  });

  it('nút chữ "Công Trạng Bảng" của Tông Môn dùng ấn `seal` (cuộn thư xiên 16 px trong đĩa nút chữ cũng đọc như con bướm, vòng #C64)', () => {
    const board = buttons(src('sect/SectPanel.tsx')).find((b) => b.includes('idle-sect-board-toggle'));
    expect(board).toMatch(/icon="seal"/);
  });

  it('nút tròn Đồ Phổ Lục của Luyện Bảo dùng tranh Đồ Phổ `bp`, không còn cuộn thư xiên (vòng #C71)', () => {
    const line = src('ForgeScreen.tsx').split('\n').find((l) => l.includes('idle-codex-toggle'));
    expect(line).toMatch(/icon=\{codex \? 'left' : 'bp'\}/);
    expect(line).not.toMatch(/'scroll'/);
  });
});

describe('Linh Thạch trên ấn giá Luyện Bảo (vòng #C71)', () => {
  const css = strip(src('forge.css'));

  it('đĩa mực nhạt + viền mực sau tranh `stone`, chỉ khi kit ảnh bật, chỉ token --u-tm-*', () => {
    const disc = css.match(/\.tm-kit \.forge-cost-i:has\(> \.tm-iw > \.tm-spr\[data-i='stone'\]\) \{([^}]*)\}/);
    expect(disc).not.toBeNull();
    expect(disc![1]).toMatch(/radial-gradient[^;]*var\(--u-tm-ink\)/);
    expect(disc![1]).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    const spr = css.match(/\.tm-kit \.forge-cost-i > \.tm-iw > \.tm-spr\[data-i='stone'\] \{([^}]*)\}/);
    expect(spr![1]).toMatch(/drop-shadow\([^)]*var\(--u-tm-ink\)/);
    expect(spr![1]).not.toMatch(/width|height|transform/);
  });
});

describe('ô Tín Vật đầu Tặng Lễ ở màn hẹp (vòng #C71)', () => {
  it('ô thành một dòng: nhãn trước, số sau (số không nhô lên trên tên mục)', () => {
    const css = strip(src('gift/gift.css'));
    const narrow = css.slice(css.indexOf('@media (max-width: 420px)'));
    expect(narrow).toMatch(/\.gp-stats > div \{[^}]*flex-direction: row/);
    expect(narrow).toMatch(/\.gp-stats dt \{[^}]*order: 0/);
  });
});

describe('Linh Thạch trên ấn giá Bảo Các', () => {
  const css = strip(src('shop.css'));

  it('có đĩa mực nhạt sau tranh `stone`, chỉ khi kit ảnh bật, chỉ token --u-tm-*', () => {
    const m = css.match(/\.tm-kit \.shp-price > \.tm-iw:has\(> \.tm-spr\[data-i='stone'\]\) \{([^}]*)\}/);
    expect(m).not.toBeNull();
    const body = m![1]!;
    expect(body).toMatch(/radial-gradient/);
    expect(body).toMatch(/var\(--u-tm-ink\)/);
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it('tranh pha lê có viền mực mảnh (drop-shadow), không đổi cỡ ô 16 px', () => {
    const m = css.match(/\.tm-kit \.shp-price > \.tm-iw > \.tm-spr\[data-i='stone'\] \{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/drop-shadow\([^)]*var\(--u-tm-ink\)/);
    expect(m![1]).not.toMatch(/width|height|transform/);
  });
});
