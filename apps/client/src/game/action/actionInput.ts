// Điều khiển của chế độ chơi tay (docs/handbook/action-mode.md): bàn phím (WASD/mũi tên chạy, phím 1–4 tung chiêu, 5/R tuyệt chiêu) và
// ý định từ cần ảo/nút chạm (qua `actionStore`). Hàm thuần đổi ý định MÀN HÌNH (phải, lên) → hướng THẾ GIỚI (mx, mz) theo yaw camera.
// Chỉ ý định của người chơi; `ActionSim` quyết chạy/đánh ra sao. Không dùng `eng.keys` (bàn phím idle thuộc về UI, xem `engineKeysActive`):
// trình nghe riêng này chỉ sống khi sân khấu chơi tay đang chạy.
import { ACTION_ULT_SLOT } from '@dtl/shared';

/** Ý định trên màn hình: `x` sang phải, `y` lên trên (−1..1, đã chuẩn hóa nếu dài hơn 1). */
export interface ScreenIntent {
  x: number;
  y: number;
}

const KEYS_UP = ['KeyW', 'ArrowUp'];
const KEYS_DOWN = ['KeyS', 'ArrowDown'];
const KEYS_LEFT = ['KeyA', 'ArrowLeft'];
const KEYS_RIGHT = ['KeyD', 'ArrowRight'];
/** Mọi phím chạy (để chặn cuộn trang bằng mũi tên khi đang chơi). */
export const MOVE_KEYS: ReadonlySet<string> = new Set([...KEYS_UP, ...KEYS_DOWN, ...KEYS_LEFT, ...KEYS_RIGHT]);

const any = (held: ReadonlySet<string>, codes: readonly string[]): boolean => codes.some((c) => held.has(c));

/** Kẹp vectơ về độ dài ≤ 1 (đường chéo không nhanh hơn đường thẳng). */
export function clampUnit(x: number, y: number): ScreenIntent {
  const l = Math.hypot(x, y);
  return l > 1 ? { x: x / l, y: y / l } : { x, y };
}

/** Tập phím đang giữ → ý định màn hình; hai phím ngược nhau triệt tiêu, chéo chuẩn hóa về 1. */
export function keysIntent(held: ReadonlySet<string>): ScreenIntent {
  const x = (any(held, KEYS_RIGHT) ? 1 : 0) - (any(held, KEYS_LEFT) ? 1 : 0);
  const y = (any(held, KEYS_UP) ? 1 : 0) - (any(held, KEYS_DOWN) ? 1 : 0);
  return clampUnit(x, y);
}

/**
 * Ý định màn hình → hướng chạy trong thế giới theo yaw camera (quy ước `cameraPosition`: camera nhìn theo (sin yaw, cos yaw)).
 * "Lên màn hình" = hướng camera nhìn (chiếu xuống sàn); "phải" = bên phải camera. Camera mặc định yaw π (nhìn về bắc −z): W → (0, −1), D → (+1, 0).
 */
export function intentToWorld(i: ScreenIntent, camYaw: number): { mx: number; mz: number } {
  const fx = Math.sin(camYaw);
  const fz = Math.cos(camYaw);
  // phải = nhìn × lên: (fx, 0, fz) × (0, 1, 0) = (−fz, 0, fx)
  const rx = -fz;
  const rz = fx;
  const c = clampUnit(i.x, i.y);
  const mx = c.x * rx + c.y * fx;
  const mz = c.x * rz + c.y * fz;
  // khử −0 / sai số rất nhỏ cho dễ đọc và so sánh
  return { mx: Math.abs(mx) < 1e-9 ? 0 : mx, mz: Math.abs(mz) < 1e-9 ? 0 : mz };
}

/** Phím → ô chiêu: Digit1..4 / Numpad1..4 = khe Pháp Lệnh 0..3; Digit5 / Numpad5 / R = tuyệt chiêu; còn lại −1. */
export function castSlotOfKey(code: string): number {
  const m = /^(?:Digit|Numpad)([1-5])$/.exec(code);
  if (m) {
    const n = Number(m[1]);
    return n === 5 ? ACTION_ULT_SLOT : n - 1;
  }
  return code === 'KeyR' ? ACTION_ULT_SLOT : -1;
}

const typingIn = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Trình nghe bàn phím của chế độ chơi tay: giữ tập phím chạy, đẩy ô chiêu vừa bấm vào `onCast`. Bỏ qua khi đang gõ chữ hoặc có Ctrl/Cmd/Alt;
 * mất focus/ẩn tab thì xóa phím (chống kẹt phím). Gỡ bằng `dispose()`.
 */
export class ActionKeys {
  readonly held = new Set<string>();
  private readonly down = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || typingIn(e.target)) return;
    if (MOVE_KEYS.has(e.code)) {
      this.held.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
      return;
    }
    if (e.repeat) return;
    const slot = castSlotOfKey(e.code);
    if (slot >= 0) this.onCast(slot);
  };
  private readonly up = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };
  private readonly clear = (): void => this.held.clear();

  constructor(
    private readonly onCast: (slot: number) => void,
    private readonly target: Window = window,
  ) {
    target.addEventListener('keydown', this.down);
    target.addEventListener('keyup', this.up);
    target.addEventListener('blur', this.clear);
    target.document?.addEventListener('visibilitychange', this.clear);
  }

  intent(): ScreenIntent {
    return keysIntent(this.held);
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.down);
    this.target.removeEventListener('keyup', this.up);
    this.target.removeEventListener('blur', this.clear);
    this.target.document?.removeEventListener('visibilitychange', this.clear);
    this.held.clear();
  }
}

/** Gộp bàn phím và cần ảo: cần ảo đang đẩy thì thắng (giống `buildInput` của engine), không thì bàn phím. */
export function mergeIntent(keys: ScreenIntent, stick: ScreenIntent | null): ScreenIntent {
  if (stick && (stick.x !== 0 || stick.y !== 0)) return clampUnit(stick.x, stick.y);
  return keys;
}
