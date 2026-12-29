import { copyPreview, copyTargets } from './event-copy-source'
import {
  actBehavior,
  agendaBehavior,
  activeEnemyBehavior,
  frontBehavior,
  locationBehavior,
  assetBehavior,
  playerCardBehavior,
  playerCardDef,
  scenarioBehavior,
  storyBehavior,
  activeTreacheryBehavior,
  type TreacheryBehavior,
} from './content'
import {
  cardAllowed,
  actualDiscard,
  discardLocked,
  movementConnections,
  physicalLocation,
  physicalMovementState,
  activeEnemyModifiers,
  attachmentsAt,
  spendableClues,
  cardOfRole,
  currentAgendas,
  activeInvestigators,
  enemiesAt,
  evadeEnemies,
  fightEnemies,
  findEnemy,
  enemyHasKeyword,
  engagedEnemies,
  isMassive,
  getInvestigator,
  getLocation,
  perInvestigator,
  placedLocation,
  playableHand,
  turnStartedAt,
  turnActionTiming,
  usesAsResources,
} from './state'
import { ownedCardDef } from './customizations'
import type {
  AbilityLimit,
  AbilityOption,
  ChaosToken,
  Enemy,
  Action,
  CardCode,
  Choice,
  ChoiceTarget,
  GameState,
  Investigator,
  InvestigatorId,
  LabelParams,
  LocationId,
  Message,
  Treachery,
} from './types'

export function copyChoices(
  s: GameState,
  by: string,
  physical: string,
  fast: boolean,
  anyWindow = false,
): string[] {
  return copyTargets(s, by, physical).filter(
    (c) =>
      (!anyWindow || anyFastWindow(s, by, c)) &&
      playableCards(copyPreview(s, by, physical, c), by, fast, true).includes(c),
  )
}
export function playActions(s: GameState, by: string): Action[] {
  return playableCards(s, by, false).flatMap((card) =>
    playerCardBehavior(card)?.copyEvents
      ? copyChoices(s, by, card, false).map((as) => ({ kind: 'play' as const, card, as }))
      : [{ kind: 'play' as const, card }],
  )
}

/** RR: Unique. The shared canonical title applies across controllers and printings. */
export function uniqueAssetInPlay(state: GameState, code: CardCode): boolean {
  const def = playerCardDef(code)
  return (
    !!def?.unique &&
    Object.values(state.assets).some((asset) => playerCardDef(asset.code)?.name === def.name)
  )
}

/** Playable in any fast window, by its text or by a completed customization. */
export const anyFastWindow = (state: GameState, id: InvestigatorId, code: CardCode): boolean =>
  !!playerCardBehavior(code)?.playInAnyFastWindow ||
  !!ownedCardDef(state, id, code)?.effects.some((e) => e.anyFastWindow)
/** Playing this card never provokes attacks of opportunity. */
export const quietPlay = (state: GameState, id: InvestigatorId, code: CardCode): boolean =>
  !!ownedCardDef(state, id, code)?.effects.some((e) => e.quietPlay)

export function printedFast(state: GameState, id: InvestigatorId, code: CardCode) {
  return (
    !!(ownedCardDef(state, id, code)?.def ?? playerCardDef(code))?.fast &&
    !(code === '60563' && getInvestigator(state, id).taboo === '1.2')
  )
}

/** Playable assets/events matching the requested fast or action window. */
export function playableCards(
  state: GameState,
  id: InvestigatorId,
  fast: boolean,
  ignoreCopies = false,
): CardCode[] {
  const investigator = getInvestigator(state, id)
  if (investigator.eliminated || investigator.location === null) return []
  return [...new Set(playableHand(state, id))].filter((code) => {
    if (playerCardBehavior(code)?.copyEvents)
      return !ignoreCopies && copyChoices(state, id, code, fast).length > 0
    const def = playerCardDef(code)
    if (
      !def ||
      (printedFast(state, id, code) || (def.type === 'asset' && !!investigator.nextAssetFast)) !==
        fast
    )
      return false
    if (def.type !== 'asset' && def.type !== 'event') return false
    if (def.type === 'asset' && assetsBlocked(state, id)) return false
    if (def.type === 'asset' && uniqueAssetInPlay(state, code)) return false
    if (def.type === 'asset' && limitTitleReached(state, id, code)) return false
    if (assetHeldBack(state, id, code)) return false
    if (playBlocked(state, id, def.type)) return false
    if (scenarioBehavior(state.scenarioId)?.cannotPlay?.(state, id, code)) return false
    if (!cardAllowed(state, id, code) || copiesBlocked(state, id, code)) return false
    const behavior = playerCardBehavior(code)
    if (behavior?.cannotPlayAction && !fast) return false
    if (behavior?.cannotPlayFromHand && investigator.hand.includes(code)) return false
    if (behavior?.onlyFromDiscard && !investigator.discard.includes(code)) return false
    if (def.type === 'event' && !behavior?.play) return false
    if (behavior?.parley && !parleyCosts(state, id)) return false
    if (behavior?.parley && !fast && investigator.actionsRemaining <= parleyActionTax(state))
      return false
    if (minimumPlayCost(state, id, code) > spendableFor(state, id, code)) return false
    return playConditionsMet(state, id, code)
  })
}

/** The card's own play conditions hold at the investigator's real location. */
export function eventLegalAt(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  location: LocationId,
): boolean {
  const behavior = playerCardBehavior(code)
  if (
    behavior?.investigateAction &&
    !behavior.investigatesElsewhere &&
    playerCardDef(code)?.type === 'event' &&
    investigationForbidden(state, id, location)
  )
    return false
  const canPlay = behavior?.canPlay
  if (!canPlay) return true
  const investigator = getInvestigator(state, id)
  if (investigator.location === location) return canPlay(state, id)
  // RR "As if...": only the investigator's location changes for the check.
  return canPlay(
    {
      ...state,
      investigators: state.investigators.map((i) => (i.id === id ? { ...i, location } : i)),
    },
    id,
  )
}

/** Connecting locations where an event could be played as if there (Miguel's Knapsack). */
export function connectingPlayLocations(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
): LocationId[] {
  const investigator = getInvestigator(state, id)
  const here = investigator.location
  if (here === null || playerCardDef(code)?.type !== 'event') return []
  const enabled = Object.values(state.assets).some(
    (a) => a.owner === id && !a.exhausted && !!playerCardBehavior(a.code)?.playEventsAtConnecting,
  )
  if (!enabled) return []
  return getLocation(state, here)
    .connections.filter((l) => !!state.locations[l])
    .filter((l) => eventLegalAt(state, id, code, l))
}

/** Play conditions at the real location or, for events, at a reachable "as if" location. */
export function playConditionsMet(state: GameState, id: InvestigatorId, code: CardCode): boolean {
  const here = getInvestigator(state, id).location
  if (here !== null && eventLegalAt(state, id, code, here)) return true
  return connectingPlayLocations(state, id, code).length > 0
}

/** Check permission and costs when a resolving effect grants a card play. */
export function canPlayByEffect(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  from: 'hand' | 'discard',
  noCost = false,
  discount = 0,
  additionalActionsPaid = false,
  optionalModifiers = true,
  asFast = false,
  inspireToken?: import('./types').ChaosToken,
): boolean {
  if (from === 'discard' && (discardLocked(state, id) || !actualDiscard(state, id).includes(code)))
    return false
  if (playerCardBehavior(code)?.copyEvents)
    return (
      from === 'hand' &&
      copyTargets(state, id, code).some(
        (as) =>
          playerCardBehavior(as)?.play !== undefined &&
          canPlayByEffect(
            copyPreview(state, id, code, as),
            id,
            as,
            from,
            noCost,
            discount,
            additionalActionsPaid,
            optionalModifiers,
            asFast,
          ),
      )
    )
  const i = getInvestigator(state, id)
  const def = playerCardDef(code)
  if (!def || i.eliminated || i.location === null || !i[from].includes(code)) return false
  if (playerCardBehavior(code)?.cannotPlayFromHand && from === 'hand') return false
  if (playerCardBehavior(code)?.onlyFromDiscard && from !== 'discard') return false
  const extra = playerCardBehavior(code)?.additionalPlayActions ?? 0
  if (
    !additionalActionsPaid &&
    extra > 0 &&
    (state.activeTurn !== id || i.actionsRemaining < extra)
  )
    return false
  if (!['asset', 'event'].includes(def.type) || !cardAllowed(state, id, code)) return false
  if (copiesBlocked(state, id, code)) return false
  if (
    def.type === 'asset' &&
    (assetsBlocked(state, id) ||
      uniqueAssetInPlay(state, code) ||
      limitTitleReached(state, id, code))
  )
    return false
  if (
    playBlocked(state, id, def.type) ||
    assetHeldBack(state, id, code) ||
    scenarioBehavior(state.scenarioId)?.cannotPlay?.(state, id, code)
  )
    return false
  if (
    minimumPlayCost(state, id, code, discount, noCost, from, optionalModifiers, asFast) >
    spendableFor(state, id, code)
  )
    return false
  if (inspireToken !== undefined && playerCardBehavior(code)?.inspireReveal?.(inspireToken))
    return true
  return playConditionsMet(state, id, code)
}

