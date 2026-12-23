import { expect, it } from 'vitest'
import { allPlayerCardDefs, playerCardBehavior, treacheryBehavior } from '@lcg/engine'
import {
  cardPool,
  investigatorCards,
  isStandard,
  newCampaign,
  purchase,
  purchaseOptions,
  reprintSource,
  startScenario,
} from '@lcg/cards'
import { cardImages } from './cards'
import { fallbackCards } from './fallbackCards'

const BATCHES = [
  'bonded-weaknesses',
  'protective-effects',
  'enemy-control',
  'borrowed-plays',
  'attack-support',
]
interface Card {
  code: string
  xp: number
  exceptional?: boolean
  bondedCard?: boolean
  bonded?: { code: string; count: number }[]
}
interface Source {
  code: string
  name: string
  text: string
  traits: string
}
const DATA = import.meta.glob<Card[]>('../../../../packages/cards/src/data/*.json', {
  import: 'default',
})
const SOURCES = import.meta.glob<Source[]>('../../../../packages/cards/src/*/source-*.json', {
  import: 'default',
})
const load = async (batch: string) => {
  const root = '../../../../packages/cards/src/'
  const [cards, en, es] = await Promise.all([
    DATA[`${root}data/${batch}.json`]!(),
    SOURCES[`${root}${batch}/source-en.json`]!(),
    SOURCES[`${root}${batch}/source-es.json`]!(),
  ])
  return { cards, en, es }
}
const LOTS = await Promise.all(BATCHES.map(load))
const CARDS = LOTS.flatMap((lot) => lot.cards)
/** 01568 repeats Mind Wipe (01068). */
const REPRINTS: Record<string, string> = { '01568': '01068' }

it('adds 61 codes: 54 cards or levels, one reprint and six bonded cards', () => {
  expect(new Set(CARDS.map((c) => c.code)).size).toBe(61)
  expect(CARDS.filter((c) => c.bondedCard)).toHaveLength(6)
})

it.each(CARDS)('$code is unique and has official EN/ES presentation', (card) => {
  expect(allPlayerCardDefs().filter((c) => c.code === card.code)).toHaveLength(1)
  expect(reprintSource(card.code)).toBe(REPRINTS[card.code] ?? card.code)
  expect(playerCardBehavior(card.code) ?? treacheryBehavior(card.code)).toBeDefined()
  for (const lang of ['en', 'es'] as const) {
    const source = LOTS.flatMap((lot) => lot[lang]).find((c) => c.code === card.code)!
    const shown = fallbackCards(lang).filter((c) => c.code === card.code)
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ name: source.name, text: source.text, traits: source.traits })
    expect(cardImages(card.code, false, lang)[0]).toContain('/' + lang + '/' + card.code)
  }
})

it.each(CARDS.filter((c) => !c.bondedCard && !REPRINTS[c.code]))(
  '$code can be bought and starts with its bonded cards set aside',
  (card) => {
    const buyer = investigatorCards().find((i) =>
      cardPool(i.code).some((c) => c.code === card.code),
    )!
    expect(buyer).toBeDefined()
    const cards = [
      ...(buyer.signatures ?? []),
      ...cardPool(buyer.code)
        .filter(
          (c) =>
            c.code !== card.code &&
            !/^(09042|09060|09079|09101)$/.test(c.code) &&
            c.xp === 0 &&
            !playerCardBehavior(c.code)?.permanent &&
            ((c.classes ?? [c.class]).includes(buyer.class) || c.class === 'neutral'),
        )
        .slice(0, buyer.deckSize ?? 30)
        .map((c) => c.code),
    ]
    let campaign = newCampaign('brethren-of-ash', [{ investigator: buyer.code, cards }], 'easy')
    const id = campaign.investigators[0]!.id
    campaign.log.investigators[id]!.xp = 40
    const offer = purchaseOptions(campaign, id).find((o) => o.code === card.code && !o.replaces)!
    expect(offer).toBeDefined()
    expect(offer.cost).toBe(
      card.xp === 0 ? (offer.needsRemoval ? 1 : 0) : card.xp * (card.exceptional ? 2 : 1),
    )
    const permanent = playerCardBehavior(card.code)?.permanent
    campaign = purchase(
      campaign,
      id,
      card.code,
      permanent ? {} : { remove: campaign.investigators[0]!.deck.find(isStandard)! },
    )
    const s = startScenario(campaign, 3, false)
    const i = s.investigators[0]!
    // Permanent cards start in play and never in the deck.
    if (permanent) expect(Object.values(s.assets).map((a) => a.code)).toContain(card.code)
    else expect([...i.hand, ...i.deck, ...i.discard]).toContain(card.code)
    expect(i.outOfPlay ?? []).toEqual(
      expect.arrayContaining((card.bonded ?? []).map((b) => b.code)),
    )
  },
)
it('never offers a bonded card for purchase', () => {
  const pools = new Set(investigatorCards().flatMap((i) => cardPool(i.code).map((c) => c.code)))
  expect(CARDS.filter((c) => c.bondedCard && pools.has(c.code))).toEqual([])
})
