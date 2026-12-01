/** Bentuk JSON yang dikirim ke frontend (id sebagai string, tanpa field internal). */

export function deckJson(deck, { cardCount = 0, dueCount = 0 } = {}) {
  return {
    id: String(deck._id),
    name: deck.name,
    cardCount,
    dueCount,
  };
}

export function cardJson(card) {
  return {
    id: String(card._id),
    deckId: String(card.deck),
    question: card.question,
    answer: card.answer,
    tag: card.tag,
    ease: card.ease,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
    dueDate: card.dueDate,
  };
}

export function userJson(user) {
  return { id: String(user._id), email: user.email, name: user.name };
}
