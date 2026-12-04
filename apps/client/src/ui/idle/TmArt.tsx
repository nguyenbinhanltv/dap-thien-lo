import { realmOfLevel } from '@dtl/shared';
import { ContentIcon } from '../ContentIcon';
import { TmIcon, type TmIconName } from '../u2/tm';

/**
 * Tranh Thủy Mặc ngoài trang bị (2026-12, tấm atlas trong suốt `tm` + `por` của `icons.json`, thứ tự ô ở `tools/icons/tm-sheets.json`).
 * Nạp lười qua `ContentIcon`; khi tấm chưa tải (hoặc thiếu ô) thì vẽ `fallback` (icon mực `TmIcon` cũ), nên chỗ dùng không bao giờ trống.
 * Trang trí thuần (`aria-hidden`): nhãn do control cha. `round` = chân dung khung tròn vẽ bằng mã (đĩa giấy + viền mực, cắt tròn).
 */
export function TmArt({ id, size, fallback, round, tone, className }: { id: string | undefined; size: number; fallback: TmIconName; round?: boolean; tone?: 'gold'; className?: string }) {
  const fb = <TmIcon name={fallback} size={Math.round(size * (round ? 0.5 : 0.6))} />;
  return (
    <span className={'tm-art' + (round ? ' is-round' : '') + (className ? ' ' + className : '')} data-tone={tone} style={{ width: size, height: size }} aria-hidden="true">
      {id ? <ContentIcon def={{ icon: id }} className="tm-art__img" fallback={fb} /> : fb}
    </span>
  );
}

/** Chiêu có tranh Thủy Mặc (khóa atlas `tm_<id chiêu>`, tách khỏi ô `skl_*` bán tả thực của atlas cũ). */
const TM_SKILLS = new Set([
  'skl_hoanh_kiem_pha_mach',
  'skl_thien_kiem_vu',
  'skl_phi_kiem_truy_hon',
  'skl_kiem_khi_tram',
  'skl_van_kiem_quy_tong',
  'skl_ho_phong_hoan_vu',
  'skl_ngung_than_an',
  'skl_mai_hoa_phong_an',
  'skl_co_chi_tran_the',
]);
export const skillArtId = (skill: string): string | undefined => (TM_SKILLS.has(skill) ? 'tm_' + skill : undefined);

/** Icon một chiêu (thanh kỹ năng, Pháp Lệnh): tranh ấn tròn giấy ngà; chưa có tranh thì kiếm/ấn mực như cũ. */
export function SkillArt({ skill, size, ult }: { skill: string; size: number; ult?: boolean }) {
  return <TmArt id={skillArtId(skill)} size={size} fallback={ult ? 'seal' : 'sword'} className="tm-art-skill" />;
}

/** Huy hiệu 9 đại cảnh giới có Ải (Ngưng Khí → Dương Thực); cảnh giới cao hơn giữ huy hiệu cuối. */
const REALM_BADGES = ['ngung_khi', 'truc_co', 'ket_dan', 'nguyen_anh', 'hoa_than', 'anh_bien', 'van_dinh', 'am_hu', 'duong_thuc'] as const;
export const realmBadgeId = (level: number): string => 'realm_' + REALM_BADGES[Math.max(0, Math.min(REALM_BADGES.length - 1, realmOfLevel(level)))];
/** Hướng Tu: kiếm thẳng / lưỡi liềm mực. */
export const pathArtId = (path: string): string => 'path_' + (path === 'tuyet_thuc' ? 'tuyet_thuc' : 'kiem_tu');
/** Đạo Vị Luận Đạo (`so`, `trung`, `cao`, `dai_thanh`, `tong_su`). */
export const pvpTierArtId = (tier: string): string => 'pvp_' + tier;
/** Rương {n} của Nhật Khóa / Mốc Thưởng (bậc 1–3; bậc cao hơn dùng rương 3). */
export const chestArtId = (tier: number): string => 'chest_' + Math.max(1, Math.min(3, Math.round(tier)));
/** Chân dung người chơi theo hướng tu (Luận Đạo). */
export const playerPortraitId = (path: string): string => (path === 'tuyet_thuc' ? 'por_tuyet_thuc' : 'por_kiem_tu');

/**
 * Chân dung tròn (Ải Chủ theo id quái `boss_*`, boss Tông Môn `sb_*`, Linh Bạn `lb_*`, người chơi `por_*`). Tranh `por` là bán thân vẽ
 * sát mép trên (búi tóc, sừng, tai) nên `.tm-art-por` thu tranh lại trong khung tròn để đỉnh đầu không bị vành cắt (`idle.css`, #C50).
 */
export function PortraitArt({ id, size, fallback = 'boss', tone }: { id: string | undefined; size: number; fallback?: TmIconName; tone?: 'gold' }) {
  return <TmArt id={id} size={size} fallback={fallback} round tone={tone} className="tm-art-por" />;
}

