import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Play,
  ArrowLeft,
  RotateCw,
  RotateCcw,
  X,
  FileText,
  Layers,
  Search,
  Sparkles,
  Target,
  AlertCircle,
  Loader2,
  Check,
  Download,
  Upload,
  Pin,
  Copy,
  Maximize2,
  Shuffle,
  EyeOff,
} from 'lucide-react';
import { Flashcard, FlashcardDeck, Profile, StudyNote, Subject } from '../types';
import { computeSm2Update, dbService } from '../services/database';
import { getWeakFlashcards, requestNoteToFlashcards } from '../services/calendarSolver';
import { requestStudyAssist, StudyAssistMode } from '../services/aiService';
import { useWorkspaceExtensions } from '../services/workspaceExtensions';

interface FlashcardsViewProps {
  profile: Profile;
  subjects: Subject[];
  notes: StudyNote[];
  decks: FlashcardDeck[];
  flashcards: Flashcard[];
  externalNewNoteSignal: number;
  onUpgradeBilling?: () => void;
  onRequestDemo?: () => void;
  onActivateCode?: () => void;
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
              className="p-3 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] font-mono text-xs overflow-x-auto text-left text-[var(--text)]"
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
  notes,
  decks,
  flashcards,
  externalNewNoteSignal,
}) => {
  const { ext, updateExt } = useWorkspaceExtensions(profile.userId);
  const [sectionTab, setSectionTab] = useState<'notes' | 'decks' | 'studio'>('notes');

  // Study Notes State
  const [noteSearch, setNoteSearch] = useState('');
  const [noteSubjectFilter, setNoteSubjectFilter] = useState('');
  const [readingNote, setReadingNote] = useState<StudyNote | null>(null);
  const [fullScreenReading, setFullScreenReading] = useState(false);
  const [showKeyPoints, setShowKeyPoints] = useState(false);
  const [condensedOpen, setCondensedOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<StudyNote | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubjectId, setNoteSubjectId] = useState('');
  const [noteTagsInput, setNoteTagsInput] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Inline AI Note-to-Flashcards & Study-Assist state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    noteId: string;
    keyTakeaway: string;
    summaryPoints: string[];
    cards: Array<{ front: string; back: string; tag?: string }>;
  } | null>(null);
  const [assistLoadingMode, setAssistLoadingMode] = useState<StudyAssistMode | null>(null);
  const [assistResult, setAssistResult] = useState<{ noteId: string; title: string; output: string } | null>(null);
  const [savingAiDeck, setSavingAiDeck] = useState(false);

  // Course -> Flashcards Interactive Studio state
  const [courseSourceMode, setCourseSourceMode] = useState<'paste' | 'file' | 'note'>('paste');
  const [selectedSourceNoteId, setSelectedSourceNoteId] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseSubjectId, setCourseSubjectId] = useState('');
  const [courseContent, setCourseContent] = useState('');
  const [targetDeckChoice, setTargetDeckChoice] = useState<string>('__NEW__');
  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [requestedCardCount, setRequestedCardCount] = useState(8);
  const [alsoSaveAsNote, setAlsoSaveAsNote] = useState(false);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioSummary, setStudioSummary] = useState<{
    keyTakeaway: string;
    summaryPoints: string[];
  } | null>(null);
  const [draftCards, setDraftCards] = useState<
    Array<{ localId: string; included: boolean; front: string; back: string; tag: string }>
  >([]);
  const [importingCards, setImportingCards] = useState(false);
  const courseFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Flashcards State
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [reviewQueue, setReviewQueue] = useState<Flashcard[] | null>(null);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffleReview, setShuffleReview] = useState(false);
  const [distractionFreeReview, setDistractionFreeReview] = useState(false);
  const [confirmResetDeckId, setConfirmResetDeckId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const deckJsonInputRef = React.useRef<HTMLInputElement | null>(null);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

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

  useEffect(() => {
    if (externalNewNoteSignal > 0) {
      setSectionTab('notes');
      openNoteModal();
    }
  }, [externalNewNoteSignal]);

  const subjectMap = useMemo(() => {
    const m = new Map<string, Subject>();
    subjects.forEach((s) => m.set(s.id, s));
    return m;
  }, [subjects]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    const pinnedSet = new Set(ext.pinnedNoteIds);
    return notes
      .filter((n) => {
        if (noteSubjectFilter && n.subjectId !== noteSubjectFilter) return false;
        if (
          q &&
          !n.title.toLowerCase().includes(q) &&
          !n.content.toLowerCase().includes(q) &&
          !n.tags.some((t) => t.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aPin = pinnedSet.has(a.id) ? 1 : 0;
        const bPin = pinnedSet.has(b.id) ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, noteSearch, noteSubjectFilter, ext.pinnedNoteIds]);

  const togglePinNote = (noteId: string) => {
    updateExt((prev) => ({
      ...prev,
      pinnedNoteIds: prev.pinnedNoteIds.includes(noteId)
        ? prev.pinnedNoteIds.filter((id) => id !== noteId)
        : [noteId, ...prev.pinnedNoteIds],
    }));
  };

  const toggleReviewedToday = (noteId: string) => {
    updateExt((prev) => {
      const next = { ...prev.reviewedTodayNotes };
      if (next[noteId] === todayIso) {
        delete next[noteId];
      } else {
        next[noteId] = todayIso;
      }
      return { ...prev, reviewedTodayNotes: next };
    });
  };

  const handleDuplicateNote = async (note: StudyNote) => {
    await dbService.createStudyNote(profile.userId, {
      subjectId: note.subjectId,
      title: `${note.title} (copie)`.slice(0, 160),
      content: note.content,
      tags: note.tags,
    });
    notify(`Fiche « ${note.title} » dupliquée.`);
  };

  const handleExportNoteFile = (note: StudyNote, format: 'md' | 'txt') => {
    const subName = note.subjectId ? subjectMap.get(note.subjectId)?.name || 'Général' : 'Général';
    const header =
      format === 'md'
        ? `# ${note.title}\n\n> Matière : ${subName} · Tags : ${note.tags.join(', ') || 'Aucun'}\n\n`
        : `${note.title}\nMatière : ${subName}\n${'='.repeat(40)}\n\n`;
    const blob = new Blob([`${header}${note.content}`], {
      type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleBatchExportNotesMd = () => {
    const md = filteredNotes
      .map((n) => {
        const subName = n.subjectId ? subjectMap.get(n.subjectId)?.name || 'Général' : 'Général';
        return `# ${n.title}\n_${subName}_\n\n${n.content}\n`;
      })
      .join('\n---\n\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `evo-fiches-${todayIso}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`${filteredNotes.length} fiche(s) exportée(s) en Markdown.`);
  };

  const openNoteModal = (note?: StudyNote) => {
    if (note) {
      setEditingNote(note);
      setNoteTitle(note.title);
      setNoteSubjectId(note.subjectId || '');
      setNoteTagsInput(note.tags.join(', '));
      setNoteContent(note.content);
    } else {
      setEditingNote(null);
      setNoteTitle('');
      setNoteSubjectId(noteSubjectFilter || '');
      setNoteTagsInput('');
      setNoteContent('');
    }
    setNoteModalOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    const tags = noteTagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (editingNote) {
      await dbService.updateStudyNote(profile.userId, editingNote.id, {
        subjectId: noteSubjectId || null,
        title: noteTitle,
        content: noteContent,
        tags,
      });
      if (readingNote?.id === editingNote.id) {
        setReadingNote({
          ...editingNote,
          subjectId: noteSubjectId || null,
          title: noteTitle,
          content: noteContent,
          tags,
          updatedAt: Date.now(),
        });
      }
    } else {
      await dbService.createStudyNote(profile.userId, {
        subjectId: noteSubjectId || null,
        title: noteTitle,
        content: noteContent,
        tags,
      });
    }
    setNoteModalOpen(false);
  };

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || null,
    [decks, selectedDeckId]
  );

  const deckCards = useMemo(
    () => flashcards.filter((c) => c.deckId === selectedDeckId),
    [flashcards, selectedDeckId]
  );

  const weakCards = useMemo(() => getWeakFlashcards(flashcards), [flashcards]);
  const retentionStats = useMemo(() => {
    if (flashcards.length === 0) return { avgEase: '2.50', masteryPct: 0 };
    const avg = flashcards.reduce((acc, c) => acc + c.easeFactor, 0) / flashcards.length;
    const mastered = flashcards.filter((c) => c.repetitions >= 3 && c.intervalDays >= 6).length;
    return {
      avgEase: avg.toFixed(2),
      masteryPct: Math.round((mastered / flashcards.length) * 100),
    };
  }, [flashcards]);

  const handleGenerateAiFromNote = async (note: StudyNote) => {
    setAiError(null);
    setAiLoading(true);
    try {
      const subjectName = note.subjectId ? subjectMap.get(note.subjectId)?.name || 'Général' : 'Général';
      const res = await requestNoteToFlashcards({
        title: note.title,
        content: note.content,
        subjectName,
        maxCards: 8,
      });
      setAiResult({ noteId: note.id, ...res });
      await dbService.incrementAiQuota(profile.userId, profile.aiQuotaUsed);
    } catch (err: any) {
      setAiError(err?.message || 'Impossible de générer la synthèse et les flashcards.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunStudyAssist = async (note: StudyNote, mode: StudyAssistMode) => {
    setAiError(null);
    setAssistLoadingMode(mode);
    try {
      const subjectName = note.subjectId ? subjectMap.get(note.subjectId)?.name || 'Général' : 'Général';
      const res = await requestStudyAssist({
        mode,
        title: note.title,
        content: note.content,
        subjectName,
      });
      setAssistResult({ noteId: note.id, title: res.title, output: res.output });
      await dbService.incrementAiQuota(profile.userId, profile.aiQuotaUsed);
    } catch (err: any) {
      setAiError(err?.message || 'Erreur lors de l’assistance IA.');
    } finally {
      setAssistLoadingMode(null);
    }
  };

  const handleSaveAiDeck = async () => {
    if (!aiResult || !readingNote || aiResult.cards.length === 0) return;
    setSavingAiDeck(true);
    try {
      const newDeckId = await dbService.createDeck(profile.userId, {
        title: `IA · ${readingNote.title}`.slice(0, 120),
        subjectId: readingNote.subjectId || null,
        description: aiResult.keyTakeaway.slice(0, 240),
      });
      if (newDeckId) {
        for (const c of aiResult.cards) {
          await dbService.createFlashcard(profile.userId, {
            deckId: newDeckId,
            front: c.front,
            back: c.back,
            tag: c.tag || 'Synthèse IA',
          });
        }
        setSectionTab('decks');
        setSelectedDeckId(newDeckId);
        setAiResult(null);
      }
    } catch (err: any) {
      setAiError(err?.message || 'Erreur lors de la création du paquet.');
    } finally {
      setSavingAiDeck(false);
    }
  };

  const handleOpenNoteInStudio = (note: StudyNote) => {
    setCourseSourceMode('note');
    setSelectedSourceNoteId(note.id);
    setCourseTitle(note.title);
    setCourseSubjectId(note.subjectId || '');
    setCourseContent(note.content);
    setNewDeckTitle(`Cours · ${note.title}`.slice(0, 100));
    setStudioError(null);
    setSectionTab('studio');
  };

  const handleCourseFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setStudioError('Fichier trop volumineux (limite 1 Mo).');
      return;
    }
    try {
      const text = await file.text();
      setCourseContent(text);
      if (!courseTitle.trim()) {
        const cleanTitle = file.name.replace(/\.(txt|md|markdown)$/i, '').replace(/[_-]+/g, ' ');
        setCourseTitle(cleanTitle);
        setNewDeckTitle(`Cours · ${cleanTitle}`.slice(0, 100));
      }
      setStudioError(null);
      notify(`Fichier « ${file.name} » chargé.`);
    } catch {
      setStudioError('Impossible de lire ce fichier texte.');
    } finally {
      if (courseFileInputRef.current) courseFileInputRef.current.value = '';
    }
  };

  const handleSelectStudioNote = (noteId: string) => {
    setSelectedSourceNoteId(noteId);
    const found = notes.find((n) => n.id === noteId);
    if (!found) return;
    setCourseTitle(found.title);
    setCourseSubjectId(found.subjectId || '');
    setCourseContent(found.content);
    if (!newDeckTitle.trim()) {
      setNewDeckTitle(`Cours · ${found.title}`.slice(0, 100));
    }
  };

  const handleGenerateCourseFlashcards = async () => {
    if (courseContent.trim().length < 20) {
      setStudioError('Collez ou importez un extrait de cours d’au moins 20 caractères.');
      return;
    }
    setStudioError(null);
    setStudioLoading(true);
    try {
      const subjectName = courseSubjectId
        ? subjectMap.get(courseSubjectId)?.name || 'Général'
        : 'Général';
      const titleToUse = courseTitle.trim() || 'Cours importé';
      const res = await requestNoteToFlashcards({
        title: titleToUse,
        content: courseContent,
        subjectName,
        maxCards: requestedCardCount,
      });
      setStudioSummary({
        keyTakeaway: res.keyTakeaway,
        summaryPoints: res.summaryPoints,
      });
      setDraftCards(
        res.cards.map((c, idx) => ({
          localId: `draft-${Date.now()}-${idx}`,
          included: true,
          front: String(c.front || '').trim(),
          back: String(c.back || '').trim(),
          tag: String(c.tag || subjectName || 'Cours').trim(),
        }))
      );
      if (targetDeckChoice === '__NEW__' && !newDeckTitle.trim()) {
        setNewDeckTitle(`Cours · ${titleToUse}`.slice(0, 100));
      }
      await dbService.incrementAiQuota(profile.userId, profile.aiQuotaUsed || 0);
    } catch (err: any) {
      setStudioError(
        err?.message ||
          'Impossible de générer les flashcards. Vérifiez votre clé API dans Paramètres > Intelligence Artificielle.'
      );
    } finally {
      setStudioLoading(false);
    }
  };

  const handleImportDraftCards = async () => {
    const retained = draftCards.filter((c) => c.included && c.front.trim() && c.back.trim());
    if (retained.length === 0) {
      setStudioError('Sélectionnez au moins une carte valide à importer.');
      return;
    }
    setImportingCards(true);
    setStudioError(null);
    try {
      let destDeckId = targetDeckChoice;
      if (targetDeckChoice === '__NEW__') {
        const titleToCreate =
          newDeckTitle.trim() || `Cours · ${courseTitle.trim() || 'Révision'}`.slice(0, 100);
        const createdId = await dbService.createDeck(profile.userId, {
          title: titleToCreate,
          subjectId: courseSubjectId || null,
          description: (studioSummary?.keyTakeaway || 'Généré depuis un cours').slice(0, 240),
        });
        if (!createdId) {
          throw new Error('Impossible de créer le paquet cible.');
        }
        destDeckId = createdId;
      }

      for (const card of retained) {
        await dbService.createFlashcard(profile.userId, {
          deckId: destDeckId,
          front: card.front.trim(),
          back: card.back.trim(),
          tag: card.tag.trim() || null,
        });
      }

      if (alsoSaveAsNote && courseContent.trim()) {
        const noteBodyParts = [
          studioSummary?.keyTakeaway ? `À retenir : ${studioSummary.keyTakeaway}` : '',
          studioSummary?.summaryPoints?.length
            ? `Points clés :\n${studioSummary.summaryPoints.map((p) => `- ${p}`).join('\n')}`
            : '',
          `Cours source :\n${courseContent.trim().slice(0, 12000)}`,
        ].filter(Boolean);
        await dbService.createStudyNote(profile.userId, {
          subjectId: courseSubjectId || null,
          title: courseTitle.trim() || 'Fiche générée depuis un cours',
          content: noteBodyParts.join('\n\n'),
          tags: ['Cours IA'],
        });
      }

      setDraftCards([]);
      setStudioSummary(null);
      setSectionTab('decks');
      setSelectedDeckId(destDeckId);
      notify(`${retained.length} flashcard(s) importée(s) dans le paquet.`);
    } catch (err: any) {
      setStudioError(err?.message || 'Erreur lors de l’import des flashcards.');
    } finally {
      setImportingCards(false);
    }
  };

  const startReview = (deckId: string, forceShuffle?: boolean) => {
    const now = Date.now();
    const cardsInDeck = flashcards.filter((c) => c.deckId === deckId);
    const due = cardsInDeck.filter((c) => c.nextReviewAt <= now);
    const baseQueue = due.length > 0 ? due : cardsInDeck;
    if (baseQueue.length === 0) return;
    const shouldShuffle = forceShuffle ?? shuffleReview;
    const queue = [...baseQueue];
    if (shouldShuffle) {
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }
    setSelectedDeckId(deckId);
    setReviewQueue(queue);
    setReviewIdx(0);
    setIsFlipped(false);
  };

  const startWeakReview = () => {
    if (weakCards.length === 0) return;
    setSelectedDeckId(null);
    setReviewQueue(weakCards.slice(0, 25));
    setReviewIdx(0);
    setIsFlipped(false);
  };

  const handleExportDeckCsv = (deck: FlashcardDeck, cards: Flashcard[]) => {
    const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = [
      ['Recto', 'Verso', 'Etiquette', 'Repetitions', 'Intervalle_Jours', 'Facilite'].join(','),
      ...cards.map((c) =>
        [esc(c.front), esc(c.back), esc(c.tag || ''), c.repetitions, c.intervalDays, c.easeFactor.toFixed(2)].join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flashcards-${deck.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`Paquet « ${deck.title} » exporté en CSV.`);
  };

  const handleExportDeckJson = (deck: FlashcardDeck, cards: Flashcard[]) => {
    const payload = {
      title: deck.title,
      description: deck.description,
      exportedAt: Date.now(),
      cards: cards.map((c) => ({ front: c.front, back: c.back, tag: c.tag })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flashcards-${deck.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`Paquet « ${deck.title} » exporté en JSON.`);
  };

  const handleImportDeckJson = async (e: React.ChangeEvent<HTMLInputElement>, deckId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed?.cards) ? parsed.cards : Array.isArray(parsed) ? parsed : [];
      let added = 0;
      for (const item of list.slice(0, 100)) {
        if (item && typeof item.front === 'string' && typeof item.back === 'string' && item.front.trim() && item.back.trim()) {
          await dbService.createFlashcard(profile.userId, {
            deckId,
            front: item.front.trim(),
            back: item.back.trim(),
            tag: typeof item.tag === 'string' ? item.tag.trim() : null,
          });
          added++;
        }
      }
      notify(`${added} carte(s) importée(s) depuis JSON.`);
    } catch {
      notify('Fichier JSON de flashcards invalide.');
    } finally {
      if (deckJsonInputRef.current) deckJsonInputRef.current.value = '';
    }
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

  const handleResetDeck = async (deck: FlashcardDeck, cardsInDeck: Flashcard[]) => {
    if (cardsInDeck.length === 0) return;
    const count = await dbService.resetDeckProgress(profile.userId, deck, cardsInDeck);
    setConfirmResetDeckId(null);
    notify(`Progression SM-2 réinitialisée (${count} carte${count > 1 ? 's' : ''}).`);
  };

  useEffect(() => {
    if (!reviewQueue) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (noteModalOpen || deckModalOpen || cardModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleGrade(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reviewQueue, reviewIdx, isFlipped, noteModalOpen, deckModalOpen, cardModalOpen]);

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
    if (!cardFront.trim() || !cardBack.trim()) return;
    if (editingCard) {
      await dbService.updateFlashcard(profile.userId, editingCard.id, {
        front: cardFront,
        back: cardBack,
        tag: cardTag || null,
      });
      setReviewQueue((prev) =>
        prev
          ? prev.map((c) =>
              c.id === editingCard.id
                ? { ...c, front: cardFront.trim(), back: cardBack.trim(), tag: cardTag.trim() || null }
                : c
            )
          : prev
      );
    } else if (selectedDeckId) {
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

    const handleDeleteCurrentReviewCard = async () => {
      await dbService.deleteFlashcard(profile.userId, currentCard.id);
      const remaining = reviewQueue.filter((c) => c.id !== currentCard.id);
      if (remaining.length === 0) {
        setReviewQueue(null);
      } else {
        setReviewQueue(remaining);
        setReviewIdx((i) => Math.min(i, remaining.length - 1));
        setIsFlipped(false);
      }
      notify('Carte supprimée.');
    };

    const handleShuffleCurrentQueue = () => {
      const rest = [...reviewQueue];
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      setReviewQueue(rest);
      setReviewIdx(0);
      setIsFlipped(false);
      notify('File de révision mélangée.');
    };

    return (
      <div
        className={
          distractionFreeReview
            ? 'fixed inset-0 z-40 bg-[var(--bg)] overflow-y-auto p-6 sm:p-12 flex flex-col justify-center'
            : 'max-w-3xl mx-auto space-y-6'
        }
      >
        <div className={distractionFreeReview ? 'max-w-2xl mx-auto w-full space-y-6' : 'space-y-6'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setReviewQueue(null);
                setDistractionFreeReview(false);
              }}
              className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <ArrowLeft size={14} /> Quitter la révision
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleShuffleCurrentQueue}
                className="px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Shuffle size={12} /> Mélanger
              </button>
              <button
                type="button"
                onClick={() => setDistractionFreeReview((v) => !v)}
                className={`px-2.5 py-1 rounded border text-xs inline-flex items-center gap-1 cursor-pointer ${
                  distractionFreeReview
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium'
                    : 'border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <EyeOff size={12} /> Sans distraction
              </button>
              <button
                type="button"
                onClick={() => openCardModal(currentCard)}
                className="p-1.5 rounded border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                title="Modifier cette carte"
              >
                <Edit3 size={12} />
              </button>
              <button
                type="button"
                onClick={handleDeleteCurrentReviewCard}
                className="p-1.5 rounded border border-[var(--border)] text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                title="Supprimer cette carte"
              >
                <Trash2 size={12} />
              </button>
              <span className="font-mono tabular-nums text-xs text-[var(--text-muted)] pl-1">
                Carte {reviewIdx + 1} / {reviewQueue.length}
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
            <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 min-h-[300px] flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{selectedDeck?.title || 'Révision ciblée · Points faibles (SRS)'}</span>
                {currentCard.tag && <span>{currentCard.tag}</span>}
              </div>

              <div className="text-base font-medium text-[var(--text)] leading-relaxed">
                {renderFormattedText(currentCard.front)}
              </div>

              {isFlipped && (
                <div className="pt-6 border-t border-[var(--border)] space-y-2">
                  <p className="text-xs font-medium text-[var(--accent-ink)]">Réponse</p>
                  <div className="text-sm text-[var(--text)] leading-relaxed">
                    {renderFormattedText(currentCard.back)}
                  </div>
                </div>
              )}
            </div>

            {!isFlipped ? (
              <div className="pt-4 border-t border-[var(--border)] flex justify-center">
                <button
                  type="button"
                  onClick={() => setIsFlipped(true)}
                  className="px-6 py-2.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCw size={14} /> Afficher la réponse (Espace / Entrée)
                </button>
              </div>
            ) : (
              <div className="pt-4 border-t border-[var(--border)] grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                  className="p-3 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] text-left hover:bg-[var(--bg)] cursor-pointer"
                >
                  <span className="block text-xs font-semibold text-[var(--text)]">3 · Bien</span>
                  <span className="block font-mono tabular-nums text-[11px] text-[var(--text-muted)] mt-0.5">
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
      </div>
    );
  }

  const now = Date.now();

  return (
    <div className="space-y-8">
      {feedback && (
        <div className="px-4 py-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check size={14} /> {feedback}
        </div>
      )}

      {/* Editorial Header & Segmented Switch: Fiches de synthèse vs Flashcards SM-2 */}
      <header className="pb-5 border-b border-[var(--border)] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            Fiches & Révision SM-2
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Centralisez vos synthèses de cours et révisez par répétition espacée
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap items-center p-0.5 rounded-md bg-[var(--surface-muted)]">
            <button
              type="button"
              onClick={() => {
                setSectionTab('notes');
                setSelectedDeckId(null);
              }}
              className={`px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                sectionTab === 'notes'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <FileText size={13} /> Fiches ({notes.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('decks')}
              className={`px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                sectionTab === 'decks'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Layers size={13} /> Flashcards ({decks.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSectionTab('studio');
                setSelectedDeckId(null);
              }}
              className={`px-3 py-1.5 rounded text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                sectionTab === 'studio'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Sparkles size={13} className="text-[var(--accent)]" /> Cours → Flashcards (IA)
            </button>
          </div>

          {sectionTab === 'notes' ? (
            <button
              type="button"
              onClick={() => openNoteModal()}
              className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} /> Nouvelle fiche
            </button>
          ) : sectionTab === 'decks' && !selectedDeck ? (
            <button
              type="button"
              onClick={() => setDeckModalOpen(true)}
              className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} /> Nouveau paquet
            </button>
          ) : null}
        </div>
      </header>

      {/* SECTION 1: Fiches de synthèse (studyNotes) */}
      {sectionTab === 'notes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Rechercher dans vos fiches ou tags..."
                  className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                />
              </div>
              <select
                value={noteSubjectFilter}
                onChange={(e) => setNoteSubjectFilter(e.target.value)}
                className="px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
              >
                <option value="">Toutes les matières</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {filteredNotes.length > 0 && (
              <button
                type="button"
                onClick={handleBatchExportNotesMd}
                className="px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] hover:bg-[var(--surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} /> Tout exporter (.md)
              </button>
            )}
          </div>

          {filteredNotes.length === 0 ? (
            <div className="p-12 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text)]">
                Aucune fiche de cours enregistrée.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Rédigez des fiches de synthèse claires avec définitions, théorèmes et extraits de code.
              </p>
              <button
                type="button"
                onClick={() => openNoteModal()}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
              >
                Créer ma première fiche
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className={`${readingNote ? 'lg:col-span-5' : 'lg:col-span-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'} space-y-3`}>
                {filteredNotes.map((note) => {
                  const sub = note.subjectId ? subjectMap.get(note.subjectId) : null;
                  const isActive = readingNote?.id === note.id;
                  const isPinned = ext.pinnedNoteIds.includes(note.id);
                  const isReviewedToday = ext.reviewedTodayNotes[note.id] === todayIso;
                  return (
                    <div
                      key={note.id}
                      onClick={() => {
                        setReadingNote(note);
                        setAssistResult(null);
                      }}
                      className={`p-5 rounded-lg border transition-colors cursor-pointer space-y-3 ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          {isPinned && <span className="text-[var(--accent-ink)] font-semibold">Épinglée · </span>}
                          {sub ? sub.name : 'Général'} ·{' '}
                          <span className="font-mono tabular-nums">
                            {new Date(note.updatedAt).toLocaleDateString('fr-FR')}
                          </span>
                          {isReviewedToday && <span className="text-emerald-700 dark:text-emerald-400"> · Relue</span>}
                        </span>
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => togglePinNote(note.id)}
                            aria-label="Épingler la fiche"
                            className={`p-1 cursor-pointer ${
                              isPinned ? 'text-[var(--accent-ink)]' : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            <Pin size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateNote(note)}
                            aria-label="Dupliquer la fiche"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openNoteModal(note)}
                            aria-label="Modifier la fiche"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              dbService.deleteStudyNote(profile.userId, note);
                              if (readingNote?.id === note.id) setReadingNote(null);
                            }}
                            aria-label="Supprimer la fiche"
                            className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                        {note.title}
                      </h3>

                      <p className="text-xs text-[var(--text-muted)] line-clamp-3 whitespace-pre-wrap">
                        {note.content}
                      </p>

                      {note.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {note.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded border border-[var(--border)] text-[11px] text-[var(--text-muted)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {readingNote && (
                <article
                  className={
                    fullScreenReading
                      ? 'fixed inset-0 z-50 bg-[var(--bg)] overflow-y-auto p-6 sm:p-12'
                      : 'lg:col-span-7 p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-4 sticky top-20'
                  }
                >
                  <div className={fullScreenReading ? 'max-w-3xl mx-auto space-y-5' : 'space-y-4'}>
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {readingNote.subjectId ? subjectMap.get(readingNote.subjectId)?.name || 'Cours' : 'Général'} ·
                          Mise à jour le {new Date(readingNote.updatedAt).toLocaleDateString('fr-FR')} ·{' '}
                          <span className="tabular-nums">
                            {readingNote.content.trim().split(/\s+/).filter(Boolean).length} mots · ~
                            {Math.max(1, Math.ceil(readingNote.content.trim().split(/\s+/).filter(Boolean).length / 180))} min
                          </span>
                        </p>
                        <h3 className="font-display text-lg font-bold text-[var(--text)] mt-1">
                          {readingNote.title}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleReviewedToday(readingNote.id)}
                          className={`px-2.5 py-1.5 rounded-md text-xs border inline-flex items-center gap-1 cursor-pointer ${
                            ext.reviewedTodayNotes[readingNote.id] === todayIso
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-medium'
                              : 'border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          <Check size={12} /> Relue aujourd’hui
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportNoteFile(readingNote, 'md')}
                          className="px-2.5 py-1.5 rounded-md text-xs border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--text)] cursor-pointer"
                        >
                          .md
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportNoteFile(readingNote, 'txt')}
                          className="px-2.5 py-1.5 rounded-md text-xs border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--text)] cursor-pointer"
                        >
                          .txt
                        </button>
                        <button
                          type="button"
                          onClick={() => setFullScreenReading((v) => !v)}
                          aria-label="Mode lecture calme"
                          className="p-1.5 rounded-md border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Maximize2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGenerateAiFromNote(readingNote)}
                          disabled={aiLoading}
                          className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {aiLoading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                          Flashcards IA
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenNoteInStudio(readingNote)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--text)] cursor-pointer"
                        >
                          Studio IA
                        </button>
                        <button
                          type="button"
                          onClick={() => openNoteModal(readingNote)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--text)] cursor-pointer"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFullScreenReading(false);
                            setReadingNote(null);
                            setAiResult(null);
                            setAssistResult(null);
                            setAiError(null);
                          }}
                          aria-label="Fermer la lecture"
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Inline AI Tutor Assist Modes */}
                    <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--border)]">
                      <span className="text-[11px] text-[var(--text-muted)] mr-1">Assistant cours :</span>
                      {([
                        { id: 'summary_short', label: 'Résumé court' },
                        { id: 'summary_detailed', label: 'Synthèse détaillée' },
                        { id: 'practice_questions', label: 'Questions d’entraînement' },
                        { id: 'chapter_plan', label: 'Plan d’attaque' },
                        { id: 'simplify', label: 'Simplifier' },
                      ] as Array<{ id: StudyAssistMode; label: string }>).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={assistLoadingMode !== null}
                          onClick={() => handleRunStudyAssist(readingNote, m.id)}
                          className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--surface-muted)] text-[11px] text-[var(--text)] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {assistLoadingMode === m.id && <Loader2 size={10} className="animate-spin" />}
                          {m.label}
                        </button>
                      ))}
                    </div>

                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>
                          Fraîcheur :{' '}
                          {ext.reviewedTodayNotes[readingNote.id]
                            ? `Relue le ${ext.reviewedTodayNotes[readingNote.id]}`
                            : 'Non marquée comme relue récemment'}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setShowKeyPoints((v) => !v)}
                            className="text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {showKeyPoints ? 'Masquer points clés' : 'Points clés'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCondensedOpen((v) => !v)}
                            className="text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {condensedOpen ? 'Masquer condensé' : 'Version condensée'}
                          </button>
                        </div>
                      </div>

                      {showKeyPoints && (() => {
                        const pts = readingNote.content
                          .split('\n')
                          .map((l) => l.trim())
                          .filter((l) => l.startsWith('#') || l.startsWith('- ') || l.startsWith('* ') || /^\d+\./.test(l) || l.includes('='))
                          .slice(0, 12);
                        const fallbackPts = readingNote.content.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 6);
                        const list = pts.length > 0 ? pts : fallbackPts;
                        return (
                          <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-1.5 text-xs">
                            <p className="font-semibold text-[var(--text)]">Points clés avant contrôle ({list.length})</p>
                            <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                              {list.map((p, i) => (
                                <li key={i}>{p}</li>
                              ))}
                            </ul>
                          </div>
                        );
                      })()}

                      {condensedOpen && (
                        <div className="p-3.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[var(--text)]">Version condensée express</span>
                            <button
                              type="button"
                              onClick={() => {
                                const autoMemo = readingNote.content
                                  .split('\n')
                                  .map((l) => l.trim())
                                  .filter(Boolean)
                                  .slice(0, 5)
                                  .join('\n');
                                updateExt((prev) => ({
                                  ...prev,
                                  noteCondensedVersions: {
                                    ...prev.noteCondensedVersions,
                                    [readingNote.id]: autoMemo,
                                  },
                                }));
                              }}
                              className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              Extraire les premières lignes
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            value={ext.noteCondensedVersions[readingNote.id] || ''}
                            onChange={(e) =>
                              updateExt((prev) => ({
                                ...prev,
                                noteCondensedVersions: {
                                  ...prev.noteCondensedVersions,
                                  [readingNote.id]: e.target.value,
                                },
                              }))
                            }
                            placeholder="Synthèse ultra-courte pour relecture rapide avant examen..."
                            className="w-full px-2.5 py-2 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                          />
                        </div>
                      )}

                    <div className="text-sm text-[var(--text)] leading-relaxed">
                      {renderFormattedText(readingNote.content)}
                    </div>

                    {aiError && (
                      <div className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                        <AlertCircle size={14} className="shrink-0" />
                        <span>{aiError}</span>
                      </div>
                    )}

                    {assistResult && assistResult.noteId === readingNote.id && (
                      <div className="p-4 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text)]">{assistResult.title}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await dbService.createStudyNote(profile.userId, {
                                  subjectId: readingNote.subjectId,
                                  title: `${assistResult.title} · ${readingNote.title}`.slice(0, 160),
                                  content: assistResult.output,
                                  tags: ['IA', ...readingNote.tags].slice(0, 10),
                                });
                                notify('Synthèse enregistrée comme nouvelle fiche.');
                              }}
                              className="text-xs font-medium text-[var(--accent-ink)] hover:underline cursor-pointer"
                            >
                              Enregistrer en fiche
                            </button>
                            <button
                              type="button"
                              onClick={() => setAssistResult(null)}
                              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                            >
                              Fermer
                            </button>
                          </div>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {renderFormattedText(assistResult.output)}
                        </div>
                      </div>
                    )}

                    {aiResult && aiResult.noteId === readingNote.id && (
                      <div className="p-4 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--accent-ink)]">
                            Synthèse IA & {aiResult.cards.length} flashcards générées
                          </span>
                          <button
                            type="button"
                            onClick={handleSaveAiDeck}
                            disabled={savingAiDeck || aiResult.cards.length === 0}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white cursor-pointer"
                          >
                            {savingAiDeck ? 'Enregistrement…' : 'Enregistrer dans un nouveau paquet'}
                          </button>
                        </div>
                        {aiResult.keyTakeaway && (
                          <p className="text-xs font-medium text-[var(--text)]">
                            À retenir : {aiResult.keyTakeaway}
                          </p>
                        )}
                        {aiResult.summaryPoints.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--text-muted)]">
                            {aiResult.summaryPoints.map((pt, idx) => (
                              <li key={idx}>{pt}</li>
                            ))}
                          </ul>
                        )}
                        <div className="space-y-1.5 pt-2 border-t border-[var(--accent-border)]">
                          {aiResult.cards.slice(0, 4).map((c, idx) => (
                            <div key={idx} className="p-2 rounded bg-[var(--surface)] border border-[var(--border)] text-xs">
                              <p className="font-semibold text-[var(--text)]">{c.front}</p>
                              <p className="text-[var(--text-muted)] mt-0.5">{c.back}</p>
                            </div>
                          ))}
                          {aiResult.cards.length > 4 && (
                            <p className="text-[11px] text-[var(--text-muted)] font-mono">
                              + {aiResult.cards.length - 4} autres cartes incluses lors de l’enregistrement
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: Cours -> Flashcards (IA) Interactive Studio */}
      {sectionTab === 'studio' && (
        <div className="space-y-6">
          <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text)]">
                  Studio Cours → Flashcards (IA)
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Collez votre cours ou importez un fichier .txt / .md, générez des questions/réponses avec votre clé API active, puis modifiez ou triez les cartes avant l’import.
                </p>
              </div>
              <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--surface-muted)]">
                {([
                  { id: 'paste', label: 'Coller / Écrire' },
                  { id: 'file', label: 'Importer .txt / .md' },
                  { id: 'note', label: 'Fiche existante' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCourseSourceMode(m.id)}
                    className={`px-3 py-1.5 rounded text-xs cursor-pointer transition-colors ${
                      courseSourceMode === m.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text)] font-medium'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {courseSourceMode === 'file' && (
              <div className="p-4 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[var(--text)]">
                    Importer un cours au format texte (.txt ou .md)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Le contenu est chargé localement dans l’éditeur ci-dessous (limite 1 Mo).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => courseFileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-md text-xs font-semibold border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--bg-hover)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload size={13} /> Choisir un fichier
                </button>
                <input
                  ref={courseFileInputRef}
                  type="file"
                  accept=".txt,.md,.markdown,text/plain,text/markdown"
                  onChange={handleCourseFileUpload}
                  className="hidden"
                />
              </div>
            )}

            {courseSourceMode === 'note' && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Sélectionner une fiche enregistrée
                </label>
                <select
                  value={selectedSourceNoteId}
                  onChange={(e) => handleSelectStudioNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
                >
                  <option value="">Choisir une fiche…</option>
                  {notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Titre du cours
                </label>
                <input
                  type="text"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  placeholder="Ex. Chapitre 4 — Thermodynamique"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Matière
                </label>
                <select
                  value={courseSubjectId}
                  onChange={(e) => setCourseSubjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
                >
                  <option value="">Général</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Nombre de cartes ({requestedCardCount})
                </label>
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={requestedCardCount}
                  onChange={(e) =>
                    setRequestedCardCount(Math.max(3, Math.min(20, Number(e.target.value) || 8)))
                  }
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] font-mono tabular-nums text-xs text-[var(--text)]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Contenu du cours
                </label>
                <span className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
                  {courseContent.trim().split(/\s+/).filter(Boolean).length} mots · {courseContent.length} car.
                </span>
              </div>
              <textarea
                rows={9}
                value={courseContent}
                onChange={(e) => setCourseContent(e.target.value)}
                placeholder="Collez ici vos notes de cours, définitions, théorèmes, formules ou plan de chapitre..."
                className="w-full px-3 py-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)] leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-1">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Paquet cible
                </label>
                <select
                  value={targetDeckChoice}
                  onChange={(e) => setTargetDeckChoice(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
                >
                  <option value="__NEW__">+ Créer un nouveau paquet</option>
                  {decks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
              {targetDeckChoice === '__NEW__' && (
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Nom du nouveau paquet
                  </label>
                  <input
                    type="text"
                    value={newDeckTitle}
                    onChange={(e) => setNewDeckTitle(e.target.value)}
                    placeholder={`Cours · ${courseTitle || 'Révision'}`}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-xs text-[var(--text)]"
                  />
                </div>
              )}
              <div className={targetDeckChoice === '__NEW__' ? 'md:col-span-3' : 'md:col-span-7 flex justify-end'}>
                <button
                  type="button"
                  onClick={handleGenerateCourseFlashcards}
                  disabled={studioLoading || courseContent.trim().length < 20}
                  className="w-full md:w-auto px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {studioLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {studioLoading ? 'Génération…' : 'Générer synthèse & cartes'}
                </button>
              </div>
            </div>

            {studioError && (
              <div className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>{studioError}</span>
              </div>
            )}
          </section>

          {(studioSummary || draftCards.length > 0) && (
            <section className="p-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                <div className="space-y-1">
                  <h3 className="font-display text-base font-semibold text-[var(--text)]">
                    Révision avant import ({draftCards.filter((c) => c.included).length} / {draftCards.length} retenues)
                  </h3>
                  {studioSummary?.keyTakeaway && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      À retenir : {studioSummary.keyTakeaway}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected = draftCards.every((c) => c.included);
                      setDraftCards((prev) => prev.map((c) => ({ ...c, included: !allSelected })));
                    }}
                    className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--bg-hover)] text-[var(--text)] cursor-pointer"
                  >
                    {draftCards.every((c) => c.included) ? 'Tout décocher' : 'Tout cocher'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftCards((prev) => [
                        ...prev,
                        {
                          localId: `draft-manual-${Date.now()}`,
                          included: true,
                          front: '',
                          back: '',
                          tag: courseSubjectId ? subjectMap.get(courseSubjectId)?.name || 'Cours' : 'Cours',
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--bg-hover)] text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} /> Ajouter une carte
                  </button>
                </div>
              </div>

              {studioSummary && studioSummary.summaryPoints.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-xs text-[var(--text-secondary)] pb-3 border-b border-[var(--border)]">
                  {studioSummary.summaryPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              )}

              <div className="space-y-3">
                {draftCards.map((card, idx) => (
                  <div
                    key={card.localId}
                    className={`p-4 rounded-md border transition-colors space-y-3 ${
                      card.included
                        ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={card.included}
                          onChange={(e) =>
                            setDraftCards((prev) =>
                              prev.map((item) =>
                                item.localId === card.localId
                                  ? { ...item, included: e.target.checked }
                                  : item
                              )
                            )
                          }
                          className="rounded accent-[var(--accent)]"
                        />
                        <span className="font-mono tabular-nums">Carte #{idx + 1}</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={card.tag}
                          onChange={(e) =>
                            setDraftCards((prev) =>
                              prev.map((item) =>
                                item.localId === card.localId ? { ...item, tag: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Étiquette"
                          className="w-32 px-2 py-1 rounded border border-[var(--border)] bg-[var(--surface)] text-[11px] text-[var(--text)]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftCards((prev) => prev.filter((item) => item.localId !== card.localId))
                          }
                          aria-label="Supprimer cette carte générée"
                          className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">Recto</label>
                        <textarea
                          rows={2}
                          value={card.front}
                          onChange={(e) =>
                            setDraftCards((prev) =>
                              prev.map((item) =>
                                item.localId === card.localId ? { ...item, front: e.target.value } : item
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-muted)] mb-1">Verso</label>
                        <textarea
                          rows={2}
                          value={card.back}
                          onChange={(e) =>
                            setDraftCards((prev) =>
                              prev.map((item) =>
                                item.localId === card.localId ? { ...item, back: e.target.value } : item
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoSaveAsNote}
                    onChange={(e) => setAlsoSaveAsNote(e.target.checked)}
                    className="rounded accent-[var(--accent)]"
                  />
                  Enregistrer aussi la synthèse comme fiche de cours
                </label>
                <button
                  type="button"
                  onClick={handleImportDraftCards}
                  disabled={importingCards || draftCards.filter((c) => c.included).length === 0}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {importingCards ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  Importer {draftCards.filter((c) => c.included).length} carte(s) dans le paquet
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SECTION 2: Flashcards SM-2 */}
      {sectionTab === 'decks' && selectedDeck && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedDeckId(null)}
                className="p-2 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                <ArrowLeft size={15} />
              </button>
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text)]">
                  {selectedDeck.title}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {selectedDeck.subjectId ? subjectMap.get(selectedDeck.subjectId)?.name || 'Matière' : 'Général'} ·{' '}
                  <span className="font-mono tabular-nums">{deckCards.length}</span> carte
                  {deckCards.length > 1 ? 's' : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {deckCards.length > 0 && (
                <>
                  {confirmResetDeckId === selectedDeck.id ? (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-xs">
                      <button
                        type="button"
                        onClick={() => handleResetDeck(selectedDeck, deckCards)}
                        className="font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        Confirmer réinitialisation
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetDeckId(null)}
                        className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmResetDeckId(selectedDeck.id)}
                      className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw size={13} /> Réinitialiser
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportDeckCsv(selectedDeck, deckCards)}
                    className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportDeckJson(selectedDeck, deckCards)}
                    className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} /> JSON
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => deckJsonInputRef.current?.click()}
                className="px-3 py-2 rounded-md text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload size={13} /> Importer JSON
              </button>
              <input
                ref={deckJsonInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => handleImportDeckJson(e, selectedDeck.id)}
                className="hidden"
              />
              {deckCards.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setShuffleReview((v) => !v)}
                    className={`px-3 py-2 rounded-md text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer ${
                      shuffleReview
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    <Shuffle size={13} /> Aléatoire
                  </button>
                  <button
                    type="button"
                    onClick={() => startReview(selectedDeck.id)}
                    className="px-4 py-2 rounded-md text-xs font-semibold border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play size={14} /> Lancer une révision
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => openCardModal()}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={14} /> Ajouter une carte
              </button>
            </div>
          </div>

          {deckCards.length === 0 ? (
            <div className="p-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text)]">
                Ce paquet ne contient encore aucune carte.
              </p>
              <button
                type="button"
                onClick={() => openCardModal()}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
              >
                Créer la première carte
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
              {deckCards.map((card) => (
                <div key={card.id} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-5 text-xs font-medium text-[var(--text)]">
                    {card.front}
                  </div>
                  <div className="md:col-span-5 text-xs text-[var(--text-muted)]">{card.back}</div>
                  <div className="md:col-span-2 flex items-center justify-end gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--text-muted)]">{card.intervalDays}j</span>
                    <button
                      type="button"
                      onClick={() => openCardModal(card)}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => dbService.deleteFlashcard(profile.userId, card.id)}
                      className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'decks' && !selectedDeck && (
        <div className="space-y-5">
          {/* Weak Cards Targeted SRS Review & Retention Bar */}
          {flashcards.length > 0 && (
              <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Target size={15} className="text-[var(--accent)]" />
                    <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                      Révision ciblée · Points faibles SRS
                    </h3>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    {weakCards.length} carte(s) fragiles ou dues · Facilité moyenne {retentionStats.avgEase} · Taux de rétention {retentionStats.masteryPct}%
                  </p>
                </div>
                <button
                  type="button"
                  disabled={weakCards.length === 0}
                  onClick={startWeakReview}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play size={13} /> Réviser mes points faibles ({Math.min(25, weakCards.length)})
                </button>
              </div>
          )}

          {decks.length === 0 ? (
            <div className="p-12 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text)]">
                Aucun paquet de flashcards pour le moment.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Créez un paquet relié à une matière pour démarrer vos révisions espacées SM-2.
              </p>
              <button
                type="button"
                onClick={() => setDeckModalOpen(true)}
                className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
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
                    className="p-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-[var(--text-muted)]">
                          {deck.subjectId ? subjectMap.get(deck.subjectId)?.name || 'Matière' : 'Général'}
                        </p>
                        <div className="flex items-center gap-1">
                          {cards.length > 0 && (
                            confirmResetDeckId === deck.id ? (
                              <div className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => handleResetDeck(deck, cards)}
                                  className="font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                                >
                                  Réinitialiser ?
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetDeckId(null)}
                                  className="text-[var(--text-muted)] cursor-pointer"
                                >
                                  Non
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmResetDeckId(deck.id)}
                                title="Réinitialiser la progression SM-2"
                                aria-label="Réinitialiser la progression"
                                className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                              >
                                <RotateCcw size={13} />
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => dbService.deleteDeck(profile.userId, deck)}
                            aria-label="Supprimer le paquet"
                            className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[var(--text)]">
                        {deck.title}
                      </h3>
                      {deck.description && (
                        <p className="text-xs text-[var(--text-muted)]">{deck.description}</p>
                      )}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border)] text-xs font-mono tabular-nums">
                        <div>
                          <span className="block text-[11px] text-[var(--text-muted)] font-sans">Nouvelles</span>
                          <span className="font-semibold text-[var(--text)]">{newCount}</span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-[var(--text-muted)] font-sans">À réviser</span>
                          <span className="font-semibold text-[var(--accent-ink)]">{dueCount}</span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-[var(--text-muted)] font-sans">Maîtrisées</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">{masteredCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={cards.length === 0}
                        onClick={() => startReview(deck.id)}
                        className="flex-1 py-2 px-3 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play size={13} /> Réviser
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDeckId(deck.id)}
                        className="py-2 px-3 rounded-md text-xs font-medium border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--text)] cursor-pointer"
                      >
                        Cartes ({cards.length})
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Study Note Modal */}
      {noteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                {editingNote ? 'Modifier la fiche de cours' : 'Nouvelle fiche de cours'}
              </h3>
              <button type="button" onClick={() => setNoteModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveNote} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Titre de la fiche</label>
                  <input
                    type="text"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Ex. Chapitre 3 — Théorèmes de convergence"
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Matière</label>
                  <select
                    value={noteSubjectId}
                    onChange={(e) => setNoteSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                  >
                    <option value="">Général (sans matière)</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Étiquettes (séparées par des virgules)</label>
                <input
                  type="text"
                  value={noteTagsInput}
                  onChange={(e) => setNoteTagsInput(e.target.value)}
                  placeholder="Ex. Analyse, Partiel, Formules"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium">
                    Contenu structuré (blocs ```code``` pris en charge)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNoteContent((prev) =>
                        prev.trim()
                          ? `${prev}\n\n## Points clés\n- \n\n## Formules & Exemples\n`
                          : `## Résumé\n\n\n## Points clés\n- \n\n## Formules & Exemples\n`
                      )
                    }
                    className="text-[11px] font-medium text-[var(--accent-ink)] hover:underline cursor-pointer"
                  >
                    + Modèle structuré
                  </button>
                </div>
                <textarea
                  rows={8}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Rédigez vos définitions, démonstrations, plans de dissertation ou exemples clés..."
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)] leading-relaxed"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Enregistrer la fiche
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deck Modal */}
      {deckModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">Nouveau paquet de flashcards</h3>
              <button type="button" onClick={() => setDeckModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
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
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--text)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Matière (optionnelle)</label>
                <select
                  value={deckSubjectId}
                  onChange={(e) => setDeckSubjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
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
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setDeckModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
                >
                  Créer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Card Modal */}
      {cardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[var(--text)]">
                {editingCard ? 'Modifier la carte' : 'Nouvelle flashcard'}
              </h3>
              <button type="button" onClick={() => setCardModalOpen(false)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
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
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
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
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Étiquette (optionnelle)</label>
                <input
                  type="text"
                  value={cardTag}
                  onChange={(e) => setCardTag(e.target.value)}
                  placeholder="Ex. Chapitre 2"
                  className="w-full px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setCardModalOpen(false)}
                  className="px-3.5 py-2 rounded-md text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white cursor-pointer"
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
};
