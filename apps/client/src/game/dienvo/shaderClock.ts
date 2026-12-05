// Đồng hồ shader của phòng tập (DV2-6a): nút `time`/`deltaTime` của TSL đọc `NodeFrame` của three, tự cộng theo giờ thật (`performance.now`)
// mỗi lần vẽ, kể cả khi Thanh thời gian đang Dừng. Hình có dòng nhiễu theo `time` (lưỡi chém/gợn `slash`/`ink`, vệt, ấn, nước…) vì thế vẫn rung
// lúc Dừng: hai ảnh chụp cùng mốc khác nhau, nên bước "đổi Cường độ phải lệch ảnh hơn nhiễu" của `shots dienvo` (Sự kiện FX) có lúc sát ngưỡng.
// Ở đây giữ đồng hồ shader đứng yên khi Dừng (cộng đúng dt của mỗi Bước), chạy tiếp từ đó khi bỏ Dừng. Chỉ phòng tập (Transport), không đổi game.

/** Phần `NodeFrame` của three r178 dùng ở đây (`renderer._nodes.nodeFrame`). */
export interface ShaderFrame {
  time: number;
  deltaTime: number;
  update(): void;
}

/** `NodeFrame` của renderer, null khi chưa có (renderer chưa init, test). */
export function shaderFrameOf(renderer: unknown): ShaderFrame | null {
  const nf = (renderer as { _nodes?: { nodeFrame?: unknown } | null } | null | undefined)?._nodes?.nodeFrame as Partial<ShaderFrame> | undefined;
  return nf && typeof nf.update === 'function' && typeof nf.time === 'number' ? (nf as ShaderFrame) : null;
}

/**
 * Bọc `frame.update`: sau bước cộng giờ thật của three, `held()` khác null thì ghi đè `time` bằng giá trị đó (`deltaTime` = phần chênh so với
 * trước khi cập nhật, đứng yên = 0). Trả hàm gỡ (trả `update` gốc).
 */
export function holdShaderTime(frame: ShaderFrame, held: () => number | null): () => void {
  const orig = frame.update;
  frame.update = function (this: ShaderFrame): void {
    const before = this.time;
    orig.call(this);
    const t = held();
    if (t === null) return;
    this.deltaTime = Math.max(0, t - before);
    this.time = t;
  };
  return () => {
    frame.update = orig;
  };
}
