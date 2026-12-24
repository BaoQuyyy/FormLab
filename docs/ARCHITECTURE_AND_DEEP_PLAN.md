# ARCHITECTURE_AND_DEEP_PLAN.md — FormLab PT (Production Blueprint)

> **Mục tiêu tài liệu:** Bản thiết kế kỹ thuật chi tiết cho **Backend (BE)**, **Frontend (FE)** và **CV Engine** trước khi khởi tạo project Flutter thật. Mọi quyết định đều bám sát `REQUIREMENTS.md` (`v1.2-locked`) và đã sửa 7 lỗ hổng bảo mật/vận hành thực tế của `SUPABASE_SCHEMA.sql` (`v2.0`).

## 1. Sơ đồ kiến trúc tổng thể

```
flowchart LR
  subgraph Device["Điện thoại học viên (Offline-First)"]
    Cam["Camera / Video file local"] --> Decoder["Frame Prep (YUV->RGBA / Video Decoder)"]
    Decoder --> MP["mediapipe_vision (On-Device)"]
    MP --> Pipe["Biomechanics Engine\n(Auto-side -> Vis Gate -> 1€ Filter -> Hysteresis)"]
    Pipe --> UI["Flutter UI (CustomPainter 60fps)"]
    Pipe --> LocalDB["SQLite / Drift\n(Outbox Queue)"]
  end

  subgraph Cloud["Supabase (Strictly Numeric Only — 0 MB Video)"]
    Auth["Supabase Auth"]
    PG["Postgres + RLS\n(profiles, links, plans, sets, rep_metrics)"]
    RPC["RPC accept_pt_invite()"]
  end

  LocalDB -- "Idempotent upsert\n(client_event_id)" --> PG
  UI -- "Invite code" --> RPC
  PTApp["App PT Coach (Role: pt)"] -- "Read sets / Assign plans" --> PG


```

## 2. Thiết kế Backend (BE) — 7 lỗ hổng đã vá trong `SUPABASE_SCHEMA.sql v2.0`

Khi tự audit bản v1 của schema, mình phát hiện 7 lỗi nghiêm trọng có thể làm hỏng bảo mật hoặc vỡ luồng offline ngay khi chạy thật — tất cả đã được vá trực tiếp trong `SUPABASE_SCHEMA.sql`:

| \# | Lỗ hổng ở bản v1 | Hậu quả thực tế nếu lên production | Cách đã vá trong v2.0 | 
| ----- | ----- | ----- | ----- | 
| 1 | `profiles_update_self` không khóa cột `role` | Bất kỳ học viên nào cũng tự `UPDATE role = 'pt'` được | Thêm trigger `prevent_role_self_escalation()` chặn user tự đổi role | 
| 2 | Thiếu trigger tạo dòng `profiles` | User đăng ký mới qua `auth.users` bị lỗi không có profile | Thêm `handle_new_user()` trigger tự tạo profile mặc định `client` | 
| 3 | Học viên không nhận được mã mời `pending` | `client_id` đang là `NULL` nên RLS chặn luôn việc đọc/cập nhật mã mời | Tạo hàm RPC `accept_pt_invite(p_code)` (`SECURITY DEFINER`) kiểm tra hạn, chưa dùng, không tự mời chính mình | 
| 4 | `is_active_pt_of()` thiếu `set search_path` | Rủi ro PostgreSQL search_path hijacking | Ghim `set search_path = public` cho mọi hàm `SECURITY DEFINER` | 
| 5 | Thiếu `client_event_id` (idempotency key) | Mạng gym chập chờn retry request → sinh **set tập trùng lặp** | Thêm `client_event_id uuid not null unique` trên `workout_sets` và `workout_plan_items` | 
| 6 | Thiếu RLS đọc bảng `exercises` & thiếu `PT update/delete` plan | App lỗi không tải được danh mục bài; PT giao nhầm bài không sửa/xóa được | Thêm `exercises_read_all`, `plan_pt_update`, `plan_pt_delete`, `links_client_revoke` | 
| 7 | Thiếu kiểm toán đồng ý dữ liệu | Khó chứng minh thời điểm & phiên bản điều khoản khi đối chiếu Luật 91/2025 | Thêm `consent_version` và `consent_accepted_at` trên `profiles` | 

### Chiến lược Offline-First & Đồng bộ (Outbox Pattern)

Phòng gym tầng hầm thường rớt sóng. Tuyệt đối **không** gọi API Supabase trực tiếp từ màn hình tập:

1. Lưu ngay `workout_set` + `rep_metrics` vào **SQLite (Drift)** với UUID `client_event_id` sinh từ client và `sync_status = 'pending'`.

2. Background worker lắng nghe kết nối mạng → đẩy batch lên Supabase bằng `upsert(..., onConflict: 'client_event_id')`.

3. Thành công → đánh dấu `sync_status = 'synced'`. Thất bại → retry exponential backoff (`5s → 30s → 2m → 10m`).

4. **Video gốc KHÔNG bao giờ đưa vào Outbox.** Học viên muốn xóa tài khoản → xóa local DB + gọi `delete user` (cascade toàn bộ log số).

## 3. Kiến trúc Frontend (FE) — Flutter Feature-First + Design System

### Cấu trúc thư mục tối ưu cho Solo Dev