/** Resources available to pay for `code`, plus uses that may pay as resources (Schoffner's). */
export function spendableFor(state: GameState, id: InvestigatorId, code: CardCode): number {
  return (
    getInvestigator(state, id).resources +
    usesAsResources(state, id, code).reduce((n, s) => n + s.uses, 0)
  )
}

function minimumPlayCost(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  discount = 0,
  noCost = false,
  from?: 'hand' | 'discard',
  optionalModifiers = true,
  asFast = false,
): number {
  const behavior = playerCardBehavior(code)
  const variants = behavior?.playVariants?.(state, id)
  if (variants?.length === 0) return Infinity
  if (optionalModifiers && from !== 'discard' && paymentTests(state, id, code, discount).length)
    return 0
  const i = getInvestigator(state, id)
  const zones: ('hand' | 'discard')[] = from
    ? [from]
    : (i.hand.includes(code) ||
          state.market?.some((c) => c.code === code) ||
          Object.values(state.assets).some(
            (a) =>
              a.owner === id &&
              assetBehavior(state, a)?.playsStoredCards &&
              a.storedCards?.some((c) => c.code === code),
          )) &&
        !behavior?.onlyFromDiscard
      ? ['hand']
      : ['discard']
  const topEvent = i.discard.findLast((c) => playerCardDef(c)?.type === 'event')
  const discardAllowed =
    behavior?.playableFromDiscard ||
    (topEvent === code &&
      Object.values(state.assets).some(
        (a) => a.owner === id && assetBehavior(state, a)?.playsTopDiscardEvent,
      ))
  if (!from && zones[0] === 'hand' && i.discard.includes(code) && discardAllowed)
    zones.push('discard')
  const price = (increase: number) =>
    Math.min(
      ...zones.map((zone) =>
        cardCost(state, id, code, discount, increase, zone, optionalModifiers, asFast),
      ),
    )
  return noCost ? 0 : variants ? Math.min(...variants.map((v) => price(v.cost))) : price(0)
}

/** "Limit 1 per investigator": they already control an asset with this title. */
export function limitTitleReached(state: GameState, id: InvestigatorId, code: CardCode): boolean {
  const name = playerCardDef(code)?.name
  return (
    !!playerCardBehavior(code)?.limitTitle &&
    Object.values(state.assets).some((a) => a.owner === id && playerCardDef(a.code)?.name === name)
  )
}

/** Motivo, traducible, por el que una carta de la mano no se puede jugar. */
export interface PlayRestriction {
  key: string
  params?: LabelParams
}

/**
 * Por qué las reglas impiden jugar esta carta de la mano, con las mismas
 * comprobaciones que `playableCards` (sin el momento de juego, que depende de
 * la pregunta pendiente). `null` si nada lo impide.
 */
export function playRestriction(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
): PlayRestriction | null {
  if (playerCardBehavior(code)?.copyEvents)
    return canPlayByEffect(state, id, code, 'hand') ? null : { key: 'unplayable.conditions' }
  const investigator = getInvestigator(state, id)
  const def = playerCardDef(code)
  if (!def) return null
  if (def.type === 'skill') return { key: 'unplayable.skill' }
  if (def.type !== 'asset' && def.type !== 'event') return { key: 'unplayable.notPlayable' }
  if (investigator.eliminated || investigator.location === null)
    return { key: 'unplayable.notInPlay' }
  if (playerCardBehavior(code)?.onlyFromDiscard && !investigator.discard.includes(code))
    return { key: 'unplayable.onlyDiscard' }
  const threats = threatAreaTreacheries(state, id)
  const by = (t: Treachery) => ({ card: t.name })
  if (def.type === 'asset') {
    const blocker = Object.values(state.treacheries).find(
      (t) =>
        t.placement.type === 'threatArea' &&
        t.placement.investigator === id &&
        (!!activeTreacheryBehavior(state, t)?.blocksAssets ||
          def.traits.includes(activeTreacheryBehavior(state, t)?.blocksPlayTrait ?? '\u0000')),
    )
    if (blocker) return { key: 'unplayable.blockedAsset', params: by(blocker) }
    if (uniqueAssetInPlay(state, code))
      return { key: 'unplayable.unique', params: { card: def.name } }
  }
  if (typeBlocked(investigator, def.type, state.round))
    return { key: `unplayable.${def.type}ThisRound` }
  const restriction = threats.find((t) =>
    activeTreacheryBehavior(state, t)?.restricts?.play?.some((type) => type === def.type),
  )
  if (restriction)
    return {
      key: def.type === 'asset' ? 'unplayable.blockedAsset' : 'unplayable.blockedEvent',
      params: by(restriction),
    }
  if (paralyzed(state, id) || (def.type === 'asset' && ownBar(state, id, 'playAssets')))
    return { key: 'unplayable.conditions' }
  if (assetHeldBack(state, id, code))
    return {
      key: 'unplayable.blockedAsset',
      params: {
        card:
          playerCardDef(
            investigator.hand.find((c) => playerCardBehavior(c)?.blocksOtherAssetsInHand)!,
          )?.name ?? '',
      },
    }
  if (scenarioBehavior(state.scenarioId)?.cannotPlay?.(state, id, code))
    return { key: 'unplayable.location' }
  if (!cardAllowed(state, id, code)) return { key: 'unplayable.role' }
  const behavior = playerCardBehavior(code)
  if (def.type === 'event' && !behavior?.play) return { key: 'unplayable.notImplemented' }
  if (behavior?.playVariants?.(state, id).length === 0) return { key: 'unplayable.conditions' }
  const cost = minimumPlayCost(state, id, code)
  if (cost > spendableFor(state, id, code))
    return {
      key: cost === (def.cost ?? 0) ? 'unplayable.cost' : 'unplayable.costModified',
      params: { cost, printed: def.cost ?? 0, resources: investigator.resources },
    }
  if (!playConditionsMet(state, id, code)) return { key: 'unplayable.conditions' }
  return null
}

/** Kinds of action the cards in this threat area forbid now (Arm Injury). */
function bannedActions(state: GameState, id: InvestigatorId): string[] {
  return threatAreaTreacheries(state, id).flatMap(
    (t) => activeTreacheryBehavior(state, t)?.bansActions?.(state, t) ?? [],
  )
}

/** Acciones básicas que el investigador puede realizar ahora mismo. */
export function availableActions(state: GameState, id: InvestigatorId): Action[] {
  if (paralyzed(state, id)) return []
  const banned = bannedActions(state, id)
  const actions = permittedActions(state, id)
  return banned.length
    ? actions.filter(
        (a) =>
          !actionKinds(a).some((k) => banned.includes(k)) &&
          !(
            a.kind === 'play' &&
            playerCardBehavior(a.as ?? a.card)?.parley &&
            banned.includes('parley')
          ),
      )
    : actions
}

