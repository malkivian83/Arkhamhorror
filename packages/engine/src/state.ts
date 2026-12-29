import {
  activeEnemyBehavior,
  frontBehavior,
  assetBehavior,
  assetOwnerVitals,
  playerCardBehavior,
  playerCardDef,
  scenarioBehavior,
  activeTreacheryBehavior,
} from './content'
import { EngineError } from './errors'
import { skillValueFor } from './handlers'
import type {
  Asset,
  Agenda,
  CardCode,
  Enemy,
  EnemyCard,
  EnemyId,
  EnemyKeyword,
  EnemyModifier,
  LocationAttachment,
  GameState,
  Investigator,
  InvestigatorId,
  Location,
  LocationId,
  Message,
  PlacedAsset,
  Prey,
  SkillTestKind,
  SkillType,
} from './types'

/** A repeated turn in the same round has a distinct event position; no new state field is needed. */
export const turnStartedAt = (state: GameState): number =>
  state.log.findLastIndex((entry) => entry.key === 'log.step.turnBegins')

/**
 * FAQ 2.4 (July 2025), Plan of Action and Quick Learner: during an actual investigator turn,
 * 'early' until its first action resolves, 'late' from its third action on, 'middle' between.
 * A temporary action still occurs during the actual turn: the action enclosing it counts.
 */
export function turnActionTiming(
  s: GameState,
  investigator?: InvestigatorId,
): 'early' | 'middle' | 'late' | null {
  const root = s.immediateActions?.[0]
  const turn = root ? (root.endedTurn ? null : root.activeTurn) : s.activeTurn
  if (s.phase !== 'investigation' || !turn || (investigator && turn !== investigator)) return null
  const pending = s.queue.filter(
    (m) =>
      m.type === 'CompleteAction' &&
      m.investigator === turn &&
      m.phase === s.phase &&
      m.round === s.round,
  ).length
  const completed = Math.max(0, (getInvestigator(s, turn).actionsTaken ?? 0) - pending)
  if (completed === 0) return 'early'
  if (completed === 1 || (completed === 2 && pending === 0)) return 'middle'
  return 'late'
}
/** Actions lost outside their own turn (and any "as if" action of theirs) count for the next. */
export const losesNextTurnActions = (s: GameState, by: InvestigatorId) =>
  !s.immediateActions?.length && turnActionTiming(s, by) === null
/** Temporary "as if" actions do not create or extend the actual turn. */
export const currentTurnSkillEffect = (s: GameState, by: InvestigatorId) => {
  const effect = getInvestigator(s, by).turnSkillEffect
  return effect?.turn === turnStartedAt(s) && turnActionTiming(s, by) !== null ? effect : undefined
}

/** Their turn this round is in progress or has not begun yet (Stella Clark). */
export function turnAheadThisRound(state: GameState, id: InvestigatorId): boolean {
  const investigator = state.investigators.find((i) => i.id === id)
  if (!investigator || investigator.eliminated) return false
  if (state.activeTurn === id) return true
  return state.phase === 'mythos' || (state.phase === 'investigation' && !investigator.turnTaken)
}

/** RR: Cannot overrides all ready effects, including upkeep. */
export const assetsCannotReady = (state: GameState, owner: InvestigatorId): boolean =>
  Object.values(state.treacheries).some(
    (t) =>
      t.placement.type === 'threatArea' &&
      t.placement.investigator === owner &&
      activeTreacheryBehavior(state, t)?.blocksAssetReady,
  )

/** Inserta mensajes delante de la cola (se procesan antes que lo ya encolado). */
export function push(state: GameState, ...messages: Message[]): GameState {
  return { ...state, queue: [...messages, ...state.queue] }
}

export function getInvestigator(state: GameState, id: InvestigatorId): Investigator {
  const investigator = state.investigators.find((i) => i.id === id)
  if (!investigator) throw new EngineError(`Investigador desconocido: ${id}`)
  return investigator
}

/** FAQ 1.28: clues on controlled player cards may be spent as the investigator's clues. */
/** Clues available for costs, respecting scenario restrictions. */
export function spendableClues(state: GameState, id: InvestigatorId): number {
  return scenarioBehavior(state.scenarioId)?.cannotSpendClues?.(state, id)
    ? 0
    : controlledClues(state, id)
}
export function controlledClues(state: GameState, id: InvestigatorId): number {
  return (
    getInvestigator(state, id).clues +
    Object.values(state.assets)
      .filter((a) => a.owner === id)
      .reduce((n, a) => n + (a.clues ?? 0), 0)
  )
}

export function getLocation(state: GameState, id: LocationId): Location {
  const location = state.locations[id]
  if (!location) throw new EngineError(`Lugar desconocido: ${id}`)
  return location
}

