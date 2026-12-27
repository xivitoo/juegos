import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundService } from '../../services/soundService';
import { HINT_COST_XOIN, storageService, SuiteStats } from '../../services/storageService';
import { useContainerSize } from '../../hooks/useContainerSize';
import { IconRefresh, IconUndo } from '../../components/Icons';

export type SolitaireDrawMode = 'draw1' | 'draw3';
type Suit = 'spades' | 'hearts' | 'clubs' | 'diamonds';

interface SolCard {
  id: string;
  suit: Suit;
  rank: number; // 1 (A) .. 13 (K)
  faceUp: boolean;
}

interface SolState {
  stock: SolCard[];
  waste: SolCard[];
  foundations: Record<Suit, SolCard[]>;
  tableau: SolCard[][];
  moves: number;
}

type Selection =
  | { source: 'waste' }
  | { source: 'foundation'; suit: Suit }
  | { source: 'tableau'; col: number; cardIndex: number };

interface HintMove {
  fromLabel: string;
  source: Selection | { source: 'stock' };
  dest?: { target: 'foundation'; suit: Suit } | { target: 'tableau'; col: number };
}

interface SolitaireGameProps {
  drawMode: SolitaireDrawMode;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (stats: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

const SUIT_ORDER: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function createInitialSolitaire(): SolState {
  const deck: SolCard[] = [];
  for (const suit of SUIT_ORDER) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({
        id: `${suit}-${rank}`,
        suit,
        rank,
        faceUp: false,
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const tableau: SolCard[][] = Array.from({ length: 7 }, () => []);
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[idx++], faceUp: row === col };
      tableau[col].push(card);
    }
  }

  const stock = deck.slice(idx).map((c) => ({ ...c, faceUp: false }));
  return {
    stock,
    waste: [],
    foundations: {
      spades: [],
      hearts: [],
      clubs: [],
      diamonds: [],
    },
    tableau,
    moves: 0,
  };
}

function cloneState(st: SolState): SolState {
  return {
    stock: st.stock.map((c) => ({ ...c })),
    waste: st.waste.map((c) => ({ ...c })),
    foundations: {
      spades: st.foundations.spades.map((c) => ({ ...c })),
      hearts: st.foundations.hearts.map((c) => ({ ...c })),
      clubs: st.foundations.clubs.map((c) => ({ ...c })),
      diamonds: st.foundations.diamonds.map((c) => ({ ...c })),
    },
    tableau: st.tableau.map((col) => col.map((c) => ({ ...c }))),
    moves: st.moves,
  };
}

function canMoveToFoundation(card: SolCard, foundation: SolCard[], targetSuit: Suit): boolean {
  if (card.suit !== targetSuit) return false;
  if (foundation.length === 0) return card.rank === 1;
  return foundation[foundation.length - 1].rank === card.rank - 1;
}

function canMoveToTableau(card: SolCard, column: SolCard[]): boolean {
  if (column.length === 0) return card.rank === 13;
  const top = column[column.length - 1];
  if (!top.faceUp) return false;
  return isRedSuit(card.suit) !== isRedSuit(top.suit) && card.rank === top.rank - 1;
}

const SuitIcon: React.FC<{ suit: Suit; className?: string }> = ({ suit, className = 'w-3.5 h-3.5' }) => {
  switch (suit) {
    case 'spades':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 2C9 7 4 10 4 14.5C4 17 6 19 8.5 19C10 19 11 18.2 11.5 17.5C11.3 19.5 10.5 21 9 22H15C13.5 21 12.7 19.5 12.5 17.5C13 18.2 14 19 15.5 19C18 19 20 17 20 14.5C20 10 15 7 12 2Z" />
        </svg>
      );
    case 'clubs':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 3A3.5 3.5 0 0 0 8.5 6.5C8.5 7.5 9 8.4 9.7 9A3.5 3.5 0 0 0 4 12A3.5 3.5 0 0 0 7.5 15.5C9 15.5 10.2 14.6 10.8 13.4C10.5 16.5 9.8 19.5 8.5 21H15.5C14.2 19.5 13.5 16.5 13.2 13.4C13.8 14.6 15 15.5 16.5 15.5A3.5 3.5 0 0 0 20 12A3.5 3.5 0 0 0 14.3 9C15 8.4 15.5 7.5 15.5 6.5A3.5 3.5 0 0 0 12 3Z" />
        </svg>
      );
    case 'hearts':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M12 21S3.5 15.3 3.5 9.2A4.8 4.8 0 0 1 12 6.2A4.8 4.8 0 0 1 20.5 9.2C20.5 15.3 12 21 12 21Z" />
        </svg>
      );
    case 'diamonds':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <polygon points="12,2.5 20.5,12 12,21.5 3.5,12" />
        </svg>
      );
  }
};

