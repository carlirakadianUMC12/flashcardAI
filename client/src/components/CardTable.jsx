/** Daftar kartu dalam sebuah deck, lengkap dengan aksi ubah dan hapus. */
import { useState } from "react";
import { formatDate, isDue } from "../format.js";
import CardEditor from "./CardEditor.jsx";

export default function CardTable({ cards, onUpdate, onDelete }) {
  const [editingId, setEditingId] = useState(null);

  if (cards.length === 0) {
    return (
      <p className="empty">
        Belum ada kartu di deck ini. Tambahkan kartu manual, atau buat otomatis dari catatan.
      </p>
    );
  }

  return (
    <ul className="card-list">
      {cards.map((card) => (
        <li key={card.id} className="card-row">
          {editingId === card.id ? (
            <CardEditor
              initial={{ question: card.question, answer: card.answer, tag: card.tag }}
              submitLabel="Simpan"
              onCancel={() => setEditingId(null)}
              onSubmit={(data) => onUpdate(card.id, data)}
            />
          ) : (
            <>
              <div className="card-body">
                <p className="card-q">{card.question}</p>
                <p className="card-a">{card.answer}</p>
                <div className="card-meta">
                  {card.tag && <span className="tag">#{card.tag}</span>}
                  <span className={isDue(card.dueDate) ? "due-text" : "muted"}>
                    Jadwal {formatDate(card.dueDate)}
                  </span>
                  <span className="muted small">
                    ease {Number(card.ease).toFixed(2)} · interval {card.intervalDays} hari
                  </span>
                </div>
              </div>
              <div className="card-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditingId(card.id)}
                >
                  Ubah
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onDelete(card)}
                >
                  Hapus
                </button>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