/** Printed health/sanity plus continuous modifiers; trauma still uses printed values. */
export function effectiveVitals(
  state: GameState,
  investigator: Investigator,
): { health: number; sanity: number } {
  const attached = Object.values(state.treacheries).filter(
    (t) => t.placement.type === 'threatArea' && t.placement.investigator === investigator.id,
  )
  const owned = Object.values(state.assets).filter((a) => a.owner === investigator.id)
  const fromAssets = (k: 'health' | 'sanity') =>
    owned.reduce((n, a) => n + (assetOwnerVitals(state, a)[k] ?? 0), 0)
  return {
    health: Math.max(
      0,
      investigator.health +
        attached.reduce((n, t) => n + (activeTreacheryBehavior(state, t)?.healthModifier ?? 0), 0) +
        fromAssets('health'),
    ),
    sanity: Math.max(
      0,
      investigator.sanity +
        attached.reduce((n, t) => n + (activeTreacheryBehavior(state, t)?.sanityModifier ?? 0), 0) +
        fromAssets('sanity'),
    ),
  }
}

/** Velo actual de una localización, con los modificadores de la ronda (nunca menos de 0). */
export function shroudOf(state: GameState, id: LocationId): number {
  const printed = getLocation(state, id)
  // A set value replaces the printed one; other modifiers still apply (The Skeleton Key).
  const set = Object.values(state.assets).find(
    (a) => a.atLocation === id && playerCardBehavior(a.code)?.setsShroud !== undefined,
  )
  const location = {
    ...printed,
    shroud: (set && playerCardBehavior(set.code)?.setsShroud) ?? printed.shroud,
  }
  const attached = Object.values(state.treacheries)
    // Unidas a este Lugar, o junto al plan con efecto en cada Lugar (Cieno e impurezas).
    .filter(
      (t) =>
        (t.placement.type === 'location' && t.placement.location === id) ||
        t.placement.type === 'agenda',
    )
    .reduce((sum, t) => sum + (activeTreacheryBehavior(state, t)?.shroudModifier ?? 0), 0)
  const scenario = scenarioBehavior(state.scenarioId)?.shroudModifier?.(state, location) ?? 0
  const fromAttachments = attachmentsAt(state, id).reduce(
    (sum, a) => sum + (playerCardBehavior(a.code)?.locationAttachmentShroud?.(state, a) ?? 0),
    0,
  )
  const temporary = (location.turnShroudModifiers ?? [])
    .filter((m) => m.turn === turnStartedAt(state) && turnActionTiming(state, m.owner) !== null)
    .reduce((sum, m) => sum + m.amount, 0)
  return Math.max(
    0,
    location.shroud +
      (location.shroudModifier ?? 0) +
      attached +
      scenario +
      temporary +
      fromAttachments,
  )
}

/**
 * Conexiones de las localizaciones con símbolo: una localización conecta con las
 * que muestran alguno de sus símbolos de conexión (según la cara que esté a la vista).
 */
export function recomputeConnections(state: GameState): GameState {
  const face = (l: Location) =>
    !l.revealed && l.unrevealed ? l.unrevealed : { symbol: l.symbol, connectsTo: l.connectsTo }
  const all = Object.values(state.locations)
  if (
    !state.grid &&
    !all.some((l) => l.symbol !== undefined || l.extraConnections?.length) &&
    !scenarioBehavior(state.scenarioId)?.connections
  )
    return state
  const gridAdjacent = scenarioBehavior(state.scenarioId)?.gridAdjacent
  const locations = { ...state.locations }
  for (const l of all) {
    // En la cuadrícula, la adyacencia se recalcula siempre (los Lugares se deslizan).
    const byGrid = state.grid
      ? all
          .filter((o) => o.id !== l.id && adjacentPositions(l.position, o.position))
          .filter((o) => gridAdjacent?.(state, l, o) ?? true)
          .map((o) => o.id)
      : []
    const bySymbol =
      l.symbol === undefined
        ? state.grid
          ? []
          : l.connections
        : all
            .filter(
              (o) => o.id !== l.id && (face(l).connectsTo ?? []).includes(face(o).symbol ?? ''),
            )
            .map((o) => o.id)
    const extra = [
      ...(l.extraConnections ?? []),
      ...(scenarioBehavior(state.scenarioId)?.connections?.(state, l) ?? []),
    ].filter((id) => id !== l.id && state.locations[id])
    locations[l.id] = { ...l, connections: [...new Set([...bySymbol, ...byGrid, ...extra])] }
  }
  return { ...state, locations }
}

/** Comparten un lado: misma columna y filas contiguas, o al revés (no en diagonal). */
export function adjacentPositions(a?: [number, number], b?: [number, number]): boolean {
  if (!a || !b) return false
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1
}

/** Lugares que comparten un lado con este en la cuadrícula, conectados o no. */
export function gridNeighbors(state: GameState, location: LocationId): Location[] {
  const self = state.locations[location]
  return Object.values(state.locations).filter(
    (o) => o.id !== location && adjacentPositions(self?.position, o.position),
  )
}

