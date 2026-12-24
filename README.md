# FormLab — Source Folder Architecture

Cấu trúc mã nguồn được tổ chức theo hướng **feature-based & layered**, tham khảo hai chuẩn phổ biến trên GitHub:
- **[alan2207/bulletproof-react](https://github.com/alan2207/bulletproof-react)** (`src/features/`, `src/shared/`, luồng phụ thuộc một chiều `shared -> entities -> features -> app`, tránh import chéo).
- **[Feature-Sliced Design (FSD v2.1)](https://github.com/feature-sliced/documentation)** (tách rõ lớp `app/`, `entities/`, `features/`, `shared/`).

## Cây thư mục

```text
formlab-src/
├── index.html                  # Shell HTML chính (tải qua Vite)
├── package.json                # Script dev/build/test
├── vite.config.js              # Alias @/ -> ./src
├── .env.example                # Biến môi trường tùy chọn (Supabase)
├── docs/                       # Tài liệu kiến trúc, yêu cầu, nhật ký lỗi, SQL schema
├── public/assets/              # Poster video Your Move & ảnh giải phẫu RepCount
├── scripts/                    # Script đóng gói lại bản 1 file HTML
├── tests/                      # Automated unit tests (Node.js)
└── src/
    ├── main.js                 # Điểm khởi chạy
    ├── app/                    # Khởi tạo ứng dụng, state & thanh điều hướng
    ├── styles/                 # Design tokens Apple & CSS toàn ứng dụng
    ├── entities/exercise/      # Danh mục bài tập & ngưỡng khoa học PubMed/PMC
    ├── features/
    │   ├── studio/             # Phân tích khung hình, A-B loop, kịch bản lỗi
    │   ├── live-camera/        # Camera trực tiếp Mobile 9:19.2 & PC/Web
    │   ├── video-upload/       # Tải & quét video MP4/MOV bằng MediaPipe
    │   ├── workout-plan/       # Lịch tập 7 ngày + bộ lọc sanitizePlanState()
    │   └── logbook/            # Nhật ký, KPI, biểu đồ, lọc & xuất CSV an toàn
    ├── shared/
    │   ├── filters/            # 1€ Filter (Casiez et al., ACM CHI 2012)
    │   ├── geometry/           # ang3() & getVideoDrawRect() contain/cover
    │   ├── utils/              # escape HTML, CSV formula guard, Dynamic Island toast
    │   └── constants/          # Hằng số khoa học (Schoenfeld 2015, 1€ Filter)
    └── legacy/
        └── formlab-runtime.js  # Runtime đã kiểm thử trích nguyên bản từ formlab_main
```

## Chạy cục bộ

```bash
npm install
npm run dev      # Mở dev server tại http://localhost:5173
npm test         # Chạy kiểm thử tự động Node.js
npm run build    # Build production ra thư mục dist/
```

## Kiểm thử nhanh không cần cài node_modules

```bash
node tests/core.test.mjs
```

## Tải IPA iOS

Push lên `main` sẽ chạy workflow **Build FormLab iOS IPA**. Bạn cũng có thể chạy thủ công trong tab **Actions**. Tải artifact `FormLab-unsigned-ipa` từ lần chạy workflow; file bên trong cần được ký trước khi cài lên iPhone. Xem [hướng dẫn IPA](formlab_ios_ipa_kit/README_IPA.md).
