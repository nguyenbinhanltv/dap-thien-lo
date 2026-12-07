import type { Plugin } from 'vite';

/**
 * Trang quản trị Diễn Võ Trường (`dienvo.html` → `src/dienvo/main.tsx`) CHỈ có ở `vite serve` (`apply: 'serve'`); `vite build` chỉ build
 * `index.html` (input tường minh ở vite.config.ts), nên trang và mã phòng tập không bao giờ vào dist.
 *
 * - `/dienvo`, `/dienvo/` → phục vụ `dienvo.html` (giữ chuỗi truy vấn; thanh địa chỉ vẫn là `/dienvo`). `/dienvo.html` Vite tự phục vụ.
 * - URL cũ trên trang game (`/?dienvo=1`, `/?lab=dienvo`, `/?dienvo=gm`) → 302 sang `/dienvo` giữ các tham số còn lại (`dienvo=gm` thành `gm=1`).
 */
export function dienvoPage(): Plugin {
  return {
    name: 'dtl-dienvo-page',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.method !== 'GET' && req.method !== 'HEAD') || !req.url) return next();
        const to = legacyDienvoRedirect(req.url);
        if (to) {
          res.statusCode = 302;
          res.setHeader('Location', to);
          return void res.end();
        }
        const page = dienvoRewrite(req.url);
        if (page) req.url = page;
        next();
      });
    },
  };
}

const split = (url: string): [string, string] => {
  const i = url.indexOf('?');
  return i < 0 ? [url, ''] : [url.slice(0, i), url.slice(i)];
};

/** `/dienvo` hoặc `/dienvo/` (kèm truy vấn) → `/dienvo.html<truy vấn>`; đường khác → null. */
export function dienvoRewrite(url: string): string | null {
  const [p, q] = split(url);
  return p === '/dienvo' || p === '/dienvo/' ? `/dienvo.html${q}` : null;
}

/** URL cũ của phòng tập trên trang game → URL trang `/dienvo` (bỏ `dienvo`, `lab=dienvo`; `dienvo=gm` → `gm=1`); không phải URL cũ → null. */
export function legacyDienvoRedirect(url: string): string | null {
  const [p, q] = split(url);
  if (p !== '/' && p !== '/index.html') return null;
  const s = new URLSearchParams(q);
  const dv = s.get('dienvo');
  const lab = s.get('lab') === 'dienvo';
  if (dv !== '1' && dv !== 'gm' && !lab) return null;
  s.delete('dienvo');
  if (lab) s.delete('lab');
  if (dv === 'gm') s.set('gm', '1');
  const rest = s.toString();
  return `/dienvo${rest ? '?' + rest : ''}`;
}
