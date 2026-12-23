// RR: Activate, Costs, Search, Shuffle, Play, Level, Removed from Game, Collection.
import {
  allPlayerCardDefs,
  getInvestigator,
  isPermanent,
  type Asset,
  type Choice,
  type GameState,
  type Message,
} from '@lcg/engine'
import { ask, cardName, continuation, registerAdvancedCard } from '../advanced-tests/common'
import { costlessAbilities } from '../extra-actions/register'
import {
  afterEntry,
  outside,
  card,
  entered,
  isAsset,
  playable,
  playFrom,
  skip,
  together,
  unique,
} from './common'

const KNOWLEDGE = '05231'
const known = (s: GameState, by: string) => ({
  controlled: Object.values(s.assets).filter(
    (a) =>
      a.owner === by && isAsset(a.code, 'Tome', 'Spell') && costlessAbilities(s, by, a).length > 0,
  ),
  held: unique(getInvestigator(s, by).hand).filter(
    (code) => isAsset(code, 'Tome', 'Spell') && outside(s, by, code, true, []).length > 0,
  ),
})
registerAdvancedCard({
  code: KNOWLEDGE,
  canPlay: (s, by) => {
    const { controlled, held } = known(s, by)
    return s.activeTurn === by && controlled.length + held.length > 0
  },
  play: (s, by) => {
    const { controlled, held } = known(s, by)
    return ask(
      by,
      [
        ...controlled.map((a): Choice => ({
          label: 'choice.card',
          params: { card: cardName(a.code) },
          target: { type: 'asset', id: a.id },
          then: [continuation(KNOWLEDGE, by, 'use', { asset: a.id })],
        })),
        ...held.map((code) =>
          card('choice.revealCard', code, [continuation(KNOWLEDGE, by, 'useHeld', { item: code })]),
        ),
      ],
      true,
    )
  },
  effect: (s, by, step, d) => {
    const code = String(d.item)
    if (step === 'use') {
      const a = s.assets[String(d.asset)]
      return a ? ask(by, costlessAbilities(s, by, a)) : []
    }
    if (step === 'useHeld')
      return ask(
        by,
        outside(s, by, code, true, [continuation(KNOWLEDGE, by, 'discard', { item: code })]),
      )
    return step === 'discard' && getInvestigator(s, by).hand.includes(code)
      ? ask(
          by,
          [
            card('choice.discardToDraw', code, [
              { type: 'DiscardFromHand', investigator: by, card: code },
              { type: 'DrawCards', investigator: by, amount: 1 },
            ]),
            skip,
          ],
          true,
        )
      : []
  },
})

const costless = (s: GameState, by: string, a: Asset | undefined): Message[] => {
  const options = a ? costlessAbilities(s, by, a) : []
  return options.length ? ask(by, [...options, skip], true) : []
}

const DEEDS = '10080'
registerAdvancedCard({
  code: DEEDS,
  additionalPlayActions: 1,
  noAttacksOfOpportunity: true,
  canPlay: (s, by) => getInvestigator(s, by).deck.length > 0,
  play: (_s, by) => [
    {
      type: 'BeginDeckSearch',
      investigator: by,
      then: { type: 'PlayerCardEffect', code: DEEDS, investigator: by, step: 'found' },
    },
  ],
  effect: (s, by, step, d) => {
    if (step === 'use') return costless(s, by, entered(s, by, d))
    if (step !== 'found') return []
    const shuffle: Message = { type: 'ShuffleDeck', investigator: by }
    const cards = unique(JSON.parse(String(d.cards)) as string[]).filter(
      (code) => isAsset(code, 'Illicit') && playable(s, by, code),
    )
    return cards.length
      ? ask(
          by,
          [
            ...cards.map((code) =>
              card('choice.takeCard', code, [
                playFrom(by, code, by, 'deck', [afterEntry(s, DEEDS, by, 'use', code)]),
                shuffle,
              ]),
            ),
            { label: 'choice.skip', then: [shuffle] },
          ],
          true,
        )
      : [shuffle]
  },
})

const PUSHED = '10113'
const spent = (s: GameState, by: string) =>
  unique(getInvestigator(s, by).discard).filter(
    (code) => isAsset(code, 'Weapon', 'Tool') && outside(s, by, code, false, []).length > 0,
  )
