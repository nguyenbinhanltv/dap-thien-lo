import { THUYMAC } from '../../render/style/thuymac/env';

/**
 * Nhãn tên trên đầu ở Thủy Mặc (vòng tinh chỉnh #10): chữ thư pháp MỰC trên quầng giấy mềm (đọc được trên nền giấy lẫn thân quái tối),
 * thay chữ trắng viền đen / chữ CAM của boss (đỏ/cam chỉ dành cho vạch báo của địch). Vẽ vào CÙNG ô atlas của `labelBatch` nên không thêm
 * draw call hay texture. Phân cấp bằng dấu nhỏ thay vì đổi màu chữ:
 *  - boss: ấn kim nhỏ (ô thoi lá vàng cổ viền mực, không phải triện son) trước tên + một nét cọ kim tuyến gạch chân;
 *  - tinh anh: ô thoi rỗng viền kim trước tên;
 *  - quái yếu hơn nhiều cấp (`dim`): mực loãng.
 * Màu lấy cùng giá trị với token `--u-tm-*` (ui/u2/tokens.css) vì canvas không đọc được biến CSS.
 */

export type LabelMark = '' | 'boss' | 'elite' | 'dim';

export const TM_LABEL = {
  ink: THUYMAC.ink.toLowerCase(), // --u-tm-ink
  inkDim: '#434d4a', // --u-tm-ink-dim
  paper: THUYMAC.paper.toLowerCase(), // --u-tm-paper
  gold: THUYMAC.gold.toLowerCase(), // --u-tm-gold
  goldDeep: '#5a4c16', // --u-tm-gold-deep
} as const;

/** Font canvas: cùng họ với số sát thương (`--u-font-thuphap`) và nhãn HUD (`--u-font-head`). */
export const TM_NAME_FONT = '700 56px "DTL Thu Phap", "Times New Roman", serif';
export const TM_SUB_FONT = '700 30px "DTL U2 Head", "Times New Roman", serif';
/** Font cần nạp xong trước khi vẽ (chưa có thì canvas vẽ bằng font dự phòng; `labelBatch` vẽ lại ô khi font về). */
/**
 * Chữ nằm lệch lên nửa trên ô (dòng cấp sát mép trên, tên quanh giữa ô, đáy ô để trống): tên cách thanh máu nét mực bên dưới một khoảng thở.
 * `TM_LABEL_BOX`: tâm (lệch lên so với tâm ô) và nửa cao của phần chữ theo tỉ lệ chiều cao ô, cho hộp né của số sát thương.
 */
const SUB_Y = 0.17;
const NAME_Y = 0.54;
export const TM_LABEL_BOX = { up: 0.1, half: 0.38 } as const;
/** Quầng giấy quanh chữ (px ô atlas, mỗi bên) tính vào bề rộng chiếm chỗ của nhãn khi xét chồng nhau. */
export const TM_LABEL_HALO = 8;
export const TM_LABEL_FONTS = [TM_NAME_FONT, TM_SUB_FONT] as const;

export interface LabelInkSpec {
  text: string;
  sub: string;
  mark: LabelMark;
}

/** Phần ngữ cảnh canvas 2D mà nhãn dùng (để kiểm thử bằng bản giả). */
export type LabelCtx = Pick<
  CanvasRenderingContext2D,
  | 'font'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'lineJoin'
  | 'shadowColor'
  | 'shadowBlur'
  | 'globalAlpha'
  | 'measureText'
  | 'fillText'
  | 'strokeText'
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'quadraticCurveTo'
  | 'closePath'
  | 'fill'
  | 'stroke'
>;

const PAD = 28;
/** Cỡ ấn (nửa đường chéo ô thoi, px trong ô atlas) và khoảng hở tới chữ. */
const SEAL = 13;
const SEAL_GAP = 12;

/** Thu cỡ chữ cho vừa bề rộng `room`; trả bề rộng chữ sau khi thu. */
function fit(g: LabelCtx, t: string, font: string, room: number): number {
  g.font = font;
  const w = g.measureText(t).width;
  if (w <= room) return w;
  g.font = font.replace(/(\d+)px/, (_m, n: string) => `${Math.floor((Number(n) * room) / w)}px`);
  return g.measureText(t).width;
}

/** Chữ mực trên quầng giấy: quầng mờ rộng (bóng màu giấy) + viền giấy mảnh sát nét, rồi mới tô mực. */
function inkText(g: LabelCtx, t: string, x: number, y: number, fill: string, halo: number): void {
  g.lineJoin = 'round';
  g.strokeStyle = TM_LABEL.paper;
  g.shadowColor = TM_LABEL.paper;
  g.shadowBlur = halo;
  g.lineWidth = 5;
  g.globalAlpha = 0.9;
  // hai lượt: bóng canvas mỏng ở mép, chồng hai lần mới đủ dày để chữ tách khỏi thân quái tối
  g.strokeText(t, x, y);
  g.strokeText(t, x, y);
  g.shadowBlur = 0;
  g.shadowColor = 'transparent';
  g.globalAlpha = 1;
  g.fillStyle = fill;
  g.fillText(t, x, y);
  // nét bút đậm thêm một chút: nhãn chỉ cao ~40 px trên màn hình, chữ thư pháp nét mảnh dễ nhạt thành xám
  g.strokeStyle = fill;
  g.lineWidth = 1.2;
  g.strokeText(t, x, y);
}

