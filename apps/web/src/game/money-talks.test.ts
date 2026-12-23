import { expect, it } from 'vitest'
import { allPlayerCardDefs, playerCardBehavior } from '@lcg/engine'
import {
  newCampaign,
  purchase,
  purchaseOptions,
  startScenario,
  isStandard,
  investigatorCards,
  cardPool,
  reprintSource,
} from '@lcg/cards'
import { cardImages } from './cards'
import { fallbackCards } from './fallbackCards'

import data from '../../../../packages/cards/src/data/money-talks.json'
import en from '../../../../packages/cards/src/money-talks/source-en.json'
import es from '../../../../packages/cards/src/money-talks/source-es.json'
it.each(data.filter((c) => reprintSource(c.code) === c.code))(
  '$code is unique, has legal deckbuilding/purchase behavior and official EN/ES presentation',
  (card) => {
    expect(allPlayerCardDefs().filter((c) => c.code === card.code)).toHaveLength(1)
    const offered = reprintSource(card.code)
    expect(offered).toBe(card.code)
    const behavior = playerCardBehavior(card.code)!,
      buyer = investigatorCards().find((i) => cardPool(i.code).some((c) => c.code === offered))!
    expect(behavior).toBeDefined()
    expect(buyer).toBeDefined()
    const cards = [
      ...(buyer.signatures ?? []),
      ...cardPool(buyer.code)
        .filter(
          (c) =>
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
    const offer = purchaseOptions(campaign, id).find((o) => o.code === offered && !o.replaces)!
    expect(offer).toBeDefined()
    // Exceptional cards cost twice their level in experience.
    expect(offer.cost).toBe(
      card.xp === 0 ? (offer.needsRemoval ? 1 : 0) : card.xp * ('exceptional' in card ? 2 : 1),
    )
    campaign = purchase(campaign, id, offered, {
      remove: campaign.investigators[0]!.deck.find(isStandard)!,
    })
    const s = startScenario(campaign, 3, false),
      i = s.investigators[0]!
    if (behavior.permanent)
      expect(Object.values(s.assets).some((a) => a.code === card.code)).toBe(true)
    else expect([...i.hand, ...i.deck, ...i.discard]).toContain(offered)
    for (const lang of ['en', 'es'] as const) {
      const source = (lang === 'en' ? en : es).find((c) => c.code === card.code)!,
        shown = fallbackCards(lang).filter((c) => c.code === card.code)
      expect(shown).toHaveLength(1)
      expect(shown[0]).toMatchObject({
        name: source.name,
        text: source.text.replace('que esté en tu Lugar', 'en cualquier Lugar'),
        traits: source.traits,
      })

      expect(cardImages(card.code, false, lang)[0]).toContain('/' + lang + '/' + card.code + '.jpg')
    }
  },
)

import { dispatch, skillTestValue } from '@lcg/engine'
import { choose } from '@lcg/engine/testing'
import { session, decodeSession } from './session'

it('restores a resource test and validates the payer', () => {
  const campaign = newCampaign('brethren-of-ash', ['daniela', 'pete'], 'easy')
  const s = startScenario(campaign, 42)
  const a = s.investigators[0]!,
    b = s.investigators[1]!
  a.hand = []
  b.hand = ['08054']
  b.resources = 7
  b.deck = ['01090']
  const started = dispatch(
    { ...s, queue: [], pending: null },
    {
      type: 'BeginSkillTest',
      investigator: a.id,
      skill: 'combat',
      difficulty: 2,
      kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
    },
  )
  const base = choose(started, 'ability.playCard', { card: 'Money Talks' })
  const save = () => JSON.stringify(session(base, { base, inputs: [], marks: [] }, campaign))
  const restored = decodeSession(save()).state!
  expect(restored.skillTest?.resourcePoolOf).toBe(b.id)
  expect(skillTestValue(restored).base).toBe(3)
  base.skillTest!.resourcePoolOf = 'missing'
  expect(() => decodeSession(save())).toThrow()
})
