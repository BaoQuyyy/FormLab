# AI & Engineering Hard Rules

1. **Đọc memory & source thật trước khi code:** Luôn đọc file nguồn chính (`src/formlab_main_src.html`), `AGENTS.md`, và `memory/BUGS_AND_LESSONS.md` trước khi sửa bất kỳ dòng nào.
2. **Single Source of Truth:** Không tạo nhánh file mới (`v*`, `copy`, `final_fixed`). Chỉ sửa `src/formlab_main_src.html` → build `src/formlab_main.html`.
3. **Spec Before Code (OpenSpec / Spec Kit):** Chốt tiêu chí nghiệm thu, đường dẫn file, input/output và non-goals trước khi code.
4. **No Guessed Numbers / Scientific Honesty:** Mọi ngưỡng góc, thời lượng, bộ lọc phải trích nguồn peer-reviewed (`PubMed`/`PMC`/ACM) hoặc repo đã kiểm chứng; gắn nhãn rõ đâu là biên trễ kỹ thuật (hysteresis) hoặc heuristic tương đối.
5. **Anti-Forget Memory Protocol:** Giữ rule ngắn gọn (`<= 500` dòng), có mục lỗi đã fix để tránh lặp lại, reload rule mỗi ~10 lượt hoặc sau khi user sửa hướng.
6. **Mandatory Automated Testing Gate:** Bắt buộc chạy `build_and_verify.py` (`node --check`, `check_web_app.py --previous`, anti-regression gates, unit test toán học & edge-case) trước khi tuyên bố "xong" hoặc "đã fix".
7. **Patch Minimally:** Vá đúng chỗ cần sửa, không viết lại toàn bộ file làm mất tính năng cũ.
8. **Zero Secrets:** Không bao giờ lưu API key, token, mật khẩu hay thông tin nhạy cảm cá nhân vào `AGENTS.md` / `memory/` / repo.
