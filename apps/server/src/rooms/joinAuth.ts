// Xác thực vào room (dùng chung GameRoom/phòng tập và sân khấu idle): kiểm đăng nhập, tạo nhân vật lần đầu, cấp mã phiên.
import { ServerError } from 'colyseus';
import { isRootId, parseAppearance, validName } from '@dtl/shared';
import { APPEARANCE } from '@dtl/content';
import { authenticate, type AuthResult, ERR_NAME_TAKEN, ERR_NEED_NAME, issueSession, sessionAuth } from '../auth';
import { charNameTaken, createChar, findCharByAccount } from '../charStore';
import { log } from '../log';

export interface StageAuth extends AuthResult {
  charId: number;
  session: string;
}

/**
 * Chạy ở `static onAuth` của room: Colyseus gọi trước khi giữ chỗ hay tạo room, nên request matchmake không có thông tin
 * đăng nhập hợp lệ không dựng được room nào.
 */
export async function joinAuth(options: unknown): Promise<StageAuth> {
  const auth = await authenticate(options);
  const o = (options ?? {}) as { name?: unknown; dev?: unknown; session?: unknown; ap?: unknown; rt?: unknown };
  let charId = findCharByAccount(auth.accountId);
  if (charId === null) {
    const wanted = auth.dev && !validName(o.name) ? o.dev : o.name;
    if (!validName(wanted)) throw new ServerError(ERR_NEED_NAME, 'need_name');
    const name = wanted.trim();
    if (charNameTaken(name)) throw new ServerError(ERR_NAME_TAKEN, 'name_taken');
    // Ngoại hình chỉ nhận lúc tạo nhân vật; id lạ / giới tính chưa mở thì dùng mặc định (không báo lỗi).
    charId = createChar(auth.accountId, name, parseAppearance(APPEARANCE, o.ap), isRootId(o.rt) ? o.rt : null);
    log.info(`[auth] tạo nhân vật mới: ${name}`);
  }
  const session = sessionAuth(o.session) ? (o.session as string) : issueSession(auth);
  return { ...auth, charId, session };
}
