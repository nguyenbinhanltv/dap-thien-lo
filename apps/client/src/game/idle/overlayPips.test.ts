import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPips } from './overlay';

/** Phần tử DOM giả vừa đủ cho `applyPips` (test chạy ở môi trường node, không có DOM). */
class FakeEl {
  children: FakeEl[] = [];
  dataset: Record<string, string> = {};
  className = '';
  parent: FakeEl | null = null;
  classList = { contains: (c: string) => this.className.split(' ').includes(c) };
  get lastElementChild(): FakeEl | null {
    return this.children[this.children.length - 1] ?? null;
  }
  appendChild(c: FakeEl): FakeEl {
    c.parent = this;
    this.children.push(c);
    return c;
  }
  remove(): void {
    const p = this.parent;
    if (p) p.children.splice(p.children.indexOf(this), 1);
  }
}

const row = () => new FakeEl() as unknown as HTMLElement;
const cls = (el: HTMLElement) => (el as unknown as FakeEl).children.map((c) => c.className);

describe('hàng chấm mực Kiếm Ý / Kiếm Ấn', () => {
  let made = 0;
  beforeEach(() => {
    made = 0;
    vi.stubGlobal('document', {
      createElement: () => {
        made++;
        return new FakeEl();
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('đủ số chấm, chấm đã điểm có lớp on, hàng mới dựng không chạy hoạt họa', () => {
    const el = row();
    applyPips(el, { kind: 'y', n: 2, max: 5 }, true);
    expect(cls(el)).toEqual(['on', 'on', '', '', '']);
    expect(el.dataset.k).toBe('y');
    expect(el.dataset.full).toBe('0');
  });

  it('chỉ chấm VỪA được điểm mới có lớp pop; lần cập nhật sau lớp pop được gỡ; không dựng lại span', () => {
    const el = row();
    applyPips(el, { kind: 'y', n: 1, max: 5 }, true);
    const first = (el as unknown as FakeEl).children[0];
    applyPips(el, { kind: 'y', n: 3, max: 5 });
    expect(cls(el)).toEqual(['on', 'on pop', 'on pop', '', '']);
    applyPips(el, { kind: 'y', n: 4, max: 5 });
    expect(cls(el)).toEqual(['on', 'on', 'on', 'on pop', '']);
    expect((el as unknown as FakeEl).children[0]).toBe(first);
    expect(made).toBe(5);
  });

  it('đủ hàng thì data-full = 1 (CSS điểm kim); tiêu hết thì về vành mực loãng', () => {
    const el = row();
    applyPips(el, { kind: 'y', n: 5, max: 5 }, true);
    expect(el.dataset.full).toBe('1');
    applyPips(el, { kind: 'y', n: 0, max: 5 });
    expect(el.dataset.full).toBe('0');
    expect(cls(el)).toEqual(['', '', '', '', '']);
  });

  it('Kiếm Ấn vượt 3 tầng thì thêm chấm; mất ấn thì dọn sạch hàng', () => {
    const el = row();
    applyPips(el, { kind: 'an', n: 3, max: 3 }, true);
    expect(el.dataset.full).toBe('1');
    applyPips(el, { kind: 'an', n: 4, max: 4 });
    expect(cls(el)).toEqual(['on', 'on', 'on', 'on pop']);
    applyPips(el, undefined);
    expect(cls(el)).toEqual([]);
    expect(el.dataset.k).toBe('');
    expect(el.dataset.full).toBe('0');
  });
});
