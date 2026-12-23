// RR: Phases, Skip, Fast, Undo, Mythos 1.4, Cancel, Surge, Additional Actions, Action Designators.
import {
  cardCost,
  getInvestigator,
  playerCardDef,
  registerPlayerCard,
  turnStartedAt,
  type Asset,
  type Message,
} from '@lcg/engine'
import { cardName, event, mayParticipate, option } from '../advanced-tests/common'
import { canGrant } from '../extra-actions/register'

const WATCH = '02305'
const windUp = (a: Asset, label: string, then: Message) => ({
  ...option(a, [{ type: 'RemoveAssetFromGame', asset: a.id }, then]),
  label,
  params: { card: cardName(WATCH) },
})
registerPlayerCard({
  code: WATCH,
  observesPhases: true,
  reactions: (_s, t, a) => {
    if (t.type === 'whenPhaseBegins')
      return [windUp(a, 'ability.skipPhase_' + t.phase, { type: 'SkipPhase', phase: t.phase })]
    if (t.type === 'afterPhaseEnds')
      return [windUp(a, 'ability.repeatPhase_' + t.phase, { type: 'RepeatPhase', phase: t.phase })]
    return []
  },
})

const WARP = '03311'
registerPlayerCard({
  code: WARP,
  undoesActions: true,
  // Only right after an action: it is always played as a reaction.
  canPlay: () => false,
  handReactions: (s, t, by) => {
    if (t.type !== 'afterCompletedAction' || s.activeTurn !== t.investigator) return []
    const snapshot = s.actionSnapshot
    const at = getInvestigator(s, by).location
    return snapshot?.investigator === t.investigator &&
      at !== null &&
      getInvestigator(s, t.investigator).location === at &&
      // A copy drawn by that very action would return to the deck.
      getInvestigator(snapshot.state, by).hand.includes(WARP)
      ? event(WARP, by, [
          { type: 'UndoAction', investigator: by, code: WARP, cost: cardCost(s, by, WARP) },
        ])
      : []
  },
})

const DELIVERANCE = '11079'
const MOST = 2
registerPlayerCard({
  code: DELIVERANCE,
  canPlay: () => false,
  handReactions: (s, t, by) =>
    t.type === 'whenMythosEncounterStepBegins' &&
    !s.noEncounterDeck &&
    mayParticipate(s, by) &&
    (s.remembered?.[DELIVERANCE] ?? 0) < MOST &&
    s.queue.some((m) => m.type === 'MythosEncounterStep')
      ? event(DELIVERANCE, by, [
          {
            type: 'Remember',
            key: DELIVERANCE,
            value: (s.remembered?.[DELIVERANCE] ?? 0) + 1,
          },
          { type: 'TakeEncounterStep', investigator: by },
        ])
      : [],
})

const PERFORMANCE = '11108'
/** Each action counts as one of its types, a different one for each action. */
const allDifferent = (runs: string[][], used: string[] = []): boolean => {
  const [first, ...rest] = runs
  return !first || first.some((k) => !used.includes(k) && allDifferent(rest, [...used, k]))
}
registerPlayerCard({
  code: PERFORMANCE,
  limitTitle: true,
  observesCompletedActions: true,
  requiredInvestigatorTraits: ['Dreamer', 'Performer', 'Sorcerer'],
  reactions: (s, t, a) => {
    if (t.type !== 'afterCompletedAction' || t.investigator !== a.owner || a.exhausted) return []
    if (s.activeTurn !== a.owner) return []
    const { actionRun, actionTypesThisTurn } = getInvestigator(s, a.owner)
    const turn = turnStartedAt(s)
    if (actionRun?.turn !== turn || actionRun.kinds.length < 3) return []
    if (!allDifferent(actionRun.kinds)) return []
    const taken = actionTypesThisTurn?.turn === turn ? actionTypesThisTurn.types : []
    const rule = { excludes: [...new Set(taken)] }
    return canGrant(s, a.owner, rule)
      ? [
          option(a, [
            { type: 'ExhaustAsset', asset: a.id },
            { type: 'TakeImmediateAction', investigator: a.owner, rule },
          ]),
        ]
      : []
  },
})
export const isSpell = (code: string) => !!playerCardDef(code)?.traits.includes('Spell')
