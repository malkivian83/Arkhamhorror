// RR: Deckbuilding, Signature cards, Campaign Play.
import { expect, it } from 'vitest'
import { investigatorBehavior, playerCardDef } from '@lcg/engine'
import '../index'
import { isImplemented, newCampaign, startScenario } from '../campaign'
import { cardPool, investigatorCards, starterDeckList, validateDeck } from '../decks'

const PROFILES = [
  ['amina', '09011', 30],
  ['charlie', '09018', 30],
  ['george', '11017', 35],
  ['patrice', '06005', 42],
] as const

it.each(PROFILES)('%s has a legal starter deck and starts a campaign', (key, code, size) => {
  const d = starterDeckList(key, key, key)
  expect(d.investigator).toBe(code)
  expect(validateDeck(d)).toMatchObject({ size, problems: [] })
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
it('lets Charlie take level 0-2 cards of two classes only, besides Allies and neutrals', () => {
  // Guardian (Vicious Blow) and Seeker (Working a Hunch) are already in the deck.
  expect(swapped('charlie', ['12094'], ['01080'])).toEqual(['deck.problem.classChoice'])
  // Allies of any class do not count towards the chosen classes.
  expect(swapped('charlie', ['12094'], ['01048'])).toEqual([])
  // Without the Guardian card, Survivor can be the second class.
  expect(swapped('charlie', ['12025'], ['01080'])).toEqual([])
  const pool = cardPool('09018')
  expect(pool.some((c) => c.traits.includes('Ally') && (c.xp ?? 0) > 2)).toBe(true)
  expect(
    pool.every((c) => c.class === 'neutral' || c.traits.includes('Ally') || (c.xp ?? 0) <= 2),
  ).toBe(true)
})
it('gives each profile its printed deckbuilding options', () => {
  const pool = (code: string) => new Set(cardPool(code).map((c) => c.code))
  // Charms of any class, but no other Survivor cards.
  expect([pool('09011').has('01075'), pool('09011').has('01080')]).toEqual([true, false])
  // Level 0 Seeker and Rogue cards, up to 10.
  expect([pool('11017').has('12039'), pool('11017').has('01060')]).toEqual([true, false])
  expect(swapped('george', ['12089'], ['01050'])).toEqual(['deck.problem.optionLimit'])
  // Mystic cards of level 0-2.
  expect([pool('06005').has('01060'), pool('06005').has('12039')]).toEqual([true, false])
})
