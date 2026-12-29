import { settleResolvingEvents } from './resolving-events'
import { settleCopies } from './event-copies'
import { synchronizeTurnActions } from './turn-actions'
import { messageController, messageSource, withEffectSource } from './effect-source'
import { discardOrphanedUpgrades } from './asset-upgrades'
import { settleSetAside } from './bonded'
import { observeDoom } from './doom-observation'
import { observePlayerCluePlacement } from './clue-observation'
import { settleStoredCards } from './stored-cards'
import { EngineError } from './errors'
import { settleBorrowedCards } from './borrowed-cards'
import { handle, settleAttachedTreacheries, settleDepartures, settleEmptyDecks } from './handlers'
import { settleShields } from './interrupts'
import { influenceBarred } from './isolation'
import { settleVictorySkills, settleMarks } from './test-outcomes'
import { prepareGame, type NewGameOptions } from './setup'
import { releaseOrphanedSeals } from './seals'
import { effectiveVitals, push } from './state'
import {
  activeEnemyBehavior,
  assetBehavior,
  playerCardBehavior,
  treacheryBehavior,
} from './content'
import type { GameState, Investigator, Message, PlayerInput } from './types'

/** Límite de seguridad contra bucles infinitos de mensajes. */
const MAX_STEPS = 100_000

/** Optional read-only presentation observer. It never becomes part of a saved game. */
export type EngineObserver = (before: GameState, message: Message, after: GameState) => void

/** Prepara la partida y avanza hasta la primera decisión de un jugador. */
export function createGame(options: NewGameOptions): GameState {
  return run(prepareGame(options))
}

/** Aplica la decisión de un jugador y avanza hasta la siguiente pregunta. */
export function applyInput(
  state: GameState,
  input: PlayerInput,
  observer?: EngineObserver,
): GameState {
  if (state.outcome) throw new EngineError('El escenario ha terminado')
  const pending = state.pending
  if (!pending) throw new EngineError('No hay ninguna pregunta pendiente')
  if (pending.investigator !== input.investigator) throw new EngineError('No es tu decisión')
  const choice = pending.question.choices[input.choice]
  if (!choice) throw new EngineError('Opción no válida')
  return run(push({ ...state, pending: null }, ...choice.then), observer)
}

/** Encola mensajes delante de la cola y avanza. Útil para efectos de escenario y tests. */
export function dispatch(state: GameState, ...messages: Message[]): GameState {
  if (state.pending) throw new EngineError('Hay una pregunta pendiente')
  return run(push(state, ...messages))
}

/**
 * Whether some card in play can lower health or sanity without damage (The Black Fan,
 * Dreams of R'lyeh). Asset and treachery maps are immutable, so the answer is cached per
 * map instead of being recomputed after every message (doc 100, O5).
 */
const assetVitals = new WeakMap<object, boolean>()
const treacheryVitals = new WeakMap<object, boolean>()
function dynamicVitals(state: GameState): boolean {
  let assets = assetVitals.get(state.assets)
  if (assets === undefined) {
    assets = Object.values(state.assets).some(
      (a) => typeof playerCardBehavior(a.code)?.ownerVitals === 'function',
    )
    assetVitals.set(state.assets, assets)
  }
  if (assets) return true
  let treacheries = treacheryVitals.get(state.treacheries)
  if (treacheries === undefined) {
    treacheries = Object.values(state.treacheries).some((t) => {
      const behavior = treacheryBehavior(t.code)
      return !!behavior?.healthModifier || !!behavior?.sanityModifier
    })
    treacheryVitals.set(state.treacheries, treacheries)
  }
  return treacheries
}

/** Keep up to date which investigators have their text box blank (Stubborn Detective). */
function settleBlankText(state: GameState): GameState {
  const blanking = Object.values(state.enemies).filter(
    (e) => activeEnemyBehavior(e)?.blanksInvestigator,
  )
  if (!blanking.length && !state.investigators.some((i) => i.textBlank)) return state
  const blank = (i: Investigator) =>
    !i.eliminated && blanking.some((e) => activeEnemyBehavior(e)?.blanksInvestigator?.(state, e, i))
  if (state.investigators.every((i) => !!i.textBlank === blank(i))) return state
  return {
    ...state,
    investigators: state.investigators.map((i) => {
      if (!!i.textBlank === blank(i)) return i
      const { textBlank: was, ...rest } = i
      return was ? rest : { ...rest, textBlank: true }
    }),
  }
}

