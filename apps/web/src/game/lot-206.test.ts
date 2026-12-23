import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createI18n } from 'vue-i18n'
import { messages } from '@lcg/i18n'
import { expect, it } from 'vitest'
import CustomizationSheet from '../components/CustomizationSheet.vue'
import { allPlayerCardDefs, playerCardBehavior, playerCardDef, sheetChoices } from '@lcg/engine'
import {
  cardPool,
  investigatorCards,
  isStandard,
  newCampaign,
  customize,
  reprintSource,
  startScenario,
  validateDeck,
} from '@lcg/cards'
import { cardImages } from './cards'
import { fallbackCards } from './fallbackCards'

const BATCHES = ['custom-sheets']
interface Card {
  code: string
  customizable: Record<string, number>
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

it('adds the thirteen customizable cards', () => {
  expect(new Set(CARDS.map((c) => c.code)).size).toBe(13)
})

it.each(CARDS)('$code is unique and has official EN/ES presentation', (card) => {
  expect(allPlayerCardDefs().filter((c) => c.code === card.code)).toHaveLength(1)
  expect(reprintSource(card.code)).toBe(card.code)
  expect(playerCardBehavior(card.code)).toBeDefined()
  for (const lang of ['en', 'es'] as const) {
    const source = LOTS.flatMap((lot) => lot[lang]).find((c) => c.code === card.code)!
    const shown = fallbackCards(lang).filter((c) => c.code === card.code)
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ name: source.name, text: source.text, traits: source.traits })
    expect(cardImages(card.code, false, lang)[0]).toContain('/' + lang + '/' + card.code)
  }
})

// RR Customizable: cards that record something are bought from their sheet, with that choice.
it.each(CARDS)('$code can be bought and put in a deck', (card) => {
  const buyer = investigatorCards().find(
    (i) =>
      // Monterey Jack stays at level 0 in this class: a marked box would not be legal.
      i.code !== '08007' &&
      i.class === playerCardDef(card.code)!.class &&
      cardPool(i.code).some((c) => c.code === card.code),
  )!
  expect(buyer).toBeDefined()
  const cards = [
    ...(buyer.signatures ?? []),
    ...cardPool(buyer.code)
      .filter(
        (c) =>
          !c.customizable &&
          c.xp === 0 &&
          !playerCardBehavior(c.code)?.permanent &&
          ((c.classes ?? [c.class]).includes(buyer.class) || c.class === 'neutral'),
      )
      .slice(0, buyer.deckSize ?? 30)
      .map((c) => c.code),
  ]
  let campaign = newCampaign('brethren-of-ash', [{ investigator: buyer.code, cards }], 'easy')
  const id = campaign.investigators[0]!.id
  campaign.log.investigators[id]!.xp = 10
  const rule = sheetChoices(card.code)
  const recorded = Object.fromEntries(
    (rule?.values() ?? []).slice(0, rule?.base ?? 0).map((v) => [rule!.prefix + v, 0]),
  )
  const [first] = Object.keys(card.customizable)
  const sheet = { ...recorded, [first!]: 1 }
  expect(
    validateDeck(
      { id, name: id, investigator: buyer.code, cards: campaign.investigators[0]!.deck },
      false,
    ).problems,
  ).toEqual([])
  campaign = customize(campaign, id, card.code, sheet, {
    copies: 1,
    remove: [campaign.investigators[0]!.deck.find(isStandard)!],
  })
  const s = startScenario(campaign, 3, false)
  const i = s.investigators[0]!
  expect([...i.hand, ...i.deck, ...i.discard]).toContain(card.code)
  expect(i.customizations).toEqual({ [card.code]: sheet })
})

it.each(['en', 'es'] as const)('shows every upgrade sheet in %s', async (locale) => {
  const labels = messages[locale].customization as unknown as Record<string, string> & {
    description: Record<string, string>
  }
  for (const card of CARDS) {
    const html = await renderToString(
      createSSRApp(CustomizationSheet, { code: card.code, copies: 1, sheet: {}, xp: 5 }).use(
        createI18n({ legacy: false, locale, messages }),
      ),
    )
    // The renderer escapes quotes and apostrophes.
    const text = html.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')
    for (const option of Object.keys(card.customizable)) {
      expect(text, card.code).toContain(labels[option])
      expect(text, card.code).toContain(labels.description[option])
    }
    expect(text, card.code).not.toMatch(/customization\.|recordedTrait\./)
  }
})

it('has a name in both languages for everything a sheet can record', () => {
  for (const card of CARDS) {
    const rule = sheetChoices(card.code)
    if (rule?.kind !== 'trait') continue
    for (const trait of rule.values())
      for (const locale of ['en', 'es'] as const)
        expect(messages[locale].recordedTrait, trait).toHaveProperty([trait])
  }
})
