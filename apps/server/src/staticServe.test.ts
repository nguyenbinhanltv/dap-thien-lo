import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { cacheControl, loadEncoded, pickEncoding } from './staticServe';

describe('pickEncoding', () => {
  it('ưu tiên br, rồi gzip, rồi không nén', () => {
    expect(pickEncoding('gzip, deflate, br', '.js')).toBe('br');
    expect(pickEncoding('gzip', '.js')).toBe('gzip');
    expect(pickEncoding('identity', '.js')).toBeNull();
    expect(pickEncoding(undefined, '.js')).toBeNull();
  });
  it('tôn trọng q=0 và không nén ảnh/âm thanh', () => {
    expect(pickEncoding('br;q=0, gzip', '.css')).toBe('gzip');
    expect(pickEncoding('gzip, br', '.webp')).toBeNull();
    expect(pickEncoding('gzip, br', '.glb')).toBeNull();
  });
});

describe('cacheControl', () => {
  it('chỉ file có băm mới immutable', () => {
    expect(cacheControl('/assets/index-BeIsyFVM.js')).toContain('immutable');
    expect(cacheControl('/assets/mount-CB1w-iGC.css')).toContain('immutable');
    expect(cacheControl('/assets/art/art.json')).toBe('no-cache');
    expect(cacheControl('/index.html')).toBe('no-cache');
    expect(cacheControl('/fonts/dtl-title.woff2')).toBe('no-cache');
  });
});

describe('loadEncoded', () => {
  it('nén được giải ngược đúng và đổi khi file đổi', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-static-'));
    const f = path.join(dir, 'a.js');
    fs.writeFileSync(f, 'const x = 1;\n'.repeat(500));
    const br = loadEncoded(f, 'br');
    expect(brotliDecompressSync(br.data).toString()).toBe('const x = 1;\n'.repeat(500));
    expect(br.data.length).toBeLessThan(200);
    expect(gunzipSync(loadEncoded(f, 'gzip').data).length).toBe(6500);
    expect(loadEncoded(f, 'br')).toBe(br);
    fs.writeFileSync(f, 'y'.repeat(3000));
    expect(loadEncoded(f, 'br').etag).not.toBe(br.etag);
    fs.rmSync(dir, { recursive: true });
  });
});

describe('loadEncoded: file nhỏ', () => {
  it('dưới ngưỡng thì trả nguyên và encoded=false', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-static-'));
    const f = path.join(dir, 'tiny.js');
    fs.writeFileSync(f, 'x=1');
    const e = loadEncoded(f, 'br');
    expect(e.encoded).toBe(false);
    expect(e.data.toString()).toBe('x=1');
    fs.rmSync(dir, { recursive: true });
  });
});
