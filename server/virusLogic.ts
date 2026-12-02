import type {
  SeatIndex,
  VirusActionPayload,
  VirusCardDTO,
  VirusColor,
  VirusOrganSlotDTO,
  VirusTreatmentId,
} from './types.ts';

export const VIRUS_COLOR_LABELS: Record<VirusColor, string> = {
  red: 'Corazón',
  blue: 'Cerebro',
  green: 'Estómago',
  yellow: 'Hueso',
  multi: 'Comodín',
};

const TREATMENT_TITLES: Record<VirusTreatmentId, string> = {
  transplant: 'Trasplante',
  thief: 'Ladrón de órganos',
  contagion: 'Contagio',
  latex: 'Guante de látex',
  medical_error: 'Error médico',
};

export function createVirusDeck(): VirusCardDTO[] {
  const deck: VirusCardDTO[] = [];
  let seq = 1;
  const push = (
    kind: VirusCardDTO['kind'],
    color: VirusColor,
    title: string,
    treatment?: VirusTreatmentId
  ) => {
    deck.push({ id: `v-${seq++}`, kind, color, title, treatment });
  };

  const organSpecs: [VirusColor, number][] = [
    ['red', 5],
    ['blue', 5],
    ['green', 5],
    ['yellow', 5],
    ['multi', 1],
  ];
  for (const [color, count] of organSpecs) {
    for (let i = 0; i < count; i++) push('organ', color, VIRUS_COLOR_LABELS[color]);
  }

  const virusSpecs: [VirusColor, number][] = [
    ['red', 4],
    ['blue', 4],
    ['green', 4],
    ['yellow', 4],
    ['multi', 1],
  ];
  for (const [color, count] of virusSpecs) {
    for (let i = 0; i < count; i++) {
      push('virus', color, color === 'multi' ? 'Virus comodín' : `Virus ${VIRUS_COLOR_LABELS[color].toLowerCase()}`);
    }
  }

  const medSpecs: [VirusColor, number][] = [
    ['red', 4],
    ['blue', 4],
    ['green', 4],
    ['yellow', 4],
    ['multi', 4],
  ];
  for (const [color, count] of medSpecs) {
    for (let i = 0; i < count; i++) {
      push(
        'medicine',
        color,
        color === 'multi' ? 'Vacuna comodín' : `Vacuna ${VIRUS_COLOR_LABELS[color].toLowerCase()}`
      );
    }
  }

  const treatmentSpecs: [VirusTreatmentId, number][] = [
    ['transplant', 3],
    ['thief', 3],
    ['contagion', 2],
    ['latex', 1],
    ['medical_error', 1],
  ];
  for (const [tr, count] of treatmentSpecs) {
    for (let i = 0; i < count; i++) push('treatment', 'multi', TREATMENT_TITLES[tr], tr);
  }

  return shuffleVirusCards(deck);
}

