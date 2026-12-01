import { describe, expect, it } from 'vitest';
import { METHODS } from '@dtl/content';
import { resView } from './resView';

const def = (id: string) => METHODS.find((m) => m.resource.id === id)!.resource;

describe('thanh tài nguyên riêng (VS-2a)', () => {
  it('luật nhánh đổi trần thì thanh theo trần mới', () => {
    expect(resView(def('kiem_y'), 7, 0, 0, { max: 2 })).toMatchObject({ v: 7, max: 7, full: true });
  });
});