function permittedActions(state: GameState, id: InvestigatorId): Action[] {
  const investigator = getInvestigator(state, id)
  if (investigator.eliminated || investigator.location === null) return []
  const here = investigator.location
  const enemiesHere = enemiesAt(state, here)

  const trait = traitActionAvailable(state, id) || handPlayActionAvailable(state, id)
  // Sin acciones normales, solo las adicionales: evitar (Trish Scarborough) o jugar cartas
  // de un rasgo (Marie Lambeau: Hechizos).
  if (
    investigator.actionsRemaining <= 0 &&
    !investigator.extraMove &&
    engageActionsAvailable(state, id) === 0 &&
    !(frontBehavior(investigator)?.traitAction?.fits && traitActionAvailable(state, id)) &&
    !(investigator.fightActionsThisTurn && state.activeTurn === id)
  ) {
    const evades: Action[] = investigator.extraEvade
      ? [
          ...playActions(state, id).filter((a) => actionKinds(a).includes('evade')),
          ...evadeEnemies(state, id)
            .filter((e) => !e.cannotBeEvaded)
            .map((e): Action => ({ kind: 'evade', enemy: e.id })),
        ]
      : []
    const traitPlays: Action[] = trait
      ? playActions(state, id).filter(
          (a) =>
            a.kind === 'play' &&
            (traitActionCard(state, id, a.as ?? a.card) ||
              handPlayActionAvailable(state, id, a.as ?? a.card)) &&
            !evades.some((e) => e.kind === 'play' && e.card === a.card && e.as === a.as) &&
            actionCost(state, id, a) <= 1,
        )
      : []
    return [...evades, ...traitPlays]
  }

  const actions: Action[] = [
    ...playActions(state, id),
    { kind: 'draw' },
    { kind: 'resource' },
    ...(investigationForbidden(state, id, here) ? [] : [{ kind: 'investigate' } as Action]),
    ...(leavingBlocked(state, physicalLocation(state, id) ?? here) ||
    moveBlocked(state, id) ||
    scenarioBehavior(state.scenarioId)?.cannotLeave?.(physicalMovementState(state, id), id)
      ? []
      : movementConnections(state, physicalLocation(state, id) ?? here)
    )
      .filter(
        (to) =>
          state.locations[to] &&
          canAffordEntry(physicalMovementState(state, id), to, id) &&
          canEnter(physicalMovementState(state, id), id, to),
      )
      .map((to): Action => ({ kind: 'move', to })),
    // Un enemigo distante (aloof) no enfrentado no puede ser atacado.
    ...fightEnemies(state, id)
      .filter((e) => e.engagedWith !== null || !enemyHasKeyword(state, e, 'aloof'))
      .filter((e) => !attackBlocked(state, id, e))
      .map((e): Action => ({ kind: 'fight', enemy: e.id })),
    ...evadeEnemies(state, id)
      .filter((e) => !e.cannotBeEvaded)
      .map((e): Action => ({ kind: 'evade', enemy: e.id })),
    ...enemiesHere
      .filter((e) => e.engagedWith !== id && !isMassive(state, e))
      .filter(
        (e) =>
          investigator.etherealRound !== state.round &&
          !activeEnemyModifiers(state, e.id).some((m) => m.cannotEngage === id) &&
          scenarioBehavior(state.scenarioId)?.canEnemyEngage?.(state, e, id) !== false,
      )
      .map((e): Action => ({ kind: 'engage', enemy: e.id })),
  ]
  const allowed = scenarioBehavior(state.scenarioId)?.actionAllowed
  return actions.filter(
    (a) =>
      (!allowed || allowed(state, id, a.kind)) &&
      actionCost(state, id, a) <=
        investigator.actionsRemaining +
          (actionKinds(a).includes('move') && investigator.extraMove ? 1 : 0) +
          (actionKinds(a).includes('engage') ? engageActionsAvailable(state, id) : 0) +
          (isFightAction(a) && state.activeTurn === id
            ? (investigator.fightActionsThisTurn ?? 0)
            : 0) +
          (trait &&
          (traitActionPays(state, id, a) ||
            (a.kind === 'play' && handPlayActionAvailable(state, id, a.as ?? a.card)))
            ? 1
            : 0),
  )
}

const hasTrait = (code: CardCode, trait: string) => !!playerCardDef(code)?.traits.includes(trait)

export function actionKinds(action: Action): Action['kind'][] {
  if (action.kind === 'play' && action.as) action = { kind: 'play', card: action.as }
  if (action.kind !== 'play') return [action.kind]
  const b = playerCardBehavior(action.card)
  return [
    'play',
    ...(b?.fightAction ? ['fight' as const] : []),
    ...(b?.evadeAction ? ['evade' as const] : []),
    ...(b?.investigateAction ? ['investigate' as const] : []),
    ...(b?.moveAction ? ['move' as const] : []),
    ...(b?.engageAction ? ['engage' as const] : []),
  ]
}
export const isFightAction = (action: Action): boolean =>
  action.kind === 'fight' ||
  (action.kind === 'play' && !!playerCardBehavior(action.as ?? action.card)?.fightAction)
export function fightAbility(messages: Message[]): boolean {
  const visit = (v: unknown): boolean =>
    Array.isArray(v)
      ? v.some(visit)
      : v !== null &&
        typeof v === 'object' &&
        (('type' in v &&
          v.type === 'BeginSkillTest' &&
          'kind' in v &&
          (v.kind as { type?: string })?.type === 'fight') ||
          Object.values(v).some(visit))
  return visit(messages)
}

/** RR Additional Actions: continuous engage actions remaining in the actual own turn. */
export function engageActionsAvailable(state: GameState, id: InvestigatorId): number {
  if (turnActionTiming(state, id) === null || assetsBlocked(state, id)) return 0
  const provided = Object.values(state.assets)
    .filter((a) => a.owner === id)
    .reduce((sum, a) => sum + (assetBehavior(state, a)?.additionalEngageActions ?? 0), 0)
  return Math.max(0, provided - (getInvestigator(state, id).engageActionsUsed ?? 0))
}
/**
 * RR Additional Actions: the trait the investigator's restricted additional action can be
 * used for right now (Marie Lambeau: Spell, while she has doom on cards she controls).
 */
export function traitActionTrait(state: GameState, id: InvestigatorId): string | null {
  return traitActionAvailable(state, id)
    ? (frontBehavior(getInvestigator(state, id))?.traitAction?.trait ?? null)
    : null
}

/** RR Additional Actions: the investigator's restricted additional action is unused and active. */
export function traitActionAvailable(state: GameState, id: InvestigatorId): boolean {
  const investigator = getInvestigator(state, id)
  const extra = frontBehavior(investigator)?.traitAction
  return (
    !!extra &&
    !investigator.traitActionUsed &&
    !investigator.eliminated &&
    state.activeTurn === id &&
    extra.active(state, investigator)
  )
}

export function handPlayActionAvailable(
  state: GameState,
  id: InvestigatorId,
  code?: CardCode,
): boolean {
  if (state.activeTurn !== id) return false
  const i = getInvestigator(state, id)
  if (i.eliminated) return false
  if (code) {
    const def = playerCardDef(code)
    if (
      def?.type !== 'asset' ||
      !def.slots?.includes('hand') ||
      playerCardBehavior(code)?.slotFree?.(state, id)
    )
      return false
  }
  return (
    Object.values(state.assets).filter(
      (a) => a.owner === id && assetBehavior(state, a)?.handPlayAction,
    ).length > (i.handPlayActionsUsed ?? 0)
  )
}

/** The restricted additional action may pay for playing this card (Marie: Spell; Miguel: event). */
export function traitActionCard(state: GameState, id: InvestigatorId, code: CardCode): boolean {
  const extra = frontBehavior(getInvestigator(state, id))?.traitAction
  if (extra?.fits) return traitActionPays(state, id, { kind: 'play', card: code })
  const def = playerCardDef(code)
  return (
    !!extra &&
    !extra.abilitiesOnly &&
    !!def &&
    traitActionAvailable(state, id) &&
    (!extra.trait || def.traits.includes(extra.trait)) &&
    (!extra.cardType || def.type === extra.cardType)
  )
}

