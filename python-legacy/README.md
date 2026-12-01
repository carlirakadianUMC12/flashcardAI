# Versi lama (arsip)

Folder ini adalah aplikasi **sebelum migrasi**: Python FastAPI + SQLite + HTML/CSS/JS biasa.
Tidak dipakai oleh aplikasi React + Express + MongoDB di akar repo. Disimpan hanya sebagai
referensi (fitur, tes, dan algoritma SM-2 yang sama).

Menjalankan (opsional, butuh Python 3.10+):

```powershell
cd python-legacy
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Tes lama:

```powershell
pip install -r requirements-dev.txt
python -m pytest
```

Fitur yang tidak diporting ke versi baru: ekstraksi teks PDF/DOCX/PPTX dan efek 3D.
