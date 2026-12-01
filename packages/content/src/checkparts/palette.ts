// Tách từ check.ts (tối ưu Đợt E): palette.

import { APPEARANCE, hasString, ITEM } from '../index';

import { err } from './base';
// ---- ngoại hình người chơi: chỉ giới tính ----
{
  const g = APPEARANCE.genders.find((x) => x.id === APPEARANCE.defaultGender);
  if (!g || !g.enabled) err(`appearance: defaultGender ${APPEARANCE.defaultGender} phải được bật`);
  for (const x of APPEARANCE.genders) if (!hasString(`appearance.gender.${x.id}`)) err(`appearance: thiếu chuỗi appearance.gender.${x.id}`);
}

export const needItem = (id: string, where: string) => {
  if (!ITEM.has(id)) err(`${where}: vật phẩm không tồn tại ${id}`);
};
export const needStr = (key: string) => {
  if (!hasString(key)) err(`thiếu chuỗi i18n: ${key}`);
};
