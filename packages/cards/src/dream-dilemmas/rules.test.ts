import { it, expect } from 'vitest'
import { dispatch, type GameState, type Enemy } from '@lcg/engine'
import { choose, ghoul } from '@lcg/engine/testing'
import { game, me, patch } from '../dunwich-pilot/testing'
const hunt = '09107',
  dream = '09115'
const foe = (id: string, location: string, other: Partial<Enemy> = {}): Enemy => ({
  ...ghoul,
  id,
  location,
  engagedWith: null,
  exhausted: false,
  damageTaken: 0,
  maxHealth: 4,
  doom: 0,
  ...other,
})
const setup = (deck: string[], others?: string[]): GameState => {
  const s = game(others ? ['a', 'b'] : ['a'])
  return {
    ...s,
    interactive: true,
    pending: null,
    queue: [],
    investigators: s.investigators.map((i) => ({
      ...i,
      deck: i.id === 'a' ? deck : others!,
      hand: [],
      discard: [],
    })),
  }
}
const draw = (s: GameState) => dispatch(s, { type: 'DrawCards', investigator: 'a', amount: 1 })
it('draws again with no enemies and respects the shared two dilemma limit', () => {
  const s = setup([hunt, '01088'])
  expect(me(draw(s)).hand).toEqual(['01088'])
  expect(me(draw({ ...s, dilemmasResolved: { round: s.round, count: 2 } })).hand).toEqual([])
})
it('moves unengaged enemies one step even exhausted but excludes Elite and engaged enemies', () => {
  const s = choose(
    draw({
      ...setup([hunt]),
      enemies: {
        x: foe('x', 'C', { exhausted: true }),
        y: foe('y', 'C', { traits: ['Elite'] }),
        z: foe('z', 'A', { engagedWith: 'a' }),
      },
    }),
    'choice.dreamHunt',
  )
  expect(s.enemies.x?.location).toBe('B')
  expect(s.enemies.y?.location).toBe('C')
  expect(s.enemies.z?.engagedWith).toBe('a')
})
it('lets the lead investigator resolve a tie', () => {
  const s = patch({ location: 'C' }, 'b')(setup([hunt], []))
  const t = choose(draw({ ...s, enemies: { x: foe('x', 'B') } }), 'choice.dreamHunt')
  expect(t.pending?.question.choices).toHaveLength(2)
  expect(choose(t, 'choice.pilotMove', { location: 'Room A' }).enemies.x?.location).toBe('A')
})
it('disengages and moves away without spending an action', () => {
  const s = setup([hunt])
  const t = choose(
    draw({ ...s, enemies: { x: foe('x', 'A', { engagedWith: 'a' }) } }),
    'choice.dreamFlee',
  )
  expect(me(t).location).toBe('B')
  expect(me(t).actionsRemaining).toBe(me(s).actionsRemaining)
  expect(t.enemies.x?.engagedWith).toBeNull()
})
it('resolves a shared row, returns only weaknesses and preserves untouched cards', () => {
  const s = draw(
    setup([dream, '01007', '01088', '01089', '01090'], ['01091', '01092', '01093', '01094']),
  )
  expect(s.pending?.question.choices).toHaveLength(3)
  const t = choose(JSON.parse(JSON.stringify(s)), 'choice.dreamPile', { n: 2 })
  expect(me(t).hand).toEqual(['01088'])
  expect(me(t).deck.slice().sort()).toEqual(['01007', '01090'])
  expect(me(t).discard).toEqual([dream])
  expect(t.investigators[1]).toMatchObject({ hand: ['01092'], deck: ['01094'], discard: [] })
})
it('handles short decks and resolves a dilemma drawn from the chosen pile', () => {
  const s = draw(setup([dream, '01089', hunt, '01090', '01088'], ['01093']))
  const t = choose(s, 'choice.dreamPile', { n: 2 })
  expect(me(t).hand).toEqual(['01088'])
  expect(t.investigators[1]).toMatchObject({ hand: [], deck: [] })
  expect(t.dilemmasResolved?.count).toBe(2)
})