function diamond(g: LabelCtx, x: number, y: number, r: number): void {
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r, y);
  g.lineTo(x, y + r);
  g.lineTo(x - r, y);
  g.closePath();
}

/**
 * Vẽ nhãn Thủy Mặc vào ô `w×h` có góc trên trái (`ox`, `oy`); nơi gọi đã xóa ô, đặt vùng cắt và `textAlign = center`, `textBaseline = middle`.
 * Trả bề rộng phần tên (kể cả ấn) để kiểm thử.
 */
export function drawTmLabel(g: LabelCtx, spec: LabelInkSpec, ox: number, oy: number, w: number, h: number): number {
  const cx = ox + w / 2;
  const hasSeal = spec.mark === 'boss' || spec.mark === 'elite';
  const sealW = hasSeal ? SEAL * 2 + SEAL_GAP : 0;
  const nameY = oy + h * NAME_Y;
  if (spec.sub) {
    fit(g, spec.sub, TM_SUB_FONT, w - PAD * 2);
    inkText(g, spec.sub, cx, oy + h * SUB_Y, TM_LABEL.inkDim, 8);
  }
  const tw = fit(g, spec.text, TM_NAME_FONT, w - PAD * 2 - sealW);
  // tên + ấn canh giữa cả cụm: ấn nằm bên trái, chữ lùi sang phải nửa bề rộng ấn
  const tx = cx + sealW / 2;
  const left = tx - tw / 2;
  if (spec.mark === 'boss') {
    // nét cọ kim tuyến gạch chân: đầu nét dày, đuôi nhọn, lõi vàng sẫm mảnh (đọc được trên giấy sáng)
    const y = nameY + h * 0.25;
    const x0 = left - sealW - 4;
    const x1 = left + tw + 10;
    g.shadowColor = TM_LABEL.paper;
    g.shadowBlur = 6;
    g.fillStyle = TM_LABEL.gold;
    g.beginPath();
    g.moveTo(x0, y - 1);
    g.quadraticCurveTo((x0 + x1) / 2, y - 5.5, x1, y);
    g.quadraticCurveTo((x0 + x1) / 2, y + 4.5, x0 + 6, y + 4);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
    g.strokeStyle = TM_LABEL.goldDeep;
    g.lineWidth = 1.5;
    g.globalAlpha = 0.7;
    g.beginPath();
    g.moveTo(x0 + 8, y + 1.5);
    g.quadraticCurveTo((x0 + x1) / 2, y - 1.5, x1 - 14, y + 0.5);
    g.stroke();
    g.globalAlpha = 1;
  }
  inkText(g, spec.text, tx, nameY, spec.mark === 'dim' ? TM_LABEL.inkDim : TM_LABEL.ink, 10);
  if (hasSeal) {
    const sx = left - SEAL_GAP - SEAL;
    const sy = nameY - 1;
    // quầng giấy dưới ấn
    g.shadowColor = TM_LABEL.paper;
    g.shadowBlur = 8;
    g.fillStyle = TM_LABEL.paper;
    diamond(g, sx, sy, SEAL + 1);
    g.fill();
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
    if (spec.mark === 'boss') {
      // ấn kim: ô thoi lá vàng viền mực, lòng khắc một ô thoi mực nhỏ
      g.fillStyle = TM_LABEL.gold;
      diamond(g, sx, sy, SEAL);
      g.fill();
      g.strokeStyle = TM_LABEL.ink;
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = TM_LABEL.ink;
      diamond(g, sx, sy, SEAL * 0.36);
      g.fill();
    } else {
      // tinh anh: ô thoi rỗng viền kim sẫm + chấm kim
      g.strokeStyle = TM_LABEL.goldDeep;
      g.lineWidth = 2.5;
      diamond(g, sx, sy, SEAL * 0.8);
      g.stroke();
      g.fillStyle = TM_LABEL.gold;
      diamond(g, sx, sy, SEAL * 0.34);
      g.fill();
    }
  }
  return tw + sealW;
}

/** Tỉ lệ bề rộng ô mà cụm tên (ấn + chữ + quầng giấy) thật sự chiếm, từ kết quả `drawTmLabel`: hộp xét chồng nhãn bám đúng chữ thay vì một tỉ lệ cố định. */
export function tmLabelFill(nameW: number, w: number): number {
  return Math.max(0.2, Math.min(0.96, (nameW + TM_LABEL_HALO * 2) / w));
}
