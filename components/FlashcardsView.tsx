import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Edit3, Play, ArrowLeft, RotateCw, X } from 'lucide-react';
import { Flashcard, FlashcardDeck, Profile, Subject } from '../types';
import { computeSm2Update, dbService } from '../services/database';

interface FlashcardsViewProps {
  profile: Profile;
  subjects: Subject[];
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
}

function renderFormattedText(content: string) {
  // Safe formatting supporting ```code``` blocks without dangerouslySetInnerHTML
  const parts = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 whitespace-pre-wrap break-words">
      {parts.map((part, idx) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const code = part.slice(3, -3).replace(/^[a-z]+\n/i, '');
          return (
            <pre
              key={idx}
              className="p-3 rounded-md bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs overflow-x-auto text-left"
            >
              <code>{code}</code>
            </pre>
          );
        }
        return <p key={idx}>{part}</p>;
      })}
    </div>
  );
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  profile,
  subjects,
  decks,
  flashcards,
}) => {
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [reviewQueue, setReviewQueue] = useState<Flashcard[] | null>(null);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Deck Modal
  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [deckTitle, setDeckTitle] = useState('');
  const [deckSubjectId, setDeckSubjectId] = useState('');
  const [deckDesc, setDeckDesc] = useState('');

  // Card Modal
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [cardTag, setCardTag] = useState('');

  const subjectMap = useMemo(() => {
    const m = new Map<string, string>();
    subjects.forEach((s) => m.set(s.id, s.name));
    return m;
  }, [subjects]);

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || null,
    [decks, selectedDeckId]
  );

  const deckCards = useMemo(
    () => flashcards.filter((c) => c.deckId === selectedDeckId),
    [flashcards, selectedDeckId]
  );

  const startReview = (deckId: string) => {
    const now = Date.now();
    const cardsInDeck = flashcards.filter((c) => c.deckId === deckId);
    const due = cardsInDeck.filter((c) => c.nextReviewAt <= now);
    const queue = due.length > 0 ? due : cardsInDeck;
    if (queue.length === 0) return;
    setSelectedDeckId(deckId);
    setReviewQueue(queue);
    setReviewIdx(0);
    setIsFlipped(false);
  };

  const handleGrade = async (grade: 1 | 2 | 3 | 4) => {
    if (!reviewQueue || !reviewQueue[reviewIdx]) return;
    const card = reviewQueue[reviewIdx];
    await dbService.reviewFlashcard(profile, card, grade);
    if (reviewIdx + 1 >= reviewQueue.length) {
      setReviewQueue(null);
      setIsFlipped(false);
    } else {
      setReviewIdx((prev) => prev + 1);
      setIsFlipped(false);
    }
  };

  // Keyboard shortcuts during review mode
  useEffect(() => {
    if (!reviewQueue) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleGrade(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reviewQueue, reviewIdx, isFlipped]);

  const handleSaveDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deckTitle.trim()) return;
    const id = await dbService.createDeck(profile.userId, {
      title: deckTitle,
      subjectId: deckSubjectId || null,
      description: deckDesc,
    });
    setDeckModalOpen(false);
    setDeckTitle('');
    setDeckDesc('');
    if (id) setSelectedDeckId(id);
  };

  const openCardModal = (card?: Flashcard) => {
    if (card) {
      setEditingCard(card);
      setCardFront(card.front);
      setCardBack(card.back);
      setCardTag(card.tag || '');
    } else {
      setEditingCard(null);
      setCardFront('');
      setCardBack('');
      setCardTag('');
    }
    setCardModalOpen(true);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeckId || !cardFront.trim() || !cardBack.trim()) return;
    if (editingCard) {
      await dbService.updateFlashcard(profile.userId, editingCard.id, {
        front: cardFront,
        back: cardBack,
        tag: cardTag || null,
      });
    } else {
      await dbService.createFlashcard(profile.userId, {
        deckId: selectedDeckId,
        front: cardFront,
        back: cardBack,
        tag: cardTag || null,
      });
    }
    setCardModalOpen(false);
  };

  // Review Mode View
  if (reviewQueue && reviewQueue[reviewIdx]) {
    const currentCard = reviewQueue[reviewIdx];
    const progressPct = Math.round(((reviewIdx + 1) / reviewQueue.length) * 100);
    const preview1 = computeSm2Update(currentCard, 1);
    const preview2 = computeSm2Update(currentCard, 2);
    const preview3 = computeSm2Update(currentCard, 3);
    const preview4 = computeSm2Update(currentCard, 4);

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setReviewQueue(null)}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft size={14} /> Quitter la révision
          </button>
          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
            Carte {reviewIdx + 1} / {reviewQueue.length}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 min-h-[300px] flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{selectedDeck?.title}</span>
              {currentCard.tag && <span>{currentCard.tag}</span>}
            </div>

            <div className="text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
              {renderFormattedText(currentCard.front)}
            </div>

            {isFlipped && (
              <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Réponse</p>
                <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {renderFormattedText(currentCard.back)}
                </div>
              </div>
            )}
          </div>

          {!isFlipped ? (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-center">
              <button
                type="button"
                onClick={() => setIsFlipped(true)}
                className="px-6 py-2.5 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCw size={14} /> Afficher la réponse (Espace)
              </button>
            </div>
          ) : (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => handleGrade(1)}
                className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-left hover:bg-red-100 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <span className="block text-xs font-semibold text-red-700 dark:text-red-300">1 · À revoir</span>
                <span className="block font-mono tabular-nums text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                  &lt; 10 min ({preview1.intervalDays}j)
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleGrade(2)}
                className="p-3 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-left hover:bg-amber-100 dark:hover:bg-amber-950/50 cursor-pointer"
              >
                <span className="block text-xs font-semibold text-amber-800 dark:text-amber-300">2 · Difficile</span>
                <span className="block font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                  {preview2.intervalDays} j
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleGrade(3)}
                className="p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">3 · Bien</span>
                <span className="block font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {preview3.intervalDays} j
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleGrade(4)}
                className="p-3 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-left hover:bg-emerald-100 dark:hover:bg-emerald-950/50 cursor-pointer"
              >
                <span className="block text-xs font-semibold text-emerald-800 dark:text-emerald-300">4 · Facile</span>
                <span className="block font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {preview4.intervalDays} j
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Deck detail view
  if (selectedDeck) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedDeckId(null)}
              className="p-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ArrowLeft size={15} />
            </button>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {selectedDeck.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedDeck.subjectId ? subjectMap.get(selectedDeck.subjectId) || 'Matière' : 'Général'} ·{' '}
                <span className="font-mono tabular-nums">{deckCards.length}</span> carte{deckCards.length > 1 ? 's' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {deckCards.length > 0 && (
              <button
                type="button"
                onClick={() => startReview(selectedDeck.id)}
                className="px-4 py-2 rounded-md text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play size={14} /> Lancer une révision
              </button>
            )}
            <button
              type="button"
              onClick={() => openCardModal()}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} /> Ajouter une carte
            </button>
          </div>
        </div>

        {deckCards.length === 0 ? (
          <div className="p-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Ce paquet ne contient encore aucune carte.
            </p>
            <button
              type="button"
              onClick={() => openCardModal()}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 text-white cursor-pointer"
            >
              Créer la première carte
            </button>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {deckCards.map((card) => (
              <div key={card.id} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5 text-xs font-medium text-slate-900 dark:text-slate-100">
                  {card.front}
                </div>
                <div className="md:col-span-5 text-xs text-slate-600 dark:text-slate-300">
                  {card.back}
                </div>
                <div className="md:col-span-2 flex items-center justify-end gap-2 text-xs">
                  <span className="font-mono tabular-nums text-slate-400">
                    {card.intervalDays}j
                  </span>
                  <button
                    type="button"
                    onClick={() => openCardModal(card)}
                    className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => dbService.deleteFlashcard(profile.userId, card.id)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {cardModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold">
                  {editingCard ? 'Modifier la carte' : 'Nouvelle flashcard'}
                </h3>
                <button type="button" onClick={() => setCardModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleSaveCard} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Recto (Question ou concept)</label>
                  <textarea
                    rows={3}
                    required
                    value={cardFront}
                    onChange={(e) => setCardFront(e.target.value)}
                    placeholder="Ex. Quelle est la complexité moyenne du tri rapide ?"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Verso (Réponse — blocs ```code``` acceptés)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={cardBack}
                    onChange={(e) => setCardBack(e.target.value)}
                    placeholder="Ex. O(n log n) en moyenne, O(n^2) au pire cas."
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Étiquette (optionnelle)</label>
                  <input
                    type="text"
                    value={cardTag}
                    onChange={(e) => setCardTag(e.target.value)}
                    placeholder="Ex. Chapitre 2"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setCardModalOpen(false)}
                    className="px-3.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Decks List View
  const now = Date.now();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Paquets de flashcards (Répétition espacée)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Algorithme SM-2 synchronisé dans Firestore · 4 niveaux de restitution
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDeckModalOpen(true)}
          className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus size={14} /> Nouveau paquet
        </button>
      </div>

      {decks.length === 0 ? (
        <div className="p-12 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Aucun paquet de flashcards pour le moment.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Créez un paquet relié à une matière pour démarrer vos révisions espacées.
          </p>
          <button
            type="button"
            onClick={() => setDeckModalOpen(true)}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 text-white cursor-pointer"
          >
            Créer un paquet
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {decks.map((deck) => {
            const cards = flashcards.filter((c) => c.deckId === deck.id);
            const newCount = cards.filter((c) => c.repetitions === 0).length;
            const dueCount = cards.filter((c) => c.nextReviewAt <= now).length;
            const masteredCount = cards.filter((c) => c.repetitions >= 3 && c.intervalDays >= 6).length;
            return (
              <div
                key={deck.id}
                className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {deck.subjectId ? subjectMap.get(deck.subjectId) || 'Matière' : 'Général'}
                    </p>
                    <button
                      type="button"
                      onClick={() => dbService.deleteDeck(profile.userId, deck)}
                      aria-label="Supprimer le paquet"
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {deck.title}
                  </h3>
                  {deck.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">{deck.description}</p>
                  )}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
                    <div>
                      <span className="block text-[11px] text-slate-500 font-sans">Nouvelles</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{newCount}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 font-sans">À réviser</span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">{dueCount}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 font-sans">Maîtrisées</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{masteredCount}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cards.length === 0}
                    onClick={() => startReview(deck.id)}
                    className="flex-1 py-2 px-3 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play size={13} /> Réviser
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDeckId(deck.id)}
                    className="py-2 px-3 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cartes ({cards.length})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deckModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold">Nouveau paquet de flashcards</h3>
              <button type="button" onClick={() => setDeckModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveDeck} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Titre du paquet</label>
                <input
                  type="text"
                  required
                  value={deckTitle}
                  onChange={(e) => setDeckTitle(e.target.value)}
                  placeholder="Ex. Théorèmes d’algèbre linéaire"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Matière (optionnelle)</label>
                <select
                  value={deckSubjectId}
                  onChange={(e) => setDeckSubjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">Général</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={deckDesc}
                  onChange={(e) => setDeckDesc(e.target.value)}
                  placeholder="Chapitres couverts"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeckModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  Créer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