/** Espacios vacíos adyacentes a un Lugar de la cuadrícula, dentro de `bounds` si se dan. */
export function emptyAdjacentPositions(
  state: GameState,
  location: LocationId,
  bounds?: { columns: [number, number]; rows: [number, number] },
): [number, number][] {
  const position = state.locations[location]?.position
  if (!position) return []
  const taken = new Set(
    Object.values(state.locations).flatMap((l) => (l.position ? [l.position.join(',')] : [])),
  )
  const [c, r] = position
  return (
    [
      [c, r - 1],
      [c + 1, r],
      [c, r + 1],
      [c - 1, r],
    ] as [number, number][]
  ).filter(
    ([x, y]) =>
      !taken.has(`${x},${y}`) &&
      (!bounds ||
        (x >= bounds.columns[0] &&
          x <= bounds.columns[1] &&
          y >= bounds.rows[0] &&
          y <= bounds.rows[1])),
  )
}

/** Localización de un apoyo sin dueño (la del enemigo al que está vinculado, si es el caso). */
export function placedLocation(state: GameState, placed: PlacedAsset): LocationId | null {
  if (placed.placement.type === 'location') return placed.placement.location
  return state.enemies[placed.placement.enemy]?.location ?? null
}

/** RR Lasting effects: whether an enemy modifier is still in effect (lot 136). */
export function enemyModifierActive(state: GameState, m: EnemyModifier): boolean {
  if (m.round !== state.round) return false
  if (m.until === 'round') return true
  if (m.until === 'turn')
    return m.turn === turnStartedAt(state) && turnActionTiming(state, m.investigator) !== null
  return m.phase === state.phase
}

/** The enemy's temporary modifiers still in effect. */
export function activeEnemyModifiers(state: GameState, enemy: EnemyId): EnemyModifier[] {
  return (state.enemies[enemy]?.modifiers ?? []).filter((m) => enemyModifierActive(state, m))
}

/** Player events attached to a location (Miguel de la Cruz's Traps, Barricade…). */
export function attachmentsAt(state: GameState, location: LocationId): LocationAttachment[] {
  return Object.values(state.locationAttachments ?? {}).filter((a) => a.location === location)
}

/** Open Gate changes movement permissions without changing the enemy/location graph. */
export function movementConnections(state: GameState, location: LocationId): LocationId[] {
  return [
    ...new Set([
      ...(state.locations[location]?.connections ?? []),
      ...attachmentsAt(state, location).flatMap(
        (a) => playerCardBehavior(a.code)?.movementConnections?.(state, a) ?? [],
      ),
    ]),
  ].filter((id) => id !== location && !!state.locations[id])
}

export function physicalLocation(
  state: GameState,
  investigator: InvestigatorId,
): LocationId | null {
  const i = getInvestigator(state, investigator)
  return i.eliminated
    ? null
    : (state.asIfLocations?.find((f) => f.investigator === investigator)?.physical ?? i.location)
}

/** Read-only preview used to choose or price a physical movement during an as-if effect. */
export function physicalMovementState(state: GameState, investigator: InvestigatorId): GameState {
  const location = physicalLocation(state, investigator)
  if (!location || getInvestigator(state, investigator).location === location) return state
  const enemies = Object.fromEntries(
    Object.entries(state.enemies).map(([id, e]) => [
      id,
      e.engagedWith === investigator ? { ...e, location } : e,
    ]),
  )
  return { ...updateInvestigator(state, investigator, (i) => ({ ...i, location })), enemies }
}

/** Modificadores de las traiciones vinculadas a un enemigo (Llevado a la locura). */
function attachedModifiers(state: GameState, enemy: EnemyId) {
  const elite = (state.enemies[enemy]?.traits ?? []).includes('Elite')
  return [
    ...Object.values(state.treacheries)
      .filter((t) => t.placement.type === 'enemy' && t.placement.enemy === enemy)
      .flatMap((t) => {
        const behavior = activeTreacheryBehavior(state, t)
        const modifiers = behavior?.attachedEnemy
        return modifiers && !(elite && behavior?.attachedNonEliteOnly) ? [modifiers] : []
      }),
    ...(elite || !state.enemies[enemy]?.location
      ? []
      : attachmentsAt(state, state.enemies[enemy]!.location).flatMap(
          (a) => playerCardBehavior(a.code)?.locationAttachmentEnemyStats ?? [],
        )),
    ...activeEnemyModifiers(state, enemy),
  ]
}

/** Keywords gained from attachments on the enemy or on its location (Hiding Spot). */
function gainedKeywords(state: GameState, enemy: Enemy): EnemyKeyword[] {
  if ((enemy.traits ?? []).includes('Elite')) return []
  return attachmentsAt(state, enemy.location).flatMap(
    (a) => playerCardBehavior(a.code)?.locationAttachmentEnemyKeywords ?? [],
  )
}

