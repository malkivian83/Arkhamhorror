// RR Damage and Horror, Forced, Max, Leaves Play
import { it, expect } from 'vitest'
import { dispatch, skillTestValue, playerCardBehavior, type GameState } from '@lcg/engine'
import { ghoul, choose } from '@lcg/engine/testing'
import { game, me, patch, withAsset } from '../dunwich-pilot/testing'
const key = '03315',
  blood = '08079'
const base = () =>
  patch({ hand: [], deck: Array<string>(12).fill('01088'), discard: [], resources: 3 })({
    ...game(),
    queue: [],
    pending: null,
    interactive: true,
  })
const horror = (s: GameState, n: number) =>
  dispatch(s, { type: 'TakeDamage', investigator: 'a', damage: 0, horror: n })
const owner = (s: GameState) => choose(s, 'choice.assignToInvestigator')
it('moves one point from the whole placement before checking defeat', () => {
  const s = owner(owner(owner(horror(withAsset(base(), key), 3))))
  expect(me(s).horror).toBe(2)
  expect(s.assets[key]?.horror).toBe(1)
})
it('does not intercept horror assigned to another asset', () => {
  const s = choose(horror(withAsset(withAsset(base(), key), '01033'), 1), 'choice.assignToAsset', {
    card: 'Dr. Milan Christopher',
  })
  expect(s.assets[key]?.horror).toBe(0)
  expect(s.assets['01033']?.horror).toBe(1)
})
it.each(['willpower', 'agility', 'combat', 'intellect'] as const)(
  'adds current horror to %s',
  (skill) => {
    const s = dispatch(withAsset(base(), key, { horror: 2 }), {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill,
      difficulty: 3,
      kind: { type: 'effect', source: key, onSuccess: [], onFail: [], onFailEach: [] },
    })
    expect(skillTestValue(s).total).toBe(me(s).skills[skill] + 2)
  },
)
it('mills ten when defeated and the available cards when returned to hand', () => {
  const s = owner(horror(withAsset(base(), key, { horror: 3 }), 1))
  expect(s.assets[key]).toBeUndefined()
  expect(me(s).deck).toHaveLength(2)
  expect(me(s).discard).toContain(key)
  expect(me(s).horror).toBe(0)
  const back = dispatch(withAsset(patch({ deck: ['01088'] })(base()), key), {
    type: 'ReturnAssetToHand',
    asset: key,
  })
  expect(me(back).hand).toEqual([key])
  expect(me(back).discard).toEqual(['01088'])
})
function attack(s: GameState) {
  const foe = {
    ...ghoul,
    id: 'foe',
    location: 'A',
    engagedWith: 'a',
    exhausted: false,
    damageTaken: 0,
    maxHealth: 4,
    doom: 0,
    damage: 1,
    horror: 1,
  }
  return dispatch(patch({ hand: [blood, blood] })({ ...s, enemies: { foe } }), {
    type: 'EnemyAttack',
    enemy: 'foe',
    investigator: 'a',
    exhaustAfter: false,
  })
}
it('charges one resource and draws once per point, only once per attack', () => {
  const s = choose(attack(base()), 'ability.playCard')
  expect(me(s)).toMatchObject({
    resources: 2,
    hand: [blood, '01088', '01088'],
    damage: 1,
    horror: 1,
  })
  expect(s.pending).toBeNull()
  expect(playerCardBehavior(blood)!.canPlay!(base(), 'a')).toBe(false)
})
it('blocks play if an Ally took a point, including a defeated Ally', () => {
  const s = choose(
    choose(attack(withAsset(base(), '01033')), 'choice.assignToAsset'),
    'choice.assignToInvestigator',
  )
  expect(me(s).horror).toBe(1)
  expect(s.pending).toBeNull()
  expect(me(s).hand).toEqual([blood, blood])
})
it('counts only the investigator’s points after the Key has taken horror', () => {
  const s = choose(owner(attack(withAsset(base(), key))), 'ability.playCard')
  expect(me(s).hand).toEqual([blood, '01088'])
  expect(s.assets[key]?.horror).toBe(1)
})
