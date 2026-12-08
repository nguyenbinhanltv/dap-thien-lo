# Lưu trữ ghi chép PR lịch sử (`docs/archive/`)

Thư mục này gom toàn bộ các thư mục ghi chép theo từng hạng mục/PR trước đợt tái cấu trúc tài liệu (`docs/`), được di chuyển bằng `git mv` để giữ nguyên lịch sử git.

- **Không phải nguồn sự thật hiện hành:** nhiều tài liệu trong đây ghi lại hiện trạng tại thời điểm PR (có thể nhắc lệnh `shots:*`, cờ `?chr=v2`, `?ngj=0` hoặc giao diện cũ đã gỡ).
- **Nguồn sự thật hiện hành** nằm tại [`CLAUDE.md`](../../CLAUDE.md), [`docs/README.md`](../README.md) và [`docs/handbook/`](../handbook/).
- **Nhật ký thử nghiệm gần đây** nằm tại [`docs/logs/`](../logs/).

## Đã xóa khỏi `main` (01/12, dọn idle W7a)

Các thư mục ghi chép/ảnh PR của nhân vật v2/v3 (`chr-v2*`, `chr-v3*`) và phó bản/boss Dị Vực (`dv-*`, `dv2-mon`, `dv3h-quests`, `dv3j-balance`) không còn nằm trong `main`; bản đầy đủ ở tag/nhánh `archive/mmorpg-2026-11-30` (`git show archive/mmorpg-2026-11-30:docs/archive/<thư mục>/README.md`).

## Đã xóa khỏi `main` (08/12, nhân vật không còn số phiên bản)

Ghi chép nhân vật người chơi/trang phục đời cũ: `skin`, `skin-v3`, `wardrobe`, `outfit-concepts`, `outfit-concepts-p2`, `outfit-concepts-p3`, `outfits-ket-dan`, `outfits-nguyen-anh`, `outfits-hoa-than`, `sets-retarget`, `set-accessories`, `e2-sets`, `thanphap`, `k5-poses`. Lấy lại: `git show 5dc9abcf:docs/archive/<thư mục>/README.md`. Nhân vật hiện hành: `docs/handbook/nhan-vat.md`.

`sandbox-2026-12/` giữ ba trang sổ tay về Sandbox đã gỡ ở W3/W4: `gameplay-systems.md`, `dien-vo-can-bang.md` (bàn cân bằng `/gm`), `sandbox-v2.md` (kế hoạch Thủy Mặc Thí Luyện Đài).
