// RR: Costs, Slots, Doom, Hidden, Peril, Weaknesses, Hand Size, Upkeep Phase, Limits.
import {
  actualDiscard,
  assetTraits,
  cardsInHand,
  discardLocked,
  enemiesAt,
  getInvestigator,
  playerCardDef,
  registerInvestigator,
  registerTreachery,
  skillValueFor,
  turnActionTiming,
  withinLimit,
  type Asset,
  type Choice,
  type EnemyCard,
  type GameState,
  type Message,
  type SkillTest,
} from '@lcg/engine'
import {
  ask,
  cardName,
  continuation,
  event,
  exhaust,
  mayParticipate,
  registerAdvancedCard as registerPlayerCard,
} from '../advanced-tests/common'
import { skip, together, unique } from '../borrowed-plays/common'
import { costlessAbilities } from '../extra-actions/register'

const controlled = (s: GameState, by: string) =>
  Object.values(s.assets).filter((a) => a.owner === by)
const allies = (s: GameState, by: string) =>
  controlled(s, by).filter((a) => assetTraits(a).includes('Ally'))
const asset = (label: string, a: Asset, then: Message[]): Choice => ({
  label,
  params: { card: cardName(a.code) },
  target: { type: 'asset', id: a.id },
  then,
})
const shuffleBack = (treachery: string): Message => ({
  type: 'ShuffleTreacheryIntoDeck',
  treachery,
})

// ----- Amina Zidane
const AMINA = '09011'
const WOE = '09012'
const WEAL = '09013'
type DoomHolder =
  | { type: 'asset'; id: string }
  | { type: 'enemy'; id: string }
  | { type: 'investigator'; id: string }
/** Cards at that investigator's location that can hold doom. */
const doomHolders = (
  s: GameState,
  by: string,
): { target: DoomHolder; name: string; doom: number }[] => {
  const at = getInvestigator(s, by).location
  if (at === null) return []
  const present = together(s, by)
  return [
    ...present.map((i) => ({
      target: { type: 'investigator' as const, id: i.id },
      name: i.name,
      doom: i.doom ?? 0,
    })),
    ...present.flatMap((i) =>
      controlled(s, i.id).map((a) => ({
        target: { type: 'asset' as const, id: a.id },
        name: cardName(a.code),
        doom: a.doom ?? 0,
      })),
    ),
    ...enemiesAt(s, at).map((e) => ({
      target: { type: 'enemy' as const, id: e.id },
      name: e.name,
      doom: e.doom ?? 0,
    })),
  ]
}
const placeDoom = (to: DoomHolder, amount: number): Message =>
  to.type === 'asset'
    ? { type: 'PlaceDoomOnAsset', asset: to.id, amount }
    : to.type === 'enemy'
      ? { type: 'PlaceDoomOnEnemy', enemy: to.id, amount }
      : { type: 'PlaceDoomOnInvestigator', investigator: to.id, amount }
/** "Then, if the other Word is in your discard pile, you may shuffle it into your deck." */
const recoverWord = (s: GameState, by: string, other: string): Message[] =>
  actualDiscard(s, by).includes(other) && !discardLocked(s, by)
    ? ask(
        by,
        [
          {
            label: 'choice.shuffleFromDiscard',
            params: { card: cardName(other) },
            then: [
              { type: 'ShuffleCardsIntoDeck', investigator: by, cards: [other], fromDiscard: true },
            ],
          },
          skip,
        ],
        true,
      )
    : []
/** [action] abilities of assets that could be resolved ignoring their costs. */
const freeActions = (s: GameState, by: string): Choice[] =>
  controlled(s, by).flatMap((a) => {
    const abilities = costlessAbilities(s, by, a, false)
    return abilities.length
      ? [
          asset('choice.wordOfWoe', a, [
            { type: 'PlaceDoomOnAsset', asset: a.id, amount: 1 },
            ...ask(by, abilities),
          ]),
        ]
      : []
  })

