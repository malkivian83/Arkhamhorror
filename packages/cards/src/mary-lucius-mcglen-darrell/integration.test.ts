// RR: Deckbuilding, Signature cards, Campaign Play.
import { expect, it } from 'vitest'
import { investigatorBehavior, playerCardDef } from '@lcg/engine'
import '../index'
import { isImplemented, newCampaign, startScenario } from '../campaign'
import { cardPool, investigatorCards, starterDeckList, validateDeck } from '../decks'
import official from './decklist-51873.json'

const PROFILES = [
  ['mary', '07001'],
  ['lucius', '11004'],
  ['mcglen', '11011'],
  ['darrell', '09015'],
] as const

it.each(PROFILES)('%s has a legal starter deck and starts a campaign', (key, code) => {
  const d = starterDeckList(key, key, key)
  expect(d.investigator).toBe(code)
  expect(validateDeck(d)).toMatchObject({ size: 30, problems: [] })
  for (const c of [code, ...d.cards]) expect(isImplemented(c), c).toBe(true)
  expect(investigatorCards().filter((c) => c.code === code)).toHaveLength(1)
  for (const c of playerCardDef(code)!.signatures!)
    expect(d.cards.filter((x) => x === c)).toHaveLength(1)
  const game = startScenario(newCampaign('night-of-the-zealot', [key], 'standard', 3), 3, false)
  expect(game.investigators[0]!.id).toBe(code)
  expect(investigatorBehavior(code)).toBeDefined()
})

it('keeps the official Sister Mary list', () => {
  const cards = starterDeckList('mary', 'm', 'Mary').cards
  for (const [c, n] of Object.entries(official.slots))
    if (c !== '01000') expect(cards.filter((x) => x === c)).toHaveLength(n)
})

it.each(PROFILES)('%s does not offer signatures in the shop', (_key, code) => {
  const codes = cardPool(code).map((c) => c.code)
  expect(new Set(codes).size).toBe(codes.length)
  for (const [, other] of PROFILES)
    for (const c of playerCardDef(other)!.signatures!) expect(codes).not.toContain(c)
})