/** Palabras clave que tiene ahora el enemigo (sin las que le quitan sus vinculadas). */
export function enemyHasKeyword(state: GameState, enemy: Enemy, keyword: EnemyKeyword): boolean {
  const test = state.skillTest
  const target =
    test &&
    (test.kind.type === 'fight' || test.kind.type === 'evade') &&
    test.kind.enemy === enemy.id
  const added = target && test.addedEnemyKeywords?.includes(keyword)
  const changed = scenarioBehavior(state.scenarioId)?.enemyKeyword?.(state, enemy, keyword)
  if (changed === false || (keyword === 'aloof' && enemy.ignoresAloof)) return false
  // "Ignore the aloof keyword for this attack" (Dirty Fighting).
  const immediate = state.immediateActions?.at(-1)?.rule
  if (keyword === 'aloof' && immediate?.ignoreAloof && immediate.enemy === enemy.id) return false
  if (changed === true) return true
  // Keywords gained until the end of the round (Pay Your Dues: aloof).
  const gained = (enemy.roundKeywords ?? []).some(
    (k) => k.keyword === keyword && k.round === state.round,
  )
  return (
    (enemy.keywords.includes(keyword) ||
      !!added ||
      gained ||
      gainedKeywords(state, enemy).includes(keyword) ||
      attachedModifiers(state, enemy.id).some((m) => 'gains' in m && m.gains?.includes(keyword))) &&
    !attachedModifiers(state, enemy.id).some((m) => m.loses?.includes(keyword))
  )
}

/** Combate o evasión del enemigo con sus vinculadas (sin los modificadores de escenario). */
export function attachedStat(state: GameState, enemy: EnemyId, stat: 'fight' | 'evade'): number {
  const base = state.enemies[enemy]?.[stat] ?? 0
  const temporary = activeEnemyModifiers(state, enemy)
  // Expose Weakness 3: "treat that enemy's fight value as if it were 0".
  const setTo = stat === 'fight' ? temporary.find((m) => m.fightSetTo !== undefined) : undefined
  if (setTo) return setTo.fightSetTo! - base
  return enemyStatDelta(base, attachedModifiers(state, enemy), stat)
}

/** Wither: "to a minimum of 1"; a reduction cannot lower a value already below it. */
function enemyStatDelta(
  base: number,
  modifiers: ReturnType<typeof attachedModifiers>,
  stat: 'fight' | 'evade' | 'health',
): number {
  let delta = 0
  for (const modifier of modifiers)
    if (!('minimum' in modifier) || typeof modifier.minimum !== 'number')
      delta += modifier[stat] ?? 0
  for (const modifier of modifiers)
    if ('minimum' in modifier && typeof modifier.minimum === 'number')
      delta += Math.max(modifier[stat] ?? 0, Math.min(0, modifier.minimum - base - delta))
  return delta
}

/** Salud máxima del enemigo con sus vinculadas. */
export function enemyMaxHealth(state: GameState, enemy: Enemy): number {
  const base =
    enemy.maxHealth +
    (activeEnemyBehavior(enemy)?.healthModifier?.(state, enemy) ?? 0) +
    (scenarioBehavior(state.scenarioId)?.enemyHealthModifier?.(state, enemy) ?? 0)
  return base + enemyStatDelta(base, attachedModifiers(state, enemy.id), 'health')
}

export function getEnemy(state: GameState, id: EnemyId): Enemy {
  const enemy = findEnemy(state, id)
  if (!enemy) throw new EngineError(`Enemigo desconocido: ${id}`)
  return enemy
}

const HAND_ENEMY = 'hand-enemy:'
/** An enemy hidden in hand, out of play, for a fight or an evasion. */
export const isHandEnemy = (id: EnemyId): boolean => id.startsWith(HAND_ENEMY)
/** The card in hand that enemy is. */
export function handEnemyCard(id: EnemyId): { investigator: InvestigatorId; code: CardCode } {
  const at = id.lastIndexOf(':')
  return { investigator: id.slice(HAND_ENEMY.length, at), code: id.slice(at + 1) }
}
/** Enemies hidden in that hand, treated as if they were at its owner's location. */
export function handEnemies(state: GameState, investigator: InvestigatorId): Enemy[] {
  const i = state.investigators.find((x) => x.id === investigator)
  if (!i || i.eliminated || i.location === null) return []
  const location = i.location
  return [...new Set(i.hand)].flatMap((code) => {
    const behavior = playerCardBehavior(code)
    return behavior?.hiddenInHand && behavior.enemy
      ? [
          {
            ...behavior.enemy,
            id: HAND_ENEMY + i.id + ':' + code,
            maxHealth: behavior.enemy.health,
            damageTaken: 0,
            location,
            engagedWith: null,
            exhausted: false,
            owner: i.id,
          },
        ]
      : []
  })
}

export function findEnemy(state: GameState, id: EnemyId): Enemy | undefined {
  if (isHandEnemy(id))
    return handEnemies(state, handEnemyCard(id).investigator).find((e) => e.id === id)
  return (
    state.enemies[id] ??
    scenarioBehavior(state.scenarioId)
      ?.attackableLocations?.(state)
      .find((e) => e.id === id)
  )
}

export function updateInvestigator(
  state: GameState,
  id: InvestigatorId,
  update: (investigator: Investigator) => Investigator,
): GameState {
  getInvestigator(state, id)
  return {
    ...state,
    investigators: state.investigators.map((i) => (i.id === id ? update(i) : i)),
  }
}

export function updateLocation(
  state: GameState,
  id: LocationId,
  update: (location: Location) => Location,
): GameState {
  return { ...state, locations: { ...state.locations, [id]: update(getLocation(state, id)) } }
}