export const SolitaireGame: React.FC<SolitaireGameProps> = ({
  drawMode,
  restartNonce,
  onStatsChange,
  onMetaChange,
}) => {
  const [game, setGame] = useState<SolState>(() => createInitialSolitaire());
  const [undoStack, setUndoStack] = useState<SolState[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hint, setHint] = useState<HintMove | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [isDealing, setIsDealing] = useState(false);
  const [autoCompleting, setAutoCompleting] = useState(false);
  const [flippedIds, setFlippedIds] = useState<Set<string>>(() => new Set());
  const [wonRecorded, setWonRecorded] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const stageSize = useContainerSize(stageRef);
  const countedPlayedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const foundationCount = useMemo(
    () =>
      game.foundations.spades.length +
      game.foundations.hearts.length +
      game.foundations.clubs.length +
      game.foundations.diamonds.length,
    [game.foundations]
  );

  const isWon = foundationCount === 52;

  const canAutoComplete = useMemo(() => {
    if (isWon || autoCompleting || isShuffling || isDealing) return false;
    if (game.stock.length > 0 || game.waste.length > 1) return false;
    return game.tableau.every((col) => col.every((c) => c.faceUp));
  }, [game, isWon, autoCompleting, isShuffling, isDealing]);

  useEffect(() => {
    onMetaChange(`${foundationCount}/52 · ${game.moves} mov.`);
  }, [foundationCount, game.moves, onMetaChange]);

  const startNewDeal = useCallback(
    (withAnim = true) => {
      clearTimers();
      setAutoCompleting(false);
      setSelection(null);
      setHint(null);
      setUndoStack([]);
      setElapsedSec(0);
      setHasStarted(false);
      setWonRecorded(false);
      setFlippedIds(new Set());
      countedPlayedRef.current = false;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!withAnim || reduced) {
        setIsShuffling(false);
        setIsDealing(false);
        setGame(createInitialSolitaire());
        return;
      }

      setIsShuffling(true);
      setIsDealing(false);
      soundService.step();

      scheduleTimer(() => {
        setIsShuffling(false);
        setGame(createInitialSolitaire());
        setIsDealing(true);
        soundService.tap();
        scheduleTimer(() => {
          setIsDealing(false);
        }, 420);
      }, 420);
    },
    [clearTimers, scheduleTimer]
  );

  const isFirstMountRef = useRef(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      startNewDeal(true);
      return;
    }
    startNewDeal(true);
  }, [restartNonce, drawMode, startNewDeal]);

  // Game timer
  useEffect(() => {
    if (!hasStarted || isWon) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasStarted, isWon]);

  // Record win stats once
  useEffect(() => {
    if (!isWon || wonRecorded) return;
    setWonRecorded(true);
    setAutoCompleting(false);
    soundService.win();
    storageService.addXoin(25, 'Solitario completado');
    const updated = storageService.updateStats((prev) => ({
      ...prev,
      solitaire: {
        played: countedPlayedRef.current ? prev.solitaire.played : prev.solitaire.played + 1,
        won: prev.solitaire.won + 1,
        bestTime:
          prev.solitaire.bestTime === null
            ? elapsedSec
            : Math.min(prev.solitaire.bestTime, elapsedSec),
        bestMoves:
          prev.solitaire.bestMoves === null
            ? game.moves
            : Math.min(prev.solitaire.bestMoves, game.moves),
      },
    }));
    countedPlayedRef.current = true;
    onStatsChange(updated);
  }, [isWon, wonRecorded, elapsedSec, game.moves, onStatsChange]);

  const markPlayedOnce = useCallback(() => {
    if (!hasStarted) setHasStarted(true);
    if (!countedPlayedRef.current) {
      countedPlayedRef.current = true;
      const updated = storageService.updateStats((prev) => ({
        ...prev,
        solitaire: {
          ...prev.solitaire,
          played: prev.solitaire.played + 1,
        },
      }));
      onStatsChange(updated);
    }
  }, [hasStarted, onStatsChange]);

  const commitState = useCallback(
    (next: SolState, newlyFlipped?: string[]) => {
      markPlayedOnce();
      setUndoStack((prev) => [...prev.slice(-49), cloneState(game)]);
      setGame(next);
      setSelection(null);
      setHint(null);
      if (newlyFlipped && newlyFlipped.length > 0) {
        setFlippedIds(new Set(newlyFlipped));
        scheduleTimer(() => setFlippedIds(new Set()), 260);
      }
    },
    [game, markPlayedOnce, scheduleTimer]
  );

  // Stock draw or recycle
  const handleStockClick = () => {
    if (isShuffling || isDealing || autoCompleting || isWon) return;
    setSelection(null);
    setHint(null);

    if (game.stock.length === 0) {
      if (game.waste.length === 0) {
        soundService.error();
        return;
      }
      soundService.step();
      const next = cloneState(game);
      next.stock = next.waste.reverse().map((c) => ({ ...c, faceUp: false }));
      next.waste = [];
      next.moves += 1;
      commitState(next);
      return;
    }

    soundService.tap();
    const count = drawMode === 'draw3' ? Math.min(3, game.stock.length) : 1;
    const next = cloneState(game);
    const drawn: SolCard[] = [];
    for (let i = 0; i < count; i++) {
      const card = next.stock.pop()!;
      card.faceUp = true;
      drawn.push(card);
    }
    next.waste.push(...drawn);
    next.moves += 1;
    commitState(next);
  };

  const getSelectedCards = (sel: Selection, st: SolState): SolCard[] => {
    if (sel.source === 'waste') {
      return st.waste.length > 0 ? [st.waste[st.waste.length - 1]] : [];
    }
    if (sel.source === 'foundation') {
      const f = st.foundations[sel.suit];
      return f.length > 0 ? [f[f.length - 1]] : [];
    }
    const col = st.tableau[sel.col];
    return col.slice(sel.cardIndex);
  };

  const removeSelectedFromSource = (sel: Selection, st: SolState): string[] => {
    const flipped: string[] = [];
    if (sel.source === 'waste') {
      st.waste.pop();
    } else if (sel.source === 'foundation') {
      st.foundations[sel.suit].pop();
    } else {
      const col = st.tableau[sel.col];
      col.splice(sel.cardIndex);
      if (col.length > 0 && !col[col.length - 1].faceUp) {
        col[col.length - 1].faceUp = true;
        flipped.push(col[col.length - 1].id);
      }
    }
    return flipped;
  };

  const tryAutoMoveSelection = useCallback(
    (sel: Selection): boolean => {
      const cards = getSelectedCards(sel, game);
      if (cards.length === 0) return false;

      // 1. Single card -> Foundation
      if (cards.length === 1 && sel.source !== 'foundation') {
        const c = cards[0];
        if (canMoveToFoundation(c, game.foundations[c.suit], c.suit)) {
          const next = cloneState(game);
          const flipped = removeSelectedFromSource(sel, next);
          next.foundations[c.suit].push({ ...c, faceUp: true });
          next.moves += 1;
          soundService.tap();
          commitState(next, flipped);
          return true;
        }
      }

      // 2. Stack or card -> Tableau column
      const lead = cards[0];
      for (let colIdx = 0; colIdx < 7; colIdx++) {
        if (sel.source === 'tableau' && sel.col === colIdx) continue;
        const targetCol = game.tableau[colIdx];
        // Avoid pointless King bounce from an already bottom-of-empty-column slot
        if (
          sel.source === 'tableau' &&
          sel.cardIndex === 0 &&
          lead.rank === 13 &&
          targetCol.length === 0
        ) {
          continue;
        }
        if (canMoveToTableau(lead, targetCol)) {
          const next = cloneState(game);
          const flipped = removeSelectedFromSource(sel, next);
          next.tableau[colIdx].push(...cards.map((c) => ({ ...c, faceUp: true })));
          next.moves += 1;
          soundService.tap();
          commitState(next, flipped);
          return true;
        }
      }

      return false;
    },
    [game, commitState]
  );

  const handleWasteClick = () => {
    if (isShuffling || isDealing || autoCompleting || isWon) return;
    if (game.waste.length === 0) return;

    if (selection?.source === 'waste') {
      if (!tryAutoMoveSelection(selection)) {
        soundService.tap();
        setSelection(null);
      }
      return;
    }

    soundService.tap();
    setSelection({ source: 'waste' });
    setHint(null);
  };

  const handleFoundationClick = (suit: Suit) => {
    if (isShuffling || isDealing || autoCompleting || isWon) return;

    if (selection) {
      const cards = getSelectedCards(selection, game);
      if (
        cards.length === 1 &&
        selection.source !== 'foundation' &&
        canMoveToFoundation(cards[0], game.foundations[suit], suit)
      ) {
        const next = cloneState(game);
        const flipped = removeSelectedFromSource(selection, next);
        next.foundations[suit].push({ ...cards[0], faceUp: true });
        next.moves += 1;
        soundService.tap();
        commitState(next, flipped);
        return;
      }

      if (selection.source === 'foundation' && selection.suit === suit) {
        soundService.tap();
        setSelection(null);
        return;
      }
    }

    if (game.foundations[suit].length > 0) {
      soundService.tap();
      setSelection({ source: 'foundation', suit });
      setHint(null);
    } else if (selection) {
      soundService.error();
      setSelection(null);
    }
  };

  const handleTableauCardClick = (colIdx: number, cardIdx: number) => {
    if (isShuffling || isDealing || autoCompleting || isWon) return;
    const col = game.tableau[colIdx];
    const clicked = col[cardIdx];
    if (!clicked || !clicked.faceUp) return;

    if (selection) {
      if (selection.source === 'tableau' && selection.col === colIdx && selection.cardIndex === cardIdx) {
        // Second tap on same card -> auto-move
        if (!tryAutoMoveSelection(selection)) {
          soundService.tap();
          setSelection(null);
        }
        return;
      }

      // Attempt move to this column (target must be top card of column or any card in target column)
      const moving = getSelectedCards(selection, game);
      if (
        moving.length > 0 &&
        !(selection.source === 'tableau' && selection.col === colIdx) &&
        canMoveToTableau(moving[0], col)
      ) {
        const next = cloneState(game);
        const flipped = removeSelectedFromSource(selection, next);
        next.tableau[colIdx].push(...moving.map((c) => ({ ...c, faceUp: true })));
        next.moves += 1;
        soundService.tap();
        commitState(next, flipped);
        return;
      }
    }

    soundService.tap();
    setSelection({ source: 'tableau', col: colIdx, cardIndex: cardIdx });
    setHint(null);
  };

  const handleEmptyTableauClick = (colIdx: number) => {
    if (isShuffling || isDealing || autoCompleting || isWon) return;
    if (!selection) return;
    const moving = getSelectedCards(selection, game);
    if (moving.length > 0 && canMoveToTableau(moving[0], game.tableau[colIdx])) {
      const next = cloneState(game);
      const flipped = removeSelectedFromSource(selection, next);
      next.tableau[colIdx].push(...moving.map((c) => ({ ...c, faceUp: true })));
      next.moves += 1;
      soundService.tap();
      commitState(next, flipped);
    } else {
      soundService.error();
      setSelection(null);
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0 || autoCompleting || isShuffling) return;
    soundService.tap();
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setGame(prev);
    setSelection(null);
    setHint(null);
  };

  const handleHint = () => {
    if (isShuffling || isDealing || autoCompleting || isWon) return;

    let foundHint: HintMove | null = null;

    // 1. Tableau top -> Foundation
    for (let c = 0; c < 7 && !foundHint; c++) {
      const col = game.tableau[c];
      if (col.length === 0) continue;
      const top = col[col.length - 1];
      if (canMoveToFoundation(top, game.foundations[top.suit], top.suit)) {
        foundHint = {
          fromLabel: `${RANK_LABELS[top.rank]} → Fundación`,
          source: { source: 'tableau', col: c, cardIndex: col.length - 1 },
          dest: { target: 'foundation', suit: top.suit },
        };
      }
    }

    // 2. Waste -> Foundation
    if (!foundHint && game.waste.length > 0) {
      const wTop = game.waste[game.waste.length - 1];
      if (canMoveToFoundation(wTop, game.foundations[wTop.suit], wTop.suit)) {
        foundHint = {
          fromLabel: `${RANK_LABELS[wTop.rank]} → Fundación`,
          source: { source: 'waste' },
          dest: { target: 'foundation', suit: wTop.suit },
        };
      }
    }

    // 3. Meaningful Tableau -> Tableau
    for (let c = 0; c < 7 && !foundHint; c++) {
      const col = game.tableau[c];
      const firstFaceUpIdx = col.findIndex((card) => card.faceUp);
      if (firstFaceUpIdx < 0) continue;
      const lead = col[firstFaceUpIdx];
      for (let destCol = 0; destCol < 7; destCol++) {
        if (destCol === c) continue;
        if (firstFaceUpIdx === 0 && lead.rank === 13 && game.tableau[destCol].length === 0) continue;
        if (canMoveToTableau(lead, game.tableau[destCol])) {
          foundHint = {
            fromLabel: `${RANK_LABELS[lead.rank]} → Col. ${destCol + 1}`,
            source: { source: 'tableau', col: c, cardIndex: firstFaceUpIdx },
            dest: { target: 'tableau', col: destCol },
          };
          break;
        }
      }
    }

    // 4. Waste -> Tableau
    if (!foundHint && game.waste.length > 0) {
      const wTop = game.waste[game.waste.length - 1];
      for (let destCol = 0; destCol < 7; destCol++) {
        if (canMoveToTableau(wTop, game.tableau[destCol])) {
          foundHint = {
            fromLabel: `${RANK_LABELS[wTop.rank]} → Col. ${destCol + 1}`,
            source: { source: 'waste' },
            dest: { target: 'tableau', col: destCol },
          };
          break;
        }
      }
    }

    // 5. Stock draw/recycle
    if (!foundHint && (game.stock.length > 0 || game.waste.length > 0)) {
      foundHint = {
        fromLabel: game.stock.length > 0 ? 'Roba del mazo' : 'Recicla el mazo',
        source: { source: 'stock' },
      };
    }

    if (!foundHint) {
      soundService.error();
      return;
    }

    if (!storageService.spendXoin(HINT_COST_XOIN, 'Pista Solitario')) {
      soundService.error();
      return;
    }

    soundService.tap();
    setHint(foundHint);
  };

  // Auto-complete cascade loop
  useEffect(() => {
    if (!autoCompleting || isWon) return;

    const timer = window.setTimeout(() => {
      let moved = false;
      const next = cloneState(game);

      if (next.waste.length > 0) {
        const card = next.waste[next.waste.length - 1];
        if (canMoveToFoundation(card, next.foundations[card.suit], card.suit)) {
          next.waste.pop();
          next.foundations[card.suit].push(card);
          next.moves += 1;
          moved = true;
        }
      }

      if (!moved) {
        // Pick lowest rank top card among tableau columns that fits its foundation
        let bestCol = -1;
        let lowestRank = 99;
        for (let c = 0; c < 7; c++) {
          const col = next.tableau[c];
          if (col.length === 0) continue;
          const top = col[col.length - 1];
          if (canMoveToFoundation(top, next.foundations[top.suit], top.suit) && top.rank < lowestRank) {
            lowestRank = top.rank;
            bestCol = c;
          }
        }
        if (bestCol >= 0) {
          const card = next.tableau[bestCol].pop()!;
          next.foundations[card.suit].push(card);
          next.moves += 1;
          moved = true;
        }
      }

      if (moved) {
        soundService.tap();
        setGame(next);
      } else {
        setAutoCompleting(false);
      }
    }, 85);

    return () => window.clearTimeout(timer);
  }, [autoCompleting, game, isWon]);

  // Dynamic responsive sizing for 5" phones up to large desktop (bounded by width & height for zero scroll)
  const gap = stageSize.width >= 640 ? 8 : 4;
  const maxBoardW = stageSize.width > 0 ? Math.min(stageSize.width, 760) : 340;
  const maxWByWidth = Math.floor((maxBoardW - gap * 6) / 7);
  const maxWByHeight =
    stageSize.height > 0 ? Math.floor((stageSize.height - 18) / (3.35 * 1.42)) : 82;
  const cardW = Math.max(32, Math.min(82, maxWByWidth, maxWByHeight));
  const cardH = Math.round(cardW * 1.42);
  const availTableauH = stageSize.height > 0 ? Math.max(110, stageSize.height - cardH - 16) : 260;

  const isSelectedCard = (src: Selection): boolean => {
    if (!selection) return false;
    if (selection.source !== src.source) return false;
    if (selection.source === 'waste') return true;
    if (selection.source === 'foundation' && src.source === 'foundation') {
      return selection.suit === src.suit;
    }
    if (selection.source === 'tableau' && src.source === 'tableau') {
      return selection.col === src.col && src.cardIndex >= selection.cardIndex;
    }
    return false;
  };

  const isHintSource = (src: Selection | { source: 'stock' }): boolean => {
    if (!hint) return false;
    if (hint.source.source !== src.source) return false;
    if (hint.source.source === 'stock' || hint.source.source === 'waste') return true;
    if (hint.source.source === 'foundation' && src.source === 'foundation') {
      return hint.source.suit === src.suit;
    }
    if (hint.source.source === 'tableau' && src.source === 'tableau') {
      return hint.source.col === src.col && src.cardIndex === hint.source.cardIndex;
    }
    return false;
  };

  const renderCardFace = (
    card: SolCard,
    selected: boolean,
    hinted: boolean,
    compactTopOnly = false,
    extraClass = ''
  ) => {
    const red = isRedSuit(card.suit);
    return (
      <div
        className={`w-full h-full rounded-lg sm:rounded-xl bg-[var(--md-surface-container)] border select-none flex flex-col justify-between transition-shadow ${
          selected
            ? 'border-amber-500 ring-2 ring-amber-400 shadow-md'
            : hinted
            ? 'border-sky-500 ring-2 ring-sky-400 shadow-md'
            : 'border-[var(--md-outline-variant)]/65 shadow-sm'
        } ${red ? 'text-red-600 dark:text-red-400' : 'text-[var(--md-on-surface)]'} ${extraClass}`}
      >
        <div className="px-1 pt-0.5 sm:px-1.5 sm:pt-1 flex items-center justify-between leading-none">
          <span className="font-mono-tabular text-[11px] sm:text-xs font-extrabold tracking-tight">
            {RANK_LABELS[card.rank]}
          </span>
          <SuitIcon suit={card.suit} className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
        </div>

        {!compactTopOnly && (
          <div className="flex-1 flex items-center justify-center">
            <SuitIcon
              suit={card.suit}
              className={cardW >= 60 ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-4 h-4 sm:w-5 sm:h-5'}
            />
          </div>
        )}

        {!compactTopOnly && cardW >= 54 && (
          <div className="px-1 pb-0.5 sm:px-1.5 sm:pb-1 flex items-center justify-between leading-none rotate-180">
            <span className="font-mono-tabular text-[10px] sm:text-xs font-extrabold">
              {RANK_LABELS[card.rank]}
            </span>
            <SuitIcon suit={card.suit} className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
          </div>
        )}
      </div>
    );
  };

  const renderCardBack = (extraClass = '') => (
    <div
      className={`w-full h-full rounded-lg sm:rounded-xl bg-[var(--md-tertiary)] dark:bg-[var(--md-surface-container-highest)] border border-[var(--md-tertiary)] flex items-center justify-center shadow-sm ${extraClass}`}
    >
      <div className="w-[74%] h-[78%] rounded-md border border-dashed border-[var(--md-outline)]/65 border-[var(--md-outline)]/65" />
    </div>
  );

  // Visible waste cards (up to 3 in draw3 mode)
  const visibleWaste =
    drawMode === 'draw3' ? game.waste.slice(-3) : game.waste.slice(-1);

  return (
    <div className="w-full h-full max-w-4xl mx-auto flex flex-col justify-between py-1 sm:py-2 px-2 sm:px-6 gap-1.5 sm:gap-2 overflow-hidden">
      {/* Top HUD & Action Strip */}
      <div className="shrink-0 flex items-center justify-between gap-2 py-1 border-b border-[var(--md-outline-variant)]/45">
        <div className="flex items-center gap-3 sm:gap-5">
          <div>
            <div className="text-[10px] sm:text-[11px] text-[var(--md-on-surface-variant)] leading-tight">
              Movimientos
            </div>
            <div className="font-mono-tabular text-sm sm:text-lg font-bold text-[var(--md-on-surface)] leading-tight">
              {game.moves}
            </div>
          </div>
          <div>
            <div className="text-[10px] sm:text-[11px] text-[var(--md-on-surface-variant)] leading-tight">
              Tiempo
            </div>
            <div className="font-mono-tabular text-sm sm:text-lg font-bold text-[var(--md-on-surface)] leading-tight">
              {formatTime(elapsedSec)}
            </div>
          </div>
          <div>
            <div className="text-[10px] sm:text-[11px] text-[var(--md-on-surface-variant)] leading-tight">
              Cartas
            </div>
            <div className="font-mono-tabular text-sm sm:text-lg font-bold text-[var(--md-on-surface)] leading-tight">
              {foundationCount}/52
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          {canAutoComplete && (
            <button
              type="button"
              onClick={() => {
                soundService.step();
                setAutoCompleting(true);
              }}
              className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-[11px] sm:text-xs font-bold animate-tile-pop"
            >
              Completar
            </button>
          )}
          <button
            type="button"
            disabled={undoStack.length === 0 || autoCompleting || isShuffling}
            onClick={handleUndo}
            aria-label="Deshacer movimiento"
            className="min-h-[34px] sm:min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)] flex items-center gap-1 disabled:opacity-35"
          >
            <IconUndo className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Deshacer</span>
          </button>
          <button
            type="button"
            disabled={isShuffling || isDealing || autoCompleting || isWon}
            onClick={handleHint}
            title={`Pista (${HINT_COST_XOIN} Xoin)`}
            className="min-h-[34px] sm:min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-[11px] sm:text-xs font-semibold text-[var(--md-on-surface)] font-mono-tabular disabled:opacity-35"
          >
            Pista ({HINT_COST_XOIN})
          </button>
          <button
            type="button"
            onClick={() => startNewDeal(true)}
            aria-label="Nueva partida"
            className="min-h-[34px] sm:min-h-[38px] px-2.5 rounded-xl border border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)] text-xs font-semibold text-[var(--md-on-surface)] flex items-center gap-1"
          >
            <IconRefresh className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Nueva</span>
          </button>
        </div>
      </div>

      {/* Hint / Status Strip */}
      {hint && !isWon && (
        <div className="shrink-0 text-center text-[11px] font-semibold text-sky-700 dark:text-sky-300">
          Sugerencia: {hint.fromLabel}
        </div>
      )}

      {/* Main Board Stage */}
      <div ref={stageRef} className="relative flex-1 min-h-0 flex flex-col items-center justify-start pt-0.5 overflow-hidden">
        {isShuffling ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div className="absolute w-14 h-20 rounded-xl bg-[var(--md-tertiary)] dark:bg-[var(--md-surface-container-highest)] border-2 border-[var(--md-tertiary)] shadow-md animate-shuffle-left" />
              <div className="absolute w-14 h-20 rounded-xl bg-[var(--md-tertiary)] dark:bg-[var(--md-surface-container-highest)] border-2 border-[var(--md-tertiary)] shadow-md animate-shuffle-right" />
            </div>
            <p className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
              Barajando mazo de Solitario...
            </p>
          </div>
        ) : (
          <div className="flex flex-col" style={{ width: cardW * 7 + gap * 6, gap: Math.max(8, gap + 4) }}>
            {/* Row 1: Stock (0) + Waste (1) + Spacer (2) + 4 Foundations (3..6) */}
            <div className="grid grid-cols-7 items-center" style={{ gap }}>
              {/* Stock Pile */}
              <button
                type="button"
                onClick={handleStockClick}
                aria-label="Mazo para robar"
                style={{ width: cardW, height: cardH }}
                className={`relative rounded-lg sm:rounded-xl active:scale-[0.96] transition-transform ${
                  isHintSource({ source: 'stock' }) ? 'ring-2 ring-sky-400' : ''
                }`}
              >
                {game.stock.length > 0 ? (
                  <div className="relative w-full h-full">
                    {renderCardBack()}
                    <span className="absolute bottom-1 right-1 px-1 rounded bg-[var(--md-surface-container)]/90 font-mono-tabular text-[9px] font-bold text-[var(--md-on-surface)]">
                      {game.stock.length}
                    </span>
                  </div>
                ) : (
                  <div className="w-full h-full rounded-lg sm:rounded-xl border-2 border-dashed border-[var(--md-outline-variant)]/65 flex items-center justify-center text-[var(--md-on-surface-variant)]/75">
                    <IconRefresh className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                )}
              </button>

              {/* Waste Pile (with up to 3-card fan in draw3) */}
              <div className="relative col-span-2 flex items-center" style={{ height: cardH }}>
                {visibleWaste.length === 0 ? (
                  <div
                    style={{ width: cardW, height: cardH }}
                    className="rounded-lg sm:rounded-xl border border-dashed border-[var(--md-outline-variant)]/65"
                  />
                ) : (
                  visibleWaste.map((card, i) => {
                    const isTop = i === visibleWaste.length - 1;
                    const fanOffset = drawMode === 'draw3' ? i * Math.max(10, Math.round(cardW * 0.28)) : 0;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        disabled={!isTop}
                        onClick={isTop ? handleWasteClick : undefined}
                        style={{
                          width: cardW,
                          height: cardH,
                          left: fanOffset,
                          zIndex: i + 1,
                        }}
                        className={`absolute top-0 text-left transition-transform ${
                          isTop ? 'cursor-pointer active:scale-[0.97]' : 'pointer-events-none opacity-90'
                        }`}
                      >
                        {renderCardFace(
                          card,
                          isTop && isSelectedCard({ source: 'waste' }),
                          isTop && isHintSource({ source: 'waste' }),
                          false,
                          isTop ? 'animate-card-deal' : ''
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* 4 Foundation Piles */}
              {SUIT_ORDER.map((suit) => {
                const pile = game.foundations[suit];
                const top = pile.length > 0 ? pile[pile.length - 1] : null;
                const red = isRedSuit(suit);
                const isHintDest =
                  hint?.dest?.target === 'foundation' && hint.dest.suit === suit;
                return (
                  <button
                    key={suit}
                    type="button"
                    onClick={() => handleFoundationClick(suit)}
                    aria-label={`Fundación ${suit}`}
                    style={{ width: cardW, height: cardH }}
                    className={`relative rounded-lg sm:rounded-xl transition-transform active:scale-[0.96] ${
                      isHintDest ? 'ring-2 ring-sky-400' : ''
                    }`}
                  >
                    {top ? (
                      renderCardFace(
                        top,
                        isSelectedCard({ source: 'foundation', suit }),
                        isHintSource({ source: 'foundation', suit }),
                        false,
                        'animate-card-deal'
                      )
                    ) : (
                      <div
                        className={`w-full h-full rounded-lg sm:rounded-xl border border-dashed border-[var(--md-outline-variant)]/65 bg-[var(--md-surface-container-low)]/40 flex items-center justify-center ${
                          red
                            ? 'text-red-500/45 dark:text-red-400/40'
                            : 'text-[var(--md-on-surface-variant)]/45 text-[var(--md-on-surface-variant)]/40'
                        }`}
                      >
                        <SuitIcon suit={suit} className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Row 2: 7 Tableau Columns */}
            <div className="grid grid-cols-7 items-start" style={{ gap }}>
              {game.tableau.map((col, colIdx) => {
                const faceDownCount = col.filter((c) => !c.faceUp).length;
                const faceUpCount = col.length - faceDownCount;
                const maxOffsetSpan = Math.max(40, availTableauH - cardH);

                // Compute adaptive vertical overlap so column never overflows stage height
                let downStep = Math.max(7, Math.round(cardH * 0.14));
                let upStep = Math.max(17, Math.round(cardH * 0.27));
                const rawSpan = faceDownCount * downStep + Math.max(0, faceUpCount - 1) * upStep;
                if (rawSpan > maxOffsetSpan && rawSpan > 0) {
                  const scale = maxOffsetSpan / rawSpan;
                  downStep = Math.max(3, Math.floor(downStep * scale));
                  upStep = Math.max(10, Math.floor(upStep * scale));
                }

                let accTop = 0;
                const tops = col.map((c, idx) => {
                  const y = accTop;
                  if (idx < col.length - 1) {
                    accTop += c.faceUp ? upStep : downStep;
                  }
                  return y;
                });

                const colHeight = col.length > 0 ? accTop + cardH : cardH;
                const isHintDest =
                  hint?.dest?.target === 'tableau' && hint.dest.col === colIdx;

                return (
                  <div
                    key={colIdx}
                    className="relative"
                    style={{ width: cardW, height: Math.max(cardH, colHeight) }}
                  >
                    {col.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => handleEmptyTableauClick(colIdx)}
                        aria-label={`Columna ${colIdx + 1} vacía`}
                        style={{ width: cardW, height: cardH }}
                        className={`rounded-lg sm:rounded-xl border border-dashed flex items-center justify-center font-mono-tabular text-xs font-bold transition-colors ${
                          isHintDest
                            ? 'border-sky-500 ring-2 ring-sky-400 text-sky-500'
                            : 'border-[var(--md-outline-variant)]/65 text-[var(--md-on-surface-variant)]/80 dark:text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        K
                      </button>
                    ) : (
                      col.map((card, cardIdx) => {
                        const isTop = cardIdx === col.length - 1;
                        const selected = isSelectedCard({
                          source: 'tableau',
                          col: colIdx,
                          cardIndex: cardIdx,
                        });
                        const hinted = isHintSource({
                          source: 'tableau',
                          col: colIdx,
                          cardIndex: cardIdx,
                        });
                        const justFlipped = flippedIds.has(card.id);
                        const animStyle = isDealing
                          ? { animationDelay: `${colIdx * 30 + cardIdx * 18}ms` }
                          : undefined;

                        return (
                          <button
                            key={card.id}
                            type="button"
                            disabled={!card.faceUp}
                            onClick={() => handleTableauCardClick(colIdx, cardIdx)}
                            style={{
                              width: cardW,
                              height: cardH,
                              top: tops[cardIdx],
                              zIndex: cardIdx + 1,
                              ...animStyle,
                            }}
                            className={`absolute left-0 text-left ${
                              card.faceUp ? 'cursor-pointer' : 'cursor-default'
                            } ${isDealing ? 'animate-card-deal' : ''}`}
                          >
                            {card.faceUp
                              ? renderCardFace(
                                  card,
                                  selected,
                                  hinted || (isTop && isHintDest),
                                  !isTop,
                                  justFlipped ? 'animate-card-flip' : ''
                                )
                              : renderCardBack()}
                          </button>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Win Overlay */}
        {isWon && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[var(--md-surface-container-high)]/85 bg-[var(--md-surface)]/85 backdrop-blur-sm p-4">
            <div className="w-full max-w-xs rounded-2xl border border-[var(--md-outline-variant)]/45 bg-[var(--md-surface-container-low)] p-5 text-center shadow-xl space-y-3 animate-tile-pop">
              <div className="text-lg font-bold text-[var(--md-on-surface)]">
                ¡Solitario completado!
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-[var(--md-surface-container-high)]/80 p-2.5">
                  <div className="text-[var(--md-on-surface-variant)]">Movimientos</div>
                  <div className="font-mono-tabular text-base font-bold text-[var(--md-on-surface)]">
                    {game.moves}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--md-surface-container-high)]/80 p-2.5">
                  <div className="text-[var(--md-on-surface-variant)]">Tiempo</div>
                  <div className="font-mono-tabular text-base font-bold text-[var(--md-on-surface)]">
                    {formatTime(elapsedSec)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startNewDeal(true)}
                className="w-full min-h-[44px] rounded-xl bg-[var(--md-tertiary)] text-[var(--md-on-tertiary)] text-sm font-bold"
              >
                Nueva partida
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