/** The restricted additional action may pay for this action. */
export function traitActionPays(state: GameState, id: InvestigatorId, action: Action): boolean {
  const self = getInvestigator(state, id)
  const fits = frontBehavior(self)?.traitAction?.fits
  if (!fits) return action.kind === 'play' && traitActionCard(state, id, action.card)
  return (
    !state.immediateActions?.length &&
    traitActionAvailable(state, id) &&
    !!fits.action?.(state, self, action)
  )
}

/** The restricted additional action may pay for this [action] ability. */
export function traitActionPaysAbility(
  state: GameState,
  id: InvestigatorId,
  ability: Pick<AbilityOption, 'key' | 'actionKind' | 'parley' | 'then' | 'target'>,
): boolean {
  const self = getInvestigator(state, id)
  const fits = frontBehavior(self)?.traitAction?.fits
  if (fits)
    return (
      !state.immediateActions?.length &&
      traitActionAvailable(state, id) &&
      !!fits.ability?.(state, self, ability)
    )
  const trait = traitActionTrait(state, id)
  return !!trait && traitAbility(state, id, ability.key, trait)
}

/** "Cannot parley with": effects of a parley without the enemies that forbid it (Zamacona). */
export function withoutBarredParleys(
  state: GameState,
  id: InvestigatorId,
  messages: Message[],
): Message[] {
  const barred = barredParleys(state, id)
  if (!barred.length) return messages
  return messages.flatMap((m): Message[] => {
    if (m.type !== 'Ask' || !('choices' in m.question)) return [m]
    const choices = m.question.choices.filter(
      (c) => !(c.target?.type === 'enemy' && barred.includes(c.target.id)),
    )
    return choices.length ? [{ ...m, question: { ...m.question, choices } } as Message] : []
  })
}
const barredParleys = (state: GameState, id: InvestigatorId) =>
  Object.values(state.enemies)
    .filter((e) => activeEnemyBehavior(e)?.cannotParley?.(state, e, id))
    .map((e) => e.id)

/** RR Immune: the enemy is immune to player card effects (Feline Hybrid). */
export function immuneToPlayerCards(enemy: Enemy): boolean {
  return !!activeEnemyBehavior(enemy)?.immuneToPlayerCards
}

/** The [action] ability is printed on a controlled asset with the trait (key sset:…). */
export function traitAbility(
  state: GameState,
  id: InvestigatorId,
  key: string,
  trait: string,
): boolean {
  return Object.values(state.assets).some(
    (a) => a.owner === id && key.startsWith(`${a.id}:`) && hasTrait(a.code, trait),
  )
}

/** El escenario deja entrar al investigador en `to` desde donde está (Habitación 212, Despacho). */
export function canEnter(state: GameState, id: InvestigatorId, to: string): boolean {
  const from = getInvestigator(state, id).location
  return scenarioBehavior(state.scenarioId)?.canEnter?.(state, id, from, to) ?? true
}

/** Pistas en grupo que cuesta entrar en una localización sin revelar (0 si no tiene coste). */
export function entryCost(state: GameState, location: string): number {
  const l = state.locations[location]
  if (!l || l.revealed || !l.enterCost) return 0
  return l.enterCost * state.startingInvestigatorCount
}

/** El grupo tiene pistas suficientes para entrar. */
export function entryCluePayers(state: GameState, location: string, investigator?: InvestigatorId) {
  const active = activeInvestigators(state)
  if (!state.locations[location]?.enterCostAtOrigin || !investigator) return active
  const origin = getInvestigator(state, investigator).location
  return active.filter((i) => origin !== null && i.location === origin)
}

export function canAffordEntry(
  state: GameState,
  location: string,
  investigator?: InvestigatorId,
): boolean {
  const cost = entryCost(state, location)
  return (
    cost === 0 ||
    entryCluePayers(state, location, investigator).reduce(
      (sum, i) => sum + spendableClues(state, i.id),
      0,
    ) >= cost
  )
}

/** Acciones que cuesta una acción básica, con costes adicionales (Waterfront, Arcane Lock). */
export function actionCost(state: GameState, id: InvestigatorId, action: Action): number {
  if (action.kind === 'play' && action.as) action = { kind: 'play', card: action.as }
  const here = getInvestigator(state, id).location
  if (here === null) return 1
  // Frozen in Fear: costes adicionales de las traiciones de su zona de amenaza.
  const extra =
    (action.kind === 'play' ? (playerCardBehavior(action.card)?.additionalPlayActions ?? 0) : 0) +
    threatAreaTreacheries(state, id).reduce(
      (sum, t) => sum + (activeTreacheryBehavior(state, t)?.actionCost?.(state, t, action) ?? 0),
      0,
    )
  if (
    action.kind === 'investigate' ||
    (action.kind === 'play' && playerCardBehavior(action.card)?.investigateAction)
  ) {
    return 1 + extra + (getLocation(state, here).investigateExtraActions ?? 0)
  }
  if (action.kind === 'move')
    return (
      1 +
      extra +
      moveCost(physicalMovementState(state, id), physicalLocation(state, id) ?? here) +
      moveCost(state, action.to) +
      (scenarioBehavior(state.scenarioId)?.leaveCost?.(
        state,
        physicalLocation(state, id) ?? here,
      ) ?? 0)
    )
  return 1 + extra
}

/** Tipos de acción básica que ya ha realizado en esta ronda. */
export function actionsThisRound(state: GameState, id: InvestigatorId): Action['kind'][] {
  const record = getInvestigator(state, id).roundActions
  return record?.round === state.round ? record.kinds : []
}

/** Coste adicional de entrar o salir de una localización por las traiciones unidas a ella. */
/** Una traición unida impide salir de la localización (Secret Door). */
export function leavingBlocked(state: GameState, location: string): boolean {
  return Object.values(state.treacheries).some(
    (t) =>
      t.placement.type === 'location' &&
      t.placement.location === location &&
      activeTreacheryBehavior(state, t)?.blocksLeaving,
  )
}

function moveCost(state: GameState, location: string): number {
  return (
    Object.values(state.treacheries).reduce(
      (sum, t) =>
        t.placement.type === 'location' && t.placement.location === location
          ? sum + (activeTreacheryBehavior(state, t)?.moveCost ?? 0)
          : sum,
      0,
    ) +
    // Enemies that make entering or leaving their location cost more (Giant Albino Penguin).
    Object.values(state.enemies).reduce(
      (sum, e) => (e.location === location ? sum + (activeEnemyBehavior(e)?.moveCost ?? 0) : sum),
      0,
    )
  )
}

/** Etiqueta i18n, parámetros y elemento de la mesa de una acción. */
export function describeAction(state: GameState, id: InvestigatorId, action: Action): Choice {
  switch (action.kind) {
    case 'play': {
      if (action.as)
        return {
          label: 'action.playCopy',
          params: {
            card: playerCardDef(action.as)?.name ?? action.as,
            physical: playerCardDef(action.card)?.name ?? action.card,
          },
          target: { type: 'hand', code: action.card },
          then: [],
          display: { kind: 'play', action: 'play', actions: actionCost(state, id, action) },
        }
      const target: ChoiceTarget = { type: 'hand', code: action.card }
      return {
        label: 'action.play',
        params: { card: playerCardDef(action.card)?.name ?? action.card },
        target,
        display: {
          kind: 'play',
          action: 'play',
          actions: 1 + (playerCardBehavior(action.card)?.additionalPlayActions ?? 0),
        },
        then: [],
      }
    }
    case 'draw':
    case 'resource':
      return {
        label: `action.${action.kind}`,
        display: { kind: 'basic', action: action.kind, actions: 1 },
        then: [],
      }
    case 'investigate': {
      const location = getLocation(state, getInvestigator(state, id).location as string)
      return {
        label: 'action.investigate',
        params: { location: location.name },
        target: { type: 'location', id: location.id },
        display: { kind: 'basic', action: 'investigate', actions: 1, skill: 'intellect' },
        then: [],
      }
    }
    case 'move':
      return {
        label: 'action.move',
        params: { location: getLocation(state, action.to).name },
        target: { type: 'location', id: action.to },
        display: { kind: 'basic', action: 'move', actions: 1 },
        then: [],
      }
    case 'fight':
    case 'evade':
    case 'engage': {
      const enemy =
        action.kind === 'fight' ? findEnemy(state, action.enemy) : state.enemies[action.enemy]
      return {
        label: `action.${action.kind}`,
        params: { enemy: enemy?.name ?? '?' },
        target: { type: 'enemy', id: action.enemy },
        display: {
          kind: 'basic',
          action: action.kind,
          actions: 1,
          ...(action.kind === 'fight' ? { skill: 'combat' as const } : {}),
          ...(action.kind === 'evade' ? { skill: 'agility' as const } : {}),
        },
        then: [],
      }
    }
  }
}

