/**
 * Mọi tham số URL của client đọc ở đây (R-4a). Ngoài file này không ai được `new URLSearchParams(location.search)`:
 * thêm cờ mới thì thêm vào `FLAG_DOCS` + `readFlags` để cờ có kiểu, có mô tả, có phạm vi.
 *
 * Phạm vi: `user` = người chơi dùng được; `diag` = chẩn đoán hiệu năng, so ảnh; `test` = chỉ tài khoản thử (server kiểm lại);
 * `viewer` = trang xem asset/UI. Tham số riêng của trang xem (`file`, `id`, `voice`, `hit`, `pose`…) đọc bằng `urlParams()`.
 * Không có `location` (test node): mọi cờ về mặc định.
 */

interface Flags {
  /** `?mute=1` tắt tiếng (playtest luôn dùng). */
  mute: boolean;
  /** `?auto=<đạo hiệu>` tự đăng nhập bằng tài khoản thử. */
  auto: string | null;
  /** `?dev` hiện đường đăng nhập thử ngoài localhost. */
  dev: boolean;
  /** `?debug` mở bảng F3 và dòng số đo ở bản build. */
  debug: boolean;
  /** `?models=legacy`: luôn dùng model khối (dự phòng khi nạp GLB lỗi). */
  legacyModels: boolean;
  /** `?batch=0` tắt gộp draw call VFX (chẩn đoán hiệu năng). */
  batching: boolean;
  /** `?procfx=0` tắt các ô sprite đã thay bằng shader thủ tục (render/vfx/procSprites; mặc định BẬT cho ô đã qua cổng chất lượng; dùng để so A/B). */
  procFx: boolean;
  /** `?vfxlab=1` (chỉ dev) phòng thử VFX: gắn `window.__vfxlab` (tạm dừng, chậm, bước đơn, đồng hồ ngân sách) cho `pnpm shots vfxlab`. */
  vfxLab: boolean;
  /** `?animlab=1` (chỉ dev) phòng thử animation Thân Pháp: gắn `window.__animlab`. */
  animLab: boolean;
  /** Lớp Thân Pháp (cường điệu góc chéo, nảy bước, pivot, clip Patch...) trên nhân vật v3; mặc định BẬT, `?thanphap=0` tắt. Lớp riêng Kiếm tu (idle, pose `_tp`, cut-in, lướt thấp) chỉ chạy với công pháp Kiếm tu. */
  thanPhap: boolean;
  /** `?vfxwarm=0` tắt biên dịch trước VFX (chẩn đoán). */
  vfxWarm: boolean;
  /** `?aura=0` tắt hào quang cảnh giới (so số đo trước/sau, RFX-1). */
  aura: boolean;
  /** `?fxq=low|medium|high` ép chất lượng hiệu ứng (chuỗi thô, `fxSettings` chỉ nhận ba giá trị đó); `?fxq=0` tắt bản VFX AAA (xem `fxAaa`). */
  fxq: string | null;
  /**
   * Bản VFX "AAA" (timeline `<id>__aaa`: tụ lực neo tay, khựng + khung va chạm, hình khối theo hướng tu, dư âm mực; làm mềm chạm sàn). MẶC ĐỊNH BẬT từ 01/12
   * (người dùng duyệt); `?fxq=0` lùi về bản chính (timeline shader-first `<id>`, giữ một vòng). `?fxq=aaa` cũ vẫn nhận (không đổi gì).
   */
  fxAaa: boolean;
  /** `?fxsoft=<hệ số>`: nhân khoảng làm mềm chạm sàn của VFX; 0 = tắt (để so ảnh bật/tắt); mặc định 1 khi bản AAA bật (`fxAaa`), 0 khi không. */
  fxsoft: number;
  /** `?idlecam=top`: sân khấu idle dùng khung camera cũ (nghiêng 0,6 rad, FOV 32°, chỉ thấy mặt sàn) để so với khung mới có dải núi xa. */
  idleCamTop: boolean;
  /** `?proplod0=<hệ số>` nhân ngưỡng LOD0 của prop không phải cây (mặc định 0,7; 1 = như trước). */
  propLod0: number;
  /** `?shadowhz=<số>` tần suất vẽ lại bản đồ bóng mặt trời tối đa (Hz); 0 = mỗi khung; mặc định 50 (v3cpu). */
  shadowHz: number;
  /** `?renderer=webgl2|webgpu|auto` (xem `rendererChoice`). */
  renderer: string | null;
  /** `?keeptex=1` giữ bản sao texture phía CPU sau khi đã lên GPU (đối chứng heap JS, O4′). */
  keepTex: boolean;
  /** `?chr=hi`: Kiếm tu nam và Lâm Thồn dùng bản thường chi tiết (`chr_v4_nam`, `chr_lam_thon`, ~24k tam giác) để so với bản low-poly MẶC ĐỊNH (`*_lp`, ~5k, flat shading). */
  chrHi: boolean;
  /** `?chrink=1`: đường lùi rẻ — bật lại xử lý Thủy Mặc trên NHÂN VẬT người chơi (tô bậc `toonBands` + viền mực `InkHulls`). Mặc định TẮT: nhân vật hiển thị chất liệu Tripo gốc. Quái/boss giữ mực bất kể cờ này. */
  chrInk: boolean;
  /** `?inkweld=0` tắt pháp tuyến hàn của vỏ viền mực lưới v4 (đối chứng trước/sau, chỉ chẩn đoán). */
  inkWeld: boolean;
  /** `?gputime=1` bật timestamp query (chỉ công cụ đo). */
  gpuTime: boolean;
  /** `?slowmo=<0.05..1>` chậm thời gian hiển thị (chỉ dev). */
  slowmo: number;
  /** `?quiet=1` bỏ nháy trúng đòn khi quay VFX (chỉ dev). */
  quiet: boolean;
  /** `?music=<id>` nghe thử bài (chỉ dev). */
  music: string | null;
  /** `?ambient=<id>` nghe thử âm môi trường (chỉ dev). */
  ambient: string | null;
  /** `?cine=0` tắt cảnh mở đầu và cảnh boss/chuyển pha (công cụ đo bench/crowd/load/compat dùng để camera đo không bị cảnh điện ảnh chiếm). */
  cinematics: boolean;
  /** `?bf=0` tắt bướm trang trí (so ảnh, đo). */
  butterflies: boolean;
  /** `?hero=0` tắt viền nhân vật (hero light, C1). */
  hero: boolean;
  /** `?animx=0` tắt bộ animation Tu Tiên mới của Kiếm tu (clip kt_*, spring áo/tóc, ngự kiếm rời tay) để so A/B với clip Tripo cũ. */
  animx: boolean;
  /** `?brk=0` tắt vật thể vỡ (vò, bia, cọc). */
  breakables: boolean;
  /** `?isoyaw=<độ>` ghi đè hướng nhìn cố định của camera chéo (chỉ để chọn hướng đẹp nhất cho từng bản đồ). */
  isoYaw: number | null;
  /** `?vista=0` tắt "khoảnh khắc mở tầm nhìn" (camera hạ thấp khi ngự kiếm / đứng ở điểm ngắm cảnh). */
  vista: boolean;
  /**
   * `?style=thuymac` (xem dưới), MẶC ĐỊNH (không có `?style=`) từ 29/11; `?style=goc` = hình gốc không style (công cụ đo). Giá trị lạ = mặc định.
   * `?style=painted` đã bỏ ở D5 (01/12), `?style=da` bỏ 29/11, `?style=dahoa` (Dạ Họa, nền đêm) bỏ 01/12 cùng cảnh ban đêm: đều là giá trị lạ = mặc định.
   */
  style: 'thuymac' | null;
  /**
   * `?style=thuymac` (C "Thủy Mặc Kim Tuyến", 29/11) là style MẶC ĐỊNH của cả game: nền phòng Sandbox `thuymac` + preset StyleLab; nhân vật/VFX/UI giấy rẽ nhánh theo cờ này. Phần ngoài Sandbox mới sửa dần.
   * Đường ống hình: hai cờ thành phần `painted` + `da` (hậu kỳ, mặt nạ, tô bậc, viền mực) cùng bật theo style này.
   */
  thuymac: boolean;
  /**
   * Hai thành phần của phong cách, suy từ `style`: `painted` = nền vẽ tay của Họa Cảnh (đất, cỏ, cây, đá hai tông, bút Kuwahara);
   * `da` = lớp Dạ Cảnh (nay không còn đêm: mood theo loại trận, nhân vật/quái tô chia bậc + viền mực, lớp tối quanh trận, rung trauma).
   * `?style=thuymac` bật CẢ HAI. Mã rẽ nhánh theo hai cờ này, không so `style`.
   */
  painted: boolean;
  da: boolean;
  /** `?paint=0..3` mức lớp Kuwahara của Họa Cảnh (0 tắt; không có cờ: 3 = bút rộng bán kính 2). */
  paint: number | null;
  /** `?far=1|0` (cần style có nền vẽ tay): ép bật/tắt vùng xa nướng một lần (FarBackdrop). Không có cờ: theo bảng level (`render/painted/theme.ts` `far`; Vân Lam tắt vì thung lũng kín). */
  far: boolean | null;
  /** `?paintdbg=dry` (cần style có nền vẽ tay): đất xuất mặt nạ đất trần ra màn hình (R = (r−g của màu đỉnh)×10, G = mặt nạ dùng để tô, B = 0) để gỡ lỗi. */
  paintDbg: 'dry' | 'vc' | null;
  /** `?touch=1|0` ép bật/tắt chế độ cảm ứng (U2-6; kiểm thử, ghi đè cài đặt). */
  touch: boolean | null;
  /** Sandbox/game cũ (docs/handbook/sandbox-v2.md): `?game=sandbox` ; mặc định TẮT: vào game idle (docs/handbook/idle-design.md). */
  sandbox: boolean;
  /** `?idle=mock`: game idle dùng API cục bộ + trận thử (không server thật). */
  idleMock: boolean;
  /** Quái "thú khói mực" của Thủy Mặc (render/style/thuymac/actorInk.ts): bật khi style = thuymac (các style khác giữ tô 2 bậc). */
  tmActor: boolean;
  /** Bộ VFX Kiếm tu port từ demo Gemini (render/vfx/kiemFx.ts, game/fx/kiemSkills.ts); MẶC ĐỊNH BẬT cho Kiếm tu từ 01/12 (người dùng duyệt), `?kiemfx=0` lùi về bản AAA. */
  kiemfx: boolean;
}

