/**
 * Thử vật cảnh Polyfork (`?pf=1`, mặc định tắt): sáu model low-poly CC BY (ghi công ở `assets/LICENSES.md`) đặt quanh MÉP sân khấu idle
 * (sàn 56 × 56 m, tâm `STAGE_CENTER`, mép x 1272–1328, z 951–1007). Chỉ là hình: đặt ngoài vùng đi lại (hoặc sát mép sau bục Ải Chủ), không
 * thêm va chạm, server không biết. Kích thước là kích thước thật của nguồn (không co giãn), `s` luôn 1.
 */
export interface PfPlace {
  asset: string;
  x: number;
  z: number;
  /** Quay quanh trục đứng (rad); model nhìn +Z (về phía camera ở nam). */
  yaw: number;
}

export const PF_PLACES: readonly PfPlace[] = [
  // Hai núi đá vôi 13 m sau mép bắc (phông xa sau bục Ải Chủ và sàn đấu).
  { asset: 'prop_pf_nui_karst', x: 1291, z: 943, yaw: 0 },
  { asset: 'prop_pf_nui_karst', x: 1314, z: 940, yaw: 2.1 },
  // Cầu đá vòm nối khe giữa hai núi.
  { asset: 'prop_pf_cau_da', x: 1302.5, z: 945, yaw: 0 },
  // Tùng mọc trên đá ở hai góc bắc, ngoài mép.
  { asset: 'prop_pf_tung_da', x: 1276, z: 947.5, yaw: 0.5 },
  { asset: 'prop_pf_tung_da', x: 1331, z: 958, yaw: -1.2 },
  // Cụm trúc hai mép đông/tây.
  { asset: 'prop_pf_truc', x: 1267.5, z: 984, yaw: 0.3 },
  { asset: 'prop_pf_truc', x: 1332.5, z: 992, yaw: 2.4 },
  // Cặp thạch thú hai bên cổng nam, nhìn ra ngoài.
  { asset: 'prop_pf_thach_thu', x: 1295, z: 1012.6, yaw: 0 },
  { asset: 'prop_pf_thach_thu', x: 1305, z: 1012.6, yaw: 0 },
  // Đỉnh đồng sát mép bắc sau bục Ải Chủ.
  { asset: 'prop_pf_dinh_dong', x: 1286, z: 955.5, yaw: 0 },
];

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
