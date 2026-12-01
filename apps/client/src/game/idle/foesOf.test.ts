import { describe, expect, it } from 'vitest';
import { foesOf } from './replay';

const e = (idx: number, side: 'A' | 'B', alive = true, visible = true) => ({ idx, side, alive, visible });

describe('foesOf (địch theo phe đối diện)', () => {
  it('trận thường: mình phe A thì địch là phe B còn sống và hiện', () => {
    const ents = [e(0, 'A'), e(1, 'B'), e(2, 'B', false), e(3, 'B', true, false), e(4, 'B')];
    expect(foesOf(ents, 0).map((x) => x.idx)).toEqual([1, 4]);
  });
  it('Luận Đạo lượt đổi bên: mình (idx 1) là phe B thì địch là phe A, không bao giờ gồm chính mình', () => {
    const ents = [e(0, 'A'), e(1, 'B')];
    expect(foesOf(ents, 1).map((x) => x.idx)).toEqual([0]);
  });
  it('không tìm thấy mình thì mọi thực thể khác tính là địch', () => {
    expect(foesOf([e(1, 'B')], 9).map((x) => x.idx)).toEqual([1]);
  });
});
