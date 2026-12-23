import { expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  canPlayByEffect,
  dispatch,
  playerCardDef,
  sheetChoices,
  requiredChoices,
  type GameState,
  type Message,
} from '@lcg/engine'
import approvals from './approvals.json'
import { patch, run, saved, table, withAsset, withEnemy } from '../dunwich-pilot/testing'
import { everyOption, neighbour, sheet } from './testing'

const CODES = approvals.cards.map((c) => c.code)
/** With a full sheet they are played outside the action menu. */
const FAST = ['09023', '09060', '09081', '09100']
const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
const NAMES = ['Shrivelling', 'Medical Texts', 'Old Book of Lore']
const full = (code: string, options = everyOption(code)) => {
  const bare = sheet(code, options)
  const rule = sheetChoices(code)
  const values = rule?.kind === 'asset' ? NAMES : (rule?.values() ?? [])
  return sheet(
    code,
    options,
    values.slice(0, requiredChoices(code, bare)).map((v) => rule!.prefix + v),
  )
}
/** Answers every question, saving the game each time, until nothing is pending. */
const play = (s: GameState, next: () => number, ...messages: Message[]) => {
  s = run(s, ...messages)
  for (let n = 0; s.pending; n++) {
    if (n > 500) throw new Error('Endless: ' + s.pending.question.prompt)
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
const scene = (options?: string[]): GameState => {
  const customizations = Object.fromEntries(CODES.map((c) => [c, full(c, options && [])]))
  const changes = {
    customizations,
    hand: [...CODES, '01088'],
    deck: ['01088', '01018', '01016', '01060', '01035', '01025', '01031'],
    discard: ['01016', '01088', '01060'],
    resources: 20,
    damage: 2,
    horror: 2,
    actionsRemaining: 3,
    actionsTaken: 0,
  }
  let s: GameState = {
    ...patch({ damage: 2 }, 'b')(patch(changes)(table({}, ['a', 'b']))),
    activeTurn: 'a',
    chaosBag: ['elderSign', 'skull', 0, 0, -4],
  }
  s = withAsset(s, '01016', { uses: 3 })
  s = withAsset(s, '01060', { uses: 3 })
  s = withAsset(s, '01035')
  for (const code of CODES)
    if (playerCardDef(code)!.type === 'asset')
      s = withAsset(s, code, {
        customization: customizations[code]!,
        uses: (playerCardDef(code)!.uses?.count ?? 0) + 3,
        ...(code === '09080' ? { atLocation: s.investigators[0]!.location! } : {}),
      })
  ;[s] = neighbour(s, { clues: 2 })
  return withEnemy(withEnemy(s, { fight: 2, health: 3 }, 'a'), { fight: 1, health: 2 })
}
/** Three rounds of random plays and abilities, each on top of the previous one. */
const session = (s: GameState, seed: number) => {
  const next = random(seed)
  for (let n = 0; n < 14; n++) {
    if (s.investigators[0]!.eliminated) break
    s = patch({ actionsRemaining: 3 })({ ...s, activeTurn: 'a' })
    const moves: Message[] = [
      ...availableActions(s, 'a').map((action): Message => ({
        type: 'TakeAction',
        investigator: 'a',
        action,
      })),
      ...availableAbilities(s, 'a').map(
        (o) => ({ ...o, type: 'UseAbility', investigator: 'a' }) as Message,
      ),
      ...FAST.filter((c) => canPlayByEffect(s, 'a', c, 'hand')).map((code): Message => ({
        type: 'PlayCard',
        investigator: 'a',
        code,
      })),
      { type: 'InvestigatorFastWindow' },
      { type: 'Forced', trigger: { type: 'roundEnds' } } as Message,
      { type: 'Forced', trigger: { type: 'roundBegins' } } as Message,
      { type: 'UpkeepPhase' },
    ]
    s = play(s, next, moves[Math.floor(next() * moves.length)]!)
  }
  return s
}
it.each([0, 1, 2, 3])('full sheets survive random play (%i)', (block) => {
  for (let seed = 0; seed < 12; seed++) session(scene(), block * 1000 + seed * 17 + 1)
})
it('bare sheets survive random play', () => {
  for (let seed = 0; seed < 12; seed++) session(scene([]), 9000 + seed * 17)
})
it('every card can be played with its full sheet', () => {
  for (const code of CODES.filter((c) => c !== '09061')) {
    const crowded = scene()
    // Some are unique: their copy in play leaves first.
    const { [code]: _copy, ...assets } = crowded.assets
    const s = { ...crowded, assets }
    const offered = availableActions(s, 'a').some((x) => x.kind === 'play' && x.card === code)
    expect(offered || canPlayByEffect(s, 'a', code, 'hand'), code).toBe(true)
    play(s, random(parseInt(code)), { type: 'PlayCard', investigator: 'a', code })
  }
})
it('the whole hand of enemies and traps is saved with the game', () => {
  const s = session(scene(), 77)
  expect(saved(s)).toEqual(JSON.parse(JSON.stringify(s)))
})
