import { loadArtUrl } from '../../ui/Art';
import { mountBootScene } from '../../ui/u2/boot/bootScene';
import { levelId } from '../../base/levelCtx';

/**
 * Tranh nền màn tiêu đề và màn tải (ảnh Codex, nạp lười sau khung đầu). Màn tải chọn theo vùng người chơi đứng lần cuối
 * (lưu localStorage), lần đầu là Lạc Kiếm Tông. Thiếu ảnh hoặc tải lỗi thì giữ nền sương CSS của #boot.
 */
const KEY = 'dtl.lastZone';
const LEVEL_KEY = 'dtl.lastLevel';
const DEFAULT_ZONE = 'load_song';

/** Level riêng có một tranh màn tải chung (E2): bản đồ nào chưa có ảnh thì rơi về logic vùng Vân Lam. */
const LEVEL_ART: Record<string, string> = {
  doan_mach: 'doan_mach',
  phuc_mach_quat: 'phuc_mach_quat',
  phuc_mach: 'doan_mach',
  van_hai: 'van_hai_phu_dao',
  kinh_nguyet: 'van_hai_phu_dao',
  thien_khuyet: 'thien_khuyet_co_thanh',
  than_tang: 'thien_khuyet_co_thanh',
  // Chương 5 dùng tranh mới của chương (cùng tranh với bản đồ chương, `chapters.json`).
  bac_hoang: 'bac_hoang',
  xich_tan_khich: 'bac_hoang',
  kim_da_cung: 'bac_hoang',
  do_kiep_bac_hoang: 'bac_hoang',
  // Chương 6: tranh riêng Âm Dương Giới (Giới Trì dùng chung).
  van_dinh: 'van_dinh',
  gioi_tri: 'van_dinh',
};

/** Id ảnh theo level (vùng Vân Lam — tông môn, hồ, rừng, thung lũng — đã gỡ ở X5b): level không có tranh riêng dùng tranh mặc định. */
function zoneArtId(_x: number, _z: number): string {
  return LEVEL_ART[levelId()] ?? DEFAULT_ZONE;
}

let last = '';
/** Gọi trước khi đổi level: màn tải của lần chuyển này hiện ngay tranh của level đích. */
export function rememberLevel(id: string): void {
  // Level không có tranh riêng thì về tranh mặc định (Kiếm Trủng theo biome), không giữ tranh của level trước;
  // `last` cập nhật theo để `rememberZone` ghi lại đúng vùng khi người chơi đã vào thế giới.
  const art = LEVEL_ART[id] ?? (id === 'kiem_trung' ? 'kiem_trung' : DEFAULT_ZONE);
  last = art;
  try {
    localStorage.setItem(KEY, art);
    localStorage.setItem(LEVEL_KEY, id);
  } catch {
    /* localStorage bị chặn: bỏ qua */
  }
}

/** Gọi định kỳ khi đang chơi: ghi nhớ vùng hiện tại (chỉ ghi khi đổi). */
export function rememberZone(x: number, z: number): void {
  const id = zoneArtId(x, z);
  if (id === last) return;
  last = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* localStorage bị chặn: bỏ qua */
  }
}

/** Level đích của lần chuyển gần nhất (đặt ở `rememberLevel`); rỗng nếu chưa có: màn tải lấy tên nơi đến theo level này. */
export function lastLevel(): string {
  try {
    return localStorage.getItem(LEVEL_KEY) || '';
  } catch {
    return '';
  }
}

export function lastZoneArt(): string {
  try {
    return localStorage.getItem(KEY) || DEFAULT_ZONE;
  } catch {
    return DEFAULT_ZONE;
  }
}

/** Đặt tranh nền cho #boot: `title` (màn đăng nhập) hoặc id vùng (màn tải). `zone` thì che cảnh 3D tiêu đề. */
export async function setBootArt(id: string, mode: 'title' | 'zone'): Promise<void> {
  const boot = document.getElementById('boot');
  if (!boot) return;
  const url = await loadArtUrl('loading', id);
  if (!url) return;
  let img = boot.querySelector<HTMLImageElement>('.ts-art');
  if (!img) {
    img = document.createElement('img');
    img.className = 'ts-art';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    boot.insertBefore(img, boot.querySelector('.ts-scene'));
  }
  const el = img;
  const show = () => {
    boot.classList.add('art-on');
    boot.classList.toggle('art-zone', mode === 'zone');
    el.classList.add('ready');
    // Nền sơn thủy nhiều lớp (U2-4): tranh đã giải mã xong thì dựng lớp; `?scene=0` giữ ảnh tĩnh.
    if (new URLSearchParams(location.search).get('scene') !== '0') void mountBootScene(boot, url, mode);
  };
  if (el.getAttribute('src') === url) return show();
  el.classList.remove('ready');
  el.onload = show;
  // Lỗi tải/giải mã: trả về nền sương CSS (bỏ art-on/art-zone để hiện lại đồi và cảnh 3D).
  el.onerror = () => {
    boot.classList.remove('art-on', 'art-zone');
    el.classList.remove('ready');
    el.removeAttribute('src');
  };
  el.src = url;
}

/** Vùng chuỗi của tranh màn tải: quyết định phụ đề và các dòng tải theo vùng (Vân Lam là mặc định, không hậu tố). */
export type LoadRegion = 'van_lam' | 'doan_mach' | 'van_hai' | 'thien_khuyet' | 'bac_hoang' | 'van_dinh';
const REGION_OF_ART: Record<string, LoadRegion> = {
  doan_mach: 'doan_mach',
  phuc_mach_quat: 'doan_mach',
  van_hai_phu_dao: 'van_hai',
  thien_khuyet_co_thanh: 'thien_khuyet',
  bac_hoang: 'bac_hoang',
  van_dinh: 'van_dinh',
};
export const regionOfArt = (art: string): LoadRegion => REGION_OF_ART[art] ?? 'van_lam';
