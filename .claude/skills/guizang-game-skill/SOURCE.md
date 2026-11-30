# Source

- Repo: https://github.com/op7418/guizang-game-skill (author: 歸藏 / Guizang)
- Commit: `6001e56e1eaa60be49e5aa4ef81d08b746a1b4e2` (2026-11-12 01:57 +08:00), fetched 2026-11-14
- Licence: GNU AGPL-3.0, full text in `LICENSE`. The demo game content (branch `gh-pages`) is not under this licence and must not be copied.

## Changes from the original

- `SKILL.md`: replaced the frontmatter `description` to fit the project scope and added a note block at the top (English since 2026-12-01). The body is unchanged (Chinese).
  - Original `description`: "用 AI 生成素材（Tripo 等 3D 模型、即梦等图片与配音、Suno 等配乐）加 three.js，做一个能在浏览器里跑、最后打包成单个 HTML 的 3D 动作游戏的完整流程和踩坑清单。……Build a polished browser 3D action game (three.js / WebGL, isometric soulslike, boss fight) with AI-generated assets and ship it as one HTML file."
- `references/*.md`, `LICENSE`: copied verbatim.
- Not copied: `scripts/` (build_single_html.mjs, build_minitool.mjs, input.js, serve.mjs: build/serve helpers for a single-file game, a poor fit for the client–server architecture and they would pull AGPL code into the game), `media/`, `README*.md`.

## Safety review before copying

Read all of SKILL.md, the references, scripts and README; scanned for hidden Unicode/bidi characters and HTML comments. Found no prompt injection, hooks, data-exfiltration commands or self-running scripts. The original scripts only read/write `assets/` and `dist/` and call `ffmpeg`/`zip`; `serve.mjs` listens on 127.0.0.1 only. No script was run.
