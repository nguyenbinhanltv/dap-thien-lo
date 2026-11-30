import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrushButton, BrushTabBar, ChamBao, InkIconButton, PaperCard, ThanhKhoang, TmToasts, WaveBar, dismissToast, expireToasts, pushToast, MAX_TOASTS, type BrushTab } from './index';

const html = (n: Parameters<typeof renderToStaticMarkup>[0]): string => renderToStaticMarkup(n);

describe('toast hàng đợi', () => {
  it('trùng khóa thì làm mới, không chồng', () => {
    let l = pushToast([], { key: 'a', text: 'một' }, 0);
    l = pushToast(l, { key: 'a', text: 'hai' }, 500);
    expect(l).toHaveLength(1);
    expect(l[0]?.text).toBe('hai');
    expect(l[0]?.until).toBe(500 + 3000);
  });
  it('ưu tiên cao hiện trước; quá MAX_TOASTS thì rớt cái ưu tiên thấp nhất', () => {
    let l = pushToast([], { key: 'lo', text: 'lo', prio: 0 }, 0);
    for (const k of ['b', 'c', 'd']) l = pushToast(l, { key: k, text: k, prio: 1 }, 10);
    expect(l).toHaveLength(MAX_TOASTS);
    expect(l.some((x) => x.key === 'lo')).toBe(false);
    l = pushToast(l, { key: 'hi', text: 'hi', prio: 9 }, 20);
    expect(l[0]?.key).toBe('hi');
  });
  it('hết hạn và bấm gỡ', () => {
    let l = pushToast([], { key: 'a', text: 'a', ttlMs: 100 }, 0);
    l = pushToast(l, { key: 'b', text: 'b', ttlMs: 1000 }, 0);
    expect(expireToasts(l, 100).map((x) => x.key)).toEqual(['b']);
    expect(dismissToast(l, 'b').map((x) => x.key)).toEqual(['a']);
  });
});

describe('thành phần tm', () => {
  it('Chấm Báo: có nhãn đọc, hoặc ẩn khỏi trình đọc; số > 9 thành 9+', () => {
    expect(html(<ChamBao label="việc" />)).toContain('aria-label="việc"');
    expect(html(<ChamBao />)).toContain('aria-hidden="true"');
    expect(html(<ChamBao n={12} />)).toContain('9+');
  });
  it('BrushButton khóa: aria-disabled, không chấm báo, icon ổ khóa', () => {
    const m = html(<BrushButton locked dot icon="sword" title="lý do">x</BrushButton>);
    expect(m).toContain('aria-disabled="true"');
    expect(m).not.toContain('tm-dot');
    expect(m).toContain('title="lý do"');
  });
  it('BrushButton có quà hiện chấm; InkIconButton có aria-label', () => {
    expect(html(<BrushButton dot>x</BrushButton>)).toContain('tm-dot');
    expect(html(<InkIconButton icon="gear" label="Thiết Lập" dot />)).toContain('aria-label="Thiết Lập"');
  });
  it('thanh tab: tab chọn aria-current, tab khóa không chấm báo và có lý do', () => {
    const tabs: BrushTab[] = [
      { id: 'a', label: 'A', icon: 'tu', dot: true },
      { id: 'b', label: 'B', icon: 'thu', locked: true, dot: true, lockReason: 'cấp 16' },
      { id: 'c', label: 'C', icon: 'thi', sub: 'Ải 3', dot: true },
    ];
    const m = html(<BrushTabBar tabs={tabs} value="c" onChange={() => undefined} label="nav" />);
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toContain('title="cấp 16"');
    // chỉ tab A (không chọn, không khóa) có chấm
    expect(m.match(/tm-dot/g)).toHaveLength(1);
  });
  it('WaveBar: số đoạn đầy và đoạn tinh anh', () => {
    const m = html(<WaveBar total={5} filled={2} label="w" lastElite />);
    expect(m.match(/class="f"/g)).toHaveLength(2);
    expect(m).toContain('class="e"');
    expect(m).toContain('aria-valuenow="2"');
  });
  it('ThanhKhoang: chấm khi đủ; PaperCard dấu + chọn', () => {
    expect(html(<ThanhKhoang name="K" have={59} need={50} ready />)).toContain('tm-dot');
    expect(html(<ThanhKhoang name="K" have={3} need={50} />)).not.toContain('tm-dot');
    const c = html(<PaperCard selected stamp="ĐÃ MUA" onClick={() => undefined}>x</PaperCard>);
    expect(c).toContain('aria-pressed="true"');
    expect(c).toContain('ĐÃ MUA');
  });
  it('TmToasts: vùng aria-live', () => {
    expect(html(<TmToasts items={[{ key: 'a', text: 't' }]} onPick={() => undefined} />)).toContain('aria-live="polite"');
  });
});
