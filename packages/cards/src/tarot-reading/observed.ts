// RR: Permanent, Setup, Search, Slots, Cancel, Trauma, Elimination. The tarot card affects only
// its owner: "each investigator" on it means the investigator it is in front of.
import {
  canPlayByEffect,
  getInvestigator,
  actualDiscard,
  playerCardDef,
  registerPlayerCard,
  type Asset,
  type Choice,
  type GameState,
  type Message,
  type SkillType,
  type SlotType,
} from '@lcg/engine'
import { cardName, continuation } from '../dunwich-pilot/effects'
import { TAROT, type Tarot } from './tarot'

const OBSERVED = '54013'
const FIRST_TEST: Partial<Record<Tarot, SkillType>> = {
  highPriestess: 'intellect',
  empress: 'agility',
  emperor: 'combat',
  hierophant: 'willpower',
}
const SLOTS: SlotType[] = ['hand', 'arcane', 'accessory', 'body', 'ally', 'head', 'tarot']

const chosen = (a: Asset) => a.abilityState?.tarot as Tarot | undefined
const mark = (a: Asset, values: Record<string, string | number | boolean>): Message => ({
  type: 'SetAssetAbilityState',
  asset: a.id,
  values,
})
const question = (investigator: string, prompt: string, choices: Choice[]): Message[] =>
  choices.length
    ? [
        {
          type: 'Ask',
          investigator,
          question: { kind: 'chooseOne', prompt, choices, alwaysAsk: true },
        },
      ]
    : []
const skip: Choice = { label: 'choice.skip', then: [] }
/** Draw one more random card from the tarot deck, or choose among the three drawn. */
const deal = (a: Asset, drawn: Tarot[]): Message[] =>
  drawn.length < 3
    ? [
        {
          type: 'RandomChoice',
          choices: TAROT.filter((t) => !drawn.includes(t)).map((t) => [
            continuation(OBSERVED, a.owner, 'drawn', {
              asset: a.id,
              cards: [...drawn, t].join(','),
            }),
          ]),
        },
      ]
    : question(
        a.owner,
        'prompt.tarot',
        drawn.map((t) => ({
          label: 'tarot.' + t,
          then: [
            mark(a, { tarot: t }),
            continuation(OBSERVED, a.owner, 'chosen', { asset: a.id, tarot: t }),
          ],
        })),
      )

/** Resolved when the game begins. */
function begins(s: GameState, a: Asset): Message[] {
  const me = getInvestigator(s, a.owner)
  switch (chosen(a)) {
    case 'lovers':
      return [
        {
          type: 'SearchDeck',
          investigator: me.id,
          traits: ['Ally'],
          cardType: 'asset',
          to: 'hand',
        },
      ]
    case 'strength': {
      const cards = [...new Set(me.hand)].filter(
        (code) =>
          playerCardDef(code)?.type === 'asset' &&
          canPlayByEffect(s, me.id, code, 'hand', false, 2),
      )
      return cards.length
        ? question(me.id, 'prompt.tarotStrength', [
            ...cards.map((code): Choice => ({
              label: 'choice.card',
              params: { card: cardName(code) },
              target: { type: 'hand', code },
              then: [
                {
                  type: 'PlayCard',
                  investigator: me.id,
                  code,
                  discount: 2,
                  noOpportunity: true,
                },
              ],
            })),
            skip,
          ])
        : []
    }
    case 'devil':
      return question(
        me.id,
        'prompt.tarotDevil',
        SLOTS.map((slot) => ({ label: 'slot.' + slot, then: [mark(a, { slot })] })),
      )
    case 'judgement':
      return s.chaosBag.includes('skull')
        ? [
            { type: 'RemoveChaosTokens', tokens: ['skull'] },
            { type: 'AddChaosTokens', tokens: [0], scenarioOnly: true },
          ]
        : []
    default:
      return []
  }
}

