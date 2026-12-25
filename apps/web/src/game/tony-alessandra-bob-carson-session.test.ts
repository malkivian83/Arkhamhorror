// RR: Additional Actions, Parley. The new counters survive a saved session with a pending choice.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { dispatch, type GameState } from '@lcg/engine'
import { choose, ghoul, throughSetup } from '@lcg/engine/testing'
import { decodeSession, session } from './session'
import { markOf } from './undo'

it('keeps bounties on enemies and the choice to place more after loading', () => {
  const initial = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['tony'], 'standard'), 7, true),
  )
  const here = initial.investigators[0]!.location!
  const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
  const spawned = dispatch(clear({ ...initial, interactive: true, activeTurn: '06003' }), {
    type: 'SpawnEnemy',
    card: ghoul,
    location: here,
    engageWith: null,
  })
  const enemy = Object.values(spawned.enemies)[0]!
  const pending = dispatch(
    clear({ ...spawned, enemies: { [enemy.id]: { ...enemy, bounties: 2 } } }),
    {
      type: 'Ask',
      investigator: '06003',
      question: {
        kind: 'chooseOne',
        prompt: 'prompt.pilotTarget',
        alwaysAsk: true,
        choices: [{ label: 'choice.skip', then: [] }],
      },
    },
  )
  expect(pending.pending).not.toBeNull()
  const loaded = decodeSession(
    JSON.stringify(session(pending, { base: pending, inputs: [], marks: [markOf(pending)] }, null)),
  ).state!
  expect(Object.values(loaded.enemies).map((e) => e.bounties)).toEqual([2])
  expect(Object.values(choose(loaded, 'choice.skip').enemies)[0]!.bounties).toBe(2)
})
