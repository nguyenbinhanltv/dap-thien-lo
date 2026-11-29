import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listV4Sets } from './chr-v4';

describe('listV4Sets', () => {
  it('nhận chr_v4_<bộ>_<nam|nu> có rig_v02.glb, bỏ bộ khởi đầu (nam/nu trần) và thư mục thiếu file', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v4sets-'));
    const mk = (d: string, file = true) => {
      fs.mkdirSync(path.join(root, '3d/nhan-vat', d, 'tripo'), { recursive: true });
      if (file) fs.writeFileSync(path.join(root, '3d/nhan-vat', d, 'tripo/rig_v02.glb'), '');
    };
    mk('chr_v4_nam');
    mk('chr_v4_huyen_giap_nam');
    mk('chr_v4_huyen_giap_nu');
    mk('chr_v4_dan_tam_nu');
    mk('chr_v4_van_kinh_nam', false);
    expect(listV4Sets(root)).toEqual({ huyen_giap: ['nam', 'nu'], dan_tam: ['nu'] });
    fs.rmSync(root, { recursive: true });
  });
});