/** Mô tả từng tham số, để người sau biết cờ nào còn sống. */
export const FLAG_DOCS: Readonly<Record<string, { scope: 'user' | 'diag' | 'test' | 'viewer'; doc: string }>> = {
  style: {
    scope: 'diag',
    doc: '=thuymac: Thủy Mặc Kim Tuyến ban ngày, MẶC ĐỊNH khi không có ?style= (không còn cảnh đêm); =goc: hình gốc không style (bán tả thực, art-bible v3); công cụ đo luôn đặt style tường minh',
  },
  far: {
    scope: 'diag',
    doc: '=1: vùng xa Họa Cảnh (núi nướng một lần, render/painted/farBackdrop.ts); =0 tắt; WebGPU; mặc định theo level (Bắc Hoang bật)',
  },
  paintdbg: { scope: 'diag', doc: '=dry|vc: gỡ lỗi mảng đất trần của Họa Cảnh (xuất mặt nạ ra đất; xem render/painted/theme.ts dryMix)' },
  paint: { scope: 'diag', doc: '0..3: mức Kuwahara của nền vẽ tay (0 tắt, mặc định 3)' },
  vista: { scope: 'diag', doc: '0: tắt camera mở tầm nhìn (hạ thấp khi ngự kiếm và ở điểm ngắm cảnh)' },
  isoyaw: { scope: 'diag', doc: 'độ: ghi đè hướng nhìn cố định của camera chéo (chọn hướng đẹp nhất cho từng bản đồ)' },
  touch: { scope: 'user', doc: '=1 ép chế độ cảm ứng, =0 ép tắt (mặc định theo thiết bị + Cài đặt)' },
  kiemfx: { scope: 'user', doc: '=0 lùi VFX Kiếm tu về bản AAA (mặc định BẬT: bộ phi kiếm/dải lụa/trăng khuyết port từ demo Gemini, theme Tiên Đạo); render/vfx/kiemFx.ts, docs/handbook/vfx-animation.md' },
  idle: { scope: 'test', doc: '=mock: game idle dùng API cục bộ + trận thử, không cần server idle (mặc định: server thật qua room idle)' },
  game: { scope: 'test', doc: '=idle: game idle auto-battler (UI ui/idle, docs/handbook/idle-ui.md); =sandbox : ép về Sandbox/game cũ (QA). MẶC ĐỊNH idle (cả pnpm dev lẫn build, từ 30/11); VITE_DEFAULT_GAME=sandbox khi build giữ Sandbox' },
  mute: { scope: 'user', doc: 'tắt tiếng (playtest luôn bật)' },
  auto: { scope: 'test', doc: 'tự đăng nhập bằng đạo hiệu thử' },
  dev: { scope: 'test', doc: 'hiện đăng nhập thử ngoài localhost' },
  debug: { scope: 'diag', doc: 'bảng F3 + dòng số đo ở bản build' },
  models: { scope: 'diag', doc: '=legacy: model khối (dự phòng)' },
  batch: { scope: 'diag', doc: '=0: tắt gộp draw call VFX' },
  procfx: { scope: 'diag', doc: '=0: dùng lại sprite vẽ tay cho các ô đã thay bằng shader thủ tục (PROC_TILES trong render/vfx/procSprites; mặc định bật; so A/B)' },
  vfxlab: { scope: 'test', doc: '=1 (dev): phòng thử VFX, gắn window.__vfxlab; dùng với pnpm shots vfxlab' },
  animlab: { scope: 'test', doc: '=1 (dev): phòng thử animation Thân Pháp, gắn window.__animlab; dùng với pnpm shots animlab' },
  thanphap: {
    scope: 'diag',
    doc: '=0: tắt lớp Thân Pháp (mặc định bật: cường điệu góc chéo, nảy bước, pivot, clip Patch cho mọi hệ; idle/chiêu/cut-in mới chỉ Kiếm tu)',
  },
  vfxwarm: { scope: 'diag', doc: '=0: tắt biên dịch trước VFX' },
  aura: { scope: 'diag', doc: '=0: tắt hào quang cảnh giới trên nhân vật' },
  fxsoft: { scope: 'diag', doc: 'hệ số làm mềm chạm sàn của VFX (0 tắt; mặc định 1 khi bản AAA bật)' },
  idlecam: { scope: 'diag', doc: '=top: sân khấu idle về khung camera cũ (nghiêng 0,6 rad, FOV 32°, không thấy dải núi xa); để so ảnh trước/sau' },
  fxq: { scope: 'diag', doc: 'low|medium|high: ép chất lượng hiệu ứng; =0: tắt bản VFX AAA (mặc định BẬT từ 01/12), về timeline chính (shader-first); docs/handbook/vfx-forge.md' },
  proplod0: { scope: 'test', doc: 'hệ số ngưỡng LOD0 của prop (mặc định 0,7)' },
  shadowhz: { scope: 'test', doc: 'tần suất vẽ lại bản đồ bóng tối đa (Hz, 0 = mỗi khung, mặc định 50)' },
  renderer: { scope: 'diag', doc: 'webgl2|webgpu|auto' },
  chr: { scope: 'diag', doc: '=hi Kiếm tu nam và Lâm Thồn dùng bản thường chi tiết để so với bản low-poly mặc định (flat shading); giá trị khác (kể cả =lp) = mặc định low-poly' },
  chrink: { scope: 'diag', doc: '=1 bật lại tô bậc + viền mực Thủy Mặc trên nhân vật người chơi (mặc định tắt, nhân vật hiện chất liệu Tripo gốc); quái/boss luôn giữ mực' },
  inkweld: { scope: 'diag', doc: '=0 tắt pháp tuyến hàn của vỏ viền mực lưới v4 (đối chứng trước/sau)' },
  keeptex: { scope: 'diag', doc: '=1 giữ bản sao texture CPU sau khi tải lên GPU (đối chứng heap JS)' },
  gputime: { scope: 'diag', doc: '=1 timestamp query (công cụ đo)' },
  slowmo: { scope: 'diag', doc: 'chậm hiển thị (dev)' },
  quiet: { scope: 'diag', doc: '=1 bỏ nháy trúng đòn (dev)' },
  music: { scope: 'diag', doc: 'id bài nhạc thử (dev)' },
  ambient: { scope: 'diag', doc: 'id âm môi trường thử (dev)' },
  cine: { scope: 'diag', doc: '=0 tắt cảnh mở đầu/boss (công cụ đo dùng)' },
  bf: { scope: 'diag', doc: '=0 tắt bướm trang trí' },
  hero: { scope: 'diag', doc: '=0 tắt viền nhân vật (hero light)' },
  animx: { scope: 'diag', doc: '=0 tắt animation Tu Tiên mới của Kiếm tu (kt_*, spring áo/tóc, ngự kiếm), về clip Tripo cũ để so A/B' },
  brk: { scope: 'diag', doc: '=0 tắt vật thể vỡ (vò, bia, cọc)' },
  god: { scope: 'test', doc: 'bất tử (server kiểm lại, xem testParams.ts)' },
  at: { scope: 'test', doc: 'vào ở điểm đặt tên hoặc x,z (testParams.ts)' },
  realm: { scope: 'test', doc: 'đặt cảnh giới lúc vào (testParams.ts)' },
  show: { scope: 'viewer', doc: 'trang xem asset/boss/chiêu (testParams.ts)' },
  viewer: { scope: 'viewer', doc: 'asset|ui' },
  ui: { scope: 'viewer', doc: '=kit trang xem bộ giao diện Ngọc Giản; =idle xem UI idle với dữ liệu giả cục bộ' },
  sword: { scope: 'test', doc: 'ép model kiếm (testParams.ts)' },
  root: { scope: 'test', doc: 'linh căn mặc định ở màn tạo nhân vật' },
  dye: { scope: 'test', doc: 'màu áo mặc định ở màn tạo nhân vật' },
};

