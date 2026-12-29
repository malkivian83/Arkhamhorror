// RR: Investigator Setup. Whole turns at random with the four profiles, saving at every question.
import { expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  dispatch,
  playerCardDef,
  type GameState,
  type Message,
} from '@lcg/engine'
import { clear, patch, run, saved, withAsset, withEnemy } from '../dunwich-pilot/testing'
import { newTestGame, throughSetup } from '@lcg/engine/testing'
import { starterDeckList } from '../decks'

const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
function play(s: GameState, next: () => number, ...messages: Message[]): GameState {
  s = run(s, ...messages)
  for (let n = 0; s.pending; n++) {
    if (n > 400) throw new Error('Endless: ' + s.pending.question.prompt)
    s = saved(s)
    const { choices } = s.pending!.question
    expect(choices.length).toBeGreaterThan(0)
    s = dispatch({ ...s, pending: null }, ...choices[Math.floor(next() * choices.length)]!.then)
  }
  expect(s.queue).toEqual([])
  expect(s.skillTest).toBeNull()
  return s
}
const CASES = (
  [
    ['wilson', '10001', ['11021', '01087']],
    ['marion', '11001', ['12020']],
    ['kohaku', '10012', ['10013', '01060']],
    ['kymani', '09008', ['09009', '60305']],
  ] as const
).flatMap(([key, code, assets]) => [1, 2, 3, 4].map((round) => ({ key, code, assets, round })))

it.each(CASES)('$key plays and saves whole turns (seed $round)', ({ key, code, assets, round }) => {
  const deck = starterDeckList(key, key, key).cards
  const next = random(Number(code) + round * 97)
  const shuffled = [...deck].sort(() => next() - 0.5)
  const base = clear(throughSetup(newTestGame({ players: [code, 'b'] })))
  const mine = patch(
    {
      hand: shuffled.slice(0, 6),
      deck: shuffled.slice(6),
      discard: [],
      resources: 9,
      skills: playerCardDef(code)!.skills!,
      actionsRemaining: 3,
    },
    code,
  )({ ...base, interactive: true, assets: {} })
  let s: GameState = {
    ...mine,
    activeTurn: code,
    phase: 'investigation',
    chaosBag: ['elderSign', 'elderSign', 0, 'bless', 'bless', 'curse', 'curse', 'skull'],
  }
  for (const a of assets) s = withAsset(s, a, { uses: 2, owner: code })
  s = withEnemy(s, { fight: 2, health: 3 }, code)
  if (key === 'kymani')
    s = {
      ...s,
      enemies: Object.fromEntries(
        Object.entries(s.enemies).map(([id, e]) => [id, { ...e, exhausted: true }]),
      ),
    }
  for (const c of playerCardDef(code)!.signatures!)
    if (playerCardDef(c)!.weakness)
      s = play(s, next, { type: 'ResolveWeakness', investigator: code, code: c })
  for (let turn = 0; turn < 6; turn++) {
    const me = s.investigators.find((i) => i.id === code)!
    if (me.eliminated) break
    const steps: Message[] = [
      ...availableActions(s, code).map((action): Message => ({
        type: 'TakeAction',
        investigator: code,
        action,
      })),
      ...availableAbilities(s, code).map(
        (o) => ({ ...o, type: 'UseAbility', investigator: code }) as Message,
      ),
    ]
    if (!steps.length) break
    s = play(s, next, steps[Math.floor(next() * steps.length)]!)
    s = patch({ actionsRemaining: 3, damage: 0, horror: 0 }, code)(s)
  }
  play(s, next, { type: 'Forced', trigger: { type: 'roundEnds' } })
})
