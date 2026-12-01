/** Formulir kartu, dipakai untuk menambah maupun mengubah kartu. */
import { useId, useState } from "react";
import Notice from "./Notice.jsx";

export default function CardEditor({
  initial = { question: "", answer: "", tag: "" },
  onSubmit,
  onCancel,
  submitLabel = "Simpan kartu",
}) {
  const uid = useId();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSubmit({
        question: form.question.trim(),
        answer: form.answer.trim(),
        tag: form.tag.trim(),
      });
      if (onCancel) onCancel();
      else setForm({ question: "", answer: "", tag: "" });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card-form" onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor={`${uid}-q`}>Pertanyaan</label>
        <textarea
          id={`${uid}-q`}
          value={form.question}
          onChange={update("question")}
          rows={2}
          maxLength={500}
          required
          placeholder="Apa fungsi mitokondria?"
        />
      </div>
      <div className="field">
        <label htmlFor={`${uid}-a`}>Jawaban</label>
        <textarea
          id={`${uid}-a`}
          value={form.answer}
          onChange={update("answer")}
          rows={2}
          maxLength={2000}
          required
          placeholder="Menghasilkan energi (ATP) melalui respirasi sel."
        />
      </div>
      <div className="field">
        <label htmlFor={`${uid}-t`}>Tag (opsional)</label>
        <input
          id={`${uid}-t`}
          value={form.tag}
          onChange={update("tag")}
          maxLength={50}
          placeholder="organel"
        />
      </div>
      <Notice tone="error">{error}</Notice>
      <div className="row-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Menyimpan…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
            Batal
          </button>
        )}
      </div>
    </form>
  );
}