/** Pistas necesarias para avanzar el acto actual (null si no avanza con pistas). */
export function cluesToAdvanceAct(state: GameState): number | null {
  const act = state.acts[state.actIndex]
  if (!act || (act.advanceTiming === 'objective' && !actBehavior(act.code)?.objectiveRequiresClues))
    return null
  return perInvestigator(state, act.clueThreshold, act.cluesPerInvestigator)
}

/** Investigadores que pueden aportar pistas al acto actual. */
export function actContributors(state: GameState): Investigator[] {
  const act = state.acts[state.actIndex]
  const at = act?.cluesAtLocation
  return activeInvestigators(state).filter((i) => at === undefined || i.location === at)
}

export function canAdvanceAct(state: GameState): boolean {
  const required = cluesToAdvanceAct(state)
  if (required === null) return false
  if (scenarioBehavior(state.scenarioId)?.actAdvanceAllowed?.(state) === false) return false
  const available = actContributors(state).reduce((sum, i) => sum + spendableClues(state, i.id), 0)
  return available >= required
}

export function withinLimit(
  state: GameState,
  key: string,
  investigator: InvestigatorId,
  limit: AbilityLimit | undefined,
): boolean {
  if (!limit) return true
  return (
    state.abilityUses.filter(
      (u) =>
        u.key === key &&
        (limit.group || u.investigator === investigator) &&
        (limit.per === 'game' ||
          (u.round === state.round &&
            (limit.per !== 'phase' || u.phase === state.phase) &&
            (limit.per !== 'turn' || u.turn === turnStartedAt(state)))),
    ).length < (limit.max ?? 1)
  )
}

/**
 * Habilidades activadas disponibles para el investigador: de su localización,
 * del plan y el acto actuales, de las traiciones en su zona de amenaza o en su
 * localización y de sus apoyos (RR "Activate"). Se filtran por límites y
 * acciones restantes.
 */
/** The enemy attacked by a fight ability, chosen before activating it. */
function attackedEnemy(o: AbilityOption): string | undefined {
  const test = o.then.find((m) => m.type === 'BeginSkillTest')
  if (test?.type === 'BeginSkillTest' && test.kind.type === 'fight') return test.kind.enemy
  return (o.actionKind === 'fight' || fightAbility(o.then)) && o.target?.type === 'enemy'
    ? o.target.id
    : undefined
}

export function availableAbilities(state: GameState, id: InvestigatorId): AbilityOption[] {
  const engaged = new Set(engagedEnemies(state, id).map((e) => e.id))
  const mine = Object.values(state.assets).filter((a) => a.owner === id)
  const distant = mine.filter((a) =>
    a.upgrades?.some((u) => playerCardBehavior(u.code)?.attachedOnlyDistant),
  )
  const allowed = (all: AbilityOption[]) =>
    distant.length
      ? all.filter(
          (o) =>
            !distant.some((a) => o.key.startsWith(a.id + ':')) ||
            !engaged.has(attackedEnemy(o) ?? ''),
        )
      : all
  return [...allowed(printedAbilities(state, id)), ...supportedAttacks(state, id, mine)]
}

/** Fight abilities whose targets are extended by an event in hand or attached to the asset. */
function supportedAttacks(
  state: GameState,
  id: InvestigatorId,
  mine: import('./types').Asset[],
): AbilityOption[] {
  const { hand, location, eliminated } = getInvestigator(state, id)
  if (eliminated || location === null || assetsBlocked(state, id)) return []
  const events = [...new Set(hand)].filter(
    (code) =>
      playerCardBehavior(code)?.supportsAttacks &&
      cardAllowed(state, id, code) &&
      !playBlocked(state, id, 'event') &&
      !scenarioBehavior(state.scenarioId)?.cannotPlay?.(state, id, code) &&
      cardCost(state, id, code) <= spendableFor(state, id, code),
  )
  return mine.flatMap((asset) => {
    const sources = [
      ...events.map((code) => ({ code, index: undefined as number | undefined })),
      ...(asset.upgrades ?? []).map((u, index) => ({ code: u.code, index })),
    ]
    return sources.flatMap(({ code, index }) => {
      const support = playerCardBehavior(code)?.supportsAttacks?.(state, id, asset, index)
      if (!support?.enemies.length) return []
      const cost = index === undefined ? cardCost(state, id, code) : 0
      const targets = new Set(support.enemies)
      // The abilities are those it would have if each target were here and could be attacked.
      const preview: GameState = {
        ...state,
        investigators: state.investigators.map((i) =>
          i.id === id ? { ...i, resources: Math.max(0, i.resources - cost) } : i,
        ),
        enemies: Object.fromEntries(
          Object.entries(state.enemies)
            .filter(([key]) => targets.has(key))
            .map(([key, e]) => [key, { ...e, location, ignoresAloof: true }]),
        ),
      }
      return printedAbilities(preview, id)
        .filter((o) => o.key.startsWith(asset.id + ':') && targets.has(attackedEnemy(o) ?? ''))
        .map((o) => ({
          ...o,
          key: `${o.key}:with:${code}`,
          label: 'ability.supportedAttack',
          params: {
            card: playerCardDef(code)?.name ?? code,
            asset: playerCardDef(asset.code)?.name ?? asset.code,
            enemy: state.enemies[attackedEnemy(o)!]?.name ?? '',
          },
          then: [...support.before, ...o.then],
        }))
    })
  })
}