export function updateEnemy(
  state: GameState,
  id: EnemyId,
  update: (enemy: Enemy) => Enemy,
): GameState {
  // It is not in play: nothing can be recorded on it.
  if (isHandEnemy(id)) return state
  return { ...state, enemies: { ...state.enemies, [id]: update(getEnemy(state, id)) } }
}

const PHASE_STARTS = ['InvestigationPhase', 'EnemyPhase', 'UpkeepPhase', 'EndOfRound']

/** The printed text of an enemy again on the card, with whatever it gained meanwhile. */
export function withPrintedText<E extends Enemy>(enemy: E): E {
  if (!enemy.blankedText) return enemy
  const { blankedText, ...rest } = enemy
  const { damage, horror, keywords, ...printed } = blankedText
  return {
    ...rest,
    ...printed,
    keywords: [...new Set([...keywords, ...enemy.keywords])],
    damage: enemy.damage + damage,
    horror: enemy.horror + horror,
  } as unknown as E
}

/** RR Blank: Mind Wipe lasts until the end of the phase. */
export function restoreEnemyTexts(state: GameState, message: Message['type']): GameState {
  if (!PHASE_STARTS.includes(message) || !Object.values(state.enemies).some((e) => e.blankedText))
    return state
  return {
    ...state,
    enemies: Object.fromEntries(
      Object.entries(state.enemies).map(([id, e]) => {
        const next = withPrintedText(e)
        return [
          id,
          e.blankedText?.keywords.includes('massive') ? { ...next, engagedWith: null } : next,
        ]
      }),
    ),
  }
}

export function removeEnemy(state: GameState, id: EnemyId): GameState {
  const { [id]: removed, ...rest } = state.enemies
  const next = { ...state, enemies: rest }
  const location = removed && state.locations[removed.location]
  if (!location || !removed.keys?.length) return next
  // RR Keys: las llaves de un enemigo que deja el juego quedan en su Lugar.
  return {
    ...next,
    locations: {
      ...state.locations,
      [location.id]: { ...location, keys: [...(location.keys ?? []), ...removed.keys] },
    },
  }
}

export function activeInvestigators(state: GameState): Investigator[] {
  return state.investigators.filter((i) => !i.eliminated)
}

/**
 * El investigador puede jugar, comprometer o activar capacidades de esta carta (Lola Hayes:
 * solo cartas neutrales o de su papel).
 */
export function cardAllowed(state: GameState, id: InvestigatorId, code: CardCode): boolean {
  const investigator = state.investigators.find((i) => i.id === id)
  if (!investigator) return true
  return frontBehavior(investigator)?.canUseCard?.(state, investigator, code) ?? true
}

/**
 * Cards the investigator may play as if they were in hand: the hand plus, with an asset
 * such as Wendy's Amulet, the topmost event of their discard pile.
 */
/** Physical discard without events whose effects are still resolving. */
export function actualDiscard(state: GameState, id: InvestigatorId): CardCode[] {
  const cards = [...getInvestigator(state, id).discard]
  for (const frame of [...(state.resolvingPlayerEvents ?? [])].reverse()) {
    if (frame.investigator !== id || !frame.provisional) continue
    const at = cards.lastIndexOf(frame.code)
    if (at >= 0) cards.splice(at, 1)
  }
  return cards
}

/** Cards that can currently be chosen to leave this physical discard pile. */
export function movableDiscard(state: GameState, id: InvestigatorId): CardCode[] {
  return discardLocked(state, id) ? [] : actualDiscard(state, id)
}

export function actualDiscardIndex(state: GameState, id: InvestigatorId, code: CardCode): number {
  const count = actualDiscard(state, id).filter((c) => c === code).length
  return (
    getInvestigator(state, id)
      .discard.map((c, n) => (c === code ? n : -1))
      .filter((n) => n >= 0)[count - 1] ?? -1
  )
}

/** RR Cannot: checked against current engagement, without persistent investigator flags. */
export function discardLocked(state: GameState, id: InvestigatorId): boolean {
  return engagedEnemies(state, id).some((enemy) => activeEnemyBehavior(enemy)?.locksEngagedDiscard)
}

/** Controlled assets that let their controller play this event from the discard pile. */
export function discardPlaySources(state: GameState, id: InvestigatorId, code: CardCode): Asset[] {
  if (
    playerCardDef(code)?.type !== 'event' ||
    discardLocked(state, id) ||
    !actualDiscard(state, id).includes(code)
  )
    return []
  return Object.values(state.assets).filter(
    (a) => a.owner === id && a.uses > 0 && !!assetBehavior(state, a)?.playsDiscardEvents?.(code),
  )
}

