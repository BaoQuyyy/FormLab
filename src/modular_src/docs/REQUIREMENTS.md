# FormLab — Requirements & Design Specification

## 1. Tổng quan sản phẩm
- **Tên dự án:** FormLab (B2B / PT AI Gym Form-Check)
- **Đối tượng:** Huấn luyện viên cá nhân (`PT`) và học viên (`Học viên`)
- **Ngôn ngữ:** Song ngữ `VI` / `EN` (mặc định tiếng Việt tự nhiên)
- **Quyền riêng tư video:** Xử lý cục bộ trên thiết bị (`local-only`), video không tải lên máy chủ.
- **4 bài tập compound chính:**
  1. Barbell Back Squat (góc gối trong)
  2. Barbell Deadlift (góc hông)
  3. Barbell Bench Press (góc khuỷu)
  4. Lat Pulldown (góc khuỷu)
- **Định hướng production:** Flutter + Google `mediapipe_vision` (iOS, Android, Web)

## 2. Yêu cầu giao diện (Mobile-First + PC/Web)
- **Chuẩn thẩm mỹ Apple (không giao diện "nhựa" / dark neon AI-slop):**
  - Nền `#F5F5F7`, card `#FFFFFF` bo `22px`, header mờ translucent, nút chuyển viên thuốc trượt (spring easing), font SF Pro stack, số đo `tabular-nums`.
- **Chế độ Mobile (`< 768px` hoặc chọn nút `Mobile` trên PC):**
  - Khung camera toàn màn hình dọc `9:19.2`, nền tối `#0B0B0D` có scrim trên/dưới.
  - Thanh điều hướng nổi phía trên: `QUAY · TIẾN ĐỘ · HỒ SƠ`.
  - Cụm điều khiển đáy chuẩn camera iOS:
    - Pill hẹn giờ `0s / 3s / 10s` (có đếm ngược lớn giữa màn hình).
    - Nút trắng **Thư viện** (bên trái) → mở tab Tải video MP4/MOV.
    - Nút **Shutter đỏ** (giữa) → bắt đầu/dừng quay, biến thành hình vuông bo góc khi đang quay.
    - Nút trắng **Đổi camera** (bên phải) → chuyển trước/sau và tự lật gương.
- **Chế độ PC / Web (`≥ 768px`):**
  - Thanh nav frosted: `Phân tích · Camera · Tải video · Nhật ký`.
  - Có nút chuyển **Mobile | PC / Web** ngay trong tab **Camera** để kiểm thử cả hai layout.
  - Hỗ trợ webcam thật độ phân giải cao / **68 fps GPU** (đặc biệt tối ưu khung quay thân trên cho Bench Press / Lat Pulldown).
- **Cấm tuyệt đối:** Không tự vẽ người/cơ bắp bằng Canvas 2D / SVG thủ công, không dùng ảnh AI tạo để minh họa form thật, không xóa watermark nguồn gốc.

## 3. Yêu cầu nhận diện & nhắc tư thế trực tiếp
- **Kiểm tra khớp động theo từng bài tập (Exercise-aware):**
  - `Bench Press`, `Lat Pulldown`: chỉ bắt buộc `[vai, khuỷu, cổ tay]` (`visibility ≥ 0.25`).
  - `Deadlift`: bắt buộc `[vai, hông, gối]`.
  - `Squat`: bắt buộc `[hông, gối, mắt cá]`.
- **Banner nhắc tư thế nổi + Checklist 4 chấm:**
  - Các trạng thái rõ ràng: Đang đợi người dùng bắt đầu / Chưa thấy người / Bị cắt khung / Góc quay chưa rõ / Quay chính diện.
  - Chống nháy trạng thái (hysteresis) + giọng nói tiếng Việt (`speechSynthesis`) có cooldown.

## 4. Yêu cầu khoa học (KHÔNG tự ướm chừng con số)
Mọi bộ lọc tín hiệu, thời lượng rep và ngưỡng góc khớp phải trích dẫn nguồn y văn đã xác minh; **phải gắn nhãn trung thực** phần nào là *đo lường y văn*, phần nào là *biên trễ kỹ thuật (hysteresis)* và phần nào là *ước lượng tương đối*.

| Hạng mục | Quy chuẩn áp dụng | Nguồn y văn |
| --- | --- | --- |
| **Lọc nhiễu góc khớp** | `OneEuroFilter` (`minCutoff=1.0`, `β=0.007`, `dCutoff=1.0`, dùng `dt` thực tế) | Casiez, Roussel & Vogel, ACM CHI 2012 |
| **Thời lượng 1 rep** | Loại `< 0.5 s`; tối ưu `0.5–8.0 s`; cảnh báo `> 10 s` | Schoenfeld et al., 2015 (PubMed `25601394`) & `PMC9302196` |
| **Back Squat** *(góc gối trong)* | Quarter `110–140°`, Half `80–100°`, Parallel `60–70°`, Deep `25°` (`−59%` lực nén gối). Đếm rep: đáy `≤ 100°`, khóa `≥ 155°` (biên trễ), ROM `≥ 50°`. | `PMC10143703` (2023), `PMC10987311` (2024) |
| **Deadlift** *(góc hông)* | ROM hông pha 1 `38.3 ± 6.1°`, gối `33.4 ± 6.9°`; khóa thân `~144–155°`. Đếm rep: ROM `≥ 38°`, hạ `≤ 115°`, khóa `≥ 155°`. | `PMC12148905` (2025), `PMC9282110` (2022) |
| **Bench Press** *(góc khuỷu)* | Độ rộng tay `165–200% BAD` → khuỷu `≈ 90°` chạm ngực; `≥ 200% BAD` rủi ro vai. Đếm rep: đáy `≤ 95°`, khóa `≥ 150°` (biên trễ), ROM `≥ 50°`. | `PMC5968970` (2017) |
| **Lat Pulldown** *(góc khuỷu)* | Y văn tập trung độ rộng tay (`1.0–1.5× BAD`), ngả lưng `30°` (`p = 0.011`), góc tham chiếu `120°`; **chưa có 1 góc đỉnh cố định duy nhất** → ngưỡng `95° ↔ 140°` bắt buộc gắn nhãn *ước lượng tương đối*. | `PMC12452428` (2025), `PMC11667758` (2024) |

- **Đồng bộ thuật toán:** Cả **Camera trực tiếp** và **Tải video (MP4/MOV)** bắt buộc dùng chung `OneEuroFilter`, `holdFrames`, `minRom` và `minDurMs`.