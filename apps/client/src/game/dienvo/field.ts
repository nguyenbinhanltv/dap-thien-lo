// Chế độ sân của Diễn Võ Trường (DV2-0c): Soi (mặc định: một đối tượng trên nền đo) · Phát lại (đấu trường cũ, `IdleStage`) · Chơi tay (`ActionStage`) · Biển Quái (horde).
// Soi và Phát lại cùng chạy trên `IdleStage` nên đổi qua lại tại chỗ; Chơi tay/Biển Quái là sân khấu khác loại: tải lại trang với URL tương ứng.
// URL cũ có tham số cảnh (`scene.ts`, `?lab=…`, `play=action|horde`, `?dienvo=gm`, `?crowd=`) vẫn mở đúng chế độ cũ; chỉ `?dienvo=1` trơn mới vào Soi.
import { SCENARIO_KEYS, SOI_KEYS, shareUrl, type Scenario } from './scene';
import type { DvKind, DvSel } from './selection';

export const DV_FIELDS = ['soi', 'replay', 'action', 'horde'] as const;
export type DvField = (typeof DV_FIELDS)[number];
/** Loại đối tượng Soi hiển thị được (`scene` thuộc Phát lại). */
export const SOI_KINDS: readonly DvKind[] = ['char', 'clip', 'skill', 'monster', 'boss', 'item'];

/** Hai chế độ chạy trên sân khấu phát lại (đổi tại chỗ, không tải trang). */
export const onReplayStage = (f: DvField): boolean => f === 'soi' || f === 'replay';

/** Chế độ sân theo URL lúc mở. */
export function fieldFromQuery(search: string): DvField {
  const q = new URLSearchParams(search);
  if (q.get('dienvo') === 'gm') return 'replay';
  const play = q.get('play');
  if (play === 'horde') return 'horde';
  if (play === 'action') return 'action';
  const f = q.get('field');
  if (f === 'soi' || f === 'replay') return f;
  if (q.has('sel')) return 'soi';
  const lab = q.get('lab');
  const scene = SCENARIO_KEYS.some((k) => k !== 'lab' && k !== 'play' && q.has(k)) || (lab !== null && lab !== 'dienvo') || ['crowd', 'pvp', 'tower'].some((k) => q.has(k));
  return scene ? 'replay' : 'soi';
}

/** `sel=<loại>:<id>` (+ `owner=`) → lựa chọn; sai định dạng/loại lạ → null. */
export function selFromQuery(search: string): DvSel | null {
  const q = new URLSearchParams(search);
  const raw = q.get('sel') ?? '';
  const i = raw.indexOf(':');
  if (i <= 0 || i === raw.length - 1) return null;
  const kind = raw.slice(0, i) as DvKind;
  if (!SOI_KINDS.includes(kind)) return null;
  const owner = q.get('owner');
  return { kind, id: raw.slice(i + 1), ...(owner ? { owner } : {}) };
}

/**
 * URL mở thẳng chế độ `f` (link chia sẻ, đổi chế độ cần tải trang). Giữ tham số không thuộc cảnh (renderer, chr, fxq, auto…); luôn `dienvo=1&mute=1`.
 * Soi: bỏ mọi tham số cảnh, ghi `sel`/`owner`. Phát lại: kịch bản `s` (Chơi tay → Hình nộm). Chơi tay/Biển Quái: kịch bản `s` + `play=action|horde`.
 */
export function fieldUrl(href: string, f: DvField, s: Scenario, sel: DvSel | null): string {
  if (f === 'soi') {
    const u = new URL(href);
    for (const k of [...SCENARIO_KEYS, ...SOI_KEYS, 'crowd', 'crowdMon', 'crowdLod', 'pvp', 'tower']) u.searchParams.delete(k);
    u.searchParams.set('dienvo', '1');
    u.searchParams.set('mute', '1');
    if (sel && SOI_KINDS.includes(sel.kind)) {
      u.searchParams.set('sel', `${sel.kind}:${sel.id}`);
      if (sel.owner) u.searchParams.set('owner', sel.owner);
    } else u.searchParams.set('field', 'soi');
    u.hash = '';
    return u.toString();
  }
  if (f === 'replay') return shareUrl(href, s.arena === 'action' ? { ...s, arena: 'dummy' } : s);
  const u = new URL(shareUrl(href, { ...s, arena: 'action' }));
  if (f === 'horde') u.searchParams.set('play', 'horde');
  return u.toString();
}

/**
 * Chế độ sân đang chạy + đổi chế độ. Soi ↔ Phát lại đổi tại chỗ qua `swap` (mount nối với `DvViewer`/`Scene`); sang/ra Chơi tay hoặc Biển Quái
 * thì tải lại trang (`navigate`).
 */
export class DvFieldCtl {
  private readonly subs = new Set<() => void>();

  constructor(
    public mode: DvField,
    private readonly o: {
      /** Đổi tại chỗ giữa hai chế độ cùng sân khấu phát lại (Soi ↔ Phát lại); `rebuild` = sang Phát lại thì dựng lại trận kịch bản. */
      swap: (to: 'soi' | 'replay', rebuild: boolean) => void;
      scenario: () => Scenario;
      navigate?: (url: string) => void;
    },
  ) {}

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Đổi chế độ sân. Cùng loại sân khấu thì đổi ngay, khác loại thì tải lại trang. */
  set(to: DvField, sel: DvSel | null = null): void {
    if (to === this.mode) return;
    if ((to === 'soi' || to === 'replay') && onReplayStage(this.mode)) {
      this.mode = to;
      this.o.swap(to, true);
      this.emit();
      return;
    }
    (this.o.navigate ?? ((u: string) => location.assign(u)))(fieldUrl(location.href, to, this.o.scenario(), sel));
  }

  /** Ghi nhận đã sang Phát lại mà không dựng lại trận (Scene sắp tự dựng: `Scene.preApply`). */
  markReplay(): void {
    if (this.mode !== 'soi') return;
    this.mode = 'replay';
    this.o.swap('replay', false);
    this.emit();
  }
}
