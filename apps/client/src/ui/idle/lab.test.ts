import { describe, expect, it } from 'vitest';
import { labAvailable } from './labGate';

describe('Đài Thí Luyện: khi nào được vào', () => {
  it('cần cả debugAllowed (bản dev/?debug=1) và dev (server cho GM)', () => {
    expect(labAvailable({ debugAllowed: true, dev: true })).toBe(true);
    expect(labAvailable({ debugAllowed: true, dev: false })).toBe(false);
    expect(labAvailable({ debugAllowed: false, dev: true })).toBe(false);
    expect(labAvailable({ debugAllowed: false, dev: false })).toBe(false);
  });
});
