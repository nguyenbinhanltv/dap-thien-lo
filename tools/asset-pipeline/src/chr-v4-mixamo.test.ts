import { describe, expect, it } from 'vitest';
import { mixamoToTripo } from './chr-v4-mixamo.js';

// 78 xương Tripo của model gốc (cùng tên ở hai giới).
const TRIPO = new Set(
  ['Hip', 'Pelvis', 'Waist', 'Spine01', 'Spine02', 'NeckTwist01', 'Head']
    .concat(['L', 'R'].flatMap((s) => ['Thigh', 'Calf', 'Foot', 'ToeBase', 'Clavicle', 'Upperarm', 'Forearm', 'Hand'].map((b) => `${s}_${b}`)))
    .concat(['L', 'R'].flatMap((s) => ['Index', 'Mid', 'Ring', 'Pinky', 'Thumb'].flatMap((f) => [1, 2, 3].map((i) => `${s}_${f}${i}`)))),
);

/** 65 xương Mixamo chuẩn (có ngón, không có mắt). */
const MIXAMO = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End'].concat(
  ['Left', 'Right'].flatMap((s) => [
    'Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase', 'Toe_End',
    ...['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].flatMap((f) => [1, 2, 3, 4].map((i) => `Hand${f}${i}`)),
  ].map((b) => `${s}${b}`)),
);

describe('mixamoToTripo', () => {
  it('đủ 65 xương Mixamo, mọi xương ánh xạ vào một xương Tripo có thật', () => {
    expect(MIXAMO).toHaveLength(65);
    for (const n of MIXAMO) {
      const t = mixamoToTripo(n);
      expect(t, n).not.toBeNull();
      expect(TRIPO.has(t!), `${n} → ${t}`).toBe(true);
    }
  });
  it('vài ánh xạ cụ thể', () => {
    expect(mixamoToTripo('Hips')).toBe('Pelvis');
    expect(mixamoToTripo('LeftUpLeg')).toBe('L_Thigh');
    expect(mixamoToTripo('RightForeArm')).toBe('R_Forearm');
    expect(mixamoToTripo('LeftHandMiddle4')).toBe('L_Mid3');
    expect(mixamoToTripo('Neck')).toBe('NeckTwist01');
    expect(mixamoToTripo('Foo')).toBeNull();
  });
});