function registerAmina(code: string): boolean {
  if (code === AMINA) {
    const key = AMINA + ':asset'
    registerInvestigator({
      code,
      playModifiers: (s, i, card) =>
        playerCardDef(card)?.type === 'asset' &&
        mayParticipate(s, i.id) &&
        withinLimit(s, key, i.id, { per: 'round' })
          ? [
              {
                discount: 3,
                doom: 1,
                costs: [
                  {
                    type: 'UseAbility',
                    investigator: i.id,
                    key,
                    actions: 0,
                    provokes: false,
                    limit: { per: 'round' },
                    then: [],
                  },
                ],
              },
            ]
          : [],
      elderSign: (s, i) => {
        const from = doomHolders(s, i.id).filter((h) => h.doom > 0)
        return {
          modifier: 2,
          immediate:
            from.length && doomHolders(s, i.id).length > 1
              ? ask(
                  i.id,
                  [
                    ...from.map((h): Choice => ({
                      label: 'choice.moveAllDoom',
                      params: { card: h.name, n: h.doom },
                      target: h.target,
                      then: [
                        continuation(AMINA, i.id, 'to', {
                          from: h.target.type,
                          id: h.target.id,
                        }),
                      ],
                    })),
                    skip,
                  ],
                  true,
                )
              : [],
        }
      },
    })
    registerPlayerCard({
      code,
      effect: (s, by, step, d) => {
        const all = doomHolders(s, by)
        const from = all.find((h) => h.target.type === d.from && h.target.id === d.id)
        if (step !== 'to' || !from?.doom) return []
        return ask(
          by,
          all
            .filter((h) => h !== from)
            .map((h) => ({
              label: 'choice.moveDoomTo',
              params: { card: h.name, n: from.doom },
              target: h.target,
              then: [
                { type: 'RemoveDoom', target: from.target, amount: from.doom },
                placeDoom(h.target, from.doom),
              ],
            })),
          true,
        )
      },
    })
    return true
  }
  if (code === WOE) {
    registerPlayerCard({
      code,
      canPlay: (s, by) => turnActionTiming(s, by) !== null && freeActions(s, by).length > 0,
      play: (s, by) => [...ask(by, freeActions(s, by), true), continuation(WOE, by, 'then')],
      effect: (s, by) => recoverWord(s, by, WEAL),
    })
    return true
  }
  if (code === WEAL) {
    registerPlayerCard({
      code,
      // Only in the window opened by the test itself.
      canPlay: () => false,
      handReactions: (s, t, by) => {
        const test = s.skillTest
        const source = test?.source ? s.assets[test.source] : undefined
        return t.type === 'afterSkillTestInitiated' &&
          t.investigator === by &&
          test &&
          (source?.doom ?? 0) > 0
          ? event(code, by, [
              {
                type: 'BoostSkillTest',
                amount: skillValueFor(s, by, 'willpower', test.kind),
              },
              continuation(WEAL, by, 'then'),
            ])
          : []
      },
      effect: (s, by) => recoverWord(s, by, WOE),
    })
    return true
  }
  if (code === '09014') {
    registerPlayerCard({ code })
    registerTreachery({
      code,
      revelation: (s, by, self) => {
        const doomed = controlled(s, by).filter((a) => (a.doom ?? 0) > 0)
        return doomed.length
          ? ask(
              by,
              doomed.map((a) =>
                asset('choice.doomToAgenda', a, [
                  { type: 'RemoveDoom', target: { type: 'asset', id: a.id }, amount: 1 },
                  { type: 'PlaceDoom', amount: 1 },
                  { type: 'CheckAgenda' },
                ]),
              ),
            )
          : [shuffleBack(self.id)]
      },
    })
    return true
  }
  return false
}

// ----- Charlie Kane
const CHARLIE = '09018'
const BONNIE = '09019'
/** A wild icon matches any skill type. */
const allyBonus = (a: Asset, t: SkillTest) => {
  const icons = playerCardDef(a.code)?.icons
  return 1 + (icons?.wild ?? 0) + (t.skill === 'resource' ? 0 : (icons?.[t.skill] ?? 0))
}

