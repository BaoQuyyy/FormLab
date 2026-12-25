# FormLab Backend Kit (MVP)

Bộ code nền tảng Backend + Pose Engine cho ứng dụng PT B2B (**Flutter + `mediapipe_vision` + Supabase**, lưu trữ video local-only trên thiết bị).

## Cấu trúc thư mục

```text
formlab_backend/
├── lib/
│   ├── pose_engine/
│   │   ├── pose_models.dart          # Pure Dart models (LandmarkPoint, PoseFrame, RepRecord, EvaluationResult)
│   │   ├── one_euro_filter.dart      # One Euro Filter (Casiez et al., CHI 2012) giảm nhiễu khung xương
│   │   ├── biomechanics_math.dart    # jointAngleDeg, torsoLeanDeg, selectBestSide (auto L/R theo visibility)
│   │   └── rep_state_machine.dart    # FSM đếm rep (debounce 3 frame, hysteresis, freeze khi occluded, hỗ trợ tempo chậm)
│   └── sync/
│       └── outbox_sync_service.dart  # Offline-first Outbox queue (UUID idempotency key, backoff 5s->30s->2m->10m)
├── supabase/
│   ├── SUPABASE_SCHEMA.sql           # Schema v2.0 hardened (RLS, triggers, RPC accept_pt_invite, consent audit)
│   └── rls_verification_checklist.sql # Bộ query kiểm thử RLS sau khi deploy lên Supabase
├── tests/
│   └── test_engine.py                # Unit test mirror Python (chạy được ngay không cần Flutter SDK)
└── README.md
```

## 1. Chạy kiểm thử tham chiếu (không cần cài Flutter)

```bash
python3 -m unittest discover -s tests -p "test_*.py" -v
```

> Lưu ý: `tests/test_engine.py` kiểm chứng toán học, bộ lọc, state machine và backoff tham chiếu tương đương với code Dart. Khi đã cài Flutter SDK, hãy chuyển bộ test này sang `test/` bằng `package:test` và chạy `flutter test`.

## 2. Tích hợp Supabase

1. Mở SQL Editor trên dự án Supabase của bạn.
2. Chạy toàn bộ `supabase/SUPABASE_SCHEMA.sql` (tạo bảng, RLS, immutable `role` trigger, `handle_new_user()`, RPC `accept_pt_invite(p_code)` với `search_path = public`).
3. Chạy lần lượt các kiểm tra trong `supabase/rls_verification_checklist.sql` với 2 tài khoản test (`Client` và `PT`) để xác nhận RLS chặn đọc/ghi chéo tenant.

## 3. Tích hợp vào Flutter project

1. Sao chép thư mục `lib/pose_engine/` và `lib/sync/` vào `lib/` của dự án Flutter.
2. Đảm bảo **không bao giờ** đưa raw video bytes vào `OutboxItem.payload` (chỉ đồng bộ số đo: reps, angles, score, flags).
3. Gắn UUID v4 vào `clientEventId` cho mỗi bản ghi trước khi enqueue để đồng bộ idempotent khi mạng chập chờn.