registerPlayerCard({
  code: OBSERVED,
  permanent: {},
  limitTitle: true,
  effect: (s, by, step, d) => {
    const a = s.assets[String(d.asset)]
    if (!a) return []
    if (step === 'drawn') return deal(a, String(d.cards).split(',') as Tarot[])
    if (step !== 'chosen') return []
    if (d.tarot !== 'tower') return []
    // It returns to the deck after the game: the campaign deck does not change.
    return question(
      by,
      'prompt.tarotTower',
      [...new Set(getInvestigator(s, by).deck)]
        .filter((code) => playerCardDef(code)?.weakness === 'basicweakness')
        .map((code) => ({
          label: 'choice.card',
          params: { card: cardName(code) },
          then: [
            { type: 'DiscardFromDeck', investigator: by, code },
            { type: 'RemoveFromDiscard', investigator: by, code },
          ],
        })),
    )
  },
  forced: (s, t, a) => {
    if (t.type === 'afterAssetEntersPlay') return t.asset === a.id && !chosen(a) ? deal(a, []) : []
    if (t.type === 'gameBegins') return begins(s, a)
    if (!('investigator' in t) || t.investigator !== a.owner) return []
    const card = chosen(a)
    if (t.type === 'beforeOpeningHand' && card === 'magician')
      return [{ type: 'GainResources', investigator: a.owner, amount: 3 }]
    if (t.type === 'turnBegins' && card === 'sun' && !a.abilityState?.used)
      return [mark(a, { used: true }), { type: 'GainActions', investigator: a.owner, amount: 2 }]
    if (t.type === 'afterSkillTest' && card && s.skillTest?.skill === FIRST_TEST[card])
      return a.abilityState?.testedRound === s.round ? [] : [mark(a, { testedRound: s.round })]
    return []
  },
  reactions: (s, t, a) => {
    const card = chosen(a)
    if (!('investigator' in t) || t.investigator !== a.owner) return []
    if (
      card === 'wheelOfFortune' &&
      t.type === 'whenRevealChaosToken' &&
      (s.skillTest?.revealing ?? s.tokenReveal)?.face === 'autoFail' &&
      s.acts[s.actIndex] &&
      a.abilityState?.usedAct !== s.actIndex
    )
      return [
        {
          key: `${a.id}:wheel:${s.actIndex}`,
          investigator: a.owner,
          label: 'ability.tarotWheel',
          target: { type: 'asset', id: a.id },
          then: [
            mark(a, { usedAct: s.actIndex }),
            { type: 'TreatRevealedTokenAs', token: 0, effectController: a.owner },
          ],
        },
      ]
    if (
      card === 'star' &&
      t.type === 'afterRevealChaosToken' &&
      t.token === 'elderSign' &&
      s.skillTest
    ) {
      const me = getInvestigator(s, a.owner)
      const heals = (['damage', 'horror'] as const)
        .filter((kind) => me[kind] > 0)
        .map((kind): Choice => ({
          label: kind === 'damage' ? 'choice.healDamage' : 'choice.healHorror',
          then: [{ type: 'Heal', investigator: a.owner, damage: 0, horror: 0, [kind]: 1 }],
        }))
      return heals.length
        ? [
            {
              key: `${a.id}:star`,
              investigator: a.owner,
              label: 'ability.tarotStar',
              target: { type: 'asset', id: a.id },
              then: question(a.owner, 'prompt.pilotTarget', heals),
            },
          ]
        : []
    }
    return []
  },
  skillModifier: (s, a, t) => {
    const card = chosen(a)
    return card &&
      t.investigator === a.owner &&
      t.skill === FIRST_TEST[card] &&
      a.abilityState?.testedRound !== s.round
      ? 1
      : 0
  },
  ownerVitals: (_s, a) => ({
    ...(chosen(a) === 'death' ? { health: 1 } : {}),
    ...(chosen(a) === 'temperance' ? { sanity: 1 } : {}),
  }),
  currentHandSize: (_s, a) => (chosen(a) === 'hermit' ? 3 : 0),
  openingHandCards: (_s, a) => (chosen(a) === 'chariot' ? 2 : 0),
  extraMulligans: (_s, a) => (chosen(a) === 'hangedMan' ? 2 : 0),
  currentExtraSlots: (_s, a) =>
    chosen(a) === 'devil' && a.abilityState?.slot ? { [a.abilityState.slot as SlotType]: 1 } : {},
  whenDeckEmpty: (s, a) => {
    // The bottom of the discard pile is its first card.
    const cards = actualDiscard(s, a.owner).slice(0, 10)
    if (chosen(a) !== 'moon' || a.abilityState?.used || !cards.length) return []
    return [
      mark(a, { used: true }),
      ...question(a.owner, 'prompt.tarotMoon', [
        {
          label: 'choice.tarotMoon',
          params: { n: cards.length },
          then: [{ type: 'ShuffleCardsIntoDeck', investigator: a.owner, cards, fromDiscard: true }],
        },
        skip,
      ]),
    ]
  },
  cancelsFinalDoom: (_s, a) =>
    chosen(a) === 'justice' && !a.abilityState?.used ? [mark(a, { used: true })] : [],
  whenGameEndsInPlay: (s, a, reason) => {
    // RR Elimination: resigning is not being defeated.
    if (reason === 'elimination' && !getInvestigator(s, a.owner).resigned) return []
    if (chosen(a) === 'fool') return [{ type: 'EarnExperience', investigator: a.owner, amount: 2 }]
    const record = s.campaignLog?.investigators[a.owner]
    if (chosen(a) !== 'world' || !record) return []
    const heals = (['physical', 'mental'] as const).filter((k) => record[`${k}Trauma`] > 0)
    return heals.length
      ? question(a.owner, 'prompt.tarotWorld', [
          ...heals.map((k): Choice => ({
            label: k === 'physical' ? 'choice.tarotPhysical' : 'choice.tarotMental',
            then: [{ type: 'SufferTrauma', investigator: a.owner, [k]: -1 } as Message],
          })),
          skip,
        ])
      : []
  },
})
