# UI / UX Design Rules

1. **Cấm vẽ người / cơ bắp / thiết bị gym bằng 2D Canvas/SVG AI:** Luôn dùng video thật, ảnh giải phẫu thật hoặc thư viện 3D chuẩn (`Three.js`, `mannequin.js`, `KalidoKit`/VRM) + MediaPipe overlay.
2. **Apple-caliber polish (không "nhựa" / không AI-slop dark neon):** Nền `#F5F5F7`, card `#FFFFFF` bo góc `22px` nổi nhẹ không viền gắt, header mờ (`backdrop-filter`), pill trượt spring (`cubic-bezier(0.32, 0.72, 0, 1)`), font SF Pro, `tabular-nums`.
3. **Mobile-first + PC/Web song song:** Tab Camera phải có giao diện Mobile full-bleed (`QUAY · TIẾN ĐỘ · HỒ SƠ`, hẹn giờ `0s/3s/10s`, gallery trắng, shutter đỏ bo vuông khi quay, flip camera trắng) VÀ giao diện PC/Web có nút chuyển đổi trực tiếp.
4. **Trung thực dữ liệu & không bỏ watermark:** Bảo toàn nguyên gốc ảnh/video mẫu có bản quyền/watermark, gắn rõ nhãn dữ liệu mẫu vs dữ liệu thật, không tự bịa điểm AI (dùng `score: null` cho buổi từ Lịch tập chưa quét AI).
