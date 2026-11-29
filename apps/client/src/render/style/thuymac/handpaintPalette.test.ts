import { describe, expect, it } from 'vitest';
import { HP_PALETTE } from '@dtl/shared';
import { THUYMAC } from './env';

describe('palette quy chuẩn vẽ tay = THUYMAC', () => {
  it('năm màu của packages/shared/src/handpaint.ts trùng bảng THUYMAC của style', () => {
    expect(HP_PALETTE).toEqual({ paper: THUYMAC.paper, wash: THUYMAC.wash, ink: THUYMAC.ink, greyGreen: THUYMAC.verdigris, gold: THUYMAC.gold });
  });
});
