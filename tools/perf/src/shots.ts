// pnpm shots <kịch bản> --out <thư mục> [tham số riêng]: một lệnh cho mọi kịch bản chụp ảnh/quay video kiểm thử.
//   pnpm shots --list                 liệt kê kịch bản
//   pnpm shots <kịch bản> --help      tham số của kịch bản
//   pnpm shots --out <thư mục> …      không ghi tên = kịch bản `dienvo` (bộ ảnh chuẩn phòng tập; `points` và các kịch bản bản đồ thế giới đã chuyển vào archive ở X3)
// Chung cho mọi kịch bản: --out (tương đối thì tính từ nơi gõ lệnh), --renderer webgpu|webgl2; cổng PORT/CLIENT_PORT
// (mặc định 2675/5175). Khung tự chạy `pnpm dev` với DB tạm, mở Chrome tắt tiếng (?mute=1, --mute-audio), tự tắt server.
// Thêm kịch bản: tạo `scenarios/<tên>.ts` export default một `Scenario` rồi thêm vào bảng dưới (xem `lib/scenario.ts`).
import { args, flag } from './lib/env';
import { runScenario, type Scenario } from './lib/scenario';
import asset from './scenarios/asset';
import dienvo from './scenarios/dienvo';
import labui2 from './scenarios/labui2';
import zonecheck from './scenarios/zonecheck';
import roomperf from './scenarios/roomperf';
import bossfaces from './scenarios/bossfaces';
import mons from './scenarios/mons';
import sbxv2 from './scenarios/sbxv2';
import idlestage from './scenarios/idlestage';
import idleui from './scenarios/idleui';
import sbxdirect from './scenarios/sbxdirect';
import animlab from './scenarios/animlab';
import ktlab from './scenarios/ktlab';
import vfxlab from './scenarios/vfxlab';
import vfxmon from './scenarios/vfxmon';
import hoatruc from './scenarios/hoatruc';
import hudplay from './scenarios/hudplay';
import touch from './scenarios/touch';
import ui from './scenarios/ui';
import vfx from './scenarios/vfx';
import fxlib from './scenarios/fxlib';

const SCENARIOS: Scenario[] = [
  mons,
  bossfaces,
  asset,
  vfx,
  ui,
  hudplay,
  touch,
  hoatruc,
  sbxv2,
  idlestage,
  idleui,
  sbxdirect,
  animlab,
  ktlab,
  vfxlab,
  vfxmon,
  dienvo,
  labui2,
  zonecheck,
  roomperf,
  fxlib,
];

const name = args[0] && !args[0].startsWith('--') ? args[0] : 'dienvo';
const sc = SCENARIOS.find((s) => s.name === name);
if (flag('--list') || !sc) {
  if (!sc) console.error(`không có kịch bản "${name}"\n`);
  console.log('Kịch bản (pnpm shots <tên> --out <thư mục>):\n' + SCENARIOS.map((s) => `  ${s.name.padEnd(8)} ${s.desc}`).join('\n'));
  process.exitCode = sc ? 0 : 1;
} else if (flag('--help')) {
  console.log(`pnpm shots ${sc.name} --out <thư mục> [--renderer webgpu|webgl2] ${sc.usage ?? ''}\n  ${sc.desc}`);
} else {
  await runScenario(sc);
}
