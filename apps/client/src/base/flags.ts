/**
 * Mọi tham số URL của client đọc ở đây (R-4a). Ngoài file này không ai được `new URLSearchParams(location.search)`:
 * thêm cờ mới thì thêm vào `FLAG_DOCS` + `readFlags` để cờ có kiểu, có mô tả, có phạm vi.
 *
 * Phạm vi: `user` = người chơi dùng được; `diag` = chẩn đoán hiệu năng, so ảnh; `test` = chỉ tài khoản thử (server kiểm lại);
 * `viewer` = trang xem asset/UI. Tham số riêng của trang xem (`file`, `id`, `voice`, `hit`, `pose`…) đọc bằng `urlParams()`.
 * Không có `location` (test node): mọi cờ về mặc định.
 */

/** Khóa phong cách kiếm Long Uyên nhận qua `?swordStyle=` (cùng danh sách với `LONG_UYEN_STYLE_KEYS`). */
export const SWORD_STYLE_FLAGS = ['thuymac', 'donghua', 'khackim', 'uminh'] as const;
export type SwordStyleFlag = (typeof SWORD_STYLE_FLAGS)[number];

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
  /** `?cam=overview|director`: ghi đè "Góc camera" ở Cài đặt (để test/so ảnh); null = theo Cài đặt (mặc định Toàn cảnh). */
  idleCam: 'overview' | 'director' | null;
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
  /** `?brk=0` tắt vật thể vỡ (vò, bia, cọc). */
  breakables: boolean;
  /** Vật cảnh Polyfork (low-poly CC BY, nhuộm mực) quanh sân khấu idle: MẶC ĐỊNH BẬT từ 02/12; `?pf=0` tắt (so A/B, đo). */
  pf: boolean;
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
  /** `?idle=mock`: game idle dùng API cục bộ + trận thử (không server thật). */
  idleMock: boolean;
  /** Mặc định `action`: chế độ chơi tay (tự di chuyển, tung chiêu, bầy quái; `docs/handbook/action-mode.md`). `?play=idle` = phát lại trận server (Diễn Võ, phòng thử, trang xem UI luôn phát lại). */
  play: 'action' | 'idle';
  /** `?play=horde`: chế độ Biển Quái (bầy quái lính vẽ bằng VAT + tinh anh, kiếm bay tự bắn; `docs/handbook/horde.md`). Chạy trên sân khấu chơi tay (`play` = `action`); từ H5 đi vòng server như chơi tay (`idle.action.start` với `horde: true`: server dựng kế hoạch, cấp token, tính thưởng có trần), còn `?idle=mock` + tham số thử / Diễn Võ là trận thử cục bộ. Sau cờ tới cổng G3. */
  horde: boolean;
  /** `?zoom=<0.5–3>`: nhân khoảng cách camera bám theo của sân khấu chơi tay (thử khung xa cho Biển Quái trước khi H3 dời camera). 1 = mặc định. */
  zoom: number;
  /** `?hordeFill=<n>` (1–480, chỉ cùng `?play=horde`): công cụ đo giữ sân LUÔN đủ n quái lính (sinh hết từ giây 0, trần sống = n). 0 = theo kế hoạch. */
  hordeFill: number;
  /** `?dotpha=<cấp>`: xem thử màn Đột Phá cảnh giới (ui/idle/DotPha.tsx) vào cảnh giới của cấp đó ngay khi mở, phát lại sau mỗi lần tắt; chỉ trình diễn. */
  dotpha: number | null;
  /**
   * Đang ở TRANG QUẢN TRỊ Diễn Võ Trường (`/dienvo`, entry riêng `apps/client/dienvo.html`; ngầm bật `idleMock`). Chỉ bản dev và chỉ theo đường dẫn trang:
   * trang game (`/`) luôn false, kể cả có `?dienvo=1` (bản dev chuyển hướng URL cũ sang `/dienvo`, `apps/client/dienvoPage.ts`). Bản build không có trang này.
   */
  dienvo: boolean;
  /**
   * `?swordStyle=thuymac|donghua|khackim|uminh`: ép phong cách kiếm Long Uyên của Kiếm tu (ghi đè "Phong cách kiếm" ở Cài đặt, để chụp ảnh/so 4 phong cách);
   * null = theo Cài đặt (mặc định Thủy Mặc). Danh sách khóa trùng `LONG_UYEN_STYLE_KEYS` (render/weapons/longUyen/styles.ts, test kiểm).
   */
  swordStyle: SwordStyleFlag | null;
  /** `/dienvo?gm=1`: phòng tập nối SERVER THẬT (không `idleMock`) để dùng lệnh GM idle trên tài khoản thử (server cần `IDLE_DEV_GM=1`). Chỉ trên trang `/dienvo`. */
  dienvoGm: boolean;
  /** `?crowd=<n>` (0–1000, chỉ trên trang `/dienvo`, chỉ dev): spike Biển Quái H0, sinh n quái giả vẽ bằng VAT + một draw call (`docs/handbook/horde.md`). 0 = tắt. */
  crowd: number;
  /** `?crowdMon=<id quái>`: loại quái của bầy (mặc định sói xám `mon_soi_xam`); null = mặc định. */
  crowdMon: string | null;
  /** `?crowdLod=0|1|2`: mức LOD của lưới bầy (mặc định 1; điện thoại đo với 2). */
  crowdLod: number;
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
  dotpha: { scope: 'test', doc: '=<cấp>: xem thử màn Đột Phá cảnh giới vào cảnh giới của cấp đó (ui/idle/DotPha.tsx), lặp lại liên tục; không đổi dữ liệu' },
  swordStyle: { scope: 'diag', doc: '=thuymac|donghua|khackim|uminh: ép phong cách kiếm Long Uyên của Kiếm tu (ghi đè Cài đặt; chụp so 4 phong cách); khóa lạ = theo Cài đặt' },
  idle: { scope: 'test', doc: '=mock: game idle dùng API cục bộ + trận thử, không cần server idle (mặc định: server thật qua room idle)' },
  play: { scope: 'user', doc: '=idle: phát lại trận server (chế độ cũ); =horde: Biển Quái (bầy quái lính + kiếm bay tự bắn; server dựng kế hoạch, thưởng như chơi tay có trần, docs/handbook/horde.md); mặc định chơi tay (WASD/cần ảo, phím 1–5 tung chiêu, nút Tự động; bầy quái + vạch cảnh báo), docs/handbook/action-mode.md' },
  game: { scope: 'test', doc: 'game idle auto-battler (UI ui/idle, docs/handbook/idle-ui.md); đây là game duy nhất từ W3a/W4 (01/12): `?game=sandbox/old` đã bỏ, thử chiêu/boss bằng `?idle=mock&lab=…`' },
  mute: { scope: 'user', doc: 'tắt tiếng (playtest luôn bật)' },
  auto: { scope: 'test', doc: 'tự đăng nhập bằng đạo hiệu thử' },
  dev: { scope: 'test', doc: 'hiện đăng nhập thử ngoài localhost' },
  debug: { scope: 'diag', doc: 'bảng F3 + dòng số đo ở bản build' },
  models: { scope: 'diag', doc: '=legacy: model khối (dự phòng)' },
  batch: { scope: 'diag', doc: '=0: tắt gộp draw call VFX' },
  procfx: { scope: 'diag', doc: '=0: dùng lại sprite vẽ tay cho các ô đã thay bằng shader thủ tục (PROC_TILES trong render/vfx/procSprites; mặc định bật; so A/B)' },
  thanphap: {
    scope: 'diag',
    doc: '=0: tắt lớp Thân Pháp (mặc định bật: cường điệu góc chéo, nảy bước, pivot, clip Patch cho mọi hệ; idle/chiêu/cut-in mới chỉ Kiếm tu)',
  },
  vfxwarm: { scope: 'diag', doc: '=0: tắt biên dịch trước VFX' },
  aura: { scope: 'diag', doc: '=0: tắt hào quang cảnh giới trên nhân vật' },
  pf: { scope: 'diag', doc: '=0: tắt vật cảnh Polyfork (CC BY) quanh sân khấu idle (game/world/stagePolyfork.ts); mặc định bật' },
  fxsoft: { scope: 'diag', doc: 'hệ số làm mềm chạm sàn của VFX (0 tắt; mặc định 1 khi bản AAA bật)' },
  cam: { scope: 'diag', doc: '=overview|director: ghi đè "Góc camera" của sân khấu idle (Toàn cảnh cố định / Đạo diễn follow); không đặt thì theo Cài đặt' },
  fxq: { scope: 'diag', doc: 'low|medium|high: ép chất lượng hiệu ứng; =0: tắt bản VFX AAA (mặc định BẬT từ 01/12), về timeline chính (shader-first); docs/handbook/vfx-forge.md' },
  proplod0: { scope: 'test', doc: 'hệ số ngưỡng LOD0 của prop (mặc định 0,7)' },
  shadowhz: { scope: 'test', doc: 'tần suất vẽ lại bản đồ bóng tối đa (Hz, 0 = mỗi khung, mặc định 50)' },
  renderer: { scope: 'diag', doc: 'webgl2|webgpu|auto' },
  chr: { scope: 'diag', doc: '=hi Kiếm tu nam và Lâm Thồn dùng bản thường chi tiết để so với bản low-poly mặc định (flat shading); giá trị khác (kể cả =lp) = mặc định low-poly' },
  keeptex: { scope: 'diag', doc: '=1 giữ bản sao texture CPU sau khi tải lên GPU (đối chứng heap JS)' },
  gputime: { scope: 'diag', doc: '=1 timestamp query (công cụ đo)' },
  slowmo: { scope: 'diag', doc: 'chậm hiển thị (dev)' },
  quiet: { scope: 'diag', doc: '=1 bỏ nháy trúng đòn (dev)' },
  music: { scope: 'diag', doc: 'id bài nhạc thử (dev)' },
  ambient: { scope: 'diag', doc: 'id âm môi trường thử (dev)' },
  cine: { scope: 'diag', doc: '=0 tắt cảnh mở đầu/boss (công cụ đo dùng)' },
  bf: { scope: 'diag', doc: '=0 tắt bướm trang trí' },
  hero: { scope: 'diag', doc: '=0 tắt viền nhân vật (hero light)' },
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
  zoom: { scope: 'test', doc: '0.5–3: nhân khoảng cách camera bám theo của sân khấu chơi tay (thử khung xa cho Biển Quái)' },
  hordeFill: { scope: 'test', doc: '1–480 (cùng ?play=horde): giữ sân luôn đủ n quái lính để đo (pnpm shots horde)' },
  crowd: { scope: 'test', doc: '0–1000 (chỉ dev, trên trang /dienvo): spike Biển Quái H0, bầy quái giả vẽ bằng VAT; kèm crowdMon=<id quái>, crowdLod=0|1|2 (docs/handbook/horde.md)' },
};

