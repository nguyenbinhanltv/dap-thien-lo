// Điểm vào riêng của kịch bản `chrv4` (chưa gắn vào `pnpm shots`): pnpm --filter @dtl/perf exec tsx src/chrv4.ts --out <thư mục> [...]
import { runScenario } from './lib/scenario';
import sc from './scenarios/chrv4';

await runScenario(sc);