export function shuffleVirusCards(cards: VirusCardDTO[]): VirusCardDTO[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function isOrganHealthy(slot: VirusOrganSlotDTO): boolean {
  return !slot.modifiers.some((m) => m.kind === 'virus');
}

export function isOrganImmunized(slot: VirusOrganSlotDTO): boolean {
  return slot.modifiers.filter((m) => m.kind === 'medicine').length >= 2;
}

export function isOrganInfected(slot: VirusOrganSlotDTO): boolean {
  return slot.modifiers.some((m) => m.kind === 'virus');
}

export function isColorCompatible(cardColor: VirusColor, organColor: VirusColor): boolean {
  return cardColor === 'multi' || organColor === 'multi' || cardColor === organColor;
}

export function hasColorInBody(body: VirusOrganSlotDTO[], color: VirusColor, excludeSlotId?: string): boolean {
  return body.some((s) => s.slotId !== excludeSlotId && s.organ.color === color);
}

export function countHealthyOrgans(body: VirusOrganSlotDTO[]): number {
  const seen = new Set<VirusColor>();
  for (const slot of body) {
    if (isOrganHealthy(slot)) seen.add(slot.organ.color);
  }
  return seen.size;
}

export interface VirusEngineState {
  hands: [VirusCardDTO[], VirusCardDTO[], VirusCardDTO[], VirusCardDTO[]];
  bodies: [VirusOrganSlotDTO[], VirusOrganSlotDTO[], VirusOrganSlotDTO[], VirusOrganSlotDTO[]];
  active: [boolean, boolean, boolean, boolean];
  deck: VirusCardDTO[];
  discard: VirusCardDTO[];
  slotSeq: number;
}

function drawFromEngine(state: VirusEngineState, count: number): VirusCardDTO[] {
  const drawn: VirusCardDTO[] = [];
  for (let i = 0; i < count; i++) {
    if (state.deck.length === 0 && state.discard.length > 0) {
      state.deck = shuffleVirusCards(state.discard);
      state.discard = [];
    }
    const next = state.deck.shift();
    if (next) drawn.push(next);
  }
  return drawn;
}

function refillHand(state: VirusEngineState, seat: SeatIndex): void {
  const needed = Math.max(0, 3 - state.hands[seat].length);
  if (needed > 0) {
    state.hands[seat].push(...drawFromEngine(state, needed));
  }
}

function getOtherActiveSeats(state: VirusEngineState, seat: SeatIndex): SeatIndex[] {
  return ([0, 1, 2, 3] as SeatIndex[]).filter((idx) => idx !== seat && state.active[idx]);
}

function findOwnerOfSlot(
  state: VirusEngineState,
  slotId: string | undefined,
  preferredSeat?: SeatIndex
): { seat: SeatIndex; index: number } | null {
  if (!slotId) return null;
  if (preferredSeat !== undefined && state.active[preferredSeat]) {
    const idx = state.bodies[preferredSeat].findIndex((s) => s.slotId === slotId);
    if (idx >= 0) return { seat: preferredSeat, index: idx };
  }
  for (const idxSeat of [0, 1, 2, 3] as SeatIndex[]) {
    if (!state.active[idxSeat]) continue;
    const idx = state.bodies[idxSeat].findIndex((s) => s.slotId === slotId);
    if (idx >= 0) return { seat: idxSeat, index: idx };
  }
  return null;
}

export function applyVirusAction(
  state: VirusEngineState,
  seat: SeatIndex,
  payload: VirusActionPayload
): { ok: boolean; error?: string; actionText: string; winnerSeat: SeatIndex | null } {
  if (!state.active[seat]) {
    return { ok: false, error: 'Jugador inactivo.', actionText: '', winnerSeat: null };
  }
  const hand = state.hands[seat];
  const playerLabel = `J${seat + 1}`;
  const activeRivals = getOtherActiveSeats(state, seat);

  if (payload.mode === 'discard') {
    if (hand.length === 0 && payload.cardIds.length === 0) {
      refillHand(state, seat);
      return {
        ok: true,
        actionText: `${playerLabel} repone 3 cartas tras el Guante de látex`,
        winnerSeat: null,
      };
    }
    if (!Array.isArray(payload.cardIds) || payload.cardIds.length < 1 || payload.cardIds.length > 3) {
      return { ok: false, error: 'Selecciona entre 1 y 3 cartas para descartar.', actionText: '', winnerSeat: null };
    }
    const idSet = new Set(payload.cardIds);
    const removed = hand.filter((c) => idSet.has(c.id));
    if (removed.length !== payload.cardIds.length) {
      return { ok: false, error: 'Cartas inválidas para descartar.', actionText: '', winnerSeat: null };
    }
    state.hands[seat] = hand.filter((c) => !idSet.has(c.id));
    state.discard.push(...removed);
    refillHand(state, seat);
    return {
      ok: true,
      actionText: `${playerLabel} descartó ${removed.length} ${removed.length === 1 ? 'carta' : 'cartas'}`,
      winnerSeat: null,
    };
  }

  const cardIdx = hand.findIndex((c) => c.id === payload.cardId);
  if (cardIdx < 0) {
    return { ok: false, error: 'Carta no encontrada en tu mano.', actionText: '', winnerSeat: null };
  }
  const card = hand[cardIdx];

  if (payload.mode === 'play_organ') {
    if (card.kind !== 'organ') {
      return { ok: false, error: 'Esa carta no es un órgano.', actionText: '', winnerSeat: null };
    }
    if (hasColorInBody(state.bodies[seat], card.color)) {
      return { ok: false, error: 'Ya tienes ese órgano en tu cuerpo.', actionText: '', winnerSeat: null };
    }
    state.hands[seat].splice(cardIdx, 1);
    state.slotSeq += 1;
    state.bodies[seat].push({
      slotId: `slot-${state.slotSeq}`,
      organ: card,
      modifiers: [],
    });
    refillHand(state, seat);
    const won = countHealthyOrgans(state.bodies[seat]) >= 4;
    return {
      ok: true,
      actionText: `${playerLabel} colocó ${card.title}`,
      winnerSeat: won ? seat : null,
    };
  }

  if (payload.mode === 'play_modifier') {
    if (card.kind !== 'virus' && card.kind !== 'medicine') {
      return { ok: false, error: 'Esa carta no es virus ni vacuna.', actionText: '', winnerSeat: null };
    }
    const targetSeat = payload.targetSeat;
    if (!state.active[targetSeat]) {
      return { ok: false, error: 'Jugador objetivo inactivo.', actionText: '', winnerSeat: null };
    }
    const targetBody = state.bodies[targetSeat];
    const slotIdx = targetBody.findIndex((s) => s.slotId === payload.targetSlotId);
    if (slotIdx < 0) {
      return { ok: false, error: 'Órgano objetivo no encontrado.', actionText: '', winnerSeat: null };
    }
    const slot = targetBody[slotIdx];
    if (!isColorCompatible(card.color, slot.organ.color)) {
      return { ok: false, error: 'Color incompatible con ese órgano.', actionText: '', winnerSeat: null };
    }
    if (isOrganImmunized(slot)) {
      return { ok: false, error: 'Ese órgano ya está inmunizado.', actionText: '', winnerSeat: null };
    }

    let actionText = '';
    if (card.kind === 'virus') {
      if (targetSeat === seat) {
        return { ok: false, error: 'No puedes infectar tus propios órganos.', actionText: '', winnerSeat: null };
      }
      const medIdx = slot.modifiers.findIndex((m) => m.kind === 'medicine');
      const virusIdx = slot.modifiers.findIndex((m) => m.kind === 'virus');
      state.hands[seat].splice(cardIdx, 1);

      if (medIdx >= 0) {
        const [removedMed] = slot.modifiers.splice(medIdx, 1);
        state.discard.push(removedMed, card);
        actionText = `${playerLabel} anuló la vacuna de ${slot.organ.title} (J${targetSeat + 1})`;
      } else if (virusIdx >= 0) {
        const removed = targetBody.splice(slotIdx, 1)[0];
        state.discard.push(removed.organ, ...removed.modifiers, card);
        actionText = `${playerLabel} extirpó ${slot.organ.title} de J${targetSeat + 1}`;
      } else {
        slot.modifiers.push(card);
        actionText = `${playerLabel} infectó ${slot.organ.title} de J${targetSeat + 1}`;
      }
    } else {
      if (targetSeat !== seat) {
        return { ok: false, error: 'Solo puedes vacunar tus propios órganos.', actionText: '', winnerSeat: null };
      }
      const virusIdx = slot.modifiers.findIndex((m) => m.kind === 'virus');
      state.hands[seat].splice(cardIdx, 1);

      if (virusIdx >= 0) {
        const [removedVirus] = slot.modifiers.splice(virusIdx, 1);
        state.discard.push(removedVirus, card);
        actionText = `${playerLabel} curó su ${slot.organ.title}`;
      } else {
        slot.modifiers.push(card);
        const nowImmune = isOrganImmunized(slot);
        actionText = nowImmune
          ? `${playerLabel} inmunizó ${slot.organ.title}`
          : `${playerLabel} vacunó ${slot.organ.title}`;
      }
    }

    refillHand(state, seat);
    const won = countHealthyOrgans(state.bodies[seat]) >= 4;
    return {
      ok: true,
      actionText,
      winnerSeat: won ? seat : null,
    };
  }

  // Treatment cards
  if (card.kind !== 'treatment' || !card.treatment) {
    return { ok: false, error: 'Esa carta no es un tratamiento.', actionText: '', winnerSeat: null };
  }

  let actionText = '';
  const tr = card.treatment;

  if (tr === 'transplant') {
    const first = findOwnerOfSlot(state, payload.ownSlotId, payload.sourceSeat ?? seat);
    const second = findOwnerOfSlot(state, payload.rivalSlotId, payload.targetSeat);
    if (!first || !second || first.seat === second.seat) {
      return {
        ok: false,
        error: 'Elige dos órganos de jugadores distintos para trasplantar.',
        actionText: '',
        winnerSeat: null,
      };
    }
    const slotA = state.bodies[first.seat][first.index];
    const slotB = state.bodies[second.seat][second.index];
    if (isOrganImmunized(slotA) || isOrganImmunized(slotB)) {
      return { ok: false, error: 'Los órganos inmunizados no se pueden trasplantar.', actionText: '', winnerSeat: null };
    }
    if (
      hasColorInBody(state.bodies[first.seat], slotB.organ.color, slotA.slotId) ||
      hasColorInBody(state.bodies[second.seat], slotA.organ.color, slotB.slotId)
    ) {
      return { ok: false, error: 'El trasplante duplicaría un color en uno de los cuerpos.', actionText: '', winnerSeat: null };
    }
    state.bodies[first.seat][first.index] = slotB;
    state.bodies[second.seat][second.index] = slotA;
    state.hands[seat].splice(cardIdx, 1);
    state.discard.push(card);
    actionText = `${playerLabel} trasplantó ${slotA.organ.title} (J${first.seat + 1}) ↔ ${slotB.organ.title} (J${second.seat + 1})`;
  } else if (tr === 'thief') {
    const found = findOwnerOfSlot(state, payload.rivalSlotId, payload.targetSeat);
    if (!found || found.seat === seat) {
      return { ok: false, error: 'Selecciona el órgano de un rival que deseas robar.', actionText: '', winnerSeat: null };
    }
    const rivalSlot = state.bodies[found.seat][found.index];
    if (isOrganImmunized(rivalSlot)) {
      return { ok: false, error: 'No puedes robar un órgano inmunizado.', actionText: '', winnerSeat: null };
    }
    if (hasColorInBody(state.bodies[seat], rivalSlot.organ.color)) {
      return { ok: false, error: 'Ya tienes un órgano de ese color en tu cuerpo.', actionText: '', winnerSeat: null };
    }
    state.bodies[found.seat].splice(found.index, 1);
    state.bodies[seat].push(rivalSlot);
    state.hands[seat].splice(cardIdx, 1);
    state.discard.push(card);
    actionText = `${playerLabel} robó ${rivalSlot.organ.title} a J${found.seat + 1}`;
  } else if (tr === 'contagion') {
    const moves = payload.moves || [];
    if (moves.length === 0) {
      return { ok: false, error: 'Selecciona al menos un virus propio y un órgano libre rival.', actionText: '', winnerSeat: null };
    }
    const usedOwn = new Set<string>();
    const usedRival = new Set<string>();
    const resolvedMoves: { ownSlot: VirusOrganSlotDTO; rivalSlot: VirusOrganSlotDTO }[] = [];

    for (const mv of moves) {
      if (usedOwn.has(mv.fromOwnSlotId) || usedRival.has(mv.toRivalSlotId)) {
        return { ok: false, error: 'Movimiento de contagio repetido.', actionText: '', winnerSeat: null };
      }
      const ownSlot = state.bodies[seat].find((s) => s.slotId === mv.fromOwnSlotId);
      const foundRival = findOwnerOfSlot(state, mv.toRivalSlotId, mv.toRivalSeat ?? payload.targetSeat);
      if (!ownSlot || !foundRival || foundRival.seat === seat) {
        return { ok: false, error: 'Órgano no encontrado para Contagio.', actionText: '', winnerSeat: null };
      }
      const rivalSlot = state.bodies[foundRival.seat][foundRival.index];
      const ownVirus = ownSlot.modifiers.find((m) => m.kind === 'virus');
      if (!ownVirus) {
        return { ok: false, error: 'Ese órgano propio no tiene ningún virus.', actionText: '', winnerSeat: null };
      }
      if (rivalSlot.modifiers.length > 0) {
        return { ok: false, error: 'Contagio solo puede infectar órganos rivales libres.', actionText: '', winnerSeat: null };
      }
      if (!isColorCompatible(ownVirus.color, rivalSlot.organ.color)) {
        return { ok: false, error: 'El virus no es compatible con ese órgano rival.', actionText: '', winnerSeat: null };
      }
      usedOwn.add(mv.fromOwnSlotId);
      usedRival.add(mv.toRivalSlotId);
      resolvedMoves.push({ ownSlot, rivalSlot });
    }
    for (const { ownSlot, rivalSlot } of resolvedMoves) {
      const vIdx = ownSlot.modifiers.findIndex((m) => m.kind === 'virus');
      const [virusCard] = ownSlot.modifiers.splice(vIdx, 1);
      rivalSlot.modifiers.push(virusCard);
    }
    state.hands[seat].splice(cardIdx, 1);
    state.discard.push(card);
    actionText = `${playerLabel} usó Contagio (${moves.length} virus)`;
  } else if (tr === 'latex') {
    for (const rSeat of activeRivals) {
      const discarded = state.hands[rSeat];
      state.hands[rSeat] = [];
      state.discard.push(...discarded);
    }
    state.hands[seat].splice(cardIdx, 1);
    state.discard.push(card);
    actionText = `${playerLabel} usó Guante de látex: los rivales descartan su mano`;
  } else if (tr === 'medical_error') {
    const targetSeat = payload.targetSeat ?? (activeRivals.length === 1 ? activeRivals[0] : undefined);
    if (targetSeat === undefined || targetSeat === seat || !state.active[targetSeat]) {
      return { ok: false, error: 'Selecciona el jugador con el que intercambiar tu cuerpo.', actionText: '', winnerSeat: null };
    }
    const tmp = state.bodies[seat];
    state.bodies[seat] = state.bodies[targetSeat];
    state.bodies[targetSeat] = tmp;
    state.hands[seat].splice(cardIdx, 1);
    state.discard.push(card);
    actionText = `${playerLabel} usó Error médico e intercambió cuerpo con J${targetSeat + 1}`;
  }

  refillHand(state, seat);
  // Check if anyone reached 4 healthy organs (e.g., after Transplant / Medical Error)
  let winnerSeat: SeatIndex | null = null;
  if (countHealthyOrgans(state.bodies[seat]) >= 4) {
    winnerSeat = seat;
  } else {
    for (const rSeat of activeRivals) {
      if (countHealthyOrgans(state.bodies[rSeat]) >= 4) {
        winnerSeat = rSeat;
        break;
      }
    }
  }

  return { ok: true, actionText, winnerSeat };
}

