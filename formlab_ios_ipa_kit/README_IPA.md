# Đóng gói FormLab sang iOS (.ipa) bằng GitHub Actions

Kit này đóng gói trực tiếp bản web đơn file `formlab_main.html` (`www/index.html`) thành file **`.ipa` (unsigned)** thông qua **Capacitor + GitHub Actions (`macos-latest`)** — **không cần máy Mac**.

## Bước 1 — Đẩy lên GitHub
1. Tạo 1 repository mới trên GitHub (ví dụ `formlab-ios`).
2. Giải nén kit này và push toàn bộ file lên nhánh `main` (đảm bảo có thư mục ẩn `.github/workflows/build-ios-ipa.yml`).
3. Vào tab **Actions** → chọn **Build FormLab iOS IPA (Unsigned)** → **Run workflow** (hoặc tự chạy khi push).
4. Sau khoảng 5–10 phút, tải artifact **`FormLab-unsigned-ipa`** về máy (bên trong là `FormLab-unsigned.ipa`).

## Bước 2 — Cài file `.ipa` lên iPhone (Apple ID miễn phí)
Do chưa ký chứng chỉ Apple Developer trả phí ($99/năm), bạn dùng 1 trong 3 công cụ sideload:
- **Sideloadly** (Windows/macOS): kéo `FormLab-unsigned.ipa` vào, đăng nhập Apple ID miễn phí, bấm **Start**.
- **AltStore / SideStore**: cài trực tiếp và tự làm mới chứng chỉ **7 ngày/lần** (giới hạn 3 app sideload trên Apple ID miễn phí).
- Trên iPhone: vào **Cài đặt → Quyền riêng tư & Bảo mật → Chế độ nhà phát triển (Bật)** và **Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị → Tin cậy**.

## Lưu ý kỹ thuật quan trọng (từ GitHub Issues)
- **`NSMicrophoneUsageDescription` là bắt buộc:** dù FormLab quay video với `audio: false`, trên iOS `WKWebView` việc chọn/quay video sẽ **crash** nếu thiếu key này (`ionic-team/capacitor#6406`). Workflow đã tự chèn đủ cả 4 quyền vào `Info.plist`.
- **Nâng cấp lên TestFlight / App Store sau này:** thêm 2 GitHub Secrets (`APPLE_CERT_P12_BASE64`, `APPLE_PROVISIONING_PROFILE_BASE64`) hoặc chuyển sang nhánh sản xuất **Flutter + `mediapipe_vision`**.