/** Procesa la cola hasta vaciarla, hasta que haga falta una decisión o hasta el final. */
function run(initial: GameState, observer?: EngineObserver): GameState {
  let state = initial
  for (let steps = 0; !state.pending && !state.outcome && state.queue.length > 0; steps++) {
    if (steps >= MAX_STEPS) throw new EngineError('Demasiados mensajes: posible bucle')
    const [message, ...rest] = state.queue as [Message, ...Message[]]
    const before = state
    if (influenceBarred(state, message)) {
      state = { ...state, queue: rest }
      continue
    }
    // The game goes back as a whole: nothing entered or left play because of it.
    if (message.type === 'UndoAction') {
      state = handle({ ...state, queue: rest }, message)
      continue
    }
    state = synchronizeTurnActions(
      before,
      settleSetAside(
        before,
        releaseOrphanedSeals(
          discardOrphanedUpgrades(
            before,
            settleStoredCards(before, handle({ ...state, queue: rest }, message), message),
          ),
        ),
        message,
      ),
      message,
    )
    state = settleBlankText(settleShields(settleAttachedTreacheries(before, state)))
    state = settleEmptyDecks(before, settleDepartures(before, state, message))
    state = settleBorrowedCards(before, state, message)
    state = settleMarks(before, settleVictorySkills(before, state), message)
    state = settleResolvingEvents(before, settleCopies(before, state, message), message)
    const copyId = message.eventCopy
    if (copyId) {
      const previous = new Set(rest)
      const tag = (m: Message): Message =>
        m.type === 'PlayCard' ? m : { ...m, eventCopy: m.eventCopy ?? copyId }
      const visit = (v: unknown): unknown =>
        Array.isArray(v)
          ? v.map(visit)
          : v && typeof v === 'object'
            ? Object.fromEntries(
                Object.entries(v).map(([k, x]) => [
                  k,
                  k === 'then' && Array.isArray(x) ? x.map((m) => tag(m as Message)) : visit(x),
                ]),
              )
            : v
      state = {
        ...state,
        queue: state.queue.map((m) => (previous.has(m) ? m : tag(m))),
        ...(state.pending && state.pending !== before.pending
          ? { pending: visit(state.pending) as NonNullable<GameState['pending']> }
          : {}),
      }
    }
    if (before.assets !== state.assets) {
      for (const asset of Object.values(before.assets)) {
        if (state.assets[asset.id]) continue
        const effects = assetBehavior(before, asset)?.afterLeavingPlay?.(before, asset)
        if (effects?.length) state = push(state, ...effects)
      }
    }
    state = observeDoom(before, state)
    state = observePlayerCluePlacement(before, state, message)
    const source = messageSource(before, message)
    if (source) {
      const controller = messageController(message)
      const previous = new Set(rest)
      state = {
        ...state,
        queue: state.queue.map((m) =>
          previous.has(m) ? m : withEffectSource(m, source, controller),
        ),
        pending:
          state.pending && state.pending !== before.pending
            ? withEffectSource(state.pending, source, controller)
            : state.pending,
        log: state.log.map((entry, n) =>
          n < before.log.length
            ? entry
            : {
                ...entry,
                params: { source, ...entry.params },
              },
        ),
      }
    }
    // RR "Gain": clues gained from the pool or transferred also trigger forced abilities.
    const gainedClues = state.investigators.flatMap((i): Message[] => {
      const amount =
        i.clues - (before.investigators.find((old) => old.id === i.id)?.clues ?? i.clues)
      return amount > 0
        ? [{ type: 'Forced', trigger: { type: 'afterGainClues', investigator: i.id, amount } }]
        : []
    })
    if (gainedClues.length) state = push(state, ...gainedClues)
    // RR "Forced Abilities": a deck-empty condition resolves before another draw reshuffles it.
    const emptied = state.investigators.filter(
      (i) =>
        !i.eliminated &&
        i.deck.length === 0 &&
        (before.investigators.find((old) => old.id === i.id)?.deck.length ?? 0) > 0,
    )
    if (emptied.length)
      state = push(
        state,
        ...emptied.map((i): Message => ({
          type: 'Forced',
          trigger: { type: 'deckEmptied', investigator: i.id },
        })),
      )
    if (
      Object.values(state.assets).some((a) => playerCardBehavior(a.code)?.observesHandAndDiscards)
    ) {
      const noticed: Message[] = state.investigators
        .filter(
          (i) =>
            !i.eliminated &&
            i.hand.length === 0 &&
            (before.investigators.find((old) => old.id === i.id)?.hand.length ?? 0) > 0,
        )
        .map((i) => ({ type: 'Forced', trigger: { type: 'handEmptied', investigator: i.id } }))
      const gone =
        (message.type === 'DiscardTreachery' &&
          before.treacheries[message.treachery] &&
          !before.treacheries[message.treachery]!.owner &&
          !state.treacheries[message.treachery]) ||
        (message.type === 'DiscardEnemy' &&
          before.enemies[message.enemy] &&
          !before.enemies[message.enemy]!.owner &&
          !state.enemies[message.enemy])
      if (gone && message.effectController)
        noticed.push({
          type: 'Forced',
          trigger: { type: 'discardedFromPlay', investigator: message.effectController },
        })
      if (noticed.length) state = push(state, ...noticed)
    }
    if (state.encounterDiscard !== before.encounterDiscard) {
      const previous = new Map<unknown, number>()
      for (const card of before.encounterDiscard) previous.set(card, (previous.get(card) ?? 0) + 1)
      const discarded: Message[] = []
      for (const card of state.encounterDiscard) {
        const count = previous.get(card) ?? 0
        if (count) previous.set(card, count - 1)
        else
          discarded.push({
            type: 'Forced',
            trigger: {
              type: 'encounterCardDiscarded',
              card,
              ...('investigator' in message && typeof message.investigator === 'string'
                ? { investigator: message.investigator }
                : {}),
            },
          })
      }
      if (discarded.length) state = push(state, ...discarded)
    }
    // RR Defeat: health or sanity that drops without new damage can defeat (The Black Fan,
    // or a treachery entering the threat area such as Dreams of R'lyeh).
    if (dynamicVitals(before) || dynamicVitals(state)) {
      const lowered = state.investigators.filter((i) => {
        const old = before.investigators.find((o) => o.id === i.id)
        if (!old || i.eliminated) return false
        const [now, then] = [effectiveVitals(state, i), effectiveVitals(before, old)]
        return now.health < then.health || now.sanity < then.sanity
      })
      if (lowered.length)
        state = push(
          state,
          ...lowered.map((i): Message => ({ type: 'CheckDefeat', investigator: i.id })),
        )
    }
    observer?.(before, message, state)
  }
  return state
}
