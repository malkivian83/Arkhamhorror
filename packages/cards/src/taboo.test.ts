import { commitIcons, dispatch, playableCards, type SkillTest } from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import { expect, it } from 'vitest'
import { ANDRE, clear, makeGame, withAndre, effectTest } from './andre-patel/testing'
import { newCampaign, purchaseOptions, startScenario, purchase, removableCards } from './campaign'
import { starterDeckList, validateDeck } from './decks'
import { startingExperienceSpent } from './survivor-deck/card-08125'

// Grimoire 1.2 p.43. The entire list applies to the investigator who opted in.
it('charges extra XP without changing the level or other investigators', () => {
  const campaign = newCampaign(
    'brethren-of-ash',
    ['pete', 'wendy'],
    'easy',
    1,
    [],
    [],
    undefined,
    undefined,
    ['02005'],
  )
  expect(startScenario(campaign, 1).investigators.map((i) => i.taboo)).toEqual(['1.2', undefined])
  for (const i of campaign.investigators) {
    campaign.log.investigators[i.id]!.xp = 4
    expect(purchaseOptions(campaign, i.id).find((o) => o.code === '12082')).toMatchObject({
      level: 1,
      cost: i.taboo ? 3 : 1,
    })
    const bought = purchase(campaign, i.id, '12082', { remove: removableCards(campaign, i.id)[0]! })
    expect(bought.log.investigators[i.id]!.xp).toBe(i.taboo ? 1 : 3)
  }
  expect(startingExperienceSpent(['12082'], {}, '1.2')).toBe(3)
  expect(startingExperienceSpent(['12082'])).toBe(1)
})
it('rejects a second copy beyond the initial three XP only for Taboo decks', () => {
  const deck = starterDeckList('pete', 'deck', 'Pete')
  deck.cards.push('08125', '12082', '12082')
  const over = (taboo?: '1.2') =>
    validateDeck(deck, true, [], taboo).problems.some((p) => p.key === 'deck.problem.levelAtStart')
  expect(over()).toBe(false)
  expect(over('1.2')).toBe(true)
})
it.each(['60362', '60375'])('offers exhaustion only while Marcus %s is ready', (code) => {
  let s = dispatch(withAndre(clear(makeGame()), { taboo: '1.2', hand: [] }), {
    type: 'PutAssetIntoPlay',
    investigator: ANDRE,
    code,
  })
  const asset = () => Object.values(s.assets).find((a) => a.code === code)!
  s = dispatch(s, effectTest(9))
  expect(labels(s)).toEqual(['choice.tabooExhaust', 'choice.tabooHorror'])
  s = choose(s, 'choice.tabooExhaust')
  expect(asset()).toMatchObject({ exhausted: true, horror: 0 })
  s = dispatch(clear(s), effectTest(9))
  expect(asset().horror).toBe(1)
})
it.each(['60370', '60373'])('removes just the wild icon on %s for its committer', (code) => {
  const s = withAndre(makeGame(true), { taboo: '1.2' })
  const other = s.investigators.find((i) => i.id !== ANDRE)!
  const test = { skill: 'willpower' } as SkillTest
  expect(commitIcons(s, test, code, ANDRE)).toBe(0)
  expect(commitIcons(s, test, code, other.id)).toBe(1)
  expect(commitIcons(s, { ...test, skill: 'agility' }, code, ANDRE)).toBe(1)
  expect(commitIcons(s, test, code, ANDRE, 'hand', undefined, true)).toBe(1)
})
it('moves Glassing from the fast window to an action', () => {
  const s = withAndre(clear(makeGame()), { hand: ['60563'], resources: 5 })
  const t = withAndre(s, { taboo: '1.2' })
  expect(playableCards(s, ANDRE, true)).toContain('60563')
  expect(playableCards(t, ANDRE, true)).not.toContain('60563')
  expect(playableCards(t, ANDRE, false)).toContain('60563')
})
