"""Ekstraksi teks mentah dari file PDF, Word (.docx), dan PowerPoint (.pptx)."""
from io import BytesIO
from pathlib import Path

from docx import Document
from pptx import Presentation
from pypdf import PdfReader

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".pptx"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # Batas 10 MB


class ExtractionError(Exception):
    pass


def _extract_pdf(data: bytes) -> str:
    reader = PdfReader(BytesIO(data))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n\n".join(p.strip() for p in pages if p.strip())


def _extract_docx(data: bytes) -> str:
    doc = Document(BytesIO(data))
    parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    # Ambil juga teks dari dalam tabel jika ada
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                parts.append(row_text)
    return "\n".join(parts)


def _extract_pptx(data: bytes) -> str:
    prs = Presentation(BytesIO(data))
    slides_text = []
    for idx, slide in enumerate(prs.slides, start=1):
        texts = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                t = shape.text_frame.text.strip()
                if t:
                    texts.append(t)
        if texts:
            slides_text.append(f"[Slide {idx}]\n" + "\n".join(texts))
    return "\n\n".join(slides_text)


def extract_text_from_file(filename: str, data: bytes) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ExtractionError("Format file tidak didukung. Gunakan PDF, DOCX, atau PPTX.")
    if len(data) > MAX_FILE_SIZE:
        raise ExtractionError("Ukuran file maksimal 10 MB.")

    try:
        if ext == ".pdf":
            text = _extract_pdf(data)
        elif ext == ".docx":
            text = _extract_docx(data)
        else:
            text = _extract_pptx(data)
    except Exception as exc:
        raise ExtractionError(f"Gagal membaca file {ext}: {exc}") from exc

    if not text.strip():
        raise ExtractionError("File tidak mengandung teks yang bisa dibaca (kemungkinan berupa hasil scan/gambar).")
    return text.strip()