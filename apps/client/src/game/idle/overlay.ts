// Lớp phủ DOM của sân khấu trận idle: thanh máu trên đầu (phe ta + địch) và banner "Đợt n/m" / "Ải Chủ" / "Thắng" / "Bại".
// Chỉ hiển thị: đọc trạng thái từ `ReplayPlayer`, không gửi gì. Nằm trong `#stage` (dưới HUD/bảng), không nhận chuột.
import * as THREE from 'three/webgpu';
import { brushMaskUrl, cutinFlakes } from './cutin';

const BAND_INK = brushMaskUrl(11);
const BAND_ART = brushMaskUrl(23, 22, 30);
const BAND_SHORT = brushMaskUrl(5, 0, 36);
const FLAKES = cutinFlakes(18);
const mask = (e: HTMLElement, url: string): void => {
  e.style.maskImage = url;
  e.style.maskSize = '100% 100%';
  e.style.maskRepeat = 'no-repeat';
};

export type BannerKind = 'wave' | 'boss' | 'win' | 'lose';

export interface BarItem {
  key: string;
  /** Tọa độ màn hình (px) của đỉnh đầu. */
  x: number;
  y: number;
  /** 0..1 */
  frac: number;
  side: 'A' | 'B';
  boss: boolean;
  /** Hàng ô nhỏ dưới thanh máu: Kiếm Ý của mình (tròn) hoặc Kiếm Ấn trên địch (thoi). `n` ô sáng trên `max` ô. */
  pips?: { kind: 'y' | 'an'; n: number; max: number };
}

const _v = new THREE.Vector3();

/** Bề rộng CSS của nét máu theo tỉ lệ 0..1 (kẹp, 1 chữ số thập phân để ít đổi style). */
export function barWidth(frac: number): string {
  return `${(Math.max(0, Math.min(1, frac)) * 100).toFixed(1)}%`;
}

/** Chiếu điểm thế giới ra px của khung `w×h`; null nếu ở sau camera. */
export function projectPx(p: THREE.Vector3, cam: THREE.Camera, w: number, h: number): { x: number; y: number } | null {
  _v.copy(p).project(cam);
  if (_v.z > 1) return null;
  return { x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h };
}

/**
 * Đặt hàng chấm mực Kiếm Ý/Kiếm Ấn vào `el` (vòng tinh chỉnh #11): giữ lại các `<span>` sẵn có, chỉ thêm/bớt cho đủ `max` và đổi lớp:
 * `on` = giọt mực đặc, không `on` = vành mực loãng; chấm VỪA được điểm thêm lớp `pop` (giọt mực rơi xuống giấy, CSS, một lần). `data-full='1'` khi đủ chấm
 * (CSS điểm kim cổ vào lòng giọt mực). `fresh` (hàng mới dựng / đổi loại / thanh lấy lại từ pool) thì không chạy `pop`.
 */
export function applyPips(el: HTMLElement, p: BarItem['pips'], fresh = false): void {
  el.dataset.k = p?.kind ?? '';
  el.dataset.full = p && p.max > 0 && p.n >= p.max ? '1' : '0';
  const max = p?.max ?? 0;
  while (el.children.length > max) el.lastElementChild!.remove();
  while (el.children.length < max) el.appendChild(document.createElement('span'));
  for (let i = 0; i < max; i++) {
    const s = el.children[i] as HTMLElement;
    const on = i < p!.n;
    const was = s.classList.contains('on');
    if (on === was && !s.classList.contains('pop')) continue;
    s.className = on ? (was || fresh ? 'on' : 'on pop') : '';
  }
}