function registerCharlie(code: string): boolean {
  if (code === CHARLIE) {
    registerInvestigator({
      code,
      slotModifier: { ally: 3 },
      testOptions: (s, t, i) =>
        t.investigator === i.id && mayParticipate(s, i.id)
          ? allies(s, i.id)
              .filter((a) => !a.exhausted)
              .map((a) => ({
                key: CHARLIE + ':ally:' + a.id,
                investigator: i.id,
                label: 'ability.charlieAlly',
                params: { card: cardName(a.code), n: allyBonus(a, t) },
                target: { type: 'asset' as const, id: a.id },
                then: [exhaust(a), { type: 'BoostSkillTest' as const, amount: allyBonus(a, t) }],
              }))
          : [],
      elderSign: (s, i) => ({
        modifier: 3,
        immediate: ask(
          i.id,
          together(s, i.id)
            .flatMap((x) => allies(s, x.id))
            .filter((a) => a.exhausted)
            .map((a) => asset('choice.readyAlly', a, [{ type: 'ReadyAsset', asset: a.id }])),
        ),
      }),
    })
    registerPlayerCard({ code })
    return true
  }
  if (code === BONNIE) {
    registerPlayerCard({
      code,
      observesExhaust: true,
      reactions: (s, t, a) =>
        t.type === 'afterAssetExhausted' && t.asset === a.id
          ? allies(s, a.owner)
              .filter((x) => x.id !== a.id && x.exhausted)
              .map((x) => ({
                key: a.id + ':ready',
                investigator: a.owner,
                label: 'ability.bonnieReady',
                params: { card: cardName(BONNIE), other: cardName(x.code) },
                target: { type: 'asset' as const, id: x.id },
                limit: { per: 'round' as const },
                then: [{ type: 'ReadyAsset' as const, asset: x.id }],
              }))
          : [],
    })
    return true
  }
  if (code === '09020') {
    registerPlayerCard({
      code,
      effect: (s, by, _step, d) => {
        const left = String(d.left).split(',').filter(Boolean)
        const a = s.assets[left[0] ?? '']
        const next = continuation(code, by, 'ally', { left: left.slice(1).join(',') })
        if (!left.length) return []
        if (!a || a.owner !== by) return [next]
        return ask(by, [
          ...(a.exhausted ? [] : [asset('choice.exhaustAsset', a, [exhaust(a), next])]),
          asset('choice.burdenDamage', a, [
            { type: 'DamageAsset', asset: a.id, damage: 1, horror: 1 },
            next,
          ]),
        ])
      },
    })
    registerTreachery({
      code,
      revelation: (s, by, self) => {
        const all = allies(s, by)
        return all.length
          ? [continuation(code, by, 'ally', { left: all.map((a) => a.id).join(',') })]
          : [shuffleBack(self.id)]
      },
    })
    return true
  }
  return false
}

// ----- George Barnaby
const GEORGE = '11017'
const RESOLVE = '11018'
const MOST = 5
const below = (s: GameState, by: string) => getInvestigator(s, by).beneath ?? []

