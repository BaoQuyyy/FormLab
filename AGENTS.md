# AGENTS.md — FormLab Workspace Rules

Đọc file này trước mỗi phiên làm việc mới hoặc mỗi ~10 lượt trao đổi.

## Canonical Branch (BẮT BUỘC)
- **Source duy nhất:** `src/formlab_main_src.html`
- **Build duy nhất:** `src/formlab_main.html`
- **Script kiểm thử:** `src/build_and_verify.py`
- **CẤM** tạo file nhánh kiểu `v19`, `v23`, `final_fixed`.

## Workflow Bắt Buộc
1. **GitHub First** (`rules/GITHUB_FIRST.md`) — tra cứu repo chuẩn trước khi thiết kế/nâng cấp.
2. **Read Memory First** — đọc `memory/MEMORY_INDEX.md`, `memory/PROJECT_FORMLAB.md`, `memory/BUGS_AND_LESSONS.md`.
3. **Patch Minimally** — sửa đúng vùng cần thiết trên `src/formlab_main_src.html`.
4. **Scientific Honesty** — mọi ngưỡng cơ sinh học bám `PubMed`/`PMC`/`CHI 2012` (`OneEuroFilter`, `Schoenfeld 2015`); gắn nhãn heuristic khi y văn chưa có 1 mốc cố định (ví dụ `Lat Pulldown`).
5. **Mandatory Testing Gate** — chạy `python3 src/build_and_verify.py` (`node --check`, `check_web_app.py --previous`, anti-regression gates, unit test toán học & edge-case) trước khi chốt hoàn thành.
6. **UI Standard** (`rules/UI_DESIGN_RULES.md`) — Apple light studio, Mobile full-bleed Record Camera + PC/Web, không vẽ hình người 2D bằng AI.
7. **Zero Secrets** — không lưu API key, mật khẩu hay token vào repo/memory.

## Key Anti-Regression Checks
- `getVideoDrawRect(v, cw, ch)` phải xử lý cả `object-fit: cover` (Mobile) và `contain` (PC).
- Luôn chuẩn hóa bài tập bằng `resolveAiLiftId()` trước khi kiểm tra khớp thân trên (`bench`/`lat`) vs thân dưới (`squat`/`deadlift`).
- Dùng `AdaptiveRepCounter` thống nhất cho cả Live Camera và Upload Video — không chặn cứng rep bằng `ev.score < 70`.
- `stopLiveSession()` phải clear timer countdown, ẩn overlay, cancel RAF và tắt track camera.
- Nhật ký (`log`): CSV xuất đúng tập đang lọc + UTF-8 BOM + chống formula injection; `score: null` cho buổi từ Lịch tập; `sanitizePlanState()` khi đọc `localStorage`.
