// RR: Deckbuilding, Signature cards, Campaign Play.
import { expect, it } from 'vitest'
import { investigatorBehavior, playerCardDef } from '@lcg/engine'
import '../index'
import { isImplemented, newCampaign, startScenario } from '../campaign'
import { cardPool, investigatorCards, starterDeckList, validateDeck } from '../decks'

const PROFILES = [
  ['wilson', '10001'],
  ['marion', '11001'],
  ['kohaku', '10012'],
  ['kymani', '09008'],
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

it('starts Kymani with 5 additional experience, and nobody else here', () => {
  const xp = (key: string, code: string) =>
    newCampaign('night-of-the-zealot', [key], 'standard', 3).log.investigators[code]!.xp
  expect(PROFILES.map(([key, code]) => xp(key, code))).toEqual([0, 0, 0, 5])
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
it('gives Marion the events of one chosen trait, plus up to 5 level 0 Survivor cards', () => {
  // Improvised is already in the deck; two Rogue Gambits cannot join it.
  expect(swapped('marion', ['01023', '01024'], ['11053', '03030'])).toEqual([
    'deck.problem.traitChoice',
  ])
  // Without the Improvised events, Gambit can be the chosen trait.
  expect(swapped('marion', ['04033', '09100'], ['03030', '05160'])).toEqual([])
  // Survivor events of the chosen trait do not use up the 5 other Survivor cards.
  expect(swapped('marion', ['01023', '01024'], ['01080', '01081'])).toEqual([])
  expect(swapped('marion', ['01023', '01024', '02105'], ['01080', '01081', '04111'])).toEqual([
    'deck.problem.optionLimit',
  ])
  // Only events: a Fortune skill of another class does not fit.
  expect(swapped('marion', ['01023'], ['02026'])).toContain('deck.problem.notAllowed')
})
it('gives each profile its printed deckbuilding options', () => {
  const pool = (code: string) => new Set(cardPool(code).map((c) => c.code))
  const wilson = pool('10001'),
    kohaku = pool('10012'),
    kymani = pool('09008')
  // Tools of any class; Improvised of level 0-1; no other Survivor cards.
  expect([wilson.has('60305'), wilson.has('04033'), wilson.has('01080')]).toEqual([
    true,
    true,
    false,
  ])
  expect(swapped('wilson', ['12025', '12093', '12089'], ['04033', '09100', '04272'])).toEqual([
    'deck.problem.optionLimit',
  ])
  // Blessed and Cursed of any class, level 0 Occult.
  expect([kohaku.has('07034'), kohaku.has('07028'), kohaku.has('01080')]).toEqual([
    true,
    true,
    false,
  ])
  expect([kymani.has('11021'), kymani.has('01016')]).toEqual([true, false])
})
