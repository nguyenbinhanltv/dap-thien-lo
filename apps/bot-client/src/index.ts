// Bot headless để test tải game idle (W3b, 01/12: bot Sandbox/MMORPG đã gỡ cùng SandboxSim).
// Chạy: pnpm bots --count 100 --duration 300 [--url ws://localhost:2567] [--prefix bot] [--verbose] [--gm-idle]
// Mặc định chạy bot idle (xem idle.ts); `--idle` giữ để tương thích lệnh cũ. --gm-idle: bot tự đặt cấp 30 + vàng bằng idle.gm (server cần IDLE_DEV_GM=1).
// Không có --url thì dùng SERVER_URL hoặc PORT (xem target.ts).

import { defaultServerWs } from './target';
import { runIdleBots } from './idle';

function arg(name: string, def: string): string {
  const i = process.argv.indexOf('--' + name);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  return v ? v : def;
}

const COUNT = Number(arg('count', '10'));
const DURATION = Number(arg('duration', '60'));
const URL = arg('url', defaultServerWs());
const PREFIX = arg('prefix', 'bot');
const VERBOSE = process.argv.includes('--verbose');

runIdleBots(COUNT, DURATION, PREFIX, { url: URL, gm: process.argv.includes('--gm-idle'), verbose: VERBOSE });
