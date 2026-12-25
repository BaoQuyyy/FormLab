# Project Memory — FormLab

- **Sản phẩm:** **FormLab** — ứng dụng kiểm tra tư thế tập gym B2B / PT (`Học viên` vs `PT`), song ngữ `VI`/`EN`, lưu video cục bộ trên thiết bị.
- **HARD RULE — Single Branch Only:** LUÔN CHỈ sửa `src/formlab_main_src.html` và build ra `src/formlab_main.html`. **TUYỆT ĐỐI KHÔNG** tạo nhánh file mới kiểu `v19`, `v23`, `final_fixed`.
- **5 tab chính:**
  1. `Phân tích` (`studio`) — so sánh song song video mẫu + ảnh giải phẫu, thước góc, marker pha, A/B loop, tốc độ 0.25×–2×.
  2. `Camera` (`live`) — MediaPipe real-time, Mobile full-bleed Record Camera (`QUAY · TIẾN ĐỘ · HỒ SƠ`, hẹn giờ `0s/3s/10s`, shutter đỏ, gallery, flip cam) + PC/Web workspace, Quick Lift Picker, Live Grip Width Badge (`BAD`), 4-dot framing checklist, coach banner, voice cues `vi-VN`, mô phỏng live.
  3. `Tải video` (`video`) — tải MP4/MOV thật, quét MediaPipe + đồng bộ `OneEuroFilter` + `AdaptiveRepCounter`.
  4. `Lịch tập` (`plan`) — wizard khảo sát → gợi ý giáo án → quản lý 7 ngày, cảnh báo trùng lưng dưới, đổi bài thay thế, thư viện 60+ bài nổi bật / 700+ bài dữ liệu.
  5. `Nhật ký` (`log`) — KPI, lọc đa điều kiện, biểu đồ xu hướng & lỗi, Sửa/Xóa có Hoàn tác, xuất CSV UTF-8 BOM tôn trọng bộ lọc.
- **Nền tảng khoa học bắt buộc:**
  - Lọc tín hiệu: `OneEuroFilter` (`minCutoff=1.0`, `beta=0.007`, `dCutoff=1.0`, `dt` thực) — Casiez, Roussel & Vogel, ACM CHI 2012 (`https://gery.casiez.net/1euro/`).
  - Thời lượng rep: `0.5–8.0 s` tối ưu, loại `< 0.5 s`, cảnh báo `> 10 s` — Schoenfeld et al., 2015 (`https://pubmed.ncbi.nlm.nih.gov/25601394/`).
  - Squat (`PMC10143703`, `PMC10987311`): Quarter `110–140°`, Half `80–100°`, Parallel `60–70°`, Deep `25°` (`−59%` lực nén gối).
  - Deadlift (`PMC12148905`, `PMC9282110`, `PMC12591051`): ROM hông pha 1 `38.3 ± 6.1°`, gối `33.4 ± 6.9°`, khóa thân `~144–155°`.
  - Bench Press (`PMC5968970`): độ rộng tay `165–200% BAD` → khuỷu `≈ 90°` chạm ngực; `≥ 200% BAD` rủi ro vai.
  - Lat Pulldown (`PMC12452428`, `PMC11667758`): độ rộng tay `1.0–1.5× BAD`, ngả lưng `30°`, **chưa có 1 góc khuỷu đỉnh cố định duy nhất** (phải gắn nhãn heuristic tương đối).
