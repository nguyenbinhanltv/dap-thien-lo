// Điểm vào duy nhất của phòng tập Diễn Võ Trường. Chỉ được gọi sau cổng `import.meta.env.DEV && FLAGS.dienvo` (frameLoop.ts),
// nên toàn bộ thư mục này và ui/dienvo bị loại khỏi bundle production. Không ghi gì lên server hay nhân vật thật.
import { createRoot, type Root } from 'react-dom/client';
import { createElement } from 'react';
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';
import { AnimBench } from './anim';
import { FLAGS } from '../../base/flags';
import { DvCamera } from './camera';
import { DvHud } from './hud';
import { Scene, scenarioFromQuery } from './scene';
import { Transport } from './transport';
import { sampleMeters, type Meters } from './meters';
import { DienVoPanel } from '../../ui/dienvo/DienVoPanel';

export interface DienVoCtx {
  eng: Game;
  stage: IdleStage;
  /** Số đo mới nhất (cập nhật mỗi 250 ms). */
  meters(): Meters;
  cam: DvCamera;
  time: Transport;
  scene: Scene;
  anim: AnimBench;
  hud: DvHud;
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;

export function mountDienVo(eng: Game, stage: IdleStage): void {
  if (host) return;
  host = document.createElement('div');
  host.dataset.testid = 'dienvo-host';
  document.body.appendChild(host);
  root = createRoot(host);
  // fps tự đo bằng rAF (engine chỉ giữ CPU ms)
  let frames = 0;
  let last = performance.now();
  let fps = 0;
  let raf = 0;
  const loop = (now: number): void => {
    frames++;
    if (now - last >= 500) {
      fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const cam = new DvCamera(eng, stage);
  const time = new Transport(eng, stage);
  // bảng bắt đầu từ đúng kịch bản của trận đầu (frameLoop dựng theo cùng tham số URL)
  const scene = new Scene(stage, scenarioFromQuery(location.search));
  if (!FLAGS.dienvoGm) void scene.init();
  const anim = new AnimBench(eng);
  const hud = new DvHud(eng, stage, () => (FLAGS.dienvoGm ? (stage.myPath?.() ?? 'kiem_tu') : scene.s.path));
  // nối server thật (`?dienvo=gm`): sân khấu phát trận của server, phòng tập không dựng trận mock
  if (FLAGS.dienvoGm) time.restartable = false;
  else time.onRestart = () => scene.apply();
  const ctx: DienVoCtx = { eng, stage, meters: () => sampleMeters(eng, fps), cam, time, scene, anim, hud };
  root.render(createElement(DienVoPanel, { ctx }));
  (window as unknown as { __dienvo?: unknown }).__dienvo = ctx;
  const stopWhenGone = window.setInterval(() => {
    if (!eng.disposed) return;
    window.clearInterval(stopWhenGone);
    cancelAnimationFrame(raf);
    cam.dispose();
    time.dispose();
    anim.dispose();
    hud.dispose();
    root?.unmount();
    host?.remove();
    host = null;
    root = null;
  }, 1000);
}
