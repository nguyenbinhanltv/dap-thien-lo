import { useState } from 'react';
import { PATHS, t } from '@dtl/content';
import type { IdleErr } from '@dtl/shared';
import { IDLE_TACTICS } from '@dtl/content/idle';
import { Button } from '../u2/win';
import { type IdleApi, useIdleView } from './api';
import { I, fmt, skillName } from './common';

/** Hướng tu người mới được chọn: hướng không cần mở khóa trong `paths.json` (Kiếm tu, Thể tu, Đan sư…); không viết cứng danh sách. */
export const PICKABLE_PATHS = PATHS.filter((p) => !p.unlock);

/** Hướng hiện được chọn theo server (`pathChange.options`), có dữ liệu hiển thị. */
const optionsOf = (ids: readonly string[]): typeof PATHS => PICKABLE_PATHS.filter((p) => ids.includes(p.id));

/** Chiêu chính của hướng = tuyệt kỹ trong Pháp Lệnh mặc định (nếu có), không thì chiêu đầu tiên. */
export function mainSkillOf(path: string): string | undefined {
  const pl = IDLE_TACTICS.find((x) => x.path === path);
  return pl?.ult?.skill ?? pl?.rules[0]?.skill;
}

/** Người mới còn chọn được hướng: chưa lên cấp, chưa cày, chưa thắng Ải nào. */
export const isFreshChar = (v: { level: number; farm: unknown; best: Record<string, number>; bossDone: string[] }): boolean => v.level <= 1 && !v.farm && Object.keys(v.best).length === 0 && v.bossDone.length === 0;

/**
 * Màn chọn hướng tu lần đầu: một thẻ mỗi hướng (vai, mô tả, chiêu chính). Server xác nhận (`IdleApi.setPath`); sau khi chọn tự bắt đầu cày Ải 1.
 * Không có xem trước nhân vật 3D (đắt: cần dựng riêng một model trong khung UI).
 */
export function PathPicker({ api, current, onDone }: { api: IdleApi; current: string; onDone: () => void }) {
  const v = useIdleView(api);
  const opts = optionsOf(v.pathChange.options);
  const [sel, setSel] = useState(opts.some((p) => p.id === current) ? current : (opts[0]?.id ?? ''));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const go = async (): Promise<void> => {
    if (busy || !api.setPath) return;
    setBusy(true);
    // giữ nguyên hướng mặc định server đã tạo: không cần gửi (server trả same_path)
    const r = sel === current ? { ok: true as const } : await Promise.resolve(api.setPath(sel));
    setBusy(false);
    if (!r.ok) return setErr(true);
    void api.farmStart('ai_nk_1', 1);
    onDone();
  };
  return (
    <div className="idle-ui idle-pathpick" role="dialog" aria-label={I('path.title')} data-testid="idle-pathpick">
      <h3>{I('path.title')}</h3>
      <p className="idle-dim">{I('path.sub')}</p>
      <div className="idle-pathcards">
        {opts.map((p) => {
          const ms = mainSkillOf(p.id);
          return (
            <button type="button" key={p.id} className="idle-pathcard" data-sel={p.id === sel ? '1' : undefined} aria-pressed={p.id === sel} onClick={() => setSel(p.id)} data-testid={'idle-path-' + p.id}>
              <b>{t('path.' + p.id + '.name')}</b>
              <em>{I('path.role.' + p.role)}</em>
              <span>{t('path.' + p.id + '.desc')}</span>
              {ms && (
                <small>
                  {I('path.main')}: {skillName(ms)}
                </small>
              )}
            </button>
          );
        })}
      </div>
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('path.err')}
        </p>
      )}
      <div className="idle-actions">
        <Button variant="primary" disabled={busy || !api.setPath} onClick={() => void go()} data-testid="idle-path-go">
          {I('path.pick', { name: t('path.' + sel + '.name') })}
        </Button>
      </div>
    </div>
  );
}

/**
 * Đổi hướng tu ở tab Nâng cấp (server quyết: lần đầu miễn phí, sau đó tốn Linh Thạch; đổi xóa Pháp Lệnh tùy chỉnh và lượt Tháp đang chạy).
 * Hai bước: chọn hướng, rồi bấm xác nhận.
 */
export function PathChange({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [sel, setSel] = useState<string | null>(null);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [busy, setBusy] = useState(false);
  const others = optionsOf(v.pathChange.options).filter((p) => p.id !== v.path);
  const { free, cost } = v.pathChange;
  const go = async (): Promise<void> => {
    if (!sel || !api.setPath || busy) return;
    setBusy(true);
    const r = await Promise.resolve(api.setPath(sel));
    setBusy(false);
    if (r.ok) {
      setSel(null);
      setErr(null);
    } else setErr(r.err);
  };
  return (
    <section className="idle-sec" data-testid="idle-pathchange">
      <h4 className="idle-sec-h">
        <span>{I('path.change.title')}</span>
        <small>{t('path.' + v.path + '.name')}</small>
      </h4>
      <div className="idle-btnrow" role="group" aria-label={I('path.change.title')}>
        {others.map((p) => (
          <Button key={p.id} size="s" pressed={sel === p.id} onClick={() => setSel(p.id)} data-testid={'idle-pathchange-' + p.id}>
            {t('path.' + p.id + '.name')}
          </Button>
        ))}
      </div>
      {sel && (
        <>
          <p className="idle-note">{free ? I('path.change.free') : I('path.change.cost', { cost: fmt(cost) })} {I('path.change.warn')}</p>
          <div className="idle-actions idle-actions-left">
            <Button size="s" variant="primary" disabled={busy || (!free && v.linhThach < cost)} onClick={() => void go()} data-testid="idle-pathchange-go">
              {I('path.change.go', { name: t('path.' + sel + '.name') })}
            </Button>
          </div>
        </>
      )}
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
    </section>
  );
}