function printedAbilities(state: GameState, id: InvestigatorId): AbilityOption[] {
  const investigator = getInvestigator(state, id)
  if (investigator.eliminated || investigator.location === null) return []
  const here = investigator.location
  const location = getLocation(state, here)
  const act = state.acts[state.actIndex]
  const treacheries = Object.values(state.treacheries).filter((t) => {
    const p = t.placement
    if (p.type === 'location') return p.location === here
    // Guía de El camino a Carcosa, "Oculto": solo su investigador activa sus habilidades.
    if (p.type === 'threatArea') {
      return (
        p.investigator === id ||
        (!t.hidden && getInvestigator(state, p.investigator).location === here)
      )
    }
    if (p.type === 'enemy')
      return (
        state.enemies[p.enemy]?.location === here ||
        !!activeTreacheryBehavior(state, t)?.abilitiesFrom?.(state, t, here)
      )
    return false
  })
  // The Necronomicon: no se pueden usar las habilidades de los propios apoyos.
  const assets = assetsBlocked(state, id)
    ? []
    : Object.values(state.assets).filter((a) =>
        a.owner === id
          ? cardAllowed(state, id, a.code)
          : assetBehavior(state, a)?.sharedAbilities &&
            getInvestigator(state, a.owner).location === here,
      )
  const withTarget = (options: AbilityOption[], target: ChoiceTarget) =>
    options.map((o) => ({ target, ...o }))
  const options = [
    ...attachmentsAt(state, here).flatMap(
      (a) => playerCardBehavior(a.code)?.locationAttachmentAbilities?.(state, a, id) ?? [],
    ),
    ...[...new Set(investigator.hand)].flatMap((code) =>
      cardAllowed(state, id, code) &&
      !(assetsBlocked(state, id) && playerCardDef(code)?.type === 'asset')
        ? withTarget(playerCardBehavior(code)?.handAbilities?.(state, id) ?? [], {
            type: 'hand',
            code,
          })
        : [],
    ),
    ...(location.revealed
      ? withTarget(
          // Regalo de la locura (Miseria): sin habilidades [action] de Lugares.
          (locationBehavior(location.id)?.abilities?.(state, location, id) ?? []).filter(
            (a) => a.actions === 0 || !restricted(state, id, (r) => r.locationActionAbilities),
          ),
          { type: 'location', id: location.id },
        )
      : []),
    ...currentAgendas(state).flatMap((agenda) =>
      withTarget(agendaBehavior(agenda.code)?.abilities?.(state, agenda, id) ?? [], {
        type: 'agenda',
      }),
    ),
    ...(act
      ? withTarget(actBehavior(act.code)?.abilities?.(state, act, id) ?? [], { type: 'act' })
      : []),
    ...treacheries.flatMap((t) =>
      withTarget(activeTreacheryBehavior(state, t)?.abilities?.(state, t, id) ?? [], {
        type: 'treachery',
        id: t.id,
      }),
    ),
    ...enemiesAt(state, here).flatMap((e) =>
      withTarget(activeEnemyBehavior(e)?.abilities?.(state, e, id) ?? [], {
        type: 'enemy',
        id: e.id,
      }),
    ),
    ...assets.flatMap((a) =>
      withTarget(
        (assetBehavior(state, a)?.abilities?.(state, a, id) ?? []).map((o) =>
          o.actions > 0 && a.upgrades?.some((u) => playerCardBehavior(u.code)?.attachedQuiet?.(u))
            ? { ...o, provokes: false }
            : o,
        ),
        { type: 'asset', id: a.id },
      ),
    ),
    // RR: Attachments. Abilities printed on events attached to your assets.
    ...Object.values(state.assets)
      .filter((a) => a.owner === id)
      .flatMap((a) =>
        (a.upgrades ?? []).flatMap((u, index) =>
          u.owner === id
            ? withTarget(
                playerCardBehavior(u.code)?.attachedAbilities?.(state, a, index, id) ?? [],
                { type: 'asset', id: a.id },
              )
            : [],
        ),
      ),
    // Cartas de Historia: cualquier investigador puede usar sus habilidades.
    ...Object.values(state.stories ?? {}).flatMap((s) =>
      withTarget(storyBehavior(s.code)?.abilities?.(state, s, id) ?? [], {
        type: 'story',
        id: s.code,
      }),
    ),
    // Apoyos sin dueño en tu localización (o vinculados a un enemigo de ella).
    ...Object.values(state.placedAssets ?? {})
      .filter((p) => !p.faceDown && placedLocation(state, p) === here)
      .flatMap((p) =>
        withTarget(playerCardBehavior(p.code)?.placedAbilities?.(state, p, id) ?? [], {
          type: 'placed',
          id: p.id,
        }),
      ),
    ...(scenarioBehavior(state.scenarioId)?.abilities?.(state, null, id) ?? []),
    ...keyAbilities(state, id),
    // Abilities printed on the investigator card (Tommy Muldoon).
    ...withTarget(frontBehavior(investigator)?.abilities?.(state, investigator, id) ?? [], {
      type: 'investigator',
      id,
    }),
  ]
  const noFast = fastAbilitiesBlocked(state, id)
  const barred = barredParleys(state, id)
  const banned = bannedActions(state, id)
  const asleep = paralyzed(state, id)
  return options
    .filter(
      (a) =>
        (!asleep ||
          Object.values(state.treacheries).some(
            (t) => a.key.startsWith(t.id + ':') && !!activeTreacheryBehavior(state, t)?.paralyzes,
          )) &&
        (a.actions === 0 || !abilityActionKinds(a).some((k) => banned.includes(k))),
    )
    .filter(
      (a) =>
        !a.parley ||
        !barred.some(
          (e) => (a.target?.type === 'enemy' && a.target.id === e) || a.key.split(':').includes(e),
        ),
    )
    .map((a) => {
      const test = a.then.find(
        (m): m is Extract<Message, { type: 'BeginSkillTest' }> => m.type === 'BeginSkillTest',
      )
      const named =
        a.actionKind ??
        (test && ['fight', 'evade', 'investigate'].includes(test.kind.type)
          ? test.kind.type
          : undefined)
      const enemy =
        a.target?.type === 'enemy'
          ? a.target.id
          : test && (test.kind.type === 'fight' || test.kind.type === 'evade')
            ? test.kind.enemy
            : undefined
      const move = a.then.find(
        (m): m is Extract<Message, { type: 'MoveTo' }> => m.type === 'MoveTo',
      )
      const action: Action | undefined =
        named === 'fight' && enemy
          ? { kind: 'fight', enemy }
          : named === 'evade' && enemy
            ? { kind: 'evade', enemy }
            : named === 'investigate'
              ? { kind: 'investigate' }
              : named === 'move' && move
                ? { kind: 'move', to: move.location }
                : undefined
      // El coste adicional es el del Lugar investigado, aunque no sea el propio (03027).
      const at =
        named === 'investigate' && test?.kind.type === 'investigate' ? test.kind.location : here
      const elsewhere =
        (state.locations[at]?.investigateExtraActions ?? 0) -
        (location.investigateExtraActions ?? 0)
      return {
        ...a,
        actions:
          (a.actions > 0 && action
            ? a.actions + actionCost(state, id, action) - 1 + elsewhere
            : a.actions) + (a.parley ? parleyActionTax(state) : 0),
      }
    })
    .filter(
      (a) =>
        a.actions <=
          investigator.actionsRemaining +
            (a.actionKind === 'engage' ? engageActionsAvailable(state, id) : 0) +
            (a.actions > 0 &&
            (a.actionKind === 'fight' || fightAbility(a.then)) &&
            state.activeTurn === id
              ? (investigator.fightActionsThisTurn ?? 0)
              : 0) +
            (a.actions > 0 && traitActionPaysAbility(state, id, a) ? 1 : 0) &&
        !(noFast && a.actions === 0) &&
        withinLimit(state, a.key, id, a.limit) &&
        !attacksBlockedEnemy(state, id, a) &&
        !investigatesForbidden(state, id, here, a) &&
        // Lesiones (Fortuna e insensatez): límite de habilidades [action] por turno.
        (a.actions === 0 ||
          (scenarioBehavior(state.scenarioId)?.actionAllowed?.(
            state,
            id,
            a.actionKind ?? 'activate',
          ) ??
            true)),
    )
    .flatMap((a) => {
      if (!a.parley) return [a]
      const extra = parleyCosts(state, id)
      return extra ? [{ ...a, costs: [...(a.costs ?? []), ...extra] }] : []
    })
}

/** Una traición unida al Lugar impide investigarlo (Puerta cerrada con llave). */
export function investigationBlocked(state: GameState, location: LocationId): boolean {
  return Object.values(state.treacheries).some(
    (t) =>
      t.placement.type === 'location' &&
      t.placement.location === location &&
      !!activeTreacheryBehavior(state, t)?.blocksInvestigation,
  )
}

/** This investigator cannot investigate that location, by any action, ability or event. */
export function investigationForbidden(
  state: GameState,
  id: InvestigatorId,
  location: LocationId,
): boolean {
  return (
    investigationBlocked(state, location) ||
    !!scenarioBehavior(state.scenarioId)?.cannotInvestigate?.(state, id, location)
  )
}

/** Every way to resolve the ability investigates a location that cannot be investigated. */
function investigatesForbidden(
  state: GameState,
  id: InvestigatorId,
  here: LocationId,
  a: AbilityOption,
): boolean {
  let found = false
  const visit = (messages: Message[]): boolean =>
    messages.some((m) => {
      if (m.type === 'BeginSkillTest' && m.kind.type === 'investigate') {
        found = true
        return investigationForbidden(state, id, m.kind.location)
      }
      if (m.type === 'SpendAdditionalAction') return visit(m.then)
      if (m.type === 'Ask') {
        const real = m.question.choices.filter((c) => c.then.length)
        return real.length > 0 && real.map((c) => visit(c.then)).every(Boolean)
      }
      return false
    })
  if (visit(a.then)) return true
  return !found && a.actionKind === 'investigate' && investigationForbidden(state, id, here)
}

