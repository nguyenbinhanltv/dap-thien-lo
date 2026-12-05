import { useEffect, useState, type ReactElement } from 'react';
import { assetUrl } from '../../../base/assetBase';

/**
 * Tranh mực VẼ TAY của vỏ Diễn Võ Trường (DV2-V2): tranh Codex đã tách nền thành WebP trong suốt (`tools/codex-assets/dienvo-deco.mjs`),
 * nằm trên R2 qua sổ khóa như mọi asset, manifest RIÊNG `assets/art/dienvo.json` (không vào `art.json` của game). Chỉ phòng tập đọc
 * manifest này, và chỉ khi vỏ mở (bản dev, `?dienvo=1`); ảnh tải khi chỗ dùng xuất hiện. Thiếu manifest/ảnh hoặc ảnh lỗi thì giữ
 * tranh SVG thủ tục (`Deco.tsx`) làm dự phòng; SVG cũng hiện trong lúc ảnh đang tải.
 */
export type DecoId = 'mountains' | 'bamboo' | 'pine' | 'corner' | 'paper';
type DecoManifest = { files: Partial<Record<DecoId, { file: string }>> };

let pending: Promise<DecoManifest | null> | undefined;
let resolved: DecoManifest | null | undefined;

function loadManifest(): Promise<DecoManifest | null> {
  return (pending ??= fetch(assetUrl('assets/art/dienvo.json'))
    .then((r) => (r.ok ? (r.json() as Promise<DecoManifest>) : null))
    .catch(() => null)
    .then((m) => {
      resolved = m;
      return m;
    }));
}

function decoUrl(id: DecoId): string | null {
  const e = resolved?.files[id];
  return e ? assetUrl(`assets/art/${e.file}`) : null;
}

/** URL tranh `id` (null khi manifest chưa về / thiếu tranh). Lần đầu gọi mới tải manifest. */
export function useDecoUrl(id: DecoId): string | null {
  const [url, setUrl] = useState<string | null>(() => decoUrl(id));
  useEffect(() => {
    let live = true;
    void loadManifest().then(() => live && setUrl(decoUrl(id)));
    return () => {
      live = false;
    };
  }, [id]);
  return url;
}

/**
 * Một tranh vẽ tay: `<img>` (lớp `artClass`, nhân `multiply` lên giấy) thay cho SVG `fallback` khi đã tải xong; chưa có/đang tải/lỗi thì
 * vẽ `fallback`. Trang trí thuần: `aria-hidden`, không nhận chuột (`.dv-deco`).
 */
export function InkArt({ id, artClass, fallback }: { id: Exclude<DecoId, 'paper'>; artClass: string; fallback: ReactElement }) {
  const url = useDecoUrl(id);
  // nhớ URL đã tải xong / đã lỗi (ảnh trong cache có thể báo onLoad trước mọi effect)
  const [ok, setOk] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  if (!url || bad === url) return fallback;
  const ready = ok === url;
  return (
    <>
      {!ready && fallback}
      <img
        key={url}
        className={`dv-deco dv-art ${artClass}`}
        data-ready={ready}
        data-art={id}
        src={url}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        loading="lazy"
        onLoad={() => setOk(url)}
        onError={() => setBad(url)}
      />
    </>
  );
}
