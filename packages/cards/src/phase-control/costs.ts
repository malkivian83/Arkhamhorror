// RR: Costs, Cancel, Seal, Release, Bless Tokens, Replacement Effects, Uses, Hand (As If).
import {
  enemiesAt,
  getInvestigator,
  playerCardBehavior,
  playerCardDef,
  registerPlayerCard,
  type Asset,
  type GameState,
  type Message,
  type ReactionOption,
} from '@lcg/engine'
import { cardName, mayParticipate } from '../advanced-tests/common'
import { emptyEffect, release, sealBehavior, sealedOn } from '../sealed-tokens/cards'
import { isSpell } from './phases'

registerPlayerCard({
  code: '06329',
  paysWithTest: (_s, a, code) => (!a.exhausted && isSpell(code) ? 'willpower' : null),
})

const RITE = '07019'
registerPlayerCard({
  code: RITE,
  ...sealBehavior(RITE, { upTo: { token: 'bless', max: 5 }, discardWhenEmpty: true }),
  effect: emptyEffect(RITE),
  modifiesNearbyPlays: true,
  playModifiers: (s, a) =>
    a.exhausted || !sealedOn(s, a.id).length
      ? []
      : [{ discount: 2, costs: [{ type: 'ExhaustAsset', asset: a.id }, release(a)] }],
})

const NEPHTHYS = '07262'
const PRICE = 3
registerPlayerCard({
  code: NEPHTHYS,
  sealsRemovedBless: true,
  skillModifier: (_s, _a, t) => (t.skill === 'willpower' ? 1 : 0),
  fastOptions: (s, a) => {
    if (a.exhausted || !mayParticipate(s, a.owner)) return []
    if (sealedOn(s, a.id, 'bless').length < PRICE) return []
    const at = getInvestigator(s, a.owner).location
    const exhaust: Message = { type: 'ExhaustAsset', asset: a.id }
    const free: Message = {
      type: 'ReleaseSealedTokens',
      holder: { type: 'asset', id: a.id },
      token: 'bless',
      count: PRICE,
    }
    return [
      {
        key: a.id + ':release',
        investigator: a.owner,
        label: 'ability.releaseBless',
        params: { card: cardName(NEPHTHYS), n: PRICE },
        target: { type: 'asset', id: a.id },
        then: [exhaust, free],
      },
      ...(at === null ? [] : enemiesAt(s, at)).map((e): ReactionOption => ({
        key: a.id + ':strike:' + e.id,
        investigator: a.owner,
        label: 'ability.returnBlessToDamage',
        params: { card: cardName(NEPHTHYS), n: PRICE, enemy: e.name },
        target: { type: 'enemy', id: e.id },
        then: [
          exhaust,
          { ...free, toPool: true },
          {
            type: 'DamageEnemy',
            enemy: e.id,
            amount: 2,
            by: a.owner,
            source: { traits: playerCardDef(NEPHTHYS)!.traits, code: NEPHTHYS },
          },
        ],
      })),
    ]
  },
})

const MAGICK = '08070'
/** Spell assets in hand whose abilities use charges, or no uses at all. */
const written = (s: GameState, by: string) =>
  [...new Set(getInvestigator(s, by).hand)].filter((code) => {
    const def = playerCardDef(code)
    return (
      def?.type === 'asset' && isSpell(code) && (!def.uses || def.uses.type.startsWith('charge'))
    )
  })
/** The options each revealed asset would have if it were True Magick. */
const revealed = <T extends { key: string; then: Message[] }>(
  s: GameState,
  a: Asset,
  options: (state: GameState, self: Asset, code: string) => T[] | undefined,
): T[] =>
  written(s, a.owner).flatMap((code) => {
    const self: Asset = { ...a, actsAs: code }
    return (options({ ...s, assets: { ...s.assets, [a.id]: self } }, self, code) ?? []).map(
      (o) => ({
        ...o,
        key: o.key + ':as:' + code,
        then: [{ type: 'ActAs', asset: a.id, code }, ...o.then, { type: 'ActAs', asset: a.id }],
      }),
    )
  })
registerPlayerCard({
  code: MAGICK,
  forced: (_s, t, a) =>
    t.type === 'roundBegins' && a.uses < 1 ? [{ type: 'AddUses', asset: a.id, amount: 1 }] : [],
  abilities: (s, a, by) =>
    by === a.owner
      ? revealed(s, a, (state, self, code) =>
          playerCardBehavior(code)?.abilities?.(state, self, by),
        )
      : [],
  fastOptions: (s, a) =>
    revealed(s, a, (state, self, code) => playerCardBehavior(code)?.fastOptions?.(state, self)),
  reactions: (s, t, a) =>
    revealed(s, a, (state, self, code) => playerCardBehavior(code)?.reactions?.(state, t, self)),
  testOptions: (s, t, a) =>
    revealed(s, a, (state, self, code) => playerCardBehavior(code)?.testOptions?.(state, t, self)),
})
