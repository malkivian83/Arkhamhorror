// RR: Permanent, Setup, Mulligan, Slots, Elimination. The reversed tarot card affects only its
// owner: "each investigator" on it means the investigator it is in front of.
import {
  getInvestigator,
  playerCardDef,
  registerPlayerCard,
  type AgendaDeck,
  type Asset,
  type Choice,
  type GameState,
  type Message,
  type SkillType,
  type SlotType,
} from '@lcg/engine'
import { ask, cardName, continuation } from '../dunwich-pilot/effects'
import { basicWeaknessPool } from '../decks'
import { TAROT, type Tarot } from '../tarot-reading/tarot'

const DAMNED = '54014'
const FIRST_TEST: Partial<Record<Tarot, SkillType>> = {
  highPriestess: 'intellect',
  empress: 'agility',
  emperor: 'combat',
  hierophant: 'willpower',
}
const SLOTS: SlotType[] = ['hand', 'arcane', 'accessory', 'body', 'ally', 'head', 'tarot']
const drawn = (a: Asset) => a.abilityState?.tarot as Tarot | undefined
const taken = (a: Asset) =>
  String(a.abilityState?.slots ?? '')
    .split(',')
    .filter(Boolean)
const mark = (a: Asset, values: Record<string, string | number | boolean>): Message => ({
  type: 'SetAssetAbilityState',
  asset: a.id,
  values,
})
const step = (a: Asset, name: string, data: Record<string, string | number | boolean> = {}) =>
  continuation(DAMNED, a.owner, name, { asset: a.id, ...data })
const firstTurn = (s: GameState, a: Asset) => s.activeTurn === a.owner && !a.abilityState?.turnTaken

/** Resolved when the game begins. */
function begins(s: GameState, a: Asset): Message[] {
  const me = getInvestigator(s, a.owner)
  switch (drawn(a)) {
    case 'lovers':
      return [
        ...ask(
          me.id,
          [...new Set(me.deck)]
            .filter(
              (c) =>
                playerCardDef(c)?.type === 'asset' && playerCardDef(c)!.traits.includes('Ally'),
            )
            .map((code): Choice => ({
              label: 'choice.card',
              params: { card: cardName(code) },
              then: [
                { type: 'DiscardFromDeck', investigator: me.id, code },
                { type: 'RemoveFromDiscard', investigator: me.id, code },
              ],
            })),
        ),
        { type: 'ShuffleDeck', investigator: me.id },
      ]
    case 'hangedMan':
      return [
        {
          type: 'ResolveDrawnRevelations',
          investigator: me.id,
          cards: me.hand.filter((c) => !!playerCardDef(c)?.weakness),
        },
      ]
    case 'devil':
      return [step(a, 'slot')]
    case 'moon': {
      const cards = me.deck.slice(0, 5)
      const weaknesses = cards.filter((c) => !!playerCardDef(c)?.weakness)
      return [
        { type: 'MillDeck', investigator: me.id, amount: cards.length },
        ...(weaknesses.length
          ? [
              {
                type: 'ShuffleCardsIntoDeck' as const,
                investigator: me.id,
                cards: weaknesses,
                fromDiscard: true,
              },
            ]
          : []),
      ]
    }
    case 'judgement': {
      const best = s.chaosBag.filter((t): t is 0 | 1 => typeof t === 'number' && t >= 0)
      return best.length
        ? [
            { type: 'RemoveChaosTokens', tokens: [Math.max(...best) as 0 | 1] },
            { type: 'AddChaosTokens', tokens: ['skull'], scenarioOnly: true },
          ]
        : []
    }
    default:
      return []
  }
}

