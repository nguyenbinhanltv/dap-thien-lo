import { describe, expect, it } from 'vitest';
import { dienvoPage, dienvoRewrite, legacyDienvoRedirect } from './dienvoPage';

describe('trang /dienvo (chỉ vite serve)', () => {
  it('plugin chỉ áp cho dev server', () => {
    expect(dienvoPage().apply).toBe('serve');
  });

  it('/dienvo và /dienvo/ phục vụ dienvo.html, giữ truy vấn; đường khác không đụng', () => {
    expect(dienvoRewrite('/dienvo')).toBe('/dienvo.html');
    expect(dienvoRewrite('/dienvo/?mute=1&play=action')).toBe('/dienvo.html?mute=1&play=action');
    expect(dienvoRewrite('/dienvo?gm=1')).toBe('/dienvo.html?gm=1');
    for (const u of ['/', '/?dienvo=1', '/dienvo.html', '/dienvox', '/src/dienvo/main.tsx', '/assets/art/dienvo.json']) expect(dienvoRewrite(u)).toBeNull();
  });

  it('URL cũ trên trang game chuyển sang /dienvo, giữ tham số khác', () => {
    expect(legacyDienvoRedirect('/?mute=1&dienvo=1')).toBe('/dienvo?mute=1');
    expect(legacyDienvoRedirect('/?dienvo=1')).toBe('/dienvo');
    expect(legacyDienvoRedirect('/?mute=1&dienvo=1&play=action&path=kiem_tu&level=30')).toBe('/dienvo?mute=1&play=action&path=kiem_tu&level=30');
    expect(legacyDienvoRedirect('/?mute=1&dienvo=gm&auto=dv')).toBe('/dienvo?mute=1&auto=dv&gm=1');
    expect(legacyDienvoRedirect('/index.html?lab=dienvo&mute=1')).toBe('/dienvo?mute=1');
    expect(legacyDienvoRedirect('/?mute=1&dienvo=1&lab=boss&stage=ai_nk_1')).toBe('/dienvo?mute=1&lab=boss&stage=ai_nk_1');
  });

  it('URL game thường và phòng thử cũ (?idle=mock&lab=<chiêu>) không chuyển', () => {
    for (const u of ['/', '/?mute=1&auto=a', '/?idle=mock&lab=kiem_tram', '/?dienvo=0', '/dienvo?dienvo=1', '/src/main.tsx?dienvo=1']) expect(legacyDienvoRedirect(u)).toBeNull();
  });
});
