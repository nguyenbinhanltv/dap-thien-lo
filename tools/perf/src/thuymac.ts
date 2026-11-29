// Điểm chạy riêng của kịch bản `thuymac` (ảnh môi trường Sandbox · Thủy Mặc Kim Tuyến): `pnpm --filter @dtl/perf exec tsx src/thuymac.ts --out <thư mục>`.
import { runScenario } from './lib/scenario';
import thuymac from './scenarios/thuymac';

void runScenario(thuymac);
