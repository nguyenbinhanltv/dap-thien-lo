/** Đài Thí Luyện dùng được khi bản dev/`?debug=1` (`debugAllowed`) và server cho lệnh GM (`dev`). Bản chơi thường: ẩn nút vào. Thuần, không nạp kho UI. */
export const labAvailable = (s: { debugAllowed: boolean; dev: boolean }): boolean => s.debugAllowed && s.dev;
