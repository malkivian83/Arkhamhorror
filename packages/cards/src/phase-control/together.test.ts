import { expect, it } from 'vitest'
import {
  allPlayerCardDefs,
  availableAbilities,
  availableActions,
  dispatch,
  playableCards,
  playerCardDef,
  type GameState,
  type Message,
} from '@lcg/engine'
import { ghoul, spawnAt } from '@lcg/engine/testing'
import { patch, run, saved, table, withAsset, withEnemy } from '../dunwich-pilot/testing'
import CARDS from '../data/phase-control.json'

const [WATCH, WARP, DELIVERANCE, SHOW, STONE, RITE, LADY, TOME] = [
  '02305',
  '03311',
  '11079',
  '11108',
  '06329',
  '07019',
  '07262',
  '08070',
] as const
const HELPERS = ['01016', '01086', '01060', '01066', '01018', '01088']
/** Deterministic choices, different for every card. */
const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
const scene = (hand: string[], inPlay: string[], changes = {}): GameState => {
  const common = {
    skills: { willpower: 4, intellect: 4, combat: 4, agility: 4 },
    hand: [...hand, ...HELPERS],
    deck: ['01088', '01018', '01086', '01060', '01088'],
    discard: ['01016', '01088', '01086'],
    resources: 20,
    clues: 2,
    actionsRemaining: 3,
    actionsTaken: 0,
    ...changes,
  }
  let s: GameState = {
    ...patch(common, 'b')(patch(common)(table({}, ['a', 'b']))),
    activeTurn: 'a',
    chaosBag: [0, 1, -1, 'skull', 'bless', 'bless'],
  }
  for (const code of inPlay) s = withAsset(s, code, { uses: playerCardDef(code)?.uses?.count ?? 0 })
  for (const code of [RITE, LADY].filter((c) => inPlay.includes(c)))
    s = {
      ...s,
      sealed: [
        ...(s.sealed ?? []),
        ...Array.from({ length: 3 }, () => ({
          token: 'bless' as const,
          investigator: 'a',
          code,
          holder: { type: 'asset' as const, id: code },
        })),
      ],
    }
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
  expect(s.queue).toEqual([])
  expect(s.skillTest).toBeNull()
  expect(s.actionSnapshot).toBeUndefined()
  expect(Object.values(s.assets).filter((a) => a.virtual ?? a.leaving ?? a.actsAs)).toEqual([])
  return s
}
const everything = (s: GameState, seed: number) => {
  for (const action of availableActions(s, 'a'))
    play(s, random(seed++), { type: 'TakeAction', investigator: 'a', action })
  for (const code of playableCards(s, 'a', true))
    play(s, random(seed++), { type: 'PlayCard', investigator: 'a', code })
  for (const o of availableAbilities(s, 'a'))
    play(s, random(seed++), { ...o, type: 'UseAbility', investigator: 'a' } as Message)
}

it.each(CARDS)('$code $name resolves through the real actions of a turn', (card) => {
  for (let round = 0; round < 3; round++) {
    everything(scene([card.code, card.code], []), Number(card.code) + round * 97)
    if (card.type === 'asset') everything(scene([], [card.code]), Number(card.code) + round * 89)
  }
})

it('all of them work together', () => {
  for (let round = 0; round < 6; round++)
    everything(scene([WARP, DELIVERANCE], [WATCH, SHOW, STONE, RITE, LADY, TOME]), 700 + round * 31)
})

// Test files share the registry: leave out the made-up cards that others register.
const SPELLS = allPlayerCardDefs().filter(
  (c) =>
    /^\d/.test(c.code) &&
    c.traits.includes('Spell') &&
    ['asset', 'event'].includes(c.type) &&
    c.class !== 'weakness',
)
it.each(SPELLS)('$code $name can be paid with Shining Trapezohedron', ({ code }) => {
  for (let round = 0; round < 2; round++) {
    const s = scene([code], [STONE], { resources: 0, hand: [code, '01088'] })
    const seed = Number(code) + round * 53
    const action = availableActions(s, 'a').find((a) => a.kind === 'play' && a.card === code)
    if (action) play(s, random(seed), { type: 'TakeAction', investigator: 'a', action })
    if (playableCards(s, 'a', true).includes(code))
      play(s, random(seed), { type: 'PlayCard', investigator: 'a', code })
  }
})
it.each(SPELLS.filter((c) => c.type === 'asset'))(
  '$code $name can be revealed by True Magick',
  ({ code }) => {
    const s = scene([], [TOME], { hand: [code] })
    const offered = availableAbilities(s, 'a').filter((o) => o.key.startsWith(TOME))
    for (const [n, o] of offered.entries())
      for (let round = 0; round < 3; round++) {
        const done = play(s, random(Number(code) + n * 11 + round * 53), {
          ...o,
          type: 'UseAbility',
          investigator: 'a',
        } as Message)
        // The revealed card stays in hand and never enters play.
        expect(Object.values(done.assets).some((a) => a.owner === 'a' && a.code === code)).toBe(
          false,
        )
      }
  },
)
