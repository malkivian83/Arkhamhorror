import { expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  dispatch,
  playableCards,
  playerCardDef,
  type Action,
  type GameState,
  type Message,
} from '@lcg/engine'
import { ghoul, spawnAt } from '@lcg/engine/testing'
import { patch, run, saved, table, withAsset, withEnemy } from '../dunwich-pilot/testing'
import weaknesses from '../data/bonded-weaknesses.json'
import protection from '../data/protective-effects.json'
import control from '../data/enemy-control.json'
import borrowed from '../data/borrowed-plays.json'
import support from '../data/attack-support.json'

const CARDS = [...weaknesses, ...protection, ...control, ...borrowed, ...support].filter(
  (c) => !('bondedCard' in c),
)
const HELPERS = ['01016', '06195', '01086', '01531', '01060', '01018', '01088', '05230']
/** Deterministic choices, different for every card. */
const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
const scene = (code: string, inPlay: boolean): GameState => {
  const changes = {
    skills: { willpower: 4, intellect: 4, combat: 4, agility: 4 },
    hand: [...(inPlay ? [] : [code, code]), ...HELPERS],
    deck: ['01088', '01018', '01086', code, '01060', '01088'],
    discard: ['01016', '01088', '01086'],
    resources: 20,
    clues: 2,
    actionsRemaining: 3,
    actionsTaken: 0,
    outOfPlay: (playerCardDef(code)?.bonded ?? []).flatMap((b) =>
      Array.from({ length: b.count }, () => b.code),
    ),
  }
  let s: GameState = {
    ...patch(changes, 'b')(patch(changes)(table({}, ['a', 'b']))),
    activeTurn: 'a',
    chaosBag: [0, 1, -1, 'skull'],
  }
  const uses = playerCardDef(code)?.uses?.count ?? 0
  if (inPlay) s = withAsset(s, code, { uses })
  s = withAsset(s, '01016', { uses: 1 })
  s = withAsset(s, '01531')
  s = withEnemy(s, { fight: 2, health: 3 }, 'a')
  s = withEnemy(s, { fight: 3, health: 9 }, 'b')
  return run(s, spawnAt(Object.keys(s.locations)[1]!, { ...ghoul, health: 9 }))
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
  return s
}

it.each(CARDS)('$code $name resolves through the real actions of a turn', (card) => {
  const asset = card.type === 'asset'
  for (const inPlay of asset ? [false, true] : [false])
    for (let round = 0; round < 3; round++) {
      const next = random(Number(card.code) + round * 97)
      const s = scene(card.code, inPlay)
      const action = availableActions(s, 'a').find(
        (a: Action) => a.kind === 'play' && a.card === card.code,
      )
      if (!inPlay && action) {
        const done = play(s, next, { type: 'TakeAction', investigator: 'a', action })
        expect(done.queue).toEqual([])
        expect(done.skillTest).toBeNull()
      }
      if (!inPlay && playableCards(s, 'a', true).includes(card.code)) {
        const done = play(s, next, { type: 'PlayCard', investigator: 'a', code: card.code })
        expect(done.queue).toEqual([])
        expect(done.skillTest).toBeNull()
      }
      for (const o of availableAbilities(s, 'a').slice(0, 14)) {
        const done = play(s, next, { ...o, type: 'UseAbility', investigator: 'a' } as Message)
        expect(done.queue).toEqual([])
        expect(done.skillTest).toBeNull()
        expect(Object.values(done.assets).filter((a) => a.virtual ?? a.leaving)).toEqual([])
      }
    }
})
