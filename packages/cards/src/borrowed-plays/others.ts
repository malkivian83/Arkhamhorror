// RR: Ownership and Control, As If, Costs, Exile, Fast, Search, Set Aside, Then.
import { getInvestigator, playerCardDef, type GameState, type Message } from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  event,
  mayParticipate,
  registerAdvancedCard,
} from '../advanced-tests/common'
import { basicTest, targets, type BasicEvent } from '../basic-events/register'
import { card, here, isAsset, playable, playFrom, skip, together, unique } from './common'

const active = (s: GameState) => s.investigators.filter((i) => !i.eliminated)

const FLARE = '02115'
const exileFlare = (by: string): Message => ({
  type: 'ExileCard',
  investigator: by,
  code: FLARE,
  playedEvent: true,
})
const FLARE_FIGHT: BasicEvent = {
  action: 'fight',
  modifier: 3,
  extraDamage: 2,
  tags: ['tactic'],
  after: ({ investigator }) => [exileFlare(investigator)],
}
const FIGHT = 1
const SEARCH = 2
registerAdvancedCard({
  code: FLARE,
  playVariants: (s, by) => [
    ...(targets(FLARE_FIGHT, s, by).length
      ? [{ id: FIGHT, cost: 0, label: 'choice.flareFight', quiet: true }]
      : []),
    ...(active(s).some((i) => i.deck.length)
      ? [{ id: SEARCH, cost: 0, label: 'choice.flareSearch' }]
      : []),
  ],
  play: (s, by, _x, _discard, _cost, variant) =>
    variant === FIGHT
      ? ask(
          by,
          targets(FLARE_FIGHT, s, by).map((enemy) => ({
            label: 'choice.enemy',
            params: { enemy: enemy.name },
            target: { type: 'enemy', id: enemy.id },
            then: [basicTest(FLARE_FIGHT, { state: s, investigator: by, code: FLARE }, enemy)],
          })),
        )
      : ask(
          by,
          active(s)
            .filter((i) => i.deck.length)
            .map((i) => ({
              label: 'choice.investigator',
              params: { name: i.name },
              target: { type: 'investigator', id: i.id },
              then: [
                {
                  type: 'SearchDeck',
                  investigator: i.id,
                  controller: by,
                  top: 9,
                  traits: ['Ally'],
                  to: 'put',
                  optional: true,
                  onFound: [exileFlare(by)],
                },
              ],
            })),
        ),
})

const ROSS = '03149'
registerAdvancedCard({
  code: ROSS,
  paysForOthers: (s, self, player, code) =>
    isAsset(code, 'Item') &&
    here(s, self.owner) !== null &&
    here(s, self.owner) === here(s, player) &&
    mayParticipate(s, self.owner),
  fastOptions: (_s, a) =>
    a.exhausted
      ? []
      : [
          {
            key: a.id + ':discount',
            investigator: a.owner,
            label: 'ability.nextItemDiscount',
            params: { card: cardName(ROSS) },
            then: [
              { type: 'ExhaustAsset', asset: a.id },
              { type: 'DiscountNextAsset', investigator: a.owner, trait: 'Item', amount: 1 },
            ],
          },
        ],
})

const OWE = '05319'
registerAdvancedCard({
  code: OWE,
  canPlay: (s, by) => active(s).some((i) => i.id !== by && i.hand.length > 0),
  play: (s, by) =>
    ask(
      by,
      active(s)
        .filter((i) => i.id !== by && i.hand.length > 0)
        .map((i) => ({
          label: 'choice.lookAtHand',
          params: { name: i.name },
          target: { type: 'investigator', id: i.id },
          then: [continuation(OWE, by, 'look', { owner: i.id })],
        })),
      true,
    ),
  effect: (s, by, step, d) => {
    if (step !== 'look') return []
    const owner = String(d.owner)
    const again = continuation(OWE, by, 'look', d)
    const reward = [by, owner].map((investigator): Message => ({
      type: 'DrawCards',
      investigator,
      amount: 1,
    }))
    return ask(
      by,
      [
        // The whole hand is looked at, also the cards that cannot be played.
        ...unique(getInvestigator(s, owner).hand).map((code) =>
          !playerCardDef(code)?.weakness && playable(s, by, code)
            ? card('choice.playTheirCard', code, [playFrom(by, code, owner, 'hand', reward)])
            : card('choice.seenCard', code, [again]),
        ),
        skip,
      ],
      true,
    )
  },
})

const UNTIMELY = '08051'
const customers = (s: GameState, by: string, code: string) =>
  together(s, by).filter((i) => i.id !== by && playable(s, i.id, code))
const wares = (s: GameState, by: string) =>
  unique(getInvestigator(s, by).hand).filter(
    (code) => isAsset(code, 'Item') && customers(s, by, code).length > 0,
  )
registerAdvancedCard({
  code: UNTIMELY,
  canPlay: (s, by) => wares(s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      wares(s, by).map((code) =>
        card('choice.revealCard', code, [continuation(UNTIMELY, by, 'offer', { item: code })]),
      ),
      true,
    ),
  effect: (s, by, step, d) => {
    const code = String(d.item)
    if (step === 'offer')
      return ask(
        by,
        customers(s, by, code).map((i) => ({
          label: 'choice.investigator',
          params: { name: i.name },
          target: { type: 'investigator', id: i.id },
          then: [continuation(UNTIMELY, by, 'buy', { item: code, buyer: i.id })],
        })),
      )
    return step === 'buy'
      ? ask(
          String(d.buyer),
          [
            card('choice.playTheirCard', code, [
              playFrom(String(d.buyer), code, by, 'hand', [
                { type: 'DrawCards', investigator: by, amount: 1 },
                {
                  type: 'GainResources',
                  investigator: by,
                  amount: playerCardDef(code)?.cost ?? 0,
                },
              ]),
            ]),
            skip,
          ],
          true,
        )
      : []
  },
})

const MARKET = '08055'
const REVEALED = 5
registerAdvancedCard({
  code: MARKET,
  canPlay: (s) => active(s).reduce((n, i) => n + i.deck.length, 0) >= REVEALED,
  handReactions: (s, t, by) =>
    t.type === 'investigationPhaseBegins' &&
    active(s).reduce((n, i) => n + i.deck.length, 0) >= REVEALED
      ? event(MARKET, by, [continuation(MARKET, by, 'reveal', { left: REVEALED })])
      : [],
  effect: (s, by, step, d) => {
    const left = Number(d.left)
    return step === 'reveal' && left > 0
      ? ask(
          by,
          active(s)
            .filter((i) => i.deck.length)
            .map((i) => ({
              label: 'choice.revealFromDeck',
              params: { name: i.name, n: left },
              target: { type: 'investigator', id: i.id },
              then: [
                { type: 'RevealToMarket', investigator: i.id },
                continuation(MARKET, by, 'reveal', { left: left - 1 }),
              ],
            })),
        )
      : []
  },
})