/**
 * Costes adicionales para negociar de las cartas de la zona de amenaza del
 * investigador (¿Qué has hecho?). `null` si alguno no se puede pagar.
 */
export function parleyCosts(state: GameState, id: InvestigatorId): Message[] | null {
  const costs: Message[] = []
  for (const t of Object.values(state.treacheries)) {
    if (t.placement.type !== 'threatArea' || t.placement.investigator !== id) continue
    const cost = activeTreacheryBehavior(state, t)?.parleyCost
    if (!cost) continue
    const messages = cost(state, id)
    if (!messages) return null
    costs.push(...messages)
  }
  return costs
}

/** Additional actions to parley from cards next to the agenda (Tough Crowd). */
export function parleyActionTax(state: GameState): number {
  return Object.values(state.treacheries)
    .filter((t) => t.placement.type === 'agenda')
    .reduce((n, t) => n + (activeTreacheryBehavior(state, t)?.parleyActions ?? 0), 0)
}

/** Las acciones que no provocan ataques de oportunidad. */
export function provokesAttacksOfOpportunity(action: Action): boolean {
  if (action.kind === 'play') {
    const behavior = playerCardBehavior(action.card)
    // Fight, evade and parley actions do not provoke attacks of opportunity.
    return (
      !behavior?.fightAction &&
      !behavior?.evadeAction &&
      !behavior?.noAttacksOfOpportunity &&
      !behavior?.parley
    )
  }
  return action.kind !== 'fight' && action.kind !== 'evade'
}

/** Languor: no puede jugar ni comprometer cartas de este tipo esta ronda. */
export function typeBlocked(investigator: Investigator, cardType: string, round: number): boolean {
  return (investigator.blockedTypes ?? []).some((b) => b.cardType === cardType && b.round === round)
}

/** Traiciones de su zona de amenaza, incluidas las Ocultas de su mano. */
export function threatAreaTreacheries(state: GameState, id: InvestigatorId): Treachery[] {
  return Object.values(state.treacheries).filter(
    (t) => t.placement.type === 'threatArea' && t.placement.investigator === id,
  )
}

type Restriction = NonNullable<TreacheryBehavior['restricts']>

function restricted(
  state: GameState,
  id: InvestigatorId,
  applies: (r: Restriction) => boolean | undefined,
): boolean {
  return threatAreaTreacheries(state, id).some((t) => {
    const r = activeTreacheryBehavior(state, t)?.restricts
    return !!r && !!applies(r)
  })
}

/** Una traición de su zona de amenaza le impide jugar este tipo (Dissonant Voices). */
export const treacheryBlocksPlay = (state: GameState, id: InvestigatorId, cardType: string) =>
  restricted(state, id, (r) => r.play?.some((type) => type === cardType))

/** Cannot take actions, trigger abilities or play cards (Narcolepsy); `source` is exempt. */
export function paralyzed(state: GameState, id: InvestigatorId): boolean {
  return threatAreaTreacheries(state, id).some((t) => activeTreacheryBehavior(state, t)?.paralyzes)
}

/** What the player cards this investigator controls forbid them (Damned). */
export function ownBar(
  state: GameState,
  id: InvestigatorId,
  what: 'draw' | 'gainResources' | 'playAssets',
): boolean {
  return Object.values(state.assets).some(
    (a) => a.owner === id && assetBehavior(state, a)?.bars?.(state, a).includes(what),
  )
}

/** A card in hand forbids playing this other asset (The Devil • XV). */
export const assetHeldBack = (state: GameState, id: InvestigatorId, code: CardCode): boolean =>
  playerCardDef(code)?.type === 'asset' &&
  getInvestigator(state, id).hand.some(
    (c) =>
      playerCardBehavior(c)?.blocksOtherAssetsInHand &&
      playerCardDef(c)?.name !== playerCardDef(code)?.name,
  )

/** No puede jugar cartas de este tipo (Languor, Dissonant Voices, Whispers in Your Head). */
export function playBlocked(state: GameState, id: InvestigatorId, cardType: string): boolean {
  return (
    typeBlocked(getInvestigator(state, id), cardType, state.round) ||
    treacheryBlocksPlay(state, id, cardType) ||
    paralyzed(state, id) ||
    (cardType === 'asset' && ownBar(state, id, 'playAssets'))
  )
}

/** No puede comprometer cartas de este tipo a pruebas de habilidad. */
export function commitBlocked(state: GameState, id: InvestigatorId, cardType: string): boolean {
  return (
    typeBlocked(getInvestigator(state, id), cardType, state.round) ||
    getInvestigator(state, id).hand.some((c) => playerCardBehavior(c)?.blocksCommitsInHand) ||
    restricted(state, id, (r) => r.commit?.some((type) => type === cardType))
  )
}

/** No puede atacar a este enemigo (Regalo de la locura: Piedad, enemigos Lunáticos). */
export function attackBlocked(
  state: GameState,
  id: InvestigatorId,
  enemy: Enemy,
  source?: CardCode,
): boolean {
  return (
    getInvestigator(state, id).etherealRound === state.round ||
    !!enemy.hasNoStats ||
    !!activeEnemyBehavior(enemy)?.cannotBeHarmedBy?.(state, enemy, id) ||
    activeEnemyBehavior(enemy)?.canBeAttacked?.(state, enemy, id, source) === false ||
    (source !== undefined && !!playerCardDef(source) && immuneToPlayerCards(enemy)) ||
    restricted(state, id, (r) => !!r.attackTrait && (enemy.traits ?? []).includes(r.attackTrait))
  )
}

/** Habilidad que ataca a un enemigo que no puede atacar (Regalo de la locura: Piedad). */
function attacksBlockedEnemy(state: GameState, id: InvestigatorId, a: AbilityOption): boolean {
  return a.then.some((m) => {
    if (m.type !== 'BeginSkillTest' || m.kind.type !== 'fight') return false
    const e = findEnemy(state, m.kind.enemy),
      source = m.source ? state.assets[m.source]?.code : m.effectSource
    return !!e && attackBlocked(state, id, e, source)
  })
}

/** Cannot heal damage (Called to Guinée). */
export const damageHealingBlocked = (state: GameState, id: InvestigatorId): boolean =>
  restricted(state, id, (r) => r.damageHealing)

/** No puede activar habilidades [fast] (Whispers in Your Head: Anxiety). */
export const fastAbilitiesBlocked = (state: GameState, id: InvestigatorId): boolean =>
  paralyzed(state, id) || restricted(state, id, (r) => r.fastAbilities)

/** Ya se ha movido en este turno y no puede moverse más de una vez por turno (Dread). */
export function moveBlocked(state: GameState, id: InvestigatorId, scenarioEffect = false): boolean {
  const investigator = getInvestigator(state, id)
  const physical = physicalMovementState(state, id)
  return (
    (!scenarioEffect &&
      Object.values(state.treacheries).some(
        (t) =>
          t.placement.type === 'threatArea' &&
          t.placement.investigator === id &&
          activeTreacheryBehavior(physical, t)?.blocksPlayerMovement?.(physical, t, id),
      )) ||
    (!!state.activeTurn &&
      investigator.lastMoveTurn === turnStartedAt(state) &&
      restricted(state, id, (r) => r.moveOncePerTurn))
  )
}

/** Coste en recursos de una carta de su mano, con los cambios del escenario (Cabina de luces). */
/** Discounts for the next asset played at an investigator's location (Charles Ross). */
export function nextAssetDiscounts(state: GameState, id: InvestigatorId, code: CardCode) {
  const def = playerCardDef(code)
  const here = state.investigators.find((i) => i.id === id)?.location
  return def?.type !== 'asset'
    ? []
    : (state.nextAssetDiscounts ?? []).filter(
        (d) =>
          def.traits.includes(d.trait) &&
          here !== null &&
          state.investigators.some((i) => i.id === d.investigator && i.location === here),
      )
}

/** Round-lasting effects on every event an investigator plays (Full Coverage). */
export function eventPerks(state: GameState, id: InvestigatorId, code: CardCode) {
  return playerCardDef(code)?.type !== 'event'
    ? []
    : (state.eventPerks ?? []).filter((p) => p.investigator === id && p.round === state.round)
}

