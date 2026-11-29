"""Sinh 5 timeline dấu hiệu cơ chế Ải Chủ của chế độ Idle (`mon_idle_<kind>.json` ở packages/content/data/fx):
summon (gọi quái), buff_purge (xóa khiên của ta), enrage (boss nổi cuồng), shield (boss dựng khiên), heal (boss hồi).
HPL2: đỏ/cam CHỈ cho dấu báo của địch lên người ta (enrage, buff_purge dùng bảng `mon_boss`); khiên/hồi của boss dùng bảng quái hệ kim/mộc
(thép lạnh, lục nhạt); gọi quái dùng bảng `mon_neutral` (tím mực). Phát bằng `game/idle/mechFx.ts` qua FxRunner.startAt tại chân/ngực boss.
Chạy: python tools/vfx/gen-fx-idle-mech.py  (ghi đè 5 file; không đụng file khác).
"""
import json
import os

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'packages', 'content', 'data', 'fx')


def rune(t, r, dur, tone, alpha=1.0, yaw=0, tier=0):
    return {'type': 'decal', 'tex': 'rune', 't': t, 'r': r, 'dur': dur, 'at': 'self', 'grow': 0.3, 'tone': tone, 'alpha': alpha, 'yaw': yaw, 'tier': tier, 'from': 'start'}


def ripple(t, dur, s0, s1, tone, seed, alpha=0.9, tier=0):
    return {'type': 'mesh', 'shape': 'ripple', 't': t, 'dur': dur, 'at': 'self', 'offset': [0, -1.0, 0], 'scale': s0, 'scaleTo': s1, 'sweep': 0.5,
            'erodeFrom': 0.4, 'ragged': 0.7, 'tone': tone, 'alpha': alpha, 'seed': seed, 'tier': tier, 'from': 'start'}


def sprite(name, t, dur, s0, s1, tone, seed, alpha=1.0, y=1.1, tier=0):
    return {'type': 'mesh', 'shape': 'sprite', 'sprite': name, 'billboard': True, 'at': 'self', 't': t, 'dur': dur, 'offset': [0, y, 0], 'scale': s0,
            'scaleTo': s1, 'sweep': 0, 'erodeFrom': 0.45, 'ragged': 0.5, 'tone': tone, 'alpha': alpha, 'tier': tier, 'seed': seed, 'follow': True}


def parts(kind, t, n, speed, life, size, tone, tier=0, inward=False, grav=None, y=None):
    e = {'type': 'particles', 'kind': kind, 't': t, 'n': n, 'speed': speed, 'spread': 1.0, 'life': life, 'size': size, 'at': 'self', 'tone': tone, 'tier': tier}
    if inward:
        e['inward'] = True
    if grav is not None:
        e['grav'] = grav
    if y is not None:
        e['offset'] = [0, y, 0]
    return e


def snd(t, id_, gain, rate):
    return {'type': 'soundAt', 't': t, 'id': id_, 'gain': gain, 'rate': rate, 'jitter': 0.04}