export function playableHand(state: GameState, id: InvestigatorId): CardCode[] {
  const investigator = state.investigators.find((i) => i.id === id)
  if (!investigator) return []
  const top = discardLocked(state, id) ? undefined : actualDiscard(state, id).at(-1)
  const fromDiscard =
    top !== undefined &&
    playerCardDef(top)?.type === 'event' &&
    Object.values(state.assets).some(
      (a) => a.owner === id && assetBehavior(state, a)?.playsTopDiscardEvent,
    )
  // Winging It: "you may play it from your discard pile" (any copy).
  const discarded = [
    ...new Set(
      actualDiscard(state, id).filter(
        (c) => !discardLocked(state, id) && playerCardBehavior(c)?.playableFromDiscard,
      ),
    ),
  ].filter((c) => !(fromDiscard && c === top))
  const stored = Object.values(state.assets).flatMap((a) =>
    a.owner === id &&
    assetBehavior(state, a)?.playsStoredCards &&
    !(assetBehavior(state, a)?.exhaustToPlayStored && a.exhausted) &&
    a.uses >= (assetBehavior(state, a)?.storedUseCost ?? 0)
      ? (a.storedCards ?? []).map((c) => c.code)
      : [],
  )
  const permitted = [...new Set(investigator.discard)].filter(
    (c) =>
      !(fromDiscard && c === top) &&
      !discarded.includes(c) &&
      discardPlaySources(state, id, c).length > 0,
  )
  return [
    ...investigator.hand,
    ...(state.market ?? []).map((c) => c.code),
    ...stored,
    ...(fromDiscard ? [top] : []),
    ...discarded,
    ...permitted,
  ]
}

/** Uses on assets that may pay for `code` as resources (Schoffner's Catalogue), by asset. */
export function usesAsResources(
  state: GameState,
  payer: InvestigatorId,
  code: CardCode,
): { asset: string; uses: number; by?: InvestigatorId }[] {
  const helpers = Object.values(state.assets).flatMap((a) => {
    const resources = state.investigators.find((i) => i.id === a.owner)?.resources ?? 0
    return a.owner !== payer &&
      resources > 0 &&
      assetBehavior(state, a)?.paysForOthers?.(state, a, payer, code)
      ? [{ asset: a.id, uses: resources, by: a.owner }]
      : []
  })
  const own = Object.values(state.assets)
    .filter(
      (a) =>
        a.uses > 0 &&
        (!!assetBehavior(state, a)?.usesAsResources?.(state, a, payer, code) ||
          Object.values(state.assets).some((source) =>
            assetBehavior(state, source)?.usesAsResourcesAura?.(state, source, a, payer, code),
          )),
    )
    .map((a) => ({ asset: a.id, uses: a.uses }))
  return [...own, ...helpers]
}

/** Wendy's Amulet: its controller's events go to the bottom of their deck, not the discard. */
export function eventsToDeckBottom(state: GameState, owner: InvestigatorId): boolean {
  return Object.values(state.assets).some(
    (a) => a.owner === owner && assetBehavior(state, a)?.eventsToDeckBottom,
  )
}

/** La carta es de esta clase o papel (las multiclase, de cualquiera de las suyas). */
export function cardOfRole(code: CardCode, role: string | undefined): boolean {
  const def = playerCardDef(code)
  return !!role && !!def && (def.classes ?? [def.class]).includes(role)
}

/** Planes en curso: el del mazo principal y, si lo hay, el del segundo mazo de Plan. */
export function currentAgendas(state: GameState): Agenda[] {
  const second = state.secondAgenda
  return [
    state.agendas[state.agendaIndex],
    ...(second ? [second.agendas[second.index]] : []),
  ].filter((a): a is Agenda => !!a)
}

/** Jefe elegido entre los activos; en partidas antiguas, el primero que siga en juego. */
export function leadInvestigator(state: GameState): Investigator | undefined {
  const active = activeInvestigators(state)
  return active.find((i) => i.id === state.leadInvestigatorId) ?? active[0]
}

export function investigatorsAt(state: GameState, location: LocationId): Investigator[] {
  return activeInvestigators(state).filter((i) => i.location === location)
}

export function enemiesAt(state: GameState, location: LocationId): Enemy[] {
  return Object.values(state.enemies).filter((e) => !e.global && e.location === location)
}

/** Objetivos de un combate. No usar para daño sin ataque, negociar o enfrentarse. */
export function fightEnemies(state: GameState, investigator: InvestigatorId): Enemy[] {
  const here = getInvestigator(state, investigator).location
  if (here === null) return []
  return [
    ...Object.values(state.enemies),
    ...(scenarioBehavior(state.scenarioId)?.attackableLocations?.(state) ?? []),
    ...handEnemies(state, investigator),
  ].filter((e) => (!e.global && e.location === here) || activeEnemyBehavior(e)?.fightFromAnywhere)
}

/** Enemies that investigator may attempt to evade: those engaged and those hidden in hand. */
export const evadeEnemies = (state: GameState, investigator: InvestigatorId): Enemy[] => [
  ...engagedEnemies(state, investigator),
  ...handEnemies(state, investigator),
]

/** RR Massive, printed or gained (Transmogrify). */
export function isMassive(state: GameState, enemy: Enemy | EnemyCard): boolean {
  return (
    enemy.keywords.includes('massive') ||
    ('id' in enemy &&
      Object.values(state.treacheries).some(
        (t) =>
          t.placement.type === 'enemy' &&
          t.placement.enemy === enemy.id &&
          activeTreacheryBehavior(state, t)?.attachedEnemy?.gains?.includes('massive'),
      ))
  )
}

