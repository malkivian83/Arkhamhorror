// RR: Skill Tests ST.3, Committing Cards, Triggered Abilities, Peril.
import { expect, it } from 'vitest'
import {
  dispatch,
  skillTestValue,
  playerCardBehavior,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose } from '@lcg/engine/testing'
import { game as base, me, patch } from '../dunwich-pilot/testing'
import '../index'
const game = () =>
  patch({ hand: ['07160', '01090'], resources: 4, deck: ['01088'] })({
    ...base(['a', 'b']),
    queue: [],
    pending: null,
    interactive: true,
    phase: 'investigation',
    activeTurn: 'a',
    chaosBag: ['skull'],
  })
const run = (s: GameState, ...m: Message[]) => dispatch({ ...s, queue: [], pending: null }, ...m)
const start = (s = game(), by = 'a') =>
  run(s, {
    type: 'BeginSkillTest',
    investigator: by,
    skill: 'intellect',
    difficulty: 2,
    kind: { type: 'effect', source: 'Butterfly test', onSuccess: [], onFail: [], onFailEach: [] },
  })
const reveal = (s: GameState) => run(s, { type: 'RevealChaosToken' })
const play = (s: GameState) => choose(s, 'ability.playCard')
it('commits a matching skill after revealing a symbol, before token effects resolve', () => {
  let s = play(reveal(start()))
  s = choose(s, 'choice.investigator', { name: me(s).name })
  s = choose(s, 'choice.commit')
  expect(s.skillTest!.committed.some((c) => c.code === '01090' && !c.returnToHand)).toBe(true)
  expect(me(s).discard).toContain('07160')
})
it('returns a previously committed card immediately and removes its skill icons', () => {
  let s = run(start(), { type: 'CommitCard', investigator: 'a', code: '01090' })
  const value = skillTestValue(s).total
  s = play(reveal(s))
  s = choose(s, 'choice.investigator', { name: me(s).name })
  s = choose(s, 'choice.returnToHand')
  expect(me(s).hand).toContain('01090')
  expect(skillTestValue(s).total).toBe(value - 2)
})
it.each(['elderSign', 'autoFail', 'bless', 'curse'] as const)(
  'also works for the %s symbol',
  (token) => {
    const s = reveal(start({ ...game(), chaosBag: [token] }))
    expect(s.pending!.question.choices.some((c) => c.label === 'ability.playCard')).toBe(true)
  },
)
it('does not react to a numeric token', () => {
  const s = reveal(start({ ...game(), chaosBag: [0] }))
  expect(s.pending?.question.choices.some((c) => c.label === 'ability.playCard')).not.toBe(true)
})
it('the tester chooses their own card when another investigator plays Butterfly Effect', () => {
  let s = game()
  s = patch({ hand: ['01090'] }, 'b')(s)
  s = play(reveal(start(s, 'b')))
  s = choose(s, 'choice.investigator', { name: s.investigators[1]!.name })
  expect(s.pending!.investigator).toBe('b')
  s = choose(s, 'choice.commit')
  expect(s.skillTest!.committed.some((c) => c.by === 'b' && c.code === '01090')).toBe(true)
})
it('does not let the event player return a third investigator’s contribution', () => {
  let s = patch({ hand: [] })(start())
  s = { ...s, skillTest: { ...s.skillTest!, committed: [{ by: 'b', code: '01090', id: 1 }] } }
  expect(
    playerCardBehavior('07160')!.handReactions!(
      s,
      { type: 'whenRevealChaosToken', investigator: 'a', token: 'skull' },
      'a',
    ),
  ).toEqual([])
})
it('does not work at another location or let another investigator participate in Peril', () => {
  let s = patch({ location: 'B' }, 'a')(start(game(), 'b'))
  expect(
    playerCardBehavior('07160')!.handReactions!(
      s,
      { type: 'whenRevealChaosToken', investigator: 'b', token: 'skull' },
      'a',
    ),
  ).toEqual([])
  s = patch({ location: 'A' }, 'a')(s)
  s = { ...s, skillTest: { ...s.skillTest!, tags: ['peril'] } }
  expect(
    playerCardBehavior('07160')!.handReactions!(
      s,
      { type: 'whenRevealChaosToken', investigator: 'b', token: 'skull' },
      'a',
    ),
  ).toEqual([])
})
it('does not offer an event whose two participants have no legal contribution or own card to return', () => {
  const s = patch({ hand: ['07160'] })(start())
  expect(
    playerCardBehavior('07160')!.handReactions!(
      s,
      { type: 'whenRevealChaosToken', investigator: 'a', token: 'skull' },
      'a',
    ),
  ).toEqual([])
})

it('explicit card-effect permission lets the player contribute another card to someone else’s test', () => {
  let s = start(game(), 'b')
  s = run(s, { type: 'CommitCard', investigator: 'a', code: '01090' })
  s = patch({ hand: ['07160', '01093'] })(s)
  s = play(reveal(s))
  s = choose(s, 'choice.investigator', { name: me(s).name })
  s = choose(s, 'choice.commit')
  expect(s.skillTest!.committed.filter((c) => c.by === 'a' && !c.returnToHand)).toHaveLength(2)
})

it('a second physical Butterfly Effect can be committed, but the copy being played cannot', () => {
  let s = patch({ hand: ['07160', '07160'] })(start())
  s = play(reveal(s))
  s = choose(s, 'choice.investigator', { name: me(s).name })
  s = choose(s, 'choice.commit')
  expect(s.skillTest!.committed.filter((c) => c.code === '07160')).toHaveLength(1)
  expect(me(s).hand).toEqual([])
  expect(me(s).discard).toContain('07160')
})
