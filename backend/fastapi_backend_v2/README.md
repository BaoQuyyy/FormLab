# FormLab Backend v2

Backend Clean Architecture xây lại từ đầu theo đúng triết lý **Apple**: tối giản, riêng tư mặc định (không lưu video lên server), trung thực khoa học và dễ kiểm thử.

## Kiến trúc
```text
app/
├── core/                   # Settings & unified DomainError JSON envelope
├── domain/
│   ├── models.py           # Immutable dataclasses (WorkoutLog, TrainingPlan, RepMetric)
│   ├── repositories.py     # Protocol contracts (đổi sang PostgreSQL/Supabase không chạm domain)
│   └── biomechanics/
│       ├── standards.py            # Ngưỡng PMC/PubMed & Schoenfeld 2015 (đánh dấu heuristic cho Lat)
│       ├── one_euro_filter.py      # 1€ Filter — Casiez, Roussel & Vogel (ACM CHI 2012)
│       ├── adaptive_rep_counter.py # Peak/valley reversal không deadlock
│       └── evaluator.py            # Tách biệt đếm rep vật lý khỏi chấm điểm form
├── infrastructure/
│   ├── database.py         # SQLite WAL mode + foreign keys + CHECK constraints
│   └── sqlite_repos.py     # Triển khai repository cụ thể
└── presentation/
    ├── schemas.py          # Pydantic v2 tách riêng Input / Output
    └── routes.py           # REST API /api/v1/*
```

## Chạy nhanh
```bash
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Mở tài liệu OpenAPI tương tác tại `http://localhost:8000/docs`.

## Kiểm thử tự động
```bash
python3 -m unittest discover -s tests -v
```