function registerGeorge(code: string): boolean {
  if (code === GEORGE) {
    registerInvestigator({
      code,
      baseHandSize: (_s, i) => Math.min(MOST, i.beneath?.length ?? 0),
      commitsBeneath: true,
      afterOpeningHand: (s, i) =>
        s.interactive && !i.eliminated ? [continuation(GEORGE, i.id, 'opening')] : [],
      reactions: (s, t, i) =>
        t.type === 'afterHandDiscard' &&
        t.investigator === i.id &&
        mayParticipate(s, i.id) &&
        below(s, i.id).length < MOST &&
        !discardLocked(s, i.id)
          ? unique(t.cards)
              .filter((c) => actualDiscard(s, i.id).includes(c))
              .map((c) => ({
                key: GEORGE + ':discard',
                investigator: i.id,
                label: 'ability.georgeStore',
                params: { card: cardName(c) },
                limit: { per: 'phase' as const },
                then: [
                  {
                    type: 'StoreBeneath' as const,
                    investigator: i.id,
                    code: c,
                    from: 'discard' as const,
                    maximum: MOST,
                    then: [{ type: 'DrawCards' as const, investigator: i.id, amount: 1 }],
                  },
                ],
              }))
          : [],
      elderSign: (_s, i) => ({
        modifier: 1,
        immediate: [{ type: 'DrawCards', investigator: i.id, amount: 1 }],
      }),
    })
    registerPlayerCard({
      code,
      effect: (s, by, step) => {
        const hand = unique(getInvestigator(s, by).hand)
        return step === 'opening' && hand.length && below(s, by).length < MOST
          ? [
              {
                type: 'Ask',
                investigator: by,
                question: {
                  kind: 'chooseOne',
                  alwaysAsk: true,
                  prompt: 'prompt.openingBeneathAny',
                  choices: [
                    ...hand.map((c): Choice => ({
                      label: 'choice.storeBeneath',
                      params: { card: cardName(c), n: below(s, by).length },
                      target: { type: 'hand', code: c },
                      then: [
                        {
                          type: 'StoreBeneath',
                          investigator: by,
                          code: c,
                          from: 'hand',
                          maximum: MOST,
                          then: [continuation(GEORGE, by, 'opening')],
                        },
                      ],
                    })),
                    { label: 'choice.openingBeneathDone', then: [] },
                  ],
                },
              },
            ]
          : []
      },
    })
    return true
  }
  if (code === RESOLVE) {
    const spare = (s: GameState, by: string) =>
      unique(getInvestigator(s, by).hand).filter((c) => !playerCardDef(c)?.weakness)
    registerPlayerCard({
      code,
      afterCommittedTestEnds: (_s, _t, _success, by) => [continuation(RESOLVE, by, 'swap')],
      // One exchange at a time reaches the same result as exchanging several at once.
      effect: (s, by, step, d) => {
        if (step === 'with')
          return ask(
            by,
            spare(s, by).map((c) => ({
              label: 'choice.swapBeneathWith',
              params: { card: cardName(String(d.card)), other: cardName(c) },
              target: { type: 'hand' as const, code: c },
              then: [
                {
                  type: 'SwapBeneath' as const,
                  investigator: by,
                  beneath: String(d.card),
                  hand: c,
                },
                continuation(RESOLVE, by, 'swap'),
              ],
            })),
          )
        const cards = unique(below(s, by))
        return !getInvestigator(s, by).eliminated && cards.length && spare(s, by).length
          ? ask(
              by,
              [
                ...cards.map((c) => ({
                  label: 'choice.takeBeneath',
                  params: { card: cardName(c) },
                  then: [continuation(RESOLVE, by, 'with', { card: c })],
                })),
                skip,
              ],
              true,
            )
          : []
      },
    })
    return true
  }
  if (code === '11019') {
    registerPlayerCard({ code })
    registerTreachery({
      code,
      revelation: (s, by, self) =>
        below(s, by).length
          ? [{ type: 'DiscardInvestigatorBeneath', investigator: by }]
          : [shuffleBack(self.id)],
    })
    return true
  }
  return false
}

// ----- Patrice Hathaway
const PATRICE = '06005'
const VIOLIN = '06016'
const WATCHER = '06017'
const HAND = 5
const spareCards = (s: GameState, by: string) =>
  getInvestigator(s, by).hand.filter((c) => !playerCardDef(c)?.weakness)
const watcher: EnemyCard = {
  kind: 'enemy',
  code: WATCHER,
  name: cardName(WATCHER),
  traits: ['Monster', 'Extradimensional'],
  fight: 5,
  health: 2,
  evade: 5,
  damage: 3,
  horror: 0,
  keywords: ['hunter'],
}

