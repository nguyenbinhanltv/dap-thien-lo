/**
 * Vật cảnh Polyfork (MẶC ĐỊNH bật từ 02/12, `?pf=0` tắt): model low-poly CC BY (ghi công ở `assets/LICENSES.md`) đặt quanh sân khấu idle (sàn 56 × 56 m,
 * mép x 1272–1328, z 951–1007). Chỉ là hình, không va chạm, server không biết, nên mọi chỗ đặt TRONG sàn phải tránh vùng diễn: cách tâm sàn đấu
 * (1300, 979) ≥ 13 m, tâm bục Ải Chủ (1286, 965) ≥ 9 m, tâm bục Luận Đạo (1282, 1005) ≥ 4,8 m (`pfClear` kiểm). Vật cao (núi, tháp, bài lâu)
 * đứng ngay ngoài mép bắc để camera trận chéo từ nam thấy chúng trên rìa khung mà không che sân. Kích thước thật của nguồn (không co giãn).
 */
export interface PfPlace {
  asset: string;
  x: number;
  z: number;
  /** Quay quanh trục đứng (rad); model nhìn +Z (về phía camera ở nam). */
  yaw: number;
}

/**
 * Nhuộm tông mực theo asset (0 = giữ màu nguồn, 1 = chỉ còn đậm nhạt mực→giấy): màu đỉnh của lưới gộp được kéo về thang xám ánh lam mực
 * theo độ sáng. Núi/cầu/tháp nhuộm mạnh để thành mảng mực; cây giữ bớt sắc lục.
 */
export const PF_INK: Readonly<Record<string, number>> = {
  prop_pf_nui_karst: 0.85,
  prop_pf_cau_da: 0.6,
  prop_pf_thap_bat_giac: 0.55,
  prop_pf_da_thai_ho: 0.6,
  prop_pf_thach_thu: 0.4,
  prop_pf_tung_da: 0.25,
  // Cột sơn son của bài lâu/đình: đỏ chỉ dành cho vạch cảnh báo của địch, nên nhuộm mạnh về mực.
  prop_pf_bai_lau: 0.8,
  prop_pf_dinh_luc_giac: 0.8,
  prop_pf_den_dong: 0.3,
};

export const PF_PLACES: readonly PfPlace[] = [
  // Mép bắc (ngay ngoài sàn): bài lâu giữa, cầu đá phía tây, hai núi karst phía đông, tháp bát giác xa phía tây bắc.
  { asset: 'prop_pf_bai_lau', x: 1296, z: 948.6, yaw: 0 },
  { asset: 'prop_pf_cau_da', x: 1281, z: 947.8, yaw: 0 },
  { asset: 'prop_pf_nui_karst', x: 1311.5, z: 946.5, yaw: 0 },
  { asset: 'prop_pf_nui_karst', x: 1325, z: 944.5, yaw: 2.1 },
  { asset: 'prop_pf_thap_bat_giac', x: 1263, z: 943, yaw: 0.4 },
  // Trong sàn, sát các góc/mép.
  { asset: 'prop_pf_tung_da', x: 1274, z: 953.5, yaw: 0.5 },
  { asset: 'prop_pf_tung_da', x: 1325.5, z: 972, yaw: -1.2 },
  { asset: 'prop_pf_truc', x: 1270.5, z: 979, yaw: 0.3 },
  { asset: 'prop_pf_truc', x: 1329, z: 989, yaw: 2.4 },
  { asset: 'prop_pf_lieu', x: 1267.5, z: 999, yaw: 0.8 },
  // Cặp thạch thú canh bục Ải Chủ (nhìn về nam), đỉnh đồng sau bục.
  { asset: 'prop_pf_thach_thu', x: 1277, z: 957.5, yaw: 0 },
  { asset: 'prop_pf_thach_thu', x: 1295, z: 957.5, yaw: 0 },
  { asset: 'prop_pf_dinh_dong', x: 1286, z: 955, yaw: 0 },
  // Bục Luận Đạo: hai đèn đồng hai bên; đá Thái Hồ; đình lục giác góc đông nam.
  { asset: 'prop_pf_den_dong', x: 1276.8, z: 1003.5, yaw: 0 },
  { asset: 'prop_pf_den_dong', x: 1287.2, z: 1003.5, yaw: 0 },
  { asset: 'prop_pf_da_thai_ho', x: 1276.5, z: 994.5, yaw: 0.6 },
  { asset: 'prop_pf_da_thai_ho', x: 1313, z: 1003.5, yaw: -0.4 },
  { asset: 'prop_pf_dinh_luc_giac', x: 1320.5, z: 1000.5, yaw: 0.3 },
];

/** Vùng diễn phải trống (tâm, bán kính tối thiểu tới chỗ đặt). */
export const PF_KEEP_OUT: readonly { x: number; z: number; r: number }[] = [
  { x: 1300, z: 979, r: 13 },
  { x: 1286, z: 965, r: 9 },
  { x: 1282, z: 1005, r: 4.8 },
];

/** Chỗ đặt có nằm ngoài mọi vùng diễn không. */
export function pfClear(p: { x: number; z: number }): boolean {
  return PF_KEEP_OUT.every((k) => Math.hypot(p.x - k.x, p.z - k.z) >= k.r);
}

/** Gom chỗ đặt theo asset (một lưới gộp cho mỗi asset). */
export function pfByAsset(places: readonly PfPlace[] = PF_PLACES): Map<string, PfPlace[]> {
  const out = new Map<string, PfPlace[]>();
  for (const p of places) {
    const list = out.get(p.asset) ?? [];
    list.push(p);
    out.set(p.asset, list);
  }
  return out;
}

/** Mực (sắc lam xám của THUYMAC.ink) và giấy, tuyến tính. */
const INK = [0.05, 0.06, 0.08];
const PAPER = [0.86, 0.85, 0.8];

/** Nhuộm màu đỉnh (mảng RGB[A] tuyến tính, sải `stride`) về thang mực→giấy theo độ sáng, mức `k`. Trả về số đỉnh đã nhuộm. */
export function inkTint(arr: { length: number; [i: number]: number }, stride: number, k: number): number {
  if (k <= 0) return 0;
  const n = Math.floor(arr.length / stride);
  for (let i = 0; i < n; i++) {
    const o = i * stride;
    const r = arr[o]!;
    const g = arr[o + 1]!;
    const b = arr[o + 2]!;
    // Độ sáng kéo giãn nhẹ (đá sáng kem → giấy, rêu/sườn khuất → mực đậm).
    const l = Math.min(1, Math.max(0, (0.2126 * r + 0.7152 * g + 0.0722 * b - 0.08) * 1.25));
    for (let c = 0; c < 3; c++) {
      const ink = INK[c]! + (PAPER[c]! - INK[c]!) * l;
      arr[o + c] = arr[o + c]! + (ink - arr[o + c]!) * k;
    }
  }
  return n;
}