/** Chuỗi truy vấn hiện tại; không có `location` (test node) thì `?style=goc` để test không dính style mặc định Thủy Mặc. */
export function currentSearch(): string {
  return typeof location === 'undefined' ? '?style=goc' : location.search;
}

/** Tham số URL hiện tại. Nơi DUY NHẤT trong client được dựng `URLSearchParams` từ `location`. */
export function urlParams(search: string = currentSearch()): URLSearchParams {
  return new URLSearchParams(search);
}

const off = (v: string | null): boolean => v === '0';

/** Style mặc định khi không có `?style=` (hoặc giá trị lạ): Thủy Mặc Kim Tuyến (người dùng chốt 29/11). `?style=goc` về hình gốc không style. */
const DEFAULT_STYLE: Flags['style'] = 'thuymac';

/** Giá trị hợp lệ của `?style=`; vắng hoặc lạ = `DEFAULT_STYLE`; `goc` = null (không style). */
function styleOf(v: string | null): Flags['style'] {
  if (v === 'goc') return null; // hình gốc không style (bán tả thực sương sớm, art-bible v3)
  return v === 'thuymac' ? v : DEFAULT_STYLE;
}

/** Game mặc định (từ 30/11 cả dev lẫn build): idle. `VITE_DEFAULT_GAME` (đặt `sandbox` khi build) ghi đè; `?game=sandbox` ép về Sandbox. */
export function readFlags(search: string, _defaultGame: string | undefined = import.meta.env.VITE_DEFAULT_GAME): Flags {
  const q = new URLSearchParams(search);
  const style = styleOf(q.get('style'));
  return {
    mute: q.get('mute') === '1',
    // W3a (01/12): server SandboxSim đã gỡ, `?game=sandbox` không còn vào được Sandbox (dùng phòng thử `?idle=mock&lab=…`); cờ còn tới khi W4 cắt nhánh client
    sandbox: false,
    idleMock: q.get('idle') === 'mock',
    tmActor: style === 'thuymac',
    kiemfx: q.get('kiemfx') !== '0',
    style,
    thuymac: style === 'thuymac',
    painted: style === 'thuymac',
    da: style === 'thuymac',
    far: q.get('far') === '1' ? true : q.get('far') === '0' ? false : null,
    paintDbg: q.get('paintdbg') === 'dry' ? 'dry' : q.get('paintdbg') === 'vc' ? 'vc' : null,
    paint: /^[0-3]$/.test(q.get('paint') ?? '') ? Number(q.get('paint')) : null,
    vista: q.get('vista') !== '0',
    isoYaw: q.get('isoyaw') === null || Number.isNaN(Number(q.get('isoyaw'))) ? null : (Number(q.get('isoyaw')) * Math.PI) / 180,
    touch: q.get('touch') === '1' ? true : q.get('touch') === '0' ? false : null,
    auto: q.get('auto'),
    dev: q.has('dev'),
    debug: q.has('debug'),
    legacyModels: q.get('models') === 'legacy',
    batching: !off(q.get('batch')),
    procFx: !off(q.get('procfx')),
    vfxLab: q.get('vfxlab') === '1',
    animLab: q.get('animlab') === '1',
    thanPhap: q.get('thanphap') !== '0',
    vfxWarm: !off(q.get('vfxwarm')),
    aura: !off(q.get('aura')),
    fxq: q.get('fxq'),
    fxAaa: q.get('fxq') !== '0',
    fxsoft: q.has('fxsoft') ? Number(q.get('fxsoft')) : q.get('fxq') !== '0' ? 1 : 0,
    idleCamTop: q.get('idlecam') === 'top',
    propLod0: q.get('proplod0') === null ? 0.7 : Math.max(0.1, Number(q.get('proplod0')) || 1),
    shadowHz: q.get('shadowhz') === null ? 50 : Math.max(0, Number(q.get('shadowhz')) || 0),
    renderer: q.get('renderer'),
    keepTex: q.get('keeptex') === '1',
    chrHi: q.get('chr') === 'hi',
    chrInk: q.get('chrink') === '1',
    inkWeld: q.get('inkweld') !== '0',
    gpuTime: q.get('gputime') === '1',
    slowmo: Math.min(1, Math.max(0.05, Number(q.get('slowmo')) || 1)),
    quiet: q.get('quiet') === '1',
    music: q.get('music'),
    ambient: q.get('ambient'),
    cinematics: !off(q.get('cine')),
    butterflies: !off(q.get('bf')),
    hero: !off(q.get('hero')),
    animx: !off(q.get('animx')),
    breakables: !off(q.get('brk')),
  };
}

/** Cờ của lần nạp trang này (đọc một lần). */
export const FLAGS: Readonly<Flags> = readFlags(currentSearch());