function registerPatrice(code: string): boolean {
  if (code === PATRICE) {
    registerInvestigator({
      code,
      baseHandSize: () => HAND,
      upkeepDraw: (_s, i) => [continuation(PATRICE, i.id, 'discard')],
      elderSign: (_s, i) => ({
        modifier: 1,
        after: [continuation(PATRICE, i.id, 'recover')],
      }),
    })
    registerPlayerCard({
      code,
      effect: (s, by, step, d) => {
        const i = getInvestigator(s, by)
        if (i.eliminated) return []
        if (step === 'discard') {
          const cards = spareCards(s, by)
          return [
            ...cards.map((card): Message => ({
              type: 'DiscardFromHand',
              investigator: by,
              card,
              deferHandReaction: true,
            })),
            // Announces all of them as discarded at the same time.
            { type: 'ChooseDiscardFromHand', investigator: by, amount: 0, discarded: cards },
            continuation(PATRICE, by, 'draw'),
          ]
        }
        if (step === 'draw') {
          // Weaknesses that leave the hand as they are drawn do not count towards the 5 cards.
          const missing = HAND - cardsInHand(s, by)
          const seen = [i.hand.length, i.deck.length, i.discard.length].join()
          return missing > 0 && seen !== d.seen
            ? [
                { type: 'DrawCards', investigator: by, amount: missing },
                continuation(PATRICE, by, 'draw', { seen }),
              ]
            : []
        }
        const discard = actualDiscard(s, by)
        return step === 'recover' && discard.length > 1 && !discardLocked(s, by)
          ? ask(
              by,
              [
                ...unique(discard).map((kept): Choice => ({
                  label: 'choice.patriceKeep',
                  params: { card: cardName(kept) },
                  then: [
                    {
                      type: 'ShuffleCardsIntoDeck',
                      investigator: by,
                      cards: discard.filter((_, n) => n !== discard.indexOf(kept)),
                      fromDiscard: true,
                    },
                  ],
                })),
                skip,
              ],
              true,
            )
          : []
      },
    })
    return true
  }
  if (code === VIOLIN) {
    registerPlayerCard({
      code,
      fastOptions: (s, a) =>
        !a.exhausted && mayParticipate(s, a.owner) && spareCards(s, a.owner).length
          ? [
              {
                key: a.id + ':violin',
                investigator: a.owner,
                label: 'ability.violin',
                params: { card: cardName(VIOLIN) },
                target: { type: 'asset', id: a.id },
                then: [
                  exhaust(a),
                  ...ask(
                    a.owner,
                    unique(spareCards(s, a.owner)).map((c) => ({
                      label: 'choice.discard',
                      params: { card: cardName(c) },
                      target: { type: 'hand' as const, code: c },
                      then: [{ type: 'DiscardFromHand' as const, investigator: a.owner, card: c }],
                    })),
                  ),
                  continuation(VIOLIN, a.owner, 'choose'),
                ],
              },
            ]
          : [],
      effect: (s, by) =>
        ask(
          by,
          together(s, by).flatMap((i): Choice[] => [
            {
              label: 'choice.violinResource',
              params: { name: i.name },
              target: { type: 'investigator', id: i.id },
              then: [{ type: 'GainResources', investigator: i.id, amount: 1 }],
            },
            {
              label: 'choice.violinDraw',
              params: { name: i.name },
              target: { type: 'investigator', id: i.id },
              then: [{ type: 'DrawCards', investigator: i.id, amount: 1 }],
            },
          ]),
        ),
    })
    return true
  }
  if (code === WATCHER) {
    registerPlayerCard({ code, enemy: watcher, hiddenInHand: true })
    return true
  }
  return false
}

export function registerProfileCard(code: string): void {
  if (![registerAmina, registerCharlie, registerGeorge, registerPatrice].some((f) => f(code)))
    throw new Error('Unreviewed investigator card ' + code)
}
