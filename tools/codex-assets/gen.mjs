#!/usr/bin/env node
// Sinh ảnh 2D bằng Codex (codex exec + công cụ ảnh tích hợp, không Tripo, không API key).
// Dùng: node tools/codex-assets/gen.mjs <nhóm> [id…] [--jobs 4] [--force]
// Nhóm: outfit (T-3, trang phục Kết Đan) | icons | portraits | loading | ui | concepts (E-0: concept asset cho Tripo, chủ thể là object có `look`)
//   | motion (tấm khung khóa động tác Kiếm tu nam/nữ trước khi làm clip Tripo; dữ liệu motions.json, plan docs/prompts/kiem-tu-anim.md).
// Ra: <DTL_ASSET_SOURCE>/2d/<nhóm>/<id>.png + <id>.prompt.txt + <id>.log (đầu ra codex, có `session id`).
// Codex sinh ảnh xong mà kẹt bước chép: PNG mới nhất ở ~/.codex/generated_images/<session id>/ đứng yên một nhịp (5 s) thì chép về và giết cả cây tiến trình codex.
// Nhóm `motion` chỉ thử MỘT lần mỗi ảnh (lượt hỏng vẫn có thể đã tính phí); lỗi 403 / hết hạn mức thì dừng cả hàng đợi.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const git = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
const source = process.env.DTL_ASSET_SOURCE ?? path.resolve(path.dirname(git.stdout.trim()), '../dtl-asset-source');
const args = process.argv.slice(2);
const group = args.shift();
const flag = (name, def) => {
  const i = args.indexOf(name);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const jobs = Number(flag('--jobs', '4'));
const force = args.includes('--force');
const ids = args.filter((a) => !a.startsWith('--'));

const read = (f) => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8'));
const PALETTE = 'Palette #2B5552 #123B45 #AE8B49 #F2C47E #DCE6DF #7FE3D0 plus subject material color.';
const NO_TEXT = 'No text, letters, watermark, logo, signature, circular borders, ink brush ring, cartoon, purple background.';
const ART =
  'Semi-realistic cinematic painterly rendering (Chinese fantasy), muted misty-dawn palette, original design, not copied from any existing game, novel or artwork.';

/** Nhóm `motion`: ngoại hình Kiếm tu v4 (theo concept đã dựng model, docs/handbook/chr-v4.md) + ảnh tham chiếu đính kèm (đường dẫn dưới DTL_ASSET_SOURCE). */
const MOTION_CHAR = {
  nam: {
    ref: '2d/concept/kiem_tu_nu/ref_nam_lp.jpg',
    look: 'an original young adult male sword cultivator about 1.78 m tall, slim athletic build, about 7 heads tall; long ash-grey hair tied in a high topknot with a dark steel hairpin, long loose strands falling down the back; pale calm face; a long silver-grey layered over-robe whose lower panels split into long jagged feather-like pointed strips reaching the shins, ink-black bamboo-leaf brush motifs on the hem panels, dark engraved gunmetal steel pauldrons and forearm bracers, a dark charcoal wrapped waist sash with a jade-teal cord belt and two long jade-teal tassels hanging at the front, dark fitted trousers, dark tall boots with silver steel greaves.',
  },
  nu: {
    ref: '2d/concept/kiem_tu_nu/nu_c.png',
    look: 'an original young adult female sword cultivator about 1.68 m tall, elegant but strong, about 7 heads tall; ink-black hair in a tight high bun with a dark steel hairpin and one long braid down the back; calm determined face; a fitted silver-grey layered over-robe with a high standing collar, lower panels split into long jagged feather-like strips staying close to the legs, ink-black bamboo-leaf brush motifs on the hem, slim dark engraved steel pauldrons and forearm bracers, a dark charcoal wrapped waist sash with a jade-teal cord belt and two long jade-teal tassels at the front, dark trousers, tall dark boots with silver steel greaves.',
  },
};
const SWORD =
  'a straight one-handed double-edged jian (slim pale steel blade about 0.95 m long, round disc guard, dark wrapped grip, small jade-teal tassel at the pommel)';

const templates = {
  icons: (s) => `Use case: stylized-concept. ONE square original cultivation fantasy inventory/ability icon.
Subject: ${s}.
Same family: thin bronze chamfered SQUARE border inset 5%, dark jade teal mist gradient background,
warm dawn gold upper-left light, cool teal shadows. Semi-realistic cinematic painterly material rendering,
subject fills 75%, bold silhouette readable at 48px, restrained fine detail.
${PALETTE}
No text, letters, watermark, circular borders, ink brush ring, cartoon, purple background, scenery.
Entire object inside frame. Purple only as a tiny accent under 5%.`,
  portraits: (
    s,
  ) => `Use case: stylized-concept. ONE vertical 3:4 portrait-orientation picture for a Chinese fantasy cultivation game dialog frame.
Subject: ${s}.
Head-and-shoulders framing (or head-and-upper-body for creatures), face fully visible in the upper half, soft dawn rim light from the upper left, cool teal shadows,
dark misty teal-grey blurred background, thin bronze chamfered rectangular border inset 4% around the picture.
${ART} Colors from: ivory #E6DDCB, sect blue #3B6584, deep navy #22364E, dark teal #2B5552, cinnabar #9D392E, bronze #AE8B49, dark wood #4D3324, skin #E6BF9C, ink black hair #29292C, jade #7FE3D0 only as a small accent.
${NO_TEXT} No second character, no scenery detail, no strong magic glow.`,
  loading: (s) => `Use case: stylized-concept. ONE wide cinematic 16:9 landscape concept painting used as a game loading screen background.
Scene: ${s}.
Early morning, warm golden sunlight breaking through thick layered mist, jade-teal atmosphere, distant mountains fading into teal mist,
cool teal shadows and warm gold highlights, soft volumetric light. The lower third and the center-left are kept low-detail and darker so UI text can sit on top.
${ART} Any figures tiny and in the middle distance.
${NO_TEXT} No snow, no purple tint, no UI, no frame border.`,
  concepts: (
    s,
  ) => `Use case: stylized-concept. ONE single-object 3D game asset concept image for a Chinese fantasy cultivation game, original design, not copied from any existing game, novel or artwork.
Subject: ${s.look}.
View: ${s.cat === 'set' ? 'full body, front view, plain neutral dummy figure' : s.cat === 'grass' ? 'a single clump, slight 3/4 angle from above, whole clump visible' : ['elite', 'boss', 'mon'].includes(s.cat) ? 'full body three-quarter side view (front-left), neutral standing pose, whole subject fully inside the frame with 8% margin' : 'three-quarter view slightly from above, whole object fully inside the frame with 8% margin'}.
Style: semi-realistic cinematic painterly rendering, believable materials with hand-painted detail, clear readable silhouette, large shapes first, restrained fine detail, muted misty-dawn palette (stone greys, bronze #AE8B49, ivory #E6DDCB, dark teal #2B5552, jade #7FE3D0 only as a small accent).
Render: neutral soft even studio lighting from the front-left, no strong directional shadows, no color cast, plain light grey seamless background (#D8D8D8), no floor scenery, no floor shadow, single subject only. Landscape 3:2.
No text, letters, calligraphy, watermark, logo, signature, no glow bloom, no particles, no smoke, no fog, no magic effects, no cel shading, no toon outlines, no anime, no chibi, no photograph, no purple tint, no snow, no cropped parts, no second creature, no people unless stated, no harness, no jewelry, no saddle, no ornaments on creatures.`,
  motion: (s) => {
    const who = MOTION_CHAR[s.who];
    if (!who) throw new Error(`motion: who phải là ${Object.keys(MOTION_CHAR).join(' | ')}`);
    const back = s.sword === 'back';
    const ON_BACK = 'carried bare on the back (hilt above the right shoulder, tip toward the left hip)';
    const weapon = {
      hand: `${SWORD}, held in the RIGHT hand in every pose`,
      back: `${SWORD}, ${ON_BACK} and NOT drawn in this movement`,
      draw: `${SWORD}, ${ON_BACK} at the start and drawn into the RIGHT hand during the movement`,
      sheathe: `${SWORD}, held in the RIGHT hand at the start and returned onto the back during the movement`,
    }[s.sword ?? 'hand'];
    if (!weapon) throw new Error(`motion: sword phải là hand | back | draw | sheathe`);
    const keys = s.keys.map((k, i) => `${i + 1}. ${k}`).join('\n');
    return `Use case: stylized-concept. ONE animation keyframe reference sheet (motion concept for a 3D game character animation clip), landscape 3:2 image 1536x1024.
Character: ${who.look}
The attached image shows this exact character as the in-game 3D model: match the outfit, hair, colors and body proportions; ignore its floor, camera, lighting and anything worn at the hip.
Weapon: ${weapon}.
Movement: ${s.title}. ${s.action}${s.loop ? ' It is a seamless loop: the last pose flows back into the first.' : ''}
Layout: ${s.keys.length} key poses of this ONE continuous movement drawn left to right in time order, the SAME character repeated ${s.keys.length} times at the same scale, all feet on one shared invisible ground line, evenly spaced with clear gaps, no overlap. Every pose shows the full body from head to boots, all from the same fixed camera: three-quarter front view from the front-left at chest height, slightly from above like an isometric game camera. The direction the character attacks or moves toward is the LEFT side of the image.
Key poses:
${keys}
Motion notation: thin faint grey-blue ink arcs trace the path of the ${back ? 'hands' : 'sword tip'} between neighbouring poses, a small soft ink smear only at the peak pose${s.fx ? `; ${s.fx}` : ''}. No other effects.
Body mechanics: wuxia / xianxia sword cultivator, weight shifts driven by the hips, grounded feet, ${back ? 'the sword stays on the back' : 'one-handed straight sword in the right hand only (never two-handed)'}; the left hand is empty, either a relaxed open hand or sword-fingers (index and middle finger extended together, other fingers curled). No punches, no kicks, no modern dance, no gun poses. Clear readable silhouettes: arms and blade separated from the body.
Style: semi-realistic painterly concept art with a light Chinese ink-wash (thuy mac) brush feel, muted palette of silver-grey, charcoal, ink black #29292C and jade teal #3E8C8C, soft even daylight, plain warm light-grey paper background with a very faint mist gradient, a small soft contact shadow under each pose, no scenery, no floor tiles.
No text, letters, numbers, labels, arrows, panel borders, frames, grids, watermark, logo, signature. No second character, no enemies or targets drawn, no cropped body parts, no red, no orange, no purple, no glow bloom, no particles, no cel shading, no anime, no chibi, no photograph.`;
  },
  ui: (
    s,
  ) => `Use case: stylized-concept. ONE UI texture asset for a Chinese fantasy cultivation game, flat orthographic view, no perspective.
Asset: ${s}.
${ART} Colors from: ivory #E6DDCB, parchment, dark teal #2B5552, deep navy #22364E, cinnabar #9D392E, bronze #AE8B49, jade #7FE3D0 as a tiny accent.
${NO_TEXT}`,
};

if (!templates[group]) {
  console.error('Nhóm: icons | portraits | loading | ui | concepts | motion');
  process.exit(1);
}
const GROUP_DIR = {
  icons: 'icon/v1',
  portraits: 'chan-dung/portraits',
  loading: 'nen/loading',
  layers: 'nen/layers',
  ui: 'ui/ui',
  concepts: 'concept/quai-prop',
}; // nhóm → thư mục dưới 2d/ (cây nguồn mới)
const DATA_FILE = { motion: 'motions' }; // nhóm → tên file dữ liệu (mặc định trùng tên nhóm); khóa bắt đầu bằng `_` là ghi chú, không phải chủ thể
const all = {
  ...read(`${DATA_FILE[group] ?? group}.json`),
  ...(fs.existsSync(path.join(here, `${group}.pending.json`)) ? read(`${group}.pending.json`) : {}),
}; // *.pending.json: id chưa có trên main, chỉ sinh ảnh (build.mjs không đọc)
for (const k of Object.keys(all)) if (k.startsWith('_')) delete all[k];
const todo = (ids.length ? ids : Object.keys(all)).filter((id) => {
  if (!all[id]) throw new Error(`Không có chủ thể: ${id}`);
  return force || !fs.existsSync(path.join(source, '2d', GROUP_DIR[group] ?? group, `${id}.png`));
});
const outDir = path.join(source, '2d', GROUP_DIR[group] ?? group);
fs.mkdirSync(outDir, { recursive: true });
console.log(`${group}: ${todo.length}/${Object.keys(all).length} ảnh, ${jobs} luồng → ${outDir}`);

/** Số lần thử mỗi ảnh: `motion` chỉ một lần (lượt hỏng vẫn có thể đã tính phí). */
const ATTEMPTS = group === 'motion' ? 1 : 3;
/** Lỗi hạn mức / quyền trong log codex: dừng cả hàng đợi (người dùng đổi tài khoản Codex rồi chạy lại). */
const QUOTA_RE = /\b403\b|quota|usage limit|rate limit|insufficient_quota|billing/i;
let stopAll = false;

/** PNG mới nhất Codex vừa sinh trong ~/.codex/generated_images/<session id>/ (session id đọc từ log), hoặc null. */
function sessionPng(log) {
  const sid = /session id:\s*([0-9a-f-]{36})/i.exec(log)?.[1];
  const dir = sid ? path.join(process.env.CODEX_HOME ?? path.join(os.homedir(), '.codex'), 'generated_images', sid) : null;
  if (!dir || !fs.existsSync(dir)) return null;
  const png = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .map((f) => ({ file: path.join(dir, f), ...fs.statSync(path.join(dir, f)) }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
  return png ? { file: png.file, size: png.size } : null;
}
const sizeOf = (f) => (fs.existsSync(f) ? fs.statSync(f).size : 0);
/** Windows: `shell: true` chạy codex qua cmd.exe, `kill()` chỉ giết cmd; giết cả cây (codex + tiến trình MCP con giữ ống stdout). */
const killTree = (p) => {
  if (p.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
  else p.kill();
};

const runOne = (id) =>
  new Promise((resolve) => {
    const prompt = templates[group](all[id]);
    fs.writeFileSync(path.join(outDir, `${id}.prompt.txt`), prompt + '\n');
    const ref = group === 'motion' ? path.join(source, MOTION_CHAR[all[id].who].ref) : null;
    const withRef = !!ref && fs.existsSync(ref);
    if (ref && !withRef) console.warn(`  ${id}: thiếu ảnh tham chiếu ${ref}, sinh không đính kèm`);
    const lead = withRef ? ', using the attached image only as the character design reference described in the brief' : '';
    const body = `Use the built-in image generation tool to create exactly ONE image from the brief below${lead}, then copy the generated PNG to ./${id}.png in the current directory (shell copy). Do nothing else.\n\n${prompt}\n`;
    const p = spawn(
      'codex',
      ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-C', outDir, ...(withRef ? ['-i', ref] : []), '-'],
      {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: process.platform === 'win32',
      },
    );
    const logFile = path.join(outDir, `${id}.log`);
    fs.writeFileSync(logFile, '');
    let log = '';
    const onData = (d) => {
      log += d;
      fs.appendFileSync(logFile, d);
    };
    p.stdout.on('data', onData);
    p.stderr.on('data', onData);
    p.stdin.end(body);
    const out = path.join(outDir, `${id}.png`);
    let finished = false;
    let lastSize = -1;
    // Không đợi 'close': tiến trình MCP con của codex giữ ống stdout nên 'close' có thể không bao giờ tới, và codex hay kẹt sau khi sinh ảnh
    // (đứng ở bước chép). Xong khi: codex tự chép PNG, HOẶC PNG trong generated_images của phiên đứng yên một nhịp (chép về), HOẶC codex thoát, HOẶC hết giờ.
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(poll);
      clearTimeout(timer);
      killTree(p);
      let ok = sizeOf(out) > 0;
      const s = ok ? null : sessionPng(log);
      if (s) {
        fs.copyFileSync(s.file, out);
        console.log(`  ${id}: chép từ ${s.file} (codex kẹt bước chép)`);
        ok = true;
      }
      if (!ok && QUOTA_RE.test(log)) {
        stopAll = true;
        console.error(`  ${id}: lỗi hạn mức/quyền (xem ${logFile}); dừng hàng đợi`);
      }
      resolve(ok);
    };
    const poll = setInterval(() => {
      const size = sizeOf(out) || sessionPng(log)?.size || 0;
      if (size > 0 && size === lastSize) finish();
      lastSize = size;
    }, 5000);
    const timer = setTimeout(finish, 8 * 60_000);
    p.on('exit', () => setTimeout(finish, 1000));
  });

let next = 0;
let ok = 0;
const failed = [];
await Promise.all(
  Array.from({ length: jobs }, async () => {
    while (next < todo.length && !stopAll) {
      const id = todo[next++];
      let done = false;
      for (let attempt = 0; attempt < ATTEMPTS && !done && !stopAll; attempt++) {
        if (force || attempt) fs.rmSync(path.join(outDir, `${id}.png`), { force: true });
        done = await runOne(id);
      }
      if (done) ok++;
      else failed.push(id);
      console.log(`${done ? 'OK ' : 'LỖI'} ${id} (${ok + failed.length}/${todo.length})`);
    }
  }),
);
if (failed.length) {
  console.log('Thất bại:', failed.join(' '));
  process.exitCode = 1;
}