export class StageOverlay {
  private readonly root: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly cutin: HTMLDivElement;
  private cutinTimer = 0;
  private readonly bars = new Map<string, HTMLDivElement>();
  private readonly pool: HTMLDivElement[] = [];

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'idle-ov';
    this.root.setAttribute('aria-hidden', 'true');
    this.banner = document.createElement('div');
    this.banner.className = 'idle-ov-banner';
    this.root.appendChild(this.banner);
    this.cutin = document.createElement('div');
    this.cutin.className = 'idle-ov-cutin';
    this.root.appendChild(this.cutin);
    parent.appendChild(this.root);
  }

  /** Hiện banner (hoạt họa CSS ~1,8 s, tự mờ); `end` giữ nguyên tới khi có banner khác. */
  show(text: string, kind: BannerKind, sub = ''): void {
    const b = this.banner;
    b.dataset.k = kind;
    b.innerHTML = '';
    const h = document.createElement('b');
    h.textContent = text;
    b.appendChild(h);
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      b.appendChild(s);
    }
    b.classList.remove('on');
    void b.offsetWidth; // chạy lại hoạt họa
    b.classList.add('on');
  }

  /**
   * Cut-in tuyệt chiêu: `full` = tranh ngang trượt vào + tên chiêu (≤ 2 s); `compact` = ấn triện nhỏ + tên chiêu (≈ 0,6 s). Tự tắt sau `sec`; gọi lại thì chạy lại.
   * `art` thiếu (hướng chưa có tranh) thì bản đầy đủ lùi về bản gọn.
   */
  showCutin(mode: 'full' | 'compact', title: string, sec: number, art?: string): void {
    const c = this.cutin;
    const m = mode === 'full' && !art ? 'compact' : mode;
    c.dataset.m = m;
    c.style.setProperty('--cutin-sec', `${sec}s`);
    c.innerHTML = '';
    const el = (tag: string, cls: string, parent: HTMLElement = c): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      parent.appendChild(e);
      return e;
    };
    if (m === 'full' && art) {
      // concept ns06: giấy phủ mờ khung trận, dải mực chéo như nét cọ khô ôm tranh nhân vật, viền kim mảnh, vảy kim + giọt mực bắn khỏi mép dải
      el('i', 'ci-veil');
      const band = el('div', 'ci-band');
      mask(el('i', 'ci-ink', band), BAND_INK);
      const im = el('img', 'ci-art', band) as HTMLImageElement;
      im.src = art;
      im.alt = '';
      im.draggable = false;
      mask(im, BAND_ART);
      el('i', 'ci-gild', band);
      const fl = el('span', 'ci-flakes');
      for (const f of FLAKES) {
        const i = el('i', f.ink ? 'ink' : '', fl);
        i.style.cssText = `left:${f.x}%;top:${f.y}%;width:${f.size}px;height:${(f.size * (f.ink ? 1 : 0.6)).toFixed(1)}px;--d:${f.delay};--dx:${f.dx.toFixed(0)}px;--dy:${f.dy.toFixed(0)}px`;
      }
    } else {
      mask(el('i', 'ci-ink ci-short'), BAND_SHORT);
    }
    el('b', 'ci-name').textContent = title;
    c.classList.remove('on');
    void c.offsetWidth; // chạy lại hoạt họa
    c.classList.add('on');
    window.clearTimeout(this.cutinTimer);
    this.cutinTimer = window.setTimeout(() => c.classList.remove('on'), sec * 1000 + 100);
  }

  hideBanner(): void {
    this.banner.classList.remove('on');
  }

  /** Cập nhật thanh máu; khóa không còn trong `items` bị gỡ. */
  setBars(items: readonly BarItem[]): void {
    const seen = new Set<string>();
    for (const it of items) {
      seen.add(it.key);
      const w = barWidth(it.frac);
      let el = this.bars.get(it.key);
      if (!el) {
        el = this.pool.pop() ?? document.createElement('div');
        el.className = 'idle-ov-bar';
        // <i> nét mực (máu), <b> vệt mực loang trễ (rút chậm sau khi mất máu, CSS transition có delay), <em> hàng ô Kiếm Ý/Kiếm Ấn
        el.innerHTML = '<i></i><b></b><em></em>';
        // (innerHTML mới nên <em> chưa có chữ ký: hàng chấm của đơn vị mới hiện ngay, không chạy hoạt họa "vừa điểm")
        // đặt sẵn bề rộng khi còn ngoài DOM: thanh mới (hoặc lấy lại từ pool của đơn vị khác) không chạy vệt trễ từ giá trị cũ
        (el.children[0] as HTMLElement).style.width = w;
        (el.children[1] as HTMLElement).style.width = w;
        this.root.appendChild(el);
        this.bars.set(it.key, el);
      }
      el.dataset.side = it.side;
      el.dataset.boss = it.boss ? '1' : '0';
      el.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px) translate(-50%, -100%)`;
      const fill = el.children[0] as HTMLElement;
      if (fill.style.width !== w) {
        fill.style.width = w;
        (el.children[1] as HTMLElement).style.width = w;
      }
      this.setPips(el.lastElementChild as HTMLElement, it.pips);
    }
    for (const [k, el] of this.bars) {
      if (seen.has(k)) continue;
      el.remove();
      this.pool.push(el);
      this.bars.delete(k);
    }
  }

  /** Vẽ hàng chấm Kiếm Ý/Kiếm Ấn; chỉ chạm DOM khi số chấm đổi (không tạo DOM mỗi khung). */
  private setPips(el: HTMLElement, p: BarItem['pips']): void {
    const sig = p ? `${p.kind}${p.max}:${p.n}` : '';
    if (el.dataset.sig === sig) return;
    // hàng mới dựng (chưa có chữ ký) hoặc đổi loại chấm: hiện ngay; còn lại chấm vừa điểm mới chạy hoạt họa
    const fresh = el.dataset.sig === undefined || (!!el.dataset.k && el.dataset.k !== (p?.kind ?? ''));
    el.dataset.sig = sig;
    applyPips(el, p, fresh);
  }

  dispose(): void {
    window.clearTimeout(this.cutinTimer);
    this.root.remove();
    this.bars.clear();
    this.pool.length = 0;
  }
}
