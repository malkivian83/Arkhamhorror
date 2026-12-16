import { expect, it } from 'vitest'
import { dispatch } from './index'
import { choose, during, newTestGame, withBag, ghoul } from './testing'
import type { Enemy, GameState } from './types'
// Grimoire 1.2 pp.6,19. Count physical tokens and use remaining health, not printed health.
const investigate = (n: number, shroud: number, sealed: GameState['sealed'] = []) =>
  choose(
    during(newTestGame(), (s) => ({
      ...withBag(...Array(n).fill('blood'))(s),
      sealed,
      locations: { ...s.locations, A: { ...s.locations.A!, shroud } },
    })),
    'action.investigate',
  )
it('Blood chains, subtracts one per token and seals just one on failure', () => {
  const pass = investigate(2, 1)
  expect(pass.investigators[0]?.clues).toBe(1)
  expect(pass.chaosBag).toEqual(['blood', 'blood'])
  const fail = investigate(2, 2)
  expect(fail.investigators[0]?.clues).toBe(0)
  expect(fail.chaosBag).toEqual(['blood'])
  expect(fail.sealed).toMatchObject([{ token: 'blood', holder: { type: 'investigator', id: 'a' } }])
})
it('caps Blood at three on one investigator and twelve in play', () => {
  const sealed = Array.from({ length: 3 }, () => ({
    token: 'blood' as const,
    investigator: 'a',
    code: 'a',
    holder: { type: 'investigator' as const, id: 'a' },
  }))
  const s = investigate(1, 5, sealed)
  expect(s.chaosBag).toEqual(['blood'])
  expect(s.sealed).toHaveLength(3)
  const more = during(s, (x) => x, { type: 'AddChaosTokens', tokens: Array(15).fill('blood') })
  expect(more.chaosBag).toHaveLength(9)
})
const enemy = (id: string, fields: Partial<Enemy> = {}): Enemy => ({
  ...ghoul,
  id,
  name: id,
  location: 'B',
  engagedWith: null,
  maxHealth: 4,
  health: 4,
  damageTaken: 0,
  exhausted: false,
  ...fields,
})
const hunt = (changes: Partial<Enemy> = {}, tie = false) => {
  const s = newTestGame()
  return dispatch(
    {
      ...s,
      interactive: true,
      pending: null,
      queue: [],
      enemies: {
        hunter: enemy('hunter', { fight: 4, keywords: ['predator'], ...changes }),
        elite: enemy('elite', { traits: ['Elite'], damageTaken: 3 }),
        equal: enemy('equal', { fight: 4, damageTaken: 3 }),
        hurt: enemy('hurt', { damageTaken: 2 }),
        healthy: enemy('healthy', { damageTaken: tie ? 2 : 0 }),
        remote: enemy('remote', { location: 'A', damageTaken: 3 }),
      },
    },
    { type: 'Predators' },
  )
}
it('predator picks the weakest eligible prey and lets the lead break ties', () => {
  expect(hunt().enemies.hurt?.damageTaken).toBe(3)
  expect(hunt({ exhausted: true }).enemies.hurt?.damageTaken).toBe(2)
  expect(hunt({ engagedWith: 'a' }).enemies.hurt?.damageTaken).toBe(2)
  const tie = hunt({}, true)
  expect(tie.pending?.question.choices).toHaveLength(2)
  expect(choose(tie, 'choice.enemy', { enemy: 'healthy' }).enemies.healthy?.damageTaken).toBe(3)
})
it('a sealed Blood token returns to the bag when the investigator leaves play', () => {
  const s = investigate(1, 5)
  const next = dispatch(
    { ...s, pending: null, queue: [] },
    { type: 'EliminateInvestigator', investigator: 'a' },
  )
  expect(next.sealed ?? []).toHaveLength(0)
  expect(next.chaosBag).toEqual(['blood'])
})
it('predators act during the enemy phase and re-evaluate surviving prey', () => {
  const s = newTestGame()
  const next = dispatch(
    {
      ...s,
      pending: null,
      queue: [],
      enemies: {
        p: enemy('p', { fight: 4, keywords: ['predator'] }),
        q: enemy('q', { fight: 4, keywords: ['predator'] }),
        first: enemy('first', { damageTaken: 3 }),
        other: enemy('other'),
      },
    },
    { type: 'EnemyPhase' },
  )
  expect(next.enemies.first).toBeUndefined()
  expect(next.enemies.other?.damageTaken).toBe(1)
})
