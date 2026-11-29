import { useState } from 'react';
import { PATHS, t } from '@dtl/content';
import { IDLE_PATHS } from '@dtl/shared';
import { IDLE_TACTICS } from '@dtl/content/idle';
import { Button } from '../u2/win';
import type { IdleApi } from './api';
import { I, skillName } from './common';

/** Hướng tu người mới được chọn = đúng danh sách `IDLE_PATHS` mà server chấp nhận (Kiếm, Thể, Đan, Lôi, Đao). Điều kiện mở khóa `unlock` của game cũ KHÔNG áp ở idle: lọc theo nó từng làm mất thẻ Lôi tu/Đao tu. */
export const PICKABLE_PATHS = PATHS.filter((p) => (IDLE_PATHS as readonly string[]).includes(p.id));

/** Hướng được chọn (`IDLE_PATHS` dùng chung với server), có dữ liệu hiển thị. */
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
  const opts = optionsOf(IDLE_PATHS);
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

/** Tab Nâng cấp: hướng tu đã khóa sau lần chọn đầu, chỉ hiện dòng thông tin. */
export function PathLine({ path }: { path: string }) {
  return (
    <p className="idle-dim" data-testid="idle-pathline">
      {I('path.line', { name: t('path.' + path + '.name') })}
    </p>
  );
}
