// Chiêu mà một lớp trình bày khác đang vẽ thay bộ VFX mặc định (timeline `fx/<id>.json`, VFX Long Uyên). Hiện chỉ Biển Quái dùng (`game/action/hordeView.ts`):
// chiêu trong bộ chiêu bầy có hình hỏi vùng riêng (quạt, mưa kiếm, quỹ đạo…) nên VFX mặc định (vẽ theo hình `reach` của chế độ chơi tay) sẽ vẽ sai vùng trúng.
// Rỗng ở mọi chế độ khác: chế độ chơi tay mặc định và trình phát lại không đổi. Động tác / tư thế ra chiêu vẫn phát như cũ.
export const claimedSkillFx = new Set<string>();