export function engagedEnemies(state: GameState, investigator: InvestigatorId): Enemy[] {
  const owner = getInvestigator(state, investigator)
  if (owner.eliminated || owner.location === null || owner.etherealRound === state.round) return []
  // RR Massive: a ready enemy is engaged with every investigator at its location;
  // it stays at that location instead of entering any investigator's threat area.
  return Object.values(state.enemies).filter((e) =>
    isMassive(state, e)
      ? !e.exhausted &&
        e.location === owner.location &&
        !owner.engagementSuppression &&
        !activeEnemyModifiers(state, e.id).some((m) => m.cannotEngage === investigator)
      : e.engagedWith === investigator,
  )
}

/** Valor "por investigador": usa los investigadores que empezaron el escenario. */
export function perInvestigator(state: GameState, value: number, applies: boolean): number {
  return applies ? value * state.startingInvestigatorCount : value
}

export function newId(state: GameState, prefix: string): [string, GameState] {
  return [`${prefix}${state.nextId}`, { ...state, nextId: state.nextId + 1 }]
}

/**
 * Siguiente paso del camino más corto desde `from` hasta alguna localización
 * que cumpla `isTarget`. Devuelve `null` si ya está en un objetivo o no hay camino.
 * Con empate gana la primera conexión listada (decisión del investigador jefe por defecto).
 */
export function nextStepToward(
  state: GameState,
  from: LocationId,
  isTarget: (location: LocationId) => boolean,
): LocationId | null {
  if (isTarget(from)) return null
  const firstStep = new Map<LocationId, LocationId>()
  const visited = new Set<LocationId>([from])
  let frontier: LocationId[] = [from]
  while (frontier.length > 0) {
    const next: LocationId[] = []
    for (const current of frontier) {
      for (const neighbour of getLocation(state, current).connections) {
        if (visited.has(neighbour) || !state.locations[neighbour]) continue
        visited.add(neighbour)
        const step = current === from ? neighbour : (firstStep.get(current) as LocationId)
        if (isTarget(neighbour)) return step
        firstStep.set(neighbour, step)
        next.push(neighbour)
      }
    }
    frontier = next
  }
  return null
}

/** Net: a non-[[Elite]] enemy there cannot move or make attacks of opportunity. */
export const enemyHeld = (state: GameState, enemy: Enemy): boolean =>
  !(enemy.traits ?? []).includes('Elite') &&
  attachmentsAt(state, enemy.location).some((a) =>
    playerCardBehavior(a.code)?.locationAttachmentHoldsEnemies?.(state, a),
  )

/** Distancia (en conexiones) desde `from` a cada localización a la que se puede llegar. */
/** Conexiones por las que puede moverse un enemigo (las de todos y las propias del escenario). */
export function enemyNeighbours(
  state: GameState,
  location: LocationId,
  /** El enemigo que se mueve, si las conexiones del escenario dependen de él (Byakhee). */
  mover?: Enemy,
): LocationId[] {
  const extra = scenarioBehavior(state.scenarioId)?.enemyConnections?.(state, location, mover) ?? []
  const all = [...new Set([...(state.locations[location]?.connections ?? []), ...extra])]
  return mover ? all.filter((to) => !enemyBarredFrom(state, mover, to)) : all
}

/** Barricade: non-[[Elite]] enemies cannot move into the attached location. */
export function enemyBarredFrom(state: GameState, enemy: Enemy, location: LocationId): boolean {
  return (
    !(enemy.traits ?? []).includes('Elite') &&
    attachmentsAt(state, location).some(
      (a) => playerCardBehavior(a.code)?.locationAttachmentBarsEnemies,
    )
  )
}

export function distancesFrom(
  state: GameState,
  from: LocationId,
  /** Para el movimiento de un enemigo (incluye `enemyConnections` del escenario). */
  enemy: boolean | Enemy = false,
): Map<LocationId, number> {
  const distances = new Map<LocationId, number>([[from, 0]])
  let frontier: LocationId[] = [from]
  while (frontier.length > 0) {
    const next: LocationId[] = []
    for (const current of frontier) {
      for (const neighbour of enemy
        ? enemyNeighbours(state, current, enemy === true ? undefined : enemy)
        : (state.locations[current]?.connections ?? [])) {
        if (distances.has(neighbour) || !state.locations[neighbour]) continue
        distances.set(neighbour, (distances.get(current) ?? 0) + 1)
        next.push(neighbour)
      }
    }
    frontier = next
  }
  return distances
}

/** Sin tipo de prueba: solo cuentan los modificadores que valen siempre. */
const PREY_CHECK: SkillTestKind = {
  type: 'effect',
  source: 'prey',
  onSuccess: [],
  onFail: [],
  onFailEach: [],
}

/**
 * Los candidatos que mejor cumplen la presa de un enemigo (todos si no tiene
 * presa). Si quedan varios empatados, decide el jefe.
 */
