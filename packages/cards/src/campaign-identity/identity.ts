// RR: Permanent, Exceptional, Search, Play, Investigator Cards, Max, Campaign Log, Defeat.
import {
  allPlayerCardDefs,
  assetTraits,
  cardCost,
  getInvestigator,
  investigatorBehavior,
  playerCardDef,
  registerInvestigator,
  registerPlayerCard,
  type Choice,
  type GameState,
  type Message,
  type PlayerCardDef,
  type ReactionOption,
} from '@lcg/engine'
import { ask, cardName, registerAdvancedCard } from '../advanced-tests/common'

// Its effect applies between scenarios (campaign.ts).
registerPlayerCard({ code: '04106', permanent: {} })
registerPlayerCard({ code: '11068a', permanent: {}, purchaseAtCreation: true, limitTitle: true })

const isSpellSource = (s: GameState, source?: string, event?: string) => {
  const asset = source ? s.assets[source] : undefined
  return asset
    ? assetTraits(asset).includes('Spell')
    : !!event && !!playerCardDef(event)?.traits.includes('Spell')
}
registerInvestigator({
  code: '11068b',
  skillModifier: (s, _self, t) =>
    isSpellSource(s, t.source, t.effectSource) ||
    (t.sourceSnapshot && assetTraits(t.sourceSnapshot).includes('Spell'))
      ? 2
      : 0,
  elderSign: (_s, self) => ({
    modifier: 0,
    immediate: [{ type: 'DrawCards', investigator: self.id, amount: 1 }],
  }),
})

const BRAND = '11080'
registerPlayerCard({
  code: BRAND,
  permanent: {},
  limitTitle: true,
  reactions: (s, t, a) => {
    if (t.type !== 'beforeOpeningHand' || t.investigator !== a.owner) return []
    const { deck, resources } = getInvestigator(s, a.owner)
    const signatures = new Set(allPlayerCardDefs().flatMap((c) => c.signatures ?? []))
    const key = 'branded:' + a.owner
    const recorded = s.campaignLog?.values[key]
    const titled = (code: string) => playerCardDef(code)?.name
    return [...new Set(deck)]
      .filter((code) => {
        const card = playerCardDef(code)
        if (card?.type !== 'asset') return false
        if (recorded) return card.name === recorded
        // Bought while creating the deck: the spell is chosen now, among those with one copy.
        return (
          card.traits.includes('Spell') &&
          !signatures.has(code) &&
          deck.filter((c) => titled(c) === card.name).length === 1
        )
      })
      .filter((code) => cardCost(s, a.owner, code) <= resources)
      .map((code): ReactionOption => ({
        key: `${a.id}:brand:${code}`,
        investigator: a.owner,
        label: 'ability.playBranded',
        params: { card: cardName(code), n: cardCost(s, a.owner, code) },
        target: { type: 'asset', id: a.id },
        limit: { per: 'game' },
        then: [
          ...(recorded
            ? []
            : [
                {
                  type: 'RecordNote' as const,
                  note: key,
                  value: titled(code)!,
                  hidden: true,
                } as Message,
              ]),
          {
            type: 'PlayCard',
            investigator: a.owner,
            code,
            // Before the game starts there is no location: only its cost is checked.
            effect: [],
            borrowed: { owner: a.owner, zone: 'deck', then: [] },
          },
          { type: 'ShuffleDeck', investigator: a.owner },
        ],
      }))
  },
})

const TRANSFIGURATION = '11076'
/** Investigators of the collection that nobody is playing, one per different front. */
const fronts = (s: GameState, by: string): PlayerCardDef[] => {
  const used = new Set(
    s.investigators.flatMap((i) => [
      playerCardDef(i.id)?.name,
      playerCardDef(i.front ?? i.id)?.name,
    ]),
  )
  const seen = new Set<string>()
  const own = getInvestigator(s, by).front
  return allPlayerCardDefs()
    .filter((c) => {
      if (c.type !== 'investigator' || !c.deckOptions || !c.skills || c.code === own) return false
      if (used.has(c.name) || !investigatorBehavior(c.code)) return false
      const front = [c.name, c.subname, ...Object.values(c.skills), c.health, c.sanity].join('|')
      if (seen.has(front)) return false
      seen.add(front)
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}
registerAdvancedCard({
  code: TRANSFIGURATION,
  canPlay: (s, by) => !s.remembered?.[TRANSFIGURATION] && fronts(s, by).length > 0,
  play: (s, by) => [
    { type: 'Remember', key: TRANSFIGURATION, value: 1 },
    ...ask(
      by,
      fronts(s, by).map((c): Choice => {
        const { willpower, intellect, combat, agility } = c.skills!
        return {
          label: 'choice.transfigure',
          params: {
            card: c.name,
            skills: [willpower, intellect, combat, agility].join(' / '),
            health: c.health ?? 0,
            sanity: c.sanity ?? 0,
          },
          then: [{ type: 'ReplaceFront', investigator: by, code: c.code }],
        }
      }),
      true,
    ),
  ],
})
