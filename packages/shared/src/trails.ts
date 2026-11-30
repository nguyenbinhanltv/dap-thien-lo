// Đường mòn vẽ trên bản đồ (minimap/bản đồ lớn): chỉ để hiển thị.

/** Đường mòn tự động cho level không có `TRAILS` riêng: nối tâm các vùng liên tiếp theo cấp (đường đi tu luyện). */
export function autoTrails(zones: { lvMin: number; poly: [number, number][] }[], hub?: [number, number]): [number, number][][] {
  // Có trạm trung tâm ngoài mọi vùng (Đoạn Mạch Cổ Cốc): đường mòn tỏa từ trạm tới tâm từng vùng.
  if (hub)
    return zones.map((z): [number, number][] => [
      hub,
      [z.poly.reduce((a, p) => a + p[0], 0) / z.poly.length, z.poly.reduce((a, p) => a + p[1], 0) / z.poly.length],
    ]);
  const centers = [...zones]
    .sort((a, b) => a.lvMin - b.lvMin)
    .map((z): [number, number] => [
      z.poly.reduce((a, p) => a + p[0], 0) / z.poly.length,
      z.poly.reduce((a, p) => a + p[1], 0) / z.poly.length,
    ]);
  return centers.slice(1).map((c, i): [number, number][] => [centers[i]!, c]);
}

/** Đường mòn của level: nối tâm các vùng (hoặc tỏa từ trạm trung tâm nếu nằm ngoài mọi vùng). */
export function trailsOf(
  _levelId: string,
  zones: { lvMin: number; poly: [number, number][] }[],
  play?: { cx: number; cz: number },
): [number, number][][] {
  const inside = (poly: [number, number][], x: number, z: number): boolean => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i]!;
      const [xj, zj] = poly[j]!;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const hub: [number, number] | undefined = play && !zones.some((z) => inside(z.poly, play.cx, play.cz)) ? [play.cx, play.cz] : undefined;
  return autoTrails(zones, hub);
}
