// Quyền dùng tham số kiểm thử / lệnh GM (tài khoản thử + máy phát triển). Phần đọc `?god/?at/?realm` của Sandbox đã gỡ ở W3a.

/** Có được dùng tham số kiểm thử / lệnh GM không. */
export function testAccess(dev: boolean, devBypass: boolean): boolean {
  return dev === true && devBypass === true;
}
