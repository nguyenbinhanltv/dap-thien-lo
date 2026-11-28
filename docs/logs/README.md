# Nhật ký thử nghiệm và đo đạc (`docs/logs/`)

Thư mục này lưu nguyên văn các nhật ký thử nghiệm, lượt quét đo đạc theo dòng thời gian và các bảng phương án what-if được tách ra khỏi `docs/handbook/` để giữ sổ tay kỹ thuật gọn nhẹ, dễ tra cứu và luôn phản ánh **hiện trạng mới nhất**.

| File | Nội dung | Sổ tay hiện hành tương ứng |
| --- | --- | --- |
| [`2026-11-27-da-canh-experiments.md`](2026-11-27-da-canh-experiments.md) | Nhật ký 27/11 về Dạ Cảnh/Dạ Họa, các vòng chỉnh cổng VFX (`gate-all1..6`), đợt hạ lớp A1–A8 / B1–B6, thử hào quang quanh mình, V2c đầu | [`docs/handbook/da-canh.md`](../handbook/da-canh.md) |
| [`2026-11-28-dien-vo-truong-log.md`](2026-11-28-dien-vo-truong-log.md) | Nhật ký 27–29/11 về `labui`, xưởng âm thanh/animation (`xuong`), ngân sách phòng (`roomperf`), khảo sát VRAM texture, phân rã tam giác Vân Lam, thử `procSprites` và quét 224 VFX quái/boss | [`docs/handbook/dien-vo-truong.md`](../handbook/dien-vo-truong.md) |
| [`2026-11-28-dien-vo-can-bang-log.md`](2026-11-28-dien-vo-can-bang-log.md) | Nhật ký 28/11 về các bảng `fight:check` (`--elites`, `--dps`, `--bossphases`), đợt chỉnh #880, tăng máu 5 boss và phương án what-if Đan sư / Thể tu | [`docs/handbook/dien-vo-can-bang.md`](../handbook/dien-vo-can-bang.md) |

**Quy ước mới:** Khi chạy các đợt đo đạc nhiều lượt dài hàng chục KB, ghi bảng chi tiết vào `docs/logs/<ngày>-<chủ-đề>.md` và chỉ cập nhật **kết luận + hiện trạng mới nhất** vào trang tương ứng trong `docs/handbook/`.
