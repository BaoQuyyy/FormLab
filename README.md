# FormLab — Complete Workspace Bundle

## Triển khai

Netlify và GitHub Actions dùng `npm run build` ở thư mục gốc để sao chép `src/formlab_main.html` vào `dist/index.html`. Khi sửa nguồn, hãy cập nhật và commit cả bản HTML đã đóng gói. Netlify chỉ xuất bản `dist/`. Thư mục `src/modular_src/` chứa bản Vite riêng.

Workflow [Build FormLab iOS IPA](.github/workflows/build-ios-ipa.yml) đóng gói `dist/` bằng `formlab_ios_ipa_kit/`. IPA cần được ký trước khi cài lên iPhone.

Thư mục tổng hợp duy nhất chứa toàn bộ **mã nguồn chính (single branch)**, **rules**, **memory**, **tài liệu kiến trúc/DB**, **backend**, **bộ triển khai Mobile/PWA/iOS/Flutter**, và **tài nguyên thật** đã xây dựng cho **FormLab**.

## Cấu trúc thư mục

```text
FormLab_Complete/
├── README.md                  # Tài liệu tổng quan này
├── AGENTS.md                  # Luật làm việc ngắn gọn cho AI / Dev (đọc đầu phiên)
├── rules/                     # Toàn bộ rule: AI memory, GitHub First, UI Design
├── memory/                    # Trạng thái dự án, Memory Index, BUGS_AND_LESSONS.md
├── docs/                      # REQUIREMENTS.md, ARCHITECTURE_AND_DEEP_PLAN.md, SUPABASE_SCHEMA.sql
├── src/
│   ├── formlab_main_src.html  # Mã nguồn chính duy nhất (chỉnh sửa trực tiếp ở đây)
│   ├── formlab_main.html      # Bản build hoàn chỉnh đã inline assets (mở chạy ngay)
│   ├── build_and_verify.py    # Script build + kiểm tra cú pháp + chống hồi quy + unit test
│   └── modular_src/           # Cấu trúc tách module (Vite, scripts, tests, docs)
├── backend/
│   ├── fastapi_backend_v2/    # FastAPI backend + pytest + pyproject.toml
│   └── supabase_python_mirror/# Python mirror OneEuroFilter + Supabase SQL + tests
├── mobile_deploy/
│   ├── pwa_pt_kit/            # PWA manifest, service worker, icons, hướng dẫn PT
│   ├── ios_ipa_kit/           # Capacitor config + GitHub Actions build IPA + README
│   └── flutter_starter/       # Khung Flutter starter + pubspec.yaml + README
└── assets/
    ├── anatomy_imgs/          # 12 ảnh giải phẫu thật (RepCount 1200×675)
    ├── ymove_previews/        # 4 poster HD (Squat, Deadlift, Bench Press, Lat Pulldown)
    └── ymove_videos/          # 4 video mẫu HD H.264 (Your Move)
```

## Cách dùng nhanh

- **Chạy thử app ngay trên trình duyệt:** Mở `src/formlab_main.html` trực tiếp (có đủ 5 tab: `Phân tích · Camera · Tải video · Lịch tập · Nhật ký`, chế độ Mobile & PC/Web).
- **Chỉnh sửa mã nguồn (đúng luật Single Branch):** Sửa `src/formlab_main_src.html`, sau đó chạy script kiểm thử (`build_and_verify.py`).
- **Dùng với AI coding agent (Cursor / Claude Code / Gemini / Codex):** Mở cả thư mục `FormLab_Complete/` làm workspace — AI sẽ tự đọc `AGENTS.md`, `rules/` và `memory/` để giữ đúng luật dự án và không lặp lại lỗi cũ.
