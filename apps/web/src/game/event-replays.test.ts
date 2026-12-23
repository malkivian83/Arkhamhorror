import { expect, it } from 'vitest'
import { allPlayerCardDefs, playerCardBehavior } from '@lcg/engine'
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

import data from '../../../../packages/cards/src/data/event-replays.json'
import en from '../../../../packages/cards/src/event-replays/source-en.json'
import es from '../../../../packages/cards/src/event-replays/source-es.json'
it.each(data)('$code is unique and has official EN/ES presentation', (card) => {
  expect(allPlayerCardDefs().filter((c) => c.code === card.code)).toHaveLength(1)
  expect(reprintSource(card.code)).toBe(card.code)
  expect(playerCardBehavior(card.code)).toBeDefined()
  for (const lang of ['en', 'es'] as const) {
    const source = (lang === 'en' ? en : es).find((c) => c.code === card.code)!
    const shown = fallbackCards(lang).filter((c) => c.code === card.code)
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ name: source.name, text: source.text, traits: source.traits })
    expect(cardImages(card.code, false, lang)[0]).toContain('/' + lang + '/' + card.code)
  }
})
it.each(data.filter((c) => !c.bondedCard))(
  '$code can be bought and starts with its bonded cards set aside',
  (card) => {
    const buyer = investigatorCards().find((i) =>
      cardPool(i.code).some((c) => c.code === card.code),
    )!
    expect(buyer).toBeDefined()
    const research = playerCardBehavior(card.code)?.requiredResearch
    // RR Researched: it can only upgrade its lower-level version.
    const replaces = research ? '10044' : undefined
    const cards = [
      ...(replaces ? [replaces] : []),
      ...(buyer.signatures ?? []),
      ...cardPool(buyer.code)
        .filter(
          (c) =>
            c.code !== card.code &&
            !/^(09042|09060|09079|09101)$/.test(c.code) &&
            c.code !== replaces &&
            c.xp === 0 &&
            !playerCardBehavior(c.code)?.permanent &&
            ((c.classes ?? [c.class]).includes(buyer.class) || c.class === 'neutral'),
        )
        .slice(0, (buyer.deckSize ?? 30) - (replaces ? 1 : 0))
        .map((c) => c.code),
    ]
    let campaign = newCampaign('brethren-of-ash', [{ investigator: buyer.code, cards }], 'easy')
    const id = campaign.investigators[0]!.id
    campaign.log.investigators[id]!.xp = 40
    const find = () =>
      purchaseOptions(campaign, id).find((o) => o.code === card.code && o.replaces === replaces)
    if (research) {
      expect(find()).toBeUndefined()
      campaign.log.notes = [...campaign.log.notes, research]
    }
    const offer = find()!
    expect(offer).toBeDefined()
    // Exceptional cards cost twice their level in experience.
    expect(offer.cost).toBe(
      card.xp === 0 ? (offer.needsRemoval ? 1 : 0) : card.xp * (card.exceptional ? 2 : 1),
    )
    campaign = purchase(
      campaign,
      id,
      card.code,
      replaces
        ? { upgrade: true, replaces }
        : { remove: campaign.investigators[0]!.deck.find(isStandard)! },
    )
    if (replaces) expect(campaign.investigators[0]!.deck).not.toContain(replaces)
    const i = startScenario(campaign, 3, false).investigators[0]!
    expect([...i.hand, ...i.deck, ...i.discard]).toContain(card.code)
    expect(i.outOfPlay ?? []).toEqual(
      expect.arrayContaining((card.bonded ?? []).map((b) => b.code)),
    )
  },
)
it('never offers the bonded Blade of Yoth for purchase', () => {
  expect(investigatorCards().some((i) => cardPool(i.code).some((c) => c.code === '10036'))).toBe(
    false,
  )
})