```
lib/
  app/
    router.dart                 # GoRouter (auth guard + role redirect)
    theme/
      tokens.dart               # Color, spacing, typography, radius tokens
      app_theme.dart            # Light Studio theme (no AI slop)
    l10n/                       # app_vi.arb, app_en.arb (0 hardcode string)
  core/
    db/                         # Drift SQLite schema + outbox dao
    sync/                       # Idempotent Supabase sync worker
    errors/                     # Result/Failure types
  features/
    auth/                       # Login, Consent Opt-in (VI/EN), Profile
    pose_engine/
      models/                   # PoseFrame, JointAngle, RepEvent
      filters/                  # OneEuroFilter, VisibilityGate
      rules/                    # ExerciseRule interface + 4 configs
      state_machine/            # RepStateMachine (hysteresis + debounce)
      services/                 # LiveCameraService, VideoFileDecoderService
    analysis/
      presentation/             # AnalysisScreen, SkeletonPainter, AngleArcPainter
    workouts/
      data/                     # Repository (local Drift + remote Supabase)
      presentation/             # ScheduleScreen, LogHistoryScreen
    coach/
      data/                     # Roster, Invite code generation, Plan assign
      presentation/             # CoachOverviewScreen, ScoreTrendChart


```

### Quy tắc UI / Design System (Chống "AI Slop" triệt để)

* **Màu sắc:** Nền sáng trung tính (`#F6F7F9`), card trắng (`#FFFFFF`), viền mảnh `1px` (`#E5E7EB`). Tương phản tối (`#0F1115`) **chỉ dùng cho khung video/camera** để mắt người tập/PT tập trung vào khung xương.

* **Màu trạng thái chỉ dành cho form:** Xanh lá (`#059669`) = chuẩn • Đỏ (`#DC2626`) = sai lỗi • Vàng (`#D97706`) = che khuất/tạm dừng. **Không dùng neon, gradient tím-xanh, hay glow.**

* **Số liệu:** Luôn bật `FontFeature.tabularFigures()` cho Rep, Điểm (0–100), góc (`°`), và mức tạ để số không giật ngang khi chạy real-time.

* **Component kỷ luật:** Không lồng quá 2 lớp card; không dùng emoji làm icon chính; tối thiểu touch target `48×48dp` cho thao tác bấm nhanh ở phòng gym.

### Luồng Render & Threading (Tránh giật lag)

* `CustomPainter` của skeleton chạy trên UI thread và chỉ repaint khi `Listenable` nhận `PoseFrame` mới (`shouldRepaint` so sánh `frameTimestamp`).

* Tách `yuvToRgba` + `detectForVideo` khỏi main UI thread; drop frame tự động ở chế độ `liveStream` nếu inference chậm hơn nhịp camera.

* Trên Android: **không bật mù `Delegate.gpu`**. Chạy smoke test shader ngắn hoặc mặc định `lite` + cho phép fallback CPU rõ ràng trong Cài đặt.

## 4. Kiến trúc CV Engine (Tách rời UI để Unit Test được)

Mọi bài tập triển khai chung 1 contract thuần Dart (không phụ thuộc `BuildContext` hay camera):

* `pickBestSide(PoseFrame)` → chọn `Left` hoặc `Right` có `mean(visibility)` cao hơn.

* `applyVisibilityGate(side, threshold: 0.45)` → trả `occluded = true` để **tạm dừng đếm rep** (tuyệt đối không cộng rep hoặc trừ điểm khi khuất khớp).

* `OneEuroFilter` chạy độc lập theo `(landmarkIndex, axis)`.

* `RepStateMachine(enterThreshold, exitThreshold, debounceFrames: 3)` → chống đếm đúp tuyệt đối.

* **Unit Test bắt buộc (không cần điện thoại):** Lưu 3 file JSON tọa độ mẫu (`squat_good.json`, `squat_shallow.json`, `bench_occluded.json`) và chạy `flutter test` kiểm chứng số rep và cờ lỗi sau mỗi lần chỉnh ngưỡng.

## 5. Lộ trình thực thi theo cổng kiểm chứng (Execution Gates)

| Phase | Mục tiêu cụ thể | Điều kiện PASS (không pass không đi tiếp) | 
| ----- | ----- | ----- | 
| **Phase 0 — Project Bootstrap** | Tạo repo Flutter, CI `flutter analyze` + `flutter test`, setup Supabase chạy `SUPABASE_SCHEMA.sql v2.0`, i18n VI/EN | Build sạch trên 1 Android + 1 iPhone thật; test RLS không cho client tự đổi role hoặc đọc set người khác | 
| **Phase 1 — Core CV PoC (Squat)** | Tích hợp `mediapipe_vision` chế độ `liveStream` + `OneEuroFilter` + `SkeletonPainter` + góc độ | Đo được FPS thật trên máy Android tầm trung với `lite` và `full`; đếm đúng ≥9/10 rep Squat thực tế | 
| **Phase 2 — Video File Pipeline** | Tích hợp `RunningMode.video` đọc file MP4/MOV quay dọc (xử lý đúng EXIF orientation) | Đọc và vẽ đúng hướng skeleton trên video iPhone (`.mov`) và Android (`.mp4`) | 
| **Phase 3 — 4 Lifts & B2B Sync** | Nhân bản rule Deadlift, Bench Press (rút gọn), Pull-up (proxy nose) + Drift Outbox + luồng PT/Client | Mất mạng vẫn tập và lưu set bình thường; bật mạng lại tự sync không trùng lặp | 
| **Phase 4 — Pilot Thực Tế** | Test với 2–3 PT thật tại phòng gym VN (ánh sáng thật, có rack che) | PT duyệt ngưỡng góc + thu thập phản hồi để chốt định giá v1 | 