export function bestByPrey(
  candidates: Investigator[],
  prey: Prey | undefined,
  state?: GameState,
): Investigator[] {
  if (!prey || candidates.length === 0) return candidates
  if (prey.type === 'onlyInvestigators')
    return candidates.filter((i) => prey.investigators.includes(i.id))
  if (prey.type === 'only') return candidates.filter((i) => i.id === prey.investigator)
  if (prey.type === 'onlyWithAsset')
    return candidates.filter((i) =>
      Object.values(state?.assets ?? {}).some((a) => a.owner === i.id && a.code === prey.code),
    )
  if (prey.type === 'bearer') return candidates
  if (prey.type === 'investigator') {
    const preferred = candidates.filter((i) => i.id === prey.investigator)
    return preferred.length ? preferred : candidates
  }
  // RR Modifiers: las comparaciones usan el valor con sus modificadores activos.
  const vitals = (i: Investigator) => (state ? effectiveVitals(state, i) : i)
  const skill = (i: Investigator, s: SkillType) =>
    state ? skillValueFor(state, i.id, s, PREY_CHECK) : i.skills[s]
  const value = (i: Investigator) =>
    prey.type === 'mostTreacheries'
      ? Object.values(state?.treacheries ?? {}).filter(
          (t) =>
            t.placement.type === 'threatArea' &&
            t.placement.investigator === i.id &&
            t.traits?.includes(prey.trait),
        ).length
      : prey.type === 'mostAssets'
        ? Object.values(state?.assets ?? {}).filter((a) => a.owner === i.id && a.code === prey.code)
            .length
        : prey.type === 'fewestCards'
          ? -i.hand.length -
            Object.values(state?.treacheries ?? {}).filter(
              (t) =>
                t.hidden && t.placement.type === 'threatArea' && t.placement.investigator === i.id,
            ).length
          : prey.type === 'mostResources'
            ? i.resources
            : prey.type === 'mostClues'
              ? i.clues
              : prey.type === 'mostHorror'
                ? i.horror
                : prey.type === 'mostRemainingSanity'
                  ? vitals(i).sanity - i.horror
                  : prey.type === 'lowestRemainingSanity'
                    ? i.horror - vitals(i).sanity
                    : prey.type === 'lowestRemainingHealth'
                      ? i.damage - vitals(i).health
                      : prey.type === 'highestSkill'
                        ? skill(i, prey.skill)
                        : -skill(i, prey.skill)
  const best = Math.max(...candidates.map(value))
  return candidates.filter((i) => value(i) === best)
}

/**
 * Reglamento, "Hunter": localizaciones conectadas a las que puede moverse un
 * cazador por el camino más corto hacia el investigador más cercano (el que
 * mejor cumpla su presa, si hay varios a la misma distancia). Vacío si ya hay un
 * investigador en su localización o no puede llegar a ninguno. Con varias
 * opciones, decide el jefe.
 */
export function huntingSteps(state: GameState, enemy: Enemy): LocationId[] {
  const distances = distancesFrom(state, enemy.location, enemy)
  const prey = scenarioBehavior(state.scenarioId)?.enemyPrey?.(state, enemy) ?? enemy.prey
  const active = activeInvestigators(state)
  // "Presa (solo X)": se mueve como si X fuera el único investigador en juego.
  const only =
    prey?.type === 'only'
      ? active.filter((i) => i.id === prey.investigator)
      : prey?.type === 'onlyInvestigators'
        ? active.filter((i) => prey.investigators.includes(i.id))
        : prey?.type === 'onlyWithAsset'
          ? bestByPrey(active, prey, state)
          : []
  const reachable = (
    prey?.type === 'onlyInvestigators' || prey?.type === 'onlyWithAsset'
      ? only
      : only.length
        ? only
        : active
  ).filter((i) => i.location !== null && distances.has(i.location))
  if (reachable.length === 0) return []
  const distance = (i: Investigator) => distances.get(i.location as LocationId) ?? 0
  const nearest = Math.min(...reachable.map(distance))
  if (nearest === 0) return []
  const closest = reachable.filter((i) => distance(i) === nearest)
  const preferred = bestByPrey(closest, prey, state)
  const targets = new Set((preferred.length ? preferred : closest).map((i) => i.location))
  return enemyNeighbours(state, enemy.location, enemy).filter((step) => {
    if (!state.locations[step]) return false
    const fromStep = distancesFrom(state, step, enemy)
    return [...targets].some((t) => fromStep.get(t as LocationId) === nearest - 1)
  })
}

/**
 * La localización más cercana (incluida `from`) que cumple `matches`, por
 * número de conexiones. Con empate, la primera encontrada (decide el jefe).
 */
export function nearestLocation(
  state: GameState,
  from: LocationId,
  matches: (location: LocationId) => boolean,
): LocationId | null {
  const visited = new Set<LocationId>([from])
  let frontier: LocationId[] = [from]
  while (frontier.length > 0) {
    const found = frontier.find(matches)
    if (found !== undefined) return found
    const next: LocationId[] = []
    for (const current of frontier) {
      for (const neighbour of getLocation(state, current).connections) {
        if (visited.has(neighbour) || !state.locations[neighbour]) continue
        visited.add(neighbour)
        next.push(neighbour)
      }
    }
    frontier = next
  }
  return null
}