TL = {
    # boss nổi cuồng: pháp trận đỏ thẫm dưới chân, hai vòng sóng lan, tia lửa hút vào rồi bắn lên; tiếng trầm + rung nhẹ
    'enrage': ('mon_boss', [
        snd(0, 'cast', 0.7, 0.6), snd(0.35, 'impact', 0.6, 0.6),
        rune(0, 5.0, 2.2, 'body', 1.0, 15),
        ripple(0.1, 0.8, 0.4, 3.6, 'accent', 31), ripple(0.45, 0.8, 0.4, 4.6, 'body', 32, 0.8, 1),
        parts('spark', 0, 44, 3.4, 1.0, 0.14, 'body', 0, True),
        parts('spark', 0.5, 26, 4.2, 1.1, 0.12, 'accent', 1, False, -0.8, 0.4),
        {'type': 'shake', 't': 0.35, 'level': 0.3},
    ]),
    # gọi quái: pháp trận tím mực, bụi hút vào tâm rồi tỏa ra hai bên (hai điểm quái xuất hiện đọc từ cue spawn)
    'summon': ('mon_neutral', [
        snd(0, 'cast', 0.55, 0.8),
        rune(0, 4.2, 1.9, 'core', 1.0, 30), rune(0.15, 2.6, 1.6, 'body', 0.9, 60, 1),
        ripple(0.2, 0.7, 0.4, 3.0, 'rim', 33),
        parts('dust', 0, 30, 2.4, 1.0, 0.26, 'body', 1, True),
        parts('spark', 0.35, 20, 3.0, 0.9, 0.12, 'rim', 0, False, -0.4, 0.2),
    ]),
    # xóa khiên của ta (phát tại người bị xóa): vòng khiên vỡ đỏ thẫm, mảnh văng; tiếng vỡ
    'purge': ('mon_boss', [
        snd(0, 'block', 0.7, 0.8),
        sprite('chung_ward', 0, 0.25, 1.3, 1.8, 'accent', 2581),
        sprite('chung_chips', 0.04, 0.55, 1.2, 2.2, 'body', 2582, 0.9),
        parts('shard', 0.03, 10, 4.5, 0.6, 0.1, 'rim', 0, False, 6, 1.1),
        parts('spark', 0.05, 8, 5.0, 0.3, 0.07, 'accent', 1, False, None, 1.1),
    ]),
    # boss dựng khiên: tấm khiên thép lạnh bao thân + vòng sóng; tiếng khiên
    'shield': ('mon_kim', [
        snd(0, 'shield', 0.6, 0.9),
        sprite('chung_ward', 0, 0.9, 2.2, 2.6, 'rim', 2583, 0.55, 1.4),
        ripple(0.05, 0.6, 0.5, 2.8, 'body', 34, 0.7),
        parts('spark', 0, 16, 2.0, 0.8, 0.1, 'rim', 1, True, None, 1.2),
    ]),
    # boss hồi: cánh hoa lục nhạt bay lên + vòng sóng mộc; tiếng hồi
    'heal': ('mon_moc', [
        snd(0, 'heal', 0.55, 0.95),
        ripple(0, 0.8, 0.4, 3.0, 'rim', 35, 0.8),
        parts('petal', 0, 22, 2.2, 1.4, 0.2, 'rim', 0, False, -0.9, 0.2),
        parts('spark', 0.1, 12, 2.4, 0.9, 0.08, 'body', 1, False, -1.2, 0.4),
    ]),
}

# --- hiện thân / trận / tư thế của người chơi (palette truyền lúc phát = công pháp của hướng tu; `palette` ở đây chỉ là dự phòng) ---
# mỗi nhịp sát thương của hiện thân/trận phát một chớp nhỏ tại mục tiêu (rẻ, im lặng gần như hoàn toàn); tư thế: một nhịp ~2 s (3 vòng sóng nhẹ dưới chân) do sân khấu phát lại cho tới hết thời gian tư thế (timeline chỉ cho mốc trong ±3 s).
TL['summon_tick'] = ('loi', [
    snd(0, 'slash', 0.16, 1.4),
    sprite('chung_snap', 0, 0.22, 0.8, 1.1, 'rim', 2601, 0.8, 1.0),
    parts('spark', 0, 5, 3.0, 0.35, 0.07, 'body', 1, False, 4, 1.0),
])
TL['formation_tick'] = ('loi', [
    snd(0, 'impact', 0.14, 1.3),
    ripple(0, 0.45, 0.2, 1.7, 'body', 36, 0.7),
    parts('spark', 0.05, 6, 2.2, 0.5, 0.08, 'rim', 1, False, -1.2, 0.2),
])
TL['stance'] = ('loi', [snd(0, 'cast', 0.2, 1.2)] + [ripple(0.7 * i, 0.9, 0.4, 2.0, 'rim' if i % 2 else 'body', 40 + i, 0.5, 1) for i in range(3)] + [
    parts('dust', 0, 10, 1.4, 1.0, 0.18, 'body', 1, True),
])

for kind, (pal, events) in TL.items():
    d = {'skill': f'mon_idle_{kind}', 'palette': pal, 'events': events}
    with open(os.path.join(OUT, f'mon_idle_{kind}.json'), 'w', encoding='utf8', newline='\n') as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write('\n')
print('wrote', ', '.join(f'mon_idle_{k}' for k in TL))
