// RR: Deckbuilding, Signature cards, Campaign Play.
import { expect, it } from 'vitest'
import { investigatorBehavior, playerCardDef } from '@lcg/engine'
import '../index'
import { isImplemented, newCampaign, startScenario } from '../campaign'
import { cardPool, investigatorCards, starterDeckList, validateDeck } from '../decks'

const PROFILES = [
  ['tony', '06003'],
  ['alessandra', '10009'],
  ['bob', '08016'],
  ['carson', '09001'],
] as const

it.each(PROFILES)('%s has a legal starter deck and starts a campaign', (key, code) => {
  const d = starterDeckList(key, key, key)
  expect(d.investigator).toBe(code)
  expect(validateDeck(d)).toMatchObject({ size: 30, problems: [] })
  for (const c of [code, ...d.cards]) expect(isImplemented(c), c).toBe(true)
  expect(investigatorCards().filter((c) => c.code === code)).toHaveLength(1)
  for (const c of playerCardDef(code)!.signatures!)
    expect(d.cards.filter((x) => x === c)).toHaveLength(
      playerCardDef(code)!.signatures!.filter((x) => x === c).length,
    )
  const game = startScenario(newCampaign('night-of-the-zealot', [key], 'standard', 3), 3, false)
  expect(game.investigators[0]!.id).toBe(code)
  expect(investigatorBehavior(code)).toBeDefined()
})

/** The starter deck with some of its cards (two copies each) replaced. */
const swapped = (key: string, out: string[], into: string[]) => {
  const d = starterDeckList(key, key, key)
  const kept = d.cards.filter((c) => !out.includes(c))
  return validateDeck(
    { ...d, cards: [...kept, ...into.flatMap((c) => [c, c])] },
    false,
  ).problems.map((p) => p.key)
}
it('takes the secondary class of Tony and Carson from the cards in the deck', () => {
  // Tony: Guardian events and skills are already there; a Survivor event does not fit too.
  expect(swapped('tony', ['01091'], ['01080'])).toEqual(['deck.problem.secondaryClass'])
  expect(swapped('tony', ['01022', '02017', '12025'], ['01080', '01081', '04111'])).toEqual([])
  expect(swapped('tony', ['01091', '01088', '01087'], ['12022', '12023', '60113'])).toEqual([
    'deck.problem.optionLimit',
  ])
  expect(swapped('tony', ['01091'], ['01018'])).toEqual(['deck.problem.notAllowed'])
  expect(swapped('carson', ['01080'], ['01022', '12039'].slice(1))).toEqual([])
})
it('allows Bob 5 level 0 Rogue cards and any number of upgraded ones', () => {
  expect(swapped('bob', ['01073', '01087'], ['01044', '01047'])).toEqual([])
  expect(swapped('bob', ['01073', '01087', '01076'], ['01044', '01047', '01050'])).toEqual([
    'deck.problem.optionLimit',
  ])
})
it('gives Alessandra every card with a Parley effect, whatever its class', () => {
  const pool = cardPool('10009').map((c) => c.code)
  for (const c of ['04105', '60265', '60160', '10114', '09101', '11088', '12035', '60173', '60277'])
    expect(pool).toContain(c)
  for (const c of ['01036', '01018']) expect(pool).not.toContain(c)
})

it.each(PROFILES)('%s does not offer signatures in the shop', (_key, code) => {
  const codes = cardPool(code).map((c) => c.code)
  expect(new Set(codes).size).toBe(codes.length)
  for (const [, other] of PROFILES)
    for (const c of playerCardDef(other)!.signatures!) expect(codes).not.toContain(c)
})