export const registerDamned = () =>
  registerPlayerCard({
    code: DAMNED,
    permanent: {},
    effect: (s, by, name, d) => {
      const a = s.assets[String(d.asset)]
      if (!a) return []
      if (name === 'slot') {
        const before = taken(a)
        if (before.length >= 3) return [{ type: 'CheckSlots', investigator: by }]
        return ask(
          by,
          SLOTS.filter((slot) => !before.includes(slot)).map((slot) => ({
            label: 'slot.' + slot,
            then: [mark(a, { slots: [...before, slot].join(',') }), step(a, 'slot')],
          })),
          true,
        )
      }
      if (name !== 'chosen' || d.tarot !== 'tower') return []
      // Only for this game: the campaign deck does not change.
      const mine = getInvestigator(s, by).deck
      return [
        {
          type: 'RandomChoice',
          choices: basicWeaknessPool({
            investigator: by,
            players: s.investigators.length,
            campaign: !!s.campaignLog,
          })
            .filter((code) => code !== DAMNED && !mine.includes(code))
            .map((code): Message[] => [
              code === '02037'
                ? { type: 'PutAssetIntoPlay', investigator: by, code }
                : { type: 'ShuffleCardsIntoDeck', investigator: by, cards: [code] },
            ]),
        },
      ]
    },
    forced: (s, t, a) => {
      const card = drawn(a)
      if (t.type === 'afterAssetEntersPlay')
        return t.asset === a.id && !card
          ? [
              {
                type: 'RandomChoice',
                choices: TAROT.map((tarot) => [
                  mark(a, { tarot, reversed: true }),
                  step(a, 'chosen', { tarot }),
                ]),
              },
            ]
          : []
      if (t.type === 'gameBegins')
        return [
          ...begins(s, a),
          ...(s.agendas.length === 1 ? finalDoom(a) : []),
          ...(s.secondAgenda?.agendas.length === 1 ? finalDoom(a, 'second') : []),
        ]
      if (!('investigator' in t) || t.investigator !== a.owner) return []
      if (t.type === 'beforeOpeningHand' && card === 'magician')
        return [{ type: 'LoseResources', investigator: a.owner, amount: 3 }]
      if (t.type === 'turnBegins' && card === 'sun' && !a.abilityState?.turnTaken)
        return [{ type: 'LoseActions', investigator: a.owner, amount: 2 }]
      if (t.type === 'turnEnds' && !a.abilityState?.turnTaken) return [mark(a, { turnTaken: true })]
      if (t.type === 'afterSkillTest' && card && s.skillTest?.skill === FIRST_TEST[card])
        return a.abilityState?.testedRound === s.round ? [] : [mark(a, { testedRound: s.round })]
      if (
        card === 'wheelOfFortune' &&
        t.type === 'whenRevealChaosToken' &&
        (s.skillTest?.revealing ?? s.tokenReveal)?.face === 'elderSign' &&
        a.abilityState?.usedAgenda !== s.agendaIndex
      )
        return [
          mark(a, { usedAgenda: s.agendaIndex }),
          { type: 'TreatRevealedTokenAs', token: -5, effectController: a.owner },
        ]
      if (
        card === 'star' &&
        t.type === 'afterRevealChaosToken' &&
        t.token === 'autoFail' &&
        s.skillTest
      )
        return ask(
          a.owner,
          (['damage', 'horror'] as const).map((kind) => ({
            label: kind === 'damage' ? 'choice.takeOneDamage' : 'choice.takeOneHorror',
            then: [
              {
                type: 'TakeDamage' as const,
                investigator: a.owner,
                damage: kind === 'damage' ? 1 : 0,
                horror: kind === 'horror' ? 1 : 0,
                source: cardName(DAMNED),
              },
            ],
          })),
        )
      return []
    },
    skillModifier: (s, a, t) => {
      const card = drawn(a)
      return card &&
        t.investigator === a.owner &&
        t.skill === FIRST_TEST[card] &&
        a.abilityState?.testedRound !== s.round
        ? -1
        : 0
    },
    ownerVitals: (_s, a) => ({
      ...(drawn(a) === 'death' ? { health: -1 } : {}),
      ...(drawn(a) === 'temperance' ? { sanity: -1 } : {}),
    }),
    bars: (s, a) => {
      if (drawn(a) === 'magician' && firstTurn(s, a)) return ['gainResources']
      if (drawn(a) === 'chariot' && firstTurn(s, a)) return ['draw']
      return drawn(a) === 'strength' && s.round <= 1 ? ['playAssets'] : []
    },
    keepsOpeningHand: (_s, a) => drawn(a) === 'hangedMan',
    currentHandSize: (_s, a) => (drawn(a) === 'hermit' ? -3 : 0),
    openingHandCards: (_s, a) => (drawn(a) === 'chariot' ? -2 : 0),
    currentExtraSlots: (_s, a) => Object.fromEntries(taken(a).map((slot) => [slot, -1])),
    onFinalAgenda: (_s, a, agenda) => finalDoom(a, agenda),
    whenGameEndsInPlay: (s, a, reason) => {
      // RR Elimination: resigning is not being defeated.
      if (reason !== 'elimination' || getInvestigator(s, a.owner).resigned) return []
      if (drawn(a) === 'fool')
        return [{ type: 'EarnExperience', investigator: a.owner, amount: -2 }]
      return drawn(a) === 'world' && s.campaignLog
        ? ask(
            a.owner,
            (['physical', 'mental'] as const).map((k) => ({
              label: k === 'physical' ? 'choice.sufferPhysical' : 'choice.sufferMental',
              then: [{ type: 'SufferTrauma', investigator: a.owner, [k]: 1 } as Message],
            })),
          )
        : []
    },
  })

/** Justice, reversed: the final agenda enters play with 1 doom. */
const finalDoom = (a: Asset, agenda?: AgendaDeck): Message[] =>
  drawn(a) === 'justice'
    ? [{ type: 'PlaceDoom', amount: 1, ...(agenda ? { agenda } : {}) }, { type: 'CheckAgenda' }]
    : []
