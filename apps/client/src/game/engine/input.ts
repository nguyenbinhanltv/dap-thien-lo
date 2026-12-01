// R-8: tách từ game/engine.ts (hàm nhận `g: Game`, trước là phương thức private của lớp Game).
import { C } from '@dtl/shared';
import { levelId } from '../../base/levelCtx';
import { spotAt } from '../camera/vista';
import { closeTopPanel, get,  set, setHudPref, togglePanel } from '../../ui/store';
import { unlockAudio } from '../audio/audio';
import { budgetPixelRatio } from '../../render/post';
import { engineKeysActive, isKeyFor, KEY_ACTIONS, preventsDefault } from '../../input/bindings';
import { QUALITY, WEBGL2_MAX_PIXELS, isWebGPU } from './common';
import { skipCine } from './cine';
import { bindTouch } from './touch';
import { onClick } from './click';
import { pickGround } from '../camera/pickGround';
import type { Game } from '../engine';

/**
 * Tab ẩn: dừng vòng lặp render nhưng giữ kết nối (Colyseus vẫn nhận state qua WebSocket, server
 * tự cho nhân vật đứng yên khi thiếu input). Hiện lại: bắt về vị trí server rồi chạy tiếp.
 */
function setHidden(eng: Game, hidden: boolean): void {
  if (eng.disposed || !eng.renderer) return;
  if (hidden) {
    eng.renderer.setAnimationLoop(null);
    return;
  }
  eng.lastT = performance.now();
  eng.acc = 0;
  eng.pending.length = 0;
  eng.snapToServer = true;
  eng.renderer.setAnimationLoop(() => eng.frame());
}

export function bindInput(eng: Game): void {
  eng.on(window, 'resize', () => onResize(eng));
  // Chống kẹt phím (luật chi tiết ở `KeyState`): mất focus, đổi tab, rời trang thì xóa sạch tập phím.
  eng.on(window, 'blur', () => eng.keys.clear('blur'));
  eng.on(window, 'focus', () => eng.keys.clear('focus'));
  eng.on(window, 'pagehide', () => eng.keys.clear('pagehide'));
  eng.on(document as unknown as HTMLElement, 'visibilitychange', () => {
    eng.keys.clear('visibility');
    setHidden(eng, document.hidden);
  });
  // Bấm chuột ở bất cứ đâu (kể cả trên HUD) cũng bỏ qua cảnh mở đầu, đúng như gợi ý "bấm phím bất kỳ".
  eng.on(window, 'pointerdown', () => skipCine(eng), { capture: true });
  eng.on(window, 'keydown', (e: KeyboardEvent) => {
    // Idle: không ghi phím, không chặn mặc định, không gửi di chuyển/né lên server (xem `engineKeysActive`).
    if (!engineKeysActive(false, get().debugOpen)) return;
    if (!e.repeat) skipCine(eng);
    eng.keys.onDown(e.code, e.altKey, e.repeat);
    onKeyDown(eng, e);
  });
  eng.on(window, 'keyup', (e: KeyboardEvent) => {
    eng.keys.onUp(e.code);
  });
  const c = eng.canvas;
  eng.on(c, 'contextmenu', (e: Event) => e.preventDefault());
  bindTouch(eng);
  eng.on(c, 'pointerdown', (e: PointerEvent) => {
    unlockAudio();
    skipCine(eng);
    c.focus();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (e.pointerType === 'touch') return; // cảm ứng: `engine/touch.ts`
    if (eng.iso) {
      // Camera chéo: chuột phải = đi tới điểm (chỉ ý định, như WASD); chuột trái = chọn/đánh. Không kéo xoay.
      eng.iso.cursor = { x: e.clientX, y: e.clientY };
      if (e.button === 2) {
        eng.iso.project(eng.camera, window.innerWidth, window.innerHeight, pickGround(eng.renderPos));
        const g = eng.iso.ground;
        if (g && !eng.typing()) {
          eng.iso.setDest(g.x, g.z, g.y);
        }
      } else if (e.button === 0) onClick(eng, e.clientX, e.clientY);
      return;
    }
  });
  eng.on(c, 'pointermove', (e: PointerEvent) => {
    if (eng.iso && e.pointerType !== 'touch') eng.iso.cursor = { x: e.clientX, y: e.clientY };
  });
  eng.on(c, 'pointerleave', () => {
    if (eng.iso) eng.iso.cursor = null;
  });
  eng.on(
    c,
    'wheel',
    (e: WheelEvent) => {
      e.preventDefault();
      eng.camFrame.cancel(); // camera chéo khóa cả khoảng cách: lăn chuột không đổi camera
    },
    { passive: false },
  );
}

