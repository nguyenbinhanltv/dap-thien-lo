import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { alchView, companionView } from '@dtl/shared';
import { AlchPanel } from './AlchPanel';
import { type IdleApi, createLocalIdleApi } from './api';
import { CompanionPanel } from './CompanionPanel';
import { demoState, withDemoCompanion } from './demo';
import { IDLE_DATA } from './model';
import { SkillBar } from './action/SkillBar';
import { TacticsPanel } from './TacticsPanel';

// SSR không có `getServerSnapshot` cho `useSyncExternalStore`: thay `useIdleView` bằng đọc thẳng `api.view()`.
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), useIdleView: (a: IdleApi) => a.view() }));

const NOW = 1_700_000_000_000;
const st = demoState(NOW, 'far');
const base = createLocalIdleApi(() => NOW, st);
/** API cục bộ + Luyện Đan / Linh Bạn dựng bằng hàm view thật của shared (trang xem không có hai hệ này). */
const view = { ...base.view(), alch: { ...alchView(st, IDLE_DATA, NOW), unlocked: true }, companion: { ...companionView(st, IDLE_DATA, NOW), unlocked: true } };
const api: IdleApi = {
  ...base,
  view: () => view, // ảnh chụp cố định: useSyncExternalStore cần cùng tham chiếu

  alchStart: () => ({ ok: true }) as never,
  alchClaim: () => ({ ok: true }) as never,
  compSet: () => ({ ok: true }) as never,
};
// SSR: atlas chưa tải nên mỗi chỗ vẽ khung `.tm-art` + icon mực dự phòng (không bao giờ trống, không lỗi).
const arts = (html: string): number => html.split('class="tm-art').length - 1;

describe('TmArt nối vào các màn (dựng tĩnh, dự phòng icon mực)', () => {
  it('thanh kỹ năng: mỗi ô (kể cả ô trống, tuyệt chiêu) có khung tranh chiêu', () => {
    const html = renderToStaticMarkup(
      <SkillBar
        keys
        slots={[
          { id: 'skl_kiem_khi_tram', ult: false },
          { id: 'skl_thien_kiem_vu', ult: false },
          { id: '', ult: false },
          { id: 'skl_kiem_anh_bo', ult: false },
          { id: 'skl_van_kiem_quy_tong', ult: true },
        ]}
      />,
    );
    expect(arts(html)).toBe(5);
    expect(html).toContain('tm-art-skill');
  });
  it('Pháp Lệnh: icon chiêu thay ★ / vòng số, số ưu tiên còn ở nhãn góc', () => {
    const html = renderToStaticMarkup(<TacticsPanel api={api} />);
    expect(html).not.toContain('★');
    expect(arts(html)).toBeGreaterThan(0);
    expect(html).toContain('cu-rule-no');
  });
  it('Luyện Đan Phòng: tranh đan ở công thức + khung mẻ, tranh linh thảo', () => {
    const html = renderToStaticMarkup(<AlchPanel api={api} onBack={() => {}} />);
    const v = api.view();
    expect(arts(html)).toBeGreaterThanOrEqual(v.alch!.recipes.length + v.alch!.slots.length + 1);
  });
  it('Linh Bạn: chân dung tròn cho mọi mẫu', () => {
    const html = renderToStaticMarkup(<CompanionPanel api={api} />);
    expect(html.split('tm-art is-round').length - 1).toBe(api.view().companion!.models.length);
    // chân dung bán thân đánh dấu `tm-art-por` để thu tranh lại trong khung (đỉnh đầu không bị vành cắt, vòng #C50)
    expect(html.split('tm-art is-round tm-art-por').length - 1).toBe(api.view().companion!.models.length);
  });
  it('CSS chân dung (vòng #C50): tranh `por` thu 0,9 + hạ xuống, không tự cắt tròn lần hai', () => {
    const css = fs.readFileSync(new URL('./idle.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    expect(css).toMatch(/\.tm-art\.tm-art-por \.content-icon\.tm-art__img:not\(\.fallback\):not\(\.sys\) \{\s*border-radius: 0;\s*transform: translateY\(4%\) scale\(0\.9\);\s*\}/);
    // đứng SAU luật cắt tròn chung của `.is-round` (cùng độ đặc hiệu) để thắng
    expect(css.indexOf('.tm-art.tm-art-por .content-icon')).toBeGreaterThan(css.indexOf('.tm-art.is-round .content-icon'));
  });
  it('Linh Bạn (vòng #C39): ấn mực chữ đầu tên dưới mỗi chân dung (đường lùi khi thiếu tranh), ấn "Đi Cùng" chỉ ở bạn đang đi cùng, chấm cấp đủ 10', () => {
    const s2 = withDemoCompanion(demoState(NOW, 'far'), NOW);
    const a2 = createLocalIdleApi(() => NOW, s2);
    const v2 = a2.view();
    const html = renderToStaticMarkup(<CompanionPanel api={{ ...a2, view: () => v2 }} />);
    expect(html.split('class="cp-seal"').length - 1).toBe(v2.companion!.models.length);
    expect(html).toContain('<i>T</i><i>H</i>'); // Tuyết Vĩ Hồ
    expect(html.split('class="cp-go"').length - 1).toBe(1);
    expect(html).toMatch(/data-testid="idle-comp-lb_tuyet_vi_ho"[^>]*>/);
    expect(html.match(/data-active="true"/g)).toHaveLength(1);
    expect(html.split('class="cp-pips"').length - 1).toBe(2); // hai bạn đã có
  });
});
