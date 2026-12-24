import { expect, it } from 'vitest'
import {
  allPlayerCardDefs,
  availableAbilities,
  availableActions,
  dispatch,
  investigatorBehavior,
  type GameState,
  type Message,
} from '@lcg/engine'
import { patch, run, saved, table, withAsset, withEnemy } from '../dunwich-pilot/testing'

const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
/** Answers every question, saving the game each time, until nothing is pending. */
const play = (s: GameState, next: () => number, ...messages: Message[]) => {
  s = run(s, ...messages)
  for (let n = 0; s.pending; n++) {
    if (n > 400) throw new Error('Endless: ' + s.pending.question.prompt)
    s = saved(s)
    const { choices } = s.pending!.question
    expect(choices.length).toBeGreaterThan(0)
    const at = Math.floor(next() * choices.length)
    s = dispatch({ ...s, pending: null }, ...choices[at]!.then)
  }
  expect(s.queue).toEqual([])
  expect(s.skillTest).toBeNull()
  return s
}
const scene = (hand: string[] = []): GameState => {
  const changes = {
    hand: [...hand, '01060', '01086', '01088', '01018', '01025'],
    deck: ['01088', '01018', '01016', '01060', '01086', '01025'],
    discard: ['01016', '01088'],
    resources: 9,
    clues: 1,
    actionsRemaining: 3,
    actionsTaken: 0,
  }
  let s: GameState = {
    ...patch(changes, 'b')(patch(changes)(table({}, ['a', 'b']))),
    activeTurn: 'a',
    chaosBag: ['elderSign', 'elderSign', 0, 'skull'],
  }
  s = withAsset(s, '01016', { uses: 3 })
  s = withAsset(s, '05196', { uses: 1 })
  return withEnemy(s, { fight: 2, health: 3 }, 'a')
}
const everything = (s: GameState, seed: number) => {
  for (const action of availableActions(s, 'a'))
    play(s, random(seed++), { type: 'TakeAction', investigator: 'a', action })
  for (const o of availableAbilities(s, 'a'))
    play(s, random(seed++), { ...o, type: 'UseAbility', investigator: 'a' } as Message)
}

// Test files share the registry: leave out the made-up cards that others register.
const FRONTS = allPlayerCardDefs().filter(
  (c) => /^\d/.test(c.code) && c.type === 'investigator' && investigatorBehavior(c.code),
)
it.each(FRONTS)('$code $name works as a transfigured front', ({ code }) => {
  const s = run(scene(), { type: 'ReplaceFront', investigator: 'a', code })
  expect(s.investigators[0]).toMatchObject({ id: 'a', front: code })
  everything(s, parseInt(code))
  play(s, random(parseInt(code) + 7), { type: 'UpkeepPhase' })
})
it('Transfiguration and the coffer resolve through real actions', () => {
  for (let round = 0; round < 6; round++) everything(scene(['11076']), 500 + round * 37)
})