export function onResize(eng: Game): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const q = QUALITY[get().quality] ?? QUALITY.medium!;
  // WebGL2 nghẽn GPU ở preset Cao (T6: 25–67 fps ở pixelRatio ~2): hạ ngân sách điểm ảnh xuống bằng preset Vừa.
  const maxPixels = isWebGPU(eng.renderer) ? q.maxPixels : Math.min(q.maxPixels, WEBGL2_MAX_PIXELS);
  eng.renderer.setPixelRatio(budgetPixelRatio(w, h, q.pixelRatio, maxPixels));
  eng.renderer.setSize(w, h);
  eng.camera.aspect = w / h;
  eng.camera.updateProjectionMatrix();
}

function onKeyDown(eng: Game, e: KeyboardEvent): void {
  unlockAudio();
  if (get().phase !== 'game') return;
  if (eng.typing()) return;
  const code = e.code;
  const action = KEY_ACTIONS[code];
  if (action === 'target') {
    e.preventDefault();
    const id = eng.ents.nextTarget(eng.targetId, eng.cur.x, eng.cur.z);
    if (id) eng.setTarget(id, 'mon');
    return;
  }
  if (preventsDefault(code)) e.preventDefault();
  if (e.repeat) return;
  // Camera chéo: Space = né về phía con trỏ (server kiểm hồi, quãng, khung bất tử). Ngự kiếm vẫn dùng Space để bay lên.
  if (eng.iso && code === 'Space' && !eng.wantFly && !eng.cur.flying) {
    eng.send(C.DODGE, eng.iso.aimMsg());
    return;
  }
  eng.keys.press(code);
  if (code === 'KeyU') {
    eng.vista.dismiss(spotAt(levelId(), eng.renderPos.x, eng.renderPos.z));
    return;
  }
  if (isKeyFor(code, 'forward') || isKeyFor(code, 'back')) eng.autorun = false;
  switch (action) {
    case 'fly':
      eng.toggleFly();
      break;
    case 'meditate':
      eng.toggleMeditate();
      break;
    case 'interact':
      eng.interact();
      break;
    case 'autorun':
      eng.autorun = !eng.autorun;
      break;
    case 'bag':
      togglePanel('bag');
      break;
    case 'char':
      togglePanel('char');
      break;
    case 'method':
      togglePanel('method');
      break;
    case 'help':
      togglePanel('help');
      break;
    case 'settings':
      togglePanel('settings');
      break;
    case 'chat':
      // Đang thu gọn thì Enter mở lại hẳn (lưu), không chỉ mở tạm để gõ rồi lại thu.
      if (get().chatCollapsed) setHudPref('chatCollapsed', false);
      set({ chatOpen: true });
      break;
    case 'cancel':
      // Esc lần lượt: đóng bảng → bỏ chọn mục tiêu.
      if (closeTopPanel()) break;
      eng.clearTarget();
      break;
    case 'debug':
      // Bảng F3 chỉ mở ở bản dev hoặc khi URL có ?debug.
      if (eng.debugOk) set({ debugOpen: !get().debugOpen });
      eng.hudAt = 0;
      break;
  }
}
