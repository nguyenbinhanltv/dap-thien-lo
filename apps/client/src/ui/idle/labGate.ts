/**
 * Đài Thí Luyện KHÔNG còn mở được từ trong game idle (W2a, 01/12): sân khấu idle là room mỏng không có quái/tick nên lệnh GM của `LabV2`
 * (`/gm dummy|boss|dps|cast`) không có tác dụng. Thử chiêu/boss dùng `?idle=mock&lab=…` (docs/handbook/dien-vo-truong.md, phòng thử thuần client). Thuần, không nạp kho UI.
 */
export const labAvailable = (_s: { debugAllowed: boolean; dev: boolean }): boolean => false;
