// RR: Uses, Limits. The new counters survive a saved session with a pending choice.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { dispatch, type GameState } from '@lcg/engine'
import { choose, ghoul, throughSetup } from '@lcg/engine/testing'
import { decodeSession, session } from './session'
import { markOf } from './undo'

it('keeps evidence on enemies and the first discovery of the turn after loading', () => {
  const initial = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['darrell'], 'standard'), 7, true),
  )
  const here = initial.investigators[0]!.location!
  const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
  const ready = clear({
    ...initial,
    interactive: true,
    activeTurn: '09015',
    locations: { ...initial.locations, [here]: { ...initial.locations[here]!, clues: 3 } },
  })
  const placed = choose(
    dispatch(ready, { type: 'SpawnEnemy', card: ghoul, location: here, engageWith: null }),
    'ability.kodakPlace',
  )
  const pending = dispatch(clear(placed), {
    type: 'DiscoverClues',
    investigator: '09015',
    location: here,
    amount: 1,
  })
  expect(pending.pending).not.toBeNull()
  const loaded = decodeSession(
    JSON.stringify(session(pending, { base: pending, inputs: [], marks: [markOf(pending)] }, null)),
  ).state!
  expect(Object.values(loaded.enemies).map((e) => e.evidence)).toEqual([1])
  expect(loaded.investigators[0]!.lastDiscovery).toEqual(pending.investigators[0]!.lastDiscovery)
  const moved = choose(loaded, 'ability.kodakMove')
  expect(Object.values(moved.assets).find((a) => a.code === '09016')!.uses).toBe(1)
})
