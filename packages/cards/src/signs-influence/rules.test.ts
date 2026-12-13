// RR Skill Tests, triggered abilities, keywords and delayed effects.
import { it, expect } from 'vitest'
import {
  dispatch,
  availableActions,
  registerLocation,
  registerTreachery,
  type GameState,
  type Message,
} from '@lcg/engine'
import { newTestGame, throughSetup, choose, spawnAt, ghoul } from '@lcg/engine/testing'
import '../index'

const base = (code = '06117'): GameState => {
  const s = throughSetup(newTestGame({ players: ['a', 'b'] }))
  return {
    ...s,
    phase: 'investigation',
    interactive: false,
    queue: [],
    pending: null,
    activeTurn: 'a',
    chaosBag: [0],
    locations: { ...s.locations, A: { ...s.locations.A!, revealed: true, clues: 3, shroud: 6 } },
    investigators: s.investigators.map((i, n) => ({
      ...i,
      hand: n ? [] : [code],
      discard: [],
      resources: 5,
      location: 'A',
      actionsRemaining: 3,
      clues: 0,
    })),
  }
}
const me = (s: GameState) => s.investigators[0]!
const play = (s: GameState) =>
  dispatch(s, {
    type: 'TakeAction',
    investigator: 'a',
    action: { kind: 'play', card: me(s).hand[0]! },
  })
const end: Message = { type: 'EndTurn', investigator: 'a' }
it.each(['06117', '10101'])('%s adds willpower, pays two and discovers two clues', (code) => {
  const s = play(base(code))
  expect(me(s)).toMatchObject({ resources: 3, clues: 2, actionsRemaining: 2, discard: [code] })
  expect(me(dispatch(s, end)).hand).not.toContain(code)
})
it.each(['06117', '10101'])('%s cannot bypass a constant investigation block', (code) => {
  registerTreachery({ code: 'signs-door', revelation: () => [], blocksInvestigation: true })
  const s = base(code)
  s.treacheries.door = {
    id: 'door',
    kind: 'treachery',
    code: 'signs-door',
    name: 'Door',
    keywords: [],
    placement: { type: 'location', location: 'A' },
  }
  expect(availableActions(s, 'a').some((a) => a.kind === 'play' && a.card === code)).toBe(false)
})
it.each([true, false])(
  'the upgrade returns at end of turn after a symbol, success=%s',
  (success) => {
    const s = base('10101')
    s.chaosBag = ['skull']
    s.locations.A!.shroud = success ? 3 : 7
    const next = play(s)
    expect(me(next).clues).toBe(success ? 2 : 0)
    expect(me(next).discard).toContain('10101')
    expect(me(dispatch(next, end)).hand).toEqual(['10101'])
  },
)
it('the level zero version stays discarded on a symbol', () => {
  const s = play({ ...base(), chaosBag: ['skull'] })
  expect(me(dispatch(s, end)).discard).toEqual(['06117'])
})
it.each([true, false])('the tester may ignore the triggered location penalty: %s', (ignore) => {
  registerLocation({
    code: 'signs-room',
    forced: (_s, t) => (t.type === 'afterSkillTest' ? [{ type: 'PlaceDoom', amount: 1 }] : []),
  })
  const s = base()
  s.locations['signs-room'] = { ...s.locations.A!, id: 'signs-room' }
  me(s).location = 'signs-room'
  const window = play(s)
  expect(window.pending?.investigator).toBe('a')
  const next = choose(
    window,
    ignore ? 'choice.ignoreTestTrigger.location' : 'choice.resolveTestTrigger',
  )
  expect(next.doom).toBe(s.doom + (ignore ? 0 : 1))
  expect(me(next).clues).toBe(2)
})
const run = (s: GameState, ...ms: Message[]) => dispatch({ ...s, pending: null, queue: [] }, ...ms)
it.each(['retaliate', 'alert', 'elusive'] as const)(
  'the tester decides whether to ignore %s when assisted',
  (keyword) => {
    let s = run(base(), spawnAt('A', { ...ghoul, keywords: [keyword] }, 'a'))
    s.investigators[1]!.hand = ['10096']
    const enemy = Object.keys(s.enemies)[0]!
    s = run(
      { ...s, interactive: true },
      {
        type: 'BeginSkillTest',
        investigator: 'a',
        skill: keyword === 'alert' ? 'agility' : 'combat',
        difficulty: 8,
        kind: keyword === 'alert' ? { type: 'evade', enemy } : { type: 'fight', enemy },
      },
    )
    s = run(s, { type: 'CommitCard', investigator: 'b', code: '10096' })
    expect(s.skillTest?.committed.some((c) => c.code === '10096')).toBe(true)
    s = run(
      { ...s, interactive: false },
      { type: 'RevealChaosToken' },
      { type: 'ResolveSkillTest' },
    )
    expect(s.pending?.investigator).toBe('a')
    s = choose(s, 'choice.ignoreTestTrigger.' + keyword)
    expect(me(s).damage).toBe(0)
    expect(s.enemies[enemy]?.location).toBe('A')
  },
)

it('a copied upgrade cannot retrieve an unrelated earlier discard', () => {
  const s = base('03012')
  Object.assign(me(s), { id: '03003', beneath: ['10101'], discard: ['10101'] })
  s.activeTurn = '03003'
  s.chaosBag = ['skull']
  const next = dispatch(s, {
    type: 'PlayCard',
    investigator: '03003',
    code: '03012',
    copyAs: '10101',
    byEffect: true,
  })
  expect(me(next).resources).toBe(3)
  expect(next.endOfTurn ?? []).toEqual([])
  expect(me(next).discard).toEqual(['10101'])
})
it('the helper grants the tester the choice on triggered location effects', () => {
  registerLocation({
    code: 'signs-penalty',
    forced: (_s, t) => (t.type === 'afterSkillTest' ? [{ type: 'PlaceDoom', amount: 1 }] : []),
  })
  let s = base()
  s.locations['signs-penalty'] = { ...s.locations.A!, id: 'signs-penalty' }
  for (const i of s.investigators) i.location = 'signs-penalty'
  s.investigators[1]!.hand = ['10096']
  s = run(
    { ...s, interactive: true },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'intellect',
      difficulty: 2,
      kind: { type: 'investigate', location: 'signs-penalty' },
    },
  )
  s = run(s, { type: 'CommitCard', investigator: 'b', code: '10096' })
  s = run({ ...s, interactive: false }, { type: 'RevealChaosToken' }, { type: 'ResolveSkillTest' })
  expect(s.pending?.investigator).toBe('a')
  expect(choose(s, 'choice.ignoreTestTrigger.location').doom).toBe(s.doom)
})
it.each(['doomed', 'surge'] as const)('offers %s only while the skill is committed', (keyword) => {
  let s = run(base('10096'), spawnAt('A', { ...ghoul, keywords: ['doomed'] }, 'a'))
  const enemy = Object.keys(s.enemies)[0]!
  s = run(
    { ...s, interactive: true },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'willpower',
      difficulty: 2,
      kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
    },
  )
  s = run(s, { type: 'CommitCard', investigator: 'a', code: '10096' })
  const window =
    keyword === 'doomed'
      ? run(s, { type: 'DefeatEnemy', enemy, by: 'a' })
      : run(
          { ...s, surgePending: true },
          { type: 'AfterRevelation', treachery: 'test', investigator: 'a' },
        )
  const next = choose(window, 'choice.ignoreTestTrigger.' + keyword)
  expect(next.doom).toBe(s.doom)
  expect(next.encounterDeck).toEqual(s.encounterDeck)
})
