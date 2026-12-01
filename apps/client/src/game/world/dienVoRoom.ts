/**
 * Nền thử của phòng Sandbox (xưởng VFX): bốn bảng màu để soi hiệu ứng trên nền tối, sáng, cỏ và tuyết. `glow` = độ tự sáng của sàn.
 * (Class `DienVoRoom` của phòng v1 và nền `dahoa` ban đêm đã gỡ 01/12; sàn thật nằm ở `sandboxRoom.ts`.)
 */
export const DIEN_VO_FLOORS = {
  dark: { base: '#232a34', tile: '#343f4e', line: '#d6e8ff', text: '#dfeaf7', glow: 0.28 },
  light: { base: '#c9c2b2', tile: '#d8d2c4', line: '#3a4656', text: '#2a3340', glow: 0.75 },
  grass: { base: '#3f6b3a', tile: '#4c7a43', line: '#e6f2d8', text: '#eef7e2', glow: 0.5 },
  snow: { base: '#dfe8f0', tile: '#eef3f8', line: '#4a6078', text: '#34485e', glow: 0.9 },
} as const;
export type DienVoFloor = keyof typeof DIEN_VO_FLOORS;