/** Chuỗi truy vấn hiện tại; không có `location` (test node) thì `?style=goc` để test không dính style mặc định Thủy Mặc. */
export function currentSearch(): string {
  return typeof location === 'undefined' ? '?style=goc' : location.search;
}

/** Đường dẫn trang hiện tại; không có `location` (test node) thì `/` (trang game). */
export function currentPath(): string {
  return typeof location === 'undefined' ? '/' : location.pathname;
}

/** Đường dẫn của trang quản trị Diễn Võ Trường (entry riêng `apps/client/dienvo.html`, chỉ có ở `vite serve`). */
export const DIENVO_PATH = '/dienvo';
/** `/dienvo`, `/dienvo/`, `/dienvo.html` là trang Diễn Võ. */
export const isDienvoPath = (path: string): boolean => /^\/dienvo(?:\.html|\/)?$/.test(path);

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

/**
 * Đọc cờ URL (game duy nhất là idle; `?game=` đã bỏ ở W4). `path` = đường dẫn trang: phòng tập Diễn Võ là trang riêng `/dienvo` (chỉ bản dev),
 * cờ của nó (`dienvo`, `dienvoGm`, `crowd*`) chỉ bật ở đó.
 */
export function readFlags(search: string, path: string = '/'): Flags {
  const q = new URLSearchParams(search);
  const style = styleOf(q.get('style'));
  const dev = import.meta.env?.DEV === true;
  const dienvo = dev && isDienvoPath(path);
  const dienvoGm = dienvo && q.get('gm') === '1';
  // Biển Quái chạy trên sân khấu chơi tay; không áp cho phòng tập nối server thật, phòng thử, trận thử phát lại, trang xem UI
  const horde = q.get('play') === 'horde' && !dienvoGm && !q.has('lab') && q.get('pvp') !== '1' && !q.has('tower') && !q.has('ui');
  const zoom = Number(q.get('zoom'));
  return {
    mute: q.get('mute') === '1',
    idleMock: q.get('idle') === 'mock' || (dienvo && !dienvoGm),
    // mặc định chơi tay; phòng thử (`?lab=`), trận thử phát lại (`?pvp=1`, `?tower=`) và trang xem UI (`?ui=`) luôn phát lại;
    // phòng tập Diễn Võ (`/dienvo`) phát lại, trừ đấu trường Chơi tay (`/dienvo?play=action`, Đ3; không áp cho `/dienvo?gm=1`)
    play: horde ? 'action' : dienvo ? (!dienvoGm && q.get('play') === 'action' ? 'action' : 'idle') : q.get('play') === 'idle' || q.has('lab') || q.get('pvp') === '1' || q.has('tower') || q.has('ui') ? 'idle' : 'action',
    horde,
    zoom: zoom >= 0.5 && zoom <= 3 ? zoom : 1,
    hordeFill: horde ? Math.max(0, Math.min(480, Math.floor(Number(q.get('hordeFill')) || 0))) : 0,
    dotpha: /^\d{1,2}$/.test(q.get('dotpha') ?? '') ? Number(q.get('dotpha')) : null,
    dienvo,
    dienvoGm,
    crowd: dienvo ? Math.max(0, Math.min(1000, Math.floor(Number(q.get('crowd')) || 0))) : 0,
    crowdMon: dienvo ? q.get('crowdMon') : null,
    crowdLod: dienvo && /^[0-2]$/.test(q.get('crowdLod') ?? '') ? Number(q.get('crowdLod')) : 1,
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
    thanPhap: q.get('thanphap') !== '0',
    vfxWarm: !off(q.get('vfxwarm')),
    aura: !off(q.get('aura')),
    fxq: q.get('fxq'),
    fxAaa: q.get('fxq') !== '0',
    fxsoft: q.has('fxsoft') ? Number(q.get('fxsoft')) : q.get('fxq') !== '0' ? 1 : 0,
    idleCam: ((c) => (c === 'overview' || c === 'director' ? c : null))(q.get('cam')),
    propLod0: q.get('proplod0') === null ? 0.7 : Math.max(0.1, Number(q.get('proplod0')) || 1),
    shadowHz: q.get('shadowhz') === null ? 50 : Math.max(0, Number(q.get('shadowhz')) || 0),
    renderer: q.get('renderer'),
    keepTex: q.get('keeptex') === '1',
    chrHi: q.get('chr') === 'hi',
    gpuTime: q.get('gputime') === '1',
    slowmo: Math.min(1, Math.max(0.05, Number(q.get('slowmo')) || 1)),
    quiet: q.get('quiet') === '1',
    music: q.get('music'),
    ambient: q.get('ambient'),
    cinematics: !off(q.get('cine')),
    butterflies: !off(q.get('bf')),
    hero: !off(q.get('hero')),
    breakables: !off(q.get('brk')),
    pf: !off(q.get('pf')),
    swordStyle: ((v) => ((SWORD_STYLE_FLAGS as readonly string[]).includes(v ?? '') ? (v as SwordStyleFlag) : null))(q.get('swordStyle')),
  };
}

/** Cờ của lần nạp trang này (đọc một lần). */
export const FLAGS: Readonly<Flags> = readFlags(currentSearch(), currentPath());
