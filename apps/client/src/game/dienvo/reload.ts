// Đổi cờ URL cần khởi tạo lại (renderer, model, chất lượng VFX): ghi tham số rồi tải lại trang, giữ nguyên các tham số khác.
export function reloadWith(params: Record<string, string | null>): void {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v === null) u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  location.assign(u.toString());
}