export function cardCost(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  discount = 0,
  increase = 0,
  from?: 'hand' | 'discard',
  optionalModifiers = true,
  asFast = false,
  unclamped = false,
): number {
  const printed = (ownedCardDef(state, id, code)?.def ?? playerCardDef(code))?.cost ?? 0
  const change =
    (scenarioBehavior(state.scenarioId)?.cardCostModifier?.(state, id, code) ?? 0) +
    (playerCardBehavior(code)?.selfCostModifier?.(
      state,
      id,
      from ?? (getInvestigator(state, id).hand.includes(code) ? 'hand' : 'discard'),
    ) ?? 0)
  // Cartas de la mano que encarecen las demás (una copia de la propia carta no cuenta).
  const hand = [...(state.investigators.find((i) => i.id === id)?.hand ?? [])]
  const own = hand.indexOf(code)
  if (own >= 0) hand.splice(own, 1)
  const fromHand = hand.reduce((n, c) => n + (playerCardBehavior(c)?.handCostModifier ?? 0), 0)
  // Improvisación: la siguiente carta de su papel, durante su turno.
  const investigator = state.investigators.find((i) => i.id === id)
  const role = investigator?.nextRoleDiscount
  const improvised =
    role &&
    role.round === state.round &&
    state.activeTurn === id &&
    cardOfRole(code, investigator.role)
      ? role.amount
      : 0
  const announced =
    nextAssetDiscounts(state, id, code).reduce((n, d) => n + d.amount, 0) +
    eventPerks(state, id, code).reduce((n, p) => n + p.discount, 0)
  const controlled = Object.values(state.assets).filter((a) => a.owner === id)
  const passive = controlled.reduce(
    (n, a) => n + (assetBehavior(state, a)?.playedCardCostModifier?.(state, a, code) ?? 0),
    investigator
      ? (frontBehavior(investigator)?.playedCardCostModifier?.(state, investigator, code) ?? 0)
      : 0,
  )
  const options = optionalModifiers
    ? playModifierOptions(state, id, code, asFast || printedFast(state, id, code))
    : []
  const optional = optionalModifiers
    ? [...new Set(options.map((o) => o.asset))].reduce(
        (n, a) =>
          n + Math.max(0, ...options.filter((o) => o.asset === a).map((o) => o.discount ?? 0)),
        0,
      )
    : 0
  const adjusted =
    printed +
    change +
    passive +
    fromHand +
    increase -
    discount -
    improvised -
    announced -
    (investigator?.nextCardDiscount ?? 0) -
    optional
  return unclamped ? adjusted : Math.max(0, adjusted)
}

/** Largest printed X payable with resources, permitted uses and cost modifiers. */
export function maximumCostX(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  discount = 0,
): number {
  return Math.max(
    0,
    spendableFor(state, id, code) -
      cardCost(state, id, code, discount, 0, undefined, true, false, true),
  )
}

/** Assets that let the investigator take a test instead of paying that card in hand. */
export function paymentTests(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  discount = 0,
): { asset: import('./types').Asset; skill: import('./types').SkillType; difficulty: number }[] {
  // During another test it could not be resolved before the card.
  if (state.skillTest || playerCardBehavior(code)?.costX || playerCardBehavior(code)?.copyEvents)
    return []
  if (!getInvestigator(state, id).hand.includes(code) || assetsBlocked(state, id)) return []
  const difficulty = cardCost(state, id, code, discount, 0, 'hand', false)
  if (difficulty <= 0) return []
  return Object.values(state.assets).flatMap((asset) => {
    const skill =
      asset.owner === id ? assetBehavior(state, asset)?.paysWithTest?.(state, asset, code) : null
    return skill ? [{ asset, skill, difficulty }] : []
  })
}

/** A payment failed this round: no copy of that card can be played. */
export function copiesBlocked(state: GameState, id: InvestigatorId, code: CardCode): boolean {
  const blocked = getInvestigator(state, id).blockedCopies
  return blocked?.round === state.round && blocked.names.includes(playerCardDef(code)?.name ?? '')
}

export function playModifierOptions(
  state: GameState,
  id: InvestigatorId,
  code: CardCode,
  fast = printedFast(state, id, code),
) {
  const self = getInvestigator(state, id)
  const own = (frontBehavior(self)?.playModifiers?.(state, self, code) ?? []).map((o) => ({
    skillBonus: undefined,
    noOpportunity: undefined,
    ...o,
    asset: id,
  }))
  if (assetsBlocked(state, id)) return own
  const assets = Object.values(state.assets)
    .filter((a) =>
      a.owner === id
        ? cardAllowed(state, id, a.code)
        : !!playerCardBehavior(a.code)?.modifiesNearbyPlays &&
          getInvestigator(state, id).location !== null &&
          getInvestigator(state, a.owner).location === getInvestigator(state, id).location,
    )
    .flatMap((a) =>
      (assetBehavior(state, a)?.playModifiers?.(state, a, code, fast) ?? []).map((o) => ({
        doom: undefined,
        ...o,
        asset: a.id,
      })),
    )
  return [...own, ...assets]
}

/** Una debilidad en su zona de amenaza le impide jugar o usar apoyos (The Necronomicon). */
export function assetsBlocked(state: GameState, investigator: string): boolean {
  return Object.values(state.treacheries).some(
    (t) =>
      t.placement.type === 'threatArea' &&
      t.placement.investigator === investigator &&
      !!activeTreacheryBehavior(state, t)?.blocksAssets,
  )
}

/** Label for a key ability: one per symbol, or the numeric value. */
const keyLabel = (action: 'take' | 'give', key: ChaosToken) =>
  typeof key === 'number'
    ? { label: `ability.${action}Key.number`, value: key > 0 ? `+${key}` : String(key) }
    : { label: `ability.${action}Key.${key}`, value: '' }

/**
 * RR Keys (City of the Elder Things): take control of a key on a location with no clues, and
 * give any of your keys to an investigator at your location. Both are [free] abilities.
 */
function keyAbilities(state: GameState, id: InvestigatorId): AbilityOption[] {
  const investigator = getInvestigator(state, id)
  const here = investigator.location
  if (!here || scenarioBehavior(state.scenarioId)?.keysBlocked?.(state, id)) return []
  const location = state.locations[here]
  const take: AbilityOption[] =
    location && location.clues === 0
      ? [...new Set(location.keys ?? [])].map((key) => {
          const { label, value } = keyLabel('take', key)
          return {
            key: `key:take:${String(key)}`,
            label,
            params: { value },
            actions: 0,
            provokes: false,
            then: [
              {
                type: 'PlaceKey',
                key,
                from: { type: 'location', id: here },
                on: { type: 'investigator', id },
              },
            ],
          }
        })
      : []
  const others = state.investigators.filter(
    (other) => other.id !== id && !other.eliminated && other.location === here,
  )
  const give = [...new Set(investigator.keys ?? [])].flatMap((key) =>
    others.map((other): AbilityOption => {
      const { label, value } = keyLabel('give', key)
      return {
        key: `key:give:${String(key)}:${other.id}`,
        label,
        params: { value, name: other.name },
        actions: 0,
        provokes: false,
        then: [
          {
            type: 'PlaceKey',
            key,
            from: { type: 'investigator', id },
            on: { type: 'investigator', id: other.id },
          },
        ],
      }
    }),
  )
  return [...take, ...give]
}

/** RR Action Designators: an activation may also be a fight/investigation/parley, etc. */
export function abilityActionKinds(ability: {
  actionKind?: string
  parley?: boolean
  then: Message[]
}): string[] {
  const test = ability.then.find((m) => m.type === 'BeginSkillTest')
  const kind =
    ability.actionKind ??
    (test?.type === 'BeginSkillTest' && ['fight', 'evade', 'investigate'].includes(test.kind.type)
      ? test.kind.type
      : undefined)
  return [...new Set(['activate', ...(kind ? [kind] : []), ...(ability.parley ? ['parley'] : [])])]
}
