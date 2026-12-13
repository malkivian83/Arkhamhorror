// RR Customizable, Exhaust, Triggered Abilities and Max. Pocket Multi Tool FAQ, August 2023.
import {
  assetsCannotReady,
  cardAllowed,
  fastAbilitiesBlocked,
  getInvestigator,
  playerCardDef,
  refinableOptions,
  registerPlayerCard,
  scenarioBehavior,
  type Asset,
  type GameState,
  type ReactionOption,
  type SkillTest,
} from '@lcg/engine'
import { ask, cardName, continuation, mayParticipate } from '../advanced-tests/common'
const tool = '09099'
function unlocked(a: Asset, key: string) {
  const max = playerCardDef(tool)!.customizable![key]
  return max !== undefined && a.customization?.[key] === max
}
function usable(s: GameState, a: Asset, by: string) {
  const i = getInvestigator(s, by)
  return (
    !i.eliminated &&
    mayParticipate(s, by) &&
    cardAllowed(s, by, a.code) &&
    (by === a.owner ||
      (unlocked(a, 'detachable') &&
        i.location !== null &&
        i.location === getInvestigator(s, a.owner).location))
  )
}
function boost(s: GameState, t: SkillTest, a: Asset): ReactionOption[] {
  if (a.exhausted || !usable(s, a, t.investigator)) return []
  const amount =
    1 +
    Number(!!(t.revelation || t.onTreachery) && unlocked(a, 'pryBar')) +
    Number(
      (t.kind.type === 'fight' && unlocked(a, 'sharpenedKnife')) ||
        (t.kind.type === 'evade' && unlocked(a, 'signalMirror')) ||
        (t.kind.type === 'investigate' && unlocked(a, 'magnifyingLens')),
    )
  return [
    {
      key: a.id + ':boost',
      investigator: t.investigator,
      label: 'choice.pocketBoost',
      params: { card: cardName(tool), amount },
      then: [
        { type: 'ExhaustAsset', asset: a.id },
        { type: 'BoostSkillTest', amount },
      ],
    },
  ]
}
function options(s: GameState, by: string) {
  const i = getInvestigator(s, by)
  if (i.refinedCard) return []
  return Object.entries(i.customizations ?? {})
    .map(([code, sheet]) => ({ code, keys: refinableOptions(by, code, sheet) }))
    .filter((c) => c.keys.length)
}
export function registerPocketRefine(code: string) {
  if (code === tool) {
    registerPlayerCard({
      code,
      limitTitle: true,
      helpsOtherTests: true,
      testOptions: (s, t, a) =>
        unlocked(a, 'springLoaded') || fastAbilitiesBlocked(s, t.investigator)
          ? []
          : boost(s, t, a),
      reactions: (s, t, a) => {
        if (
          t.type === 'whenWouldFail' &&
          unlocked(a, 'springLoaded') &&
          s.skillTest?.investigator === t.investigator
        )
          return boost(s, s.skillTest, a)
        if (
          t.type !== 'afterSkillTest' ||
          t.succeeded ||
          !a.exhausted ||
          !unlocked(a, 'luckyCharm') ||
          !usable(s, a, t.investigator) ||
          assetsCannotReady(s, a.owner) ||
          scenarioBehavior(s.scenarioId)?.assetCannotReady?.(s, a)
        )
          return []
        return [
          {
            key: a.id + ':ready',
            investigator: t.investigator,
            label: 'choice.readyAsset',
            params: { card: cardName(code) },
            then: [{ type: 'ReadyAsset', asset: a.id }],
          },
        ]
      },
    })
    return
  }
  if (code !== '09121') throw Error(code)
  registerPlayerCard({
    code,
    additionalPlayActions: 1,
    canPlay: (s, by) => options(s, by).length > 0,
    play: (s, by) =>
      ask(
        by,
        options(s, by).map((o) => ({
          label: 'choice.card',
          params: { card: cardName(o.code) },
          then: [continuation(code, by, 'mark', { card: o.code })],
        })),
      ),
    effect: (s, by, step, d) =>
      step !== 'mark'
        ? []
        : ask(
            by,
            (options(s, by).find((o) => o.code === d.card)?.keys ?? []).map((option) => ({
              label: 'customization.' + option,
              then: [{ type: 'RefineCard', investigator: by, code: String(d.card), option }],
            })),
            true,
          ),
  })
}
