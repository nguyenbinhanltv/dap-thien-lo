import { useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { copyShare } from './share';

/** Nút Chia sẻ kịch bản: chép URL mở lại đúng bảng + trận đầu; trình duyệt chặn chép thì hiện URL để tự chép. */
export function ShareButton({ ctx }: { ctx: DienVoCtx }) {
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState('');
  const go = (): void => {
    void copyShare(ctx).then((r) => {
      setMsg(r.ok ? t('dienvo.share.copied') : t('dienvo.share.manual'));
      setManual(r.ok ? '' : r.url);
      window.setTimeout(() => setMsg(''), 2500);
    });
  };
  return (
    <>
      <BrushButton size="s" variant="text" onClick={go} data-testid="dienvo-share">
        {t('dienvo.share.btn')}
      </BrushButton>
      {msg && (
        <span className="dv-hint" role="status" data-testid="dienvo-share-msg">
          {msg}
        </span>
      )}
      {manual && <input className="dv-wide" readOnly value={manual} onFocus={(e) => e.currentTarget.select()} data-testid="dienvo-share-url" />}
    </>
  );
}
