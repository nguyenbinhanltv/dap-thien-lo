// Chấm "vân giấy không rung khi pan" từ hai ảnh pan-a/pan-b của `src/thuymac.ts --pan 1` (xem scenarios/thuymac.ts).
//   node tools/perf/panscore.mjs <pan-a.png> <pan-b.png>
// Mảnh sàn bên phải nhân vật (không đè HUD/chat): tìm độ trượt (dx, dy) làm sai số tuyệt đối trung bình thấp nhất; in sai số lúc khớp và lúc không trượt.
import sharp from 'sharp';
const [a, b] = process.argv.slice(2);
const load = async (f) => {
  const { data, info } = await sharp(f).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const A = await load(a);
const B = await load(b);
const crop = { x: Math.round(A.w * 0.62), y: Math.round(A.h * 0.36), w: Math.round(A.w * 0.2), h: Math.round(A.h * 0.22) };
const mad = (dx, dy) => {
  let s = 0;
  let n = 0;
  for (let y = crop.y; y < crop.y + crop.h; y += 2)
    for (let x = crop.x; x < crop.x + crop.w; x += 2) {
      const xb = x + dx;
      const yb = y + dy;
      if (xb < 0 || yb < 0 || xb >= B.w || yb >= B.h) continue;
      s += Math.abs(A.data[y * A.w + x] - B.data[yb * B.w + xb]);
      n++;
    }
  return s / Math.max(1, n);
};
let best = { dx: 0, dy: 0, m: Infinity };
for (let dy = -80; dy <= 80; dy++) for (let dx = -300; dx <= 300; dx++) {
  const m = mad(dx, dy);
  if (m < best.m) best = { dx, dy, m };
}
console.log(JSON.stringify({ crop, shift: [best.dx, best.dy], madMatched: +best.m.toFixed(2), madNoShift: +mad(0, 0).toFixed(2) }));
