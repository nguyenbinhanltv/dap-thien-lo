import { useState } from 'react';
import { t } from '@dtl/content';
import { labFbClear, useLabFb } from './labFbStore';
import './labfb.css';

/**
 * Dải phản hồi lệnh GM: Đang gửi → OK / LỖI, kèm lệnh đã gửi. Bấm vào dải để mở đủ mọi dòng server trả (mặc định chỉ dòng đầu).
 * Ghim ở đáy bảng F3 và cửa sổ Lệnh GM nên người thử luôn thấy kết quả của nút vừa bấm, không phải lật nhật ký chat.
 */
export function LabFeedback() {
  const fb = useLabFb();
  const [more, setMore] = useState(false);
  if (!fb) {
    return (
      <div className="lab-fb" data-phase="idle" role="status">
        <span className="lab-fb-hint">{t('ui.lab.fb.idle')}</span>
      </div>
    );
  }
  const first = fb.lines[0] ?? '';
  const many = fb.lines.length > 1;
  return (
    <div className="lab-fb" data-phase={fb.phase} data-open={more ? '1' : undefined} role="status" aria-live="polite">
      <button type="button" className="lab-fb-main" aria-expanded={more} onClick={() => setMore(!more)}>
        <b className="lab-fb-tag">{t('ui.lab.fb.' + fb.phase)}</b>
        <code className="lab-fb-cmd">/gm {fb.cmd}</code>
        {fb.phase === 'busy' ? <span className="lab-fb-text">{t('ui.lab.fb.wait')}</span> : <span className="lab-fb-text">{more ? fb.lines.join('\n') : first}</span>}
        {many && !more && <span className="lab-fb-more">+{fb.lines.length - 1}</span>}
      </button>
      {fb.phase !== 'busy' && (
        <button type="button" className="lab-fb-x" aria-label={t('ui.lab.fb.clear')} onClick={() => labFbClear()}>
          ×
        </button>
      )}
    </div>
  );
}