registerAdvancedCard({
  code: PUSHED,
  noAttacksOfOpportunity: true,
  canPlay: (s, by) => spent(s, by).length > 0,
  play: (s, by) =>
    ask(
      by,
      spent(s, by).map((code) =>
        card('choice.card', code, [continuation(PUSHED, by, 'use', { item: code })]),
      ),
    ),
  effect: (s, by, step, d) =>
    step === 'use'
      ? ask(
          by,
          outside(s, by, String(d.item), false, [
            {
              type: 'ShuffleCardsIntoDeck',
              investigator: by,
              cards: [String(d.item)],
              fromDiscard: true,
            },
          ]),
        )
      : [],
})

const SPEECH = '11116'
const recruits = (s: GameState, by: string) =>
  unique(getInvestigator(s, by).hand).filter(
    (code) => isAsset(code, 'Ally') && playable(s, by, code, { noCost: true }),
  )
registerAdvancedCard({
  code: SPEECH,
  parley: true,
  noAttacksOfOpportunity: true,
  requiredInvestigatorTraits: ['Civic', 'Performer', 'Socialite'],
  canPlay: (s, by) => together(s, by).some((i) => recruits(s, i.id).length > 0),
  play: (s, by) =>
    ask(
      by,
      together(s, by)
        .filter((i) => recruits(s, i.id).length > 0)
        .map((i) => ({
          label: 'choice.investigator',
          params: { name: i.name },
          target: { type: 'investigator', id: i.id },
          then: [continuation(SPEECH, i.id, 'ally')],
        })),
    ),
  effect: (s, by, step, d) => {
    if (step === 'use') return costless(s, by, entered(s, by, d))
    return step === 'ally'
      ? ask(
          by,
          [
            ...recruits(s, by).map((code) =>
              card('choice.playFree', code, [
                playFrom(by, code, by, 'hand', [afterEntry(s, SPEECH, by, 'use', code)], {
                  noCost: true,
                }),
              ]),
            ),
            skip,
          ],
          true,
        )
      : []
  },
})

const MEMORIES = '11125'
const CLASSES = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral']
/** Level 0 cards that could be played now, one per title: reprints are the same card. */
const collection = (s: GameState, by: string, faction?: string, type?: string) => {
  const seen = new Set<string>()
  const all = allPlayerCardDefs()
  // Signature cards have no level, although they cost no experience.
  const signatures = new Set(all.flatMap((def) => def.signatures ?? []))
  return all.filter((def) => {
    if (
      def.xp !== 0 ||
      signatures.has(def.code) ||
      (def.type !== 'asset' && def.type !== 'event') ||
      def.weakness ||
      def.story ||
      def.bondedCard ||
      isPermanent(def.code) ||
      (type && def.type !== type) ||
      (faction && !(def.classes ?? [def.class]).includes(faction))
    )
      return false
    const key = [def.name, def.subname, def.class].join('|')
    if (seen.has(key) || !playable(s, by, def.code, { noCost: true })) return false
    seen.add(key)
    return true
  })
}
registerAdvancedCard({
  code: MEMORIES,
  requiredInvestigatorTraits: ['Artist', 'Believer', 'Dreamer', 'Sorcerer'],
  afterCommittedTest: (_s, _t, succeeded, by) =>
    succeeded
      ? ask(
          by,
          [
            {
              label: 'choice.searchCollection',
              params: { card: cardName(MEMORIES) },
              then: [
                { type: 'RemoveCommittedCard', investigator: by, code: MEMORIES },
                continuation(MEMORIES, by, 'class'),
              ],
            },
            skip,
          ],
          true,
        )
      : [],
  effect: (s, by, step, d) => {
    const faction = String(d.faction)
    if (step === 'class') {
      const all = collection(s, by)
      return ask(
        by,
        CLASSES.flatMap((f) =>
          (['asset', 'event'] as const)
            .filter((type) =>
              all.some((x) => x.type === type && (x.classes ?? [x.class]).includes(f)),
            )
            .map((type) => ({
              label: `choice.collection_${f}_${type}`,
              then: [continuation(MEMORIES, by, 'card', { faction: f, type })],
            })),
        ),
      )
    }
    return step === 'card'
      ? ask(
          by,
          [
            ...collection(s, by, faction, String(d.type))
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((def) =>
                card('choice.playFree', def.code, [
                  playFrom(by, def.code, by, 'collection', [], { noCost: true }),
                ]),
              ),
            { label: 'choice.back', then: [continuation(MEMORIES, by, 'class')] },
          ],
          true,
        )
      : []
  },
})
