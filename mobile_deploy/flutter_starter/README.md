# FormLab Flutter Native Starter

Bộ khung Dart/Flutter đồng bộ hoàn toàn thuật toán và ngưỡng cơ sinh học từ `formlab_main.html`:
- `lib/core/one_euro_filter.dart` — **1€ Filter** (Casiez et al., ACM CHI 2012).
- `lib/core/biomechanics_rules.dart` — ngưỡng góc & ROM trích từ `PMC10143703`, `PMC12148905`, `PMC5968970`, `PMC12452428` và sàn thời lượng `0.5 s` (**Schoenfeld et al., 2015**).
- `lib/core/adaptive_rep_counter.dart` — `AdaptiveRepCounter` + `CalibrationResult` (hiệu chuẩn 3 giây, kiểm tra độ nhiễu `stdDev < 12°`).

## Cách chạy
```bash
flutter create .
flutter pub get
flutter run
```

## Quyền camera bắt buộc
- **iOS (`ios/Runner/Info.plist`):** thêm `NSCameraUsageDescription`.
- **Android (`android/app/src/main/AndroidManifest.xml`):** thêm `<uses-permission android:name="android.permission.CAMERA"/>`.
