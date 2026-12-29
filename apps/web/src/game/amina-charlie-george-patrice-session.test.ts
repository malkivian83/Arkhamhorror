// RR: Hidden, Fight. An enemy hidden in hand is chosen on its card and survives a saved session.
import { expect, it } from 'vitest'
import { newCampaign, startScenario } from '@lcg/cards'
import { availableActions, dispatch, findEnemy, type GameState } from '@lcg/engine'
import { choose, labels, throughSetup } from '@lcg/engine/testing'
import { choiceTarget } from './choiceTarget'
import { decodeSession, session } from './session'
import { markOf } from './undo'

it('keeps a fight against the Watcher in hand after loading', () => {
  const initial = throughSetup(
    startScenario(newCampaign('night-of-the-zealot', ['patrice'], 'standard'), 7, true),
  )
  const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
  const ready = clear({
    ...initial,
    interactive: true,
    activeTurn: '06005',
    phase: 'investigation',
    chaosBag: [1],
    investigators: initial.investigators.map((i) => ({
      ...i,
      hand: ['06017'],
      discard: [],
      actionsRemaining: 3,
      skills: { ...i.skills, combat: 9 },
    })),
  })
  const turn = dispatch(ready, { type: 'PlayerWindow', investigator: '06005' })
  const targets = turn.pending!.question.choices.map((c) => choiceTarget(turn, c))
  expect(targets).toContainEqual({ type: 'hand', code: '06017' })
  const action = availableActions(ready, '06005').find((a) => a.kind === 'fight')!
  const pending = dispatch(ready, { type: 'TakeAction', investigator: '06005', action })
  let s = decodeSession(
    JSON.stringify(session(pending, { base: pending, inputs: [], marks: [markOf(pending)] }, null)),
  ).state!
  const kind = s.skillTest!.kind
  expect(kind.type === 'fight' && findEnemy(s, kind.enemy)?.code).toBe('06017')
  for (let n = 0; s.pending && s.skillTest && n < 20; n++) {
    const all = labels(s)
    s = choose(
      s,
      ['choice.doneCommitting', 'choice.revealToken', 'choice.applyResults'].find((l) =>
        all.includes(l),
      ) ?? all[0]!,
    )
  }
  expect(s.investigators[0]).toMatchObject({ hand: [], discard: ['06017'] })
})
