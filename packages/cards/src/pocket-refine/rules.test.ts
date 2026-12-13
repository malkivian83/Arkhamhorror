// RR Customizable, Exhaust, Skill Tests, Additional Costs, Max.
import { it, expect } from 'vitest'
import {
  dispatch,
  availableActions,
  playerCardBehavior,
  playerCardDef,
  skillTestValue,
  refinableOptions,
  type GameState,
  type Message,
  type SkillTestKind,
} from '@lcg/engine'
import { choose } from '@lcg/engine/testing'
import { game, me, patch, withAsset } from '../dunwich-pilot/testing'
import { newCampaign, startScenario, finishScenario, customize } from '../campaign'
import '../index'
const code = '09099',
  refine = '09121'
const base = (sheet: Record<string, number> = {}) =>
  withAsset(
    patch({ hand: [], resources: 6, actionsRemaining: 3, customizations: { [code]: sheet } })({
      ...game(['a', 'b']),
      phase: 'investigation',
      interactive: true,
      queue: [],
      pending: null,
      activeTurn: 'a',
      chaosBag: [0],
    }),
    code,
    { customization: sheet },
  )
const run = (s: GameState, ...ms: Message[]) => dispatch({ ...s, pending: null, queue: [] }, ...ms)
const begin = (s: GameState, by = 'a', difficulty = 4) =>
  run(s, {
    type: 'BeginSkillTest',
    investigator: by,
    skill: 'intellect',
    difficulty,
    kind: { type: 'investigate', location: 'A' },
  })
const has = (s: GameState, label = 'choice.pocketBoost') =>
  !!s.pending?.question.choices.some((c) => c.label === label)
const play = (s: GameState) =>
  run(s, { type: 'TakeAction', investigator: 'a', action: { kind: 'play', card: refine } })
