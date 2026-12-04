import { BrushButton, TmIcon, type TmIconName } from '../u2/tm';
import type { HarvestReport } from './model';
import { I, bpShort, fmt, fmtTime, oreName, stageName } from './common';
import { goldFlakes } from './dotphaLogic';
import './harvest.css';
import { TmArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

const FLAKES = goldFlakes(16);

/** Thời gian giữ hộp khi đóng (vòng #C32): ấn "Nhận" đóng xuống giấy (~150 ms) rồi cuộn giấy mới chìm vào sương (180 ms). Khớp `harvest.css`. */
export const HARVEST_OUT_MS = 340;

/** Ấn mực số giờ vắng mặt (vòng #C32): ≥ 1 giờ thì số giờ (một chữ số lẻ như `fmtTime`), dưới 1 giờ thì số phút (tối thiểu 1). */
export function harvestSeal(sec: number): { n: string; unit: string } {
  const s = Math.max(0, Math.round(sec));
  if (s >= 3600) return { n: (s / 3600).toFixed(1).replace('.', ',').replace(/,0$/, ''), unit: I('harvest.sealH') };
  return { n: String(Math.max(1, Math.round(s / 60))), unit: I('harvest.sealM') };
}

/**
 * Màn Thu Hoạch offline (lát cắt "Thủy Mặc sống", concept ns04): cuộn giấy trục gỗ mở từ giữa ra, nơ kim tuyến trên đầu, phần thưởng chính
 * (Tu Vi, Linh Thạch, Khoáng) thành hàng ô lớn có icon + số, mảnh Đồ Phổ gom thành lưới chữ nhỏ bên dưới, vảy kim rơi, nút "Nhận" kim tuyến.
 * Số liệu do server tính (`HarvestReport`); màn chỉ hiển thị. Hiện khi mở game sau ≥ 1 phút.
 * Vòng #C32: ấn mực số giờ bế quan đóng xuống góc giấy khi cuộn mở xong; phần thưởng thành SỔ GHI từng dòng (đĩa icon · tên · số thư pháp,
 * Tu Vi là dòng đầu lớn hơn có nét kim) nổi khỏi sương nối đuôi (`--hv-i`), mảnh Đồ Phổ có tiêu đề + tên ngắn; bấm "Nhận" thì nút đóng ấn
 * xuống giấy (vành ấn kim + nút lún) rồi cuộn mới chìm (`HARVEST_OUT_MS`). Giảm chuyển động: hiện thẳng, không nhịp nào.
 */
export function Harvest({ report, onClose, leaving }: { report: HarvestReport; onClose: () => void; leaving?: boolean }) {
  const empty = report.runs === 0 || (report.tuVi === 0 && report.linhThach === 0);
  // `art` = tranh Thủy Mặc (Tu Vi, Khoáng theo bậc; atlas `tm`), `icon` = icon mực dự phòng / sprite kit (Linh Thạch giữ `item_stone`).
  const tiles: { key: string; icon: TmIconName; art?: string; label: string; n: number }[] = empty
    ? []
    : [
        { key: 'tuvi', icon: 'tu', art: 'tu_vi', label: I('res.tuvi'), n: report.tuVi },
        { key: 'stone', icon: 'stone', label: I('hdr.stone'), n: report.linhThach },
        ...Object.entries(report.ores).map(([k, v]) => ({ key: k, icon: 'ore' as const, art: k, label: oreName(k), n: v })),
      ];
  const shards = empty ? [] : Object.entries(report.shards);
  const seal = harvestSeal(report.seconds);
  return (
    <div className={leaving ? 'idle-modal hv-modal is-leaving' : 'idle-modal hv-modal'} role="dialog" aria-modal="true" aria-label={I('harvest.title')} data-testid="idle-harvest" inert={leaving || undefined}>
      {/* Vân Mực (kit): nền loang như giấy thấm nước, cuộn giấy nổi lên từ sương; đóng thì chìm lại, nền khô dần */}
      <i className={leaving ? 'idle-modal-veil tm-mist-lift' : 'idle-modal-veil tm-mist-veil'} aria-hidden="true" />
      <div className="hv-flakes" aria-hidden="true">
        {FLAKES.map((f, i) => (
          <i key={i} style={{ left: `${f.x}%`, width: f.size, height: f.size * 0.6, animationDelay: `${f.delay - 0.6}s`, ['--dx' as string]: `${f.drift}vw` }} />
        ))}
      </div>
      <div className={leaving ? 'hv tm-mist-sink' : 'hv tm-mist-rise'}>
        <i className="hv-roll hv-roll-l" aria-hidden="true" />
        <i className="hv-roll hv-roll-r" aria-hidden="true" />
        <div className="hv-paper">
          <span className="hv-bow" aria-hidden="true" />
          <h3>{I('harvest.title')}</h3>
          {/* ấn mực số giờ bế quan (trang trí: dòng phụ ngay dưới đã đọc thời gian cho trình đọc màn hình) */}
          <span className="hv-seal" aria-hidden="true" data-testid="idle-harvest-seal">
            <b>{seal.n}</b>
            <small>{seal.unit}</small>
          </span>
          <p className="hv-sub">{I('harvest.sub', { time: fmtTime(report.seconds), runs: report.runs, stage: stageName(report.stage), tier: report.tier })}</p>
          {report.capped && <p className="idle-note">{I('harvest.capped', { cap: fmtTime(8 * 3600) })}</p>}
          {report.fellBack && <p className="idle-note idle-warn">{I('harvest.fellback', { tier: report.tier })}</p>}
          {empty ? (
            <EmptyArt kind="bag">{I('harvest.none')}</EmptyArt>
          ) : (
            <ul className="hv-rows">
              {tiles.map((t, i) => (
                <li key={t.key} className="hv-row" data-lead={i === 0 || undefined} style={{ ['--hv-i' as string]: i }}>
                  <span className="hv-ico">
                    {t.art ? <TmArt id={t.art} size={i === 0 ? 40 : 34} fallback={t.icon} /> : <TmIcon name={t.icon} size={i === 0 ? 30 : 26} />}
                  </span>
                  <span className="hv-lbl">{t.label}</span>
                  <b className="hv-n">{fmt(t.n)}</b>
                </li>
              ))}
            </ul>
          )}
          {shards.length > 0 && (
            <section className="hv-shards" style={{ ['--hv-i' as string]: tiles.length }}>
              <h4>{I('forge.shards')}</h4>
              <ul>
                {shards.map(([k, v]) => (
                  <li key={k}>
                    <TmIcon name="bp" size={14} />
                    <span>{bpShort(k)}</span>
                    <b>{fmt(v)}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {report.levelsGained > 0 && <p className="idle-note idle-up hv-up" style={{ ['--hv-i' as string]: tiles.length + 1 }}>{I('harvest.levels', { n: report.levelsGained })}</p>}
          <div className="hv-act tm-weighty" style={{ ['--hv-i' as string]: tiles.length + 2 }}>
            {/* hộp thoại modal: tiêu điểm vào nút nhận ngay khi hiện (Enter/Space nhận được luôn) */}
            <BrushButton variant="gold" size="l" icon="seal" autoFocus onClick={onClose} data-testid="idle-harvest-claim">
              {I('harvest.claim')}
            </BrushButton>
          </div>
        </div>
      </div>
    </div>
  );
}