const held = (s: GameState) => patch({ hand: [refine, refine] })(s)
it('exhausts for a single point and does not allow a second copy', () => {
  const s = begin(base())
  const n = choose(s, 'choice.pocketBoost')
  expect(skillTestValue(n).total).toBe(skillTestValue(s).total + 1)
  expect(n.assets[code]!.exhausted).toBe(true)
  expect(has(n)).toBe(false)
  expect(availableActions(patch({ hand: [code] })(base()), 'a')).not.toContainEqual({
    kind: 'play',
    card: code,
  })
})
it.each([
  ['sharpenedKnife', { type: 'fight', enemy: 'enemy' }],
  ['signalMirror', { type: 'evade', enemy: 'enemy' }],
  ['magnifyingLens', { type: 'investigate', location: 'A' }],
] as const)('only a complete %s stacks with Pry Bar on a treachery', (key, kind) => {
  const s = begin(base({ [key]: 2, pryBar: 1 }))
  const t = { ...s.skillTest!, kind: kind as SkillTestKind, onTreachery: 'hex' }
  const a = s.assets[code]!
  const opts = playerCardBehavior(code)!.testOptions!
  expect(opts(s, t, a)[0]?.params?.amount).toBe(3)
  expect(opts(s, t, { ...a, customization: { [key]: 1 } })[0]?.params?.amount).toBe(1)
})
it('Detachable allows the tester at this location to use and ready the tool after failing', () => {
  expect(has(begin(base(), 'b'))).toBe(false)
  const s = base({ detachable: 1, luckyCharm: 3 })
  expect(has(begin(patch({ location: 'B' }, 'b')(s), 'b'))).toBe(false)
  const boosted = choose(begin(s, 'b', 8), 'choice.pocketBoost')
  expect(boosted.assets[code]!.exhausted).toBe(true)
  const window = run(
    { ...boosted, interactive: false },
    { type: 'RevealChaosToken' },
    { type: 'ResolveSkillTest' },
  )
  expect(window.pending?.investigator).toBe('b')
  expect(choose(window, 'choice.readyAsset').assets[code]!.exhausted).toBe(false)
})
it('Spring-Loaded replaces the fast window and turns a would-fail into success', () => {
  const s = begin(base({ springLoaded: 4 }))
  expect(has(s)).toBe(false)
  const window = run(s, { type: 'RevealChaosToken' }, { type: 'ResolveSkillTest' })
  expect(has(window)).toBe(true)
  const next = choose(window, 'choice.pocketBoost')
  expect(next.assets[code]!.exhausted).toBe(true)
  expect(next.skillTest?.succeeded).toBe(true)
})
it('Refine pays two actions and three resources and immediately upgrades all owned copies only once', () => {
  const s = withAsset(held(base({ magnifyingLens: 1 })), code, {
    id: 'lent',
    owner: 'b',
    originalOwner: 'a',
  })
  const n = choose(play(s), 'customization.magnifyingLens')
  expect(me(n)).toMatchObject({
    actionsRemaining: 1,
    resources: 3,
    customizations: { [code]: { magnifyingLens: 2 } },
  })
  expect(n.assets.lent!.customization?.magnifyingLens).toBe(2)
  expect(n.assets[code]!.customization?.magnifyingLens).toBe(2)
  expect(
    begin(n).pending?.question.choices.find((c) => c.label === 'choice.pocketBoost')?.params
      ?.amount,
  ).toBe(2)
  expect(playerCardBehavior(refine)!.canPlay!(patch({ actionsRemaining: 3 })(n), 'a')).toBe(false)
})
it('checks the sheet, total boxes, investigator level and actions before playing', () => {
  expect(
    refinableOptions('a', code, { springLoaded: 4, luckyCharm: 3, signalMirror: 2, detachable: 1 }),
  ).toEqual([])
  expect(refinableOptions('a', code, { signalMirror: 2 })).not.toContain('signalMirror')
  expect(refinableOptions('01001', code, {})).toEqual([])
  expect(playerCardBehavior(refine)!.canPlay!(patch({ customizations: {} })(base()), 'a')).toBe(
    false,
  )
  expect(availableActions(patch({ actionsRemaining: 1 })(held(base())), 'a')).not.toContainEqual({
    kind: 'play',
    card: refine,
  })
})
it.each([
  [code, 'pryBar'],
  ['09119', 'telescanner'],
] as const)(
  'marks an unpurchased sheet for %s outside play and carries it to the next scenario',
  (card, key) => {
    const c = newCampaign('night-of-the-zealot', ['stella'], 'standard'),
      i = c.investigators[0]!
    i.deck.splice(i.deck.indexOf('60505'), 1, card)
    const s = startScenario(c, 3, false)
    const next = choose(
      run(
        {
          ...s,
          phase: 'investigation',
          activeTurn: i.id,
          investigators: s.investigators.map((p) => ({
            ...p,
            hand: [refine],
            resources: 5,
            actionsRemaining: 3,
            location: Object.keys(s.locations)[0]!,
          })),
        },
        { type: 'TakeAction', investigator: i.id, action: { kind: 'play', card: refine } },
      ),
      'customization.' + key,
    )
    const finished = finishScenario(c, { ...next, outcome: { type: 'resolution', resolution: 1 } })
    expect(finished.investigators[0]!.customizations?.[card]?.[key]).toBe(1)
    expect(startScenario(finished, 4, false).investigators[0]!.customizations?.[card]?.[key]).toBe(
      1,
    )
    expect(c.investigators[0]!.customizations?.[card]).toBeUndefined()
  },
)
it('charges the campaign sheet once for both copies and honors the printed order', () => {
  const c = newCampaign('night-of-the-zealot', ['stella'], 'standard'),
    id = c.investigators[0]!.id
  c.log.investigators[id]!.xp = 10
  const n = customize(
    c,
    id,
    code,
    { pryBar: 1, magnifyingLens: 2 },
    { copies: 2, remove: ['60505', '60505'] },
  )
  expect(n.log.investigators[id]!.xp).toBe(5)
  expect(Object.values(playerCardDef(code)!.customizable!)).toEqual([1, 1, 2, 2, 2, 3, 4])
})
