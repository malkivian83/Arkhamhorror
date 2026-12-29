// RR: Costs, Attach To, Evade, Bless/Curse, Prey, Weaknesses, Additional Actions, Slots, Limits.
import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  cardCost,
  dispatch,
  playerCardDef,
  registerPlayerCard,
  skillTestValue,
  slotCapacity,
  type ChaosToken,
  type EnemyCard,
  type GameState,
  type Investigator,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels, newTestGame, spawnAt, throughSetup } from '@lcg/engine/testing'
import '../index'

const clear = (s: GameState): GameState => ({ ...s, pending: null, queue: [] })
const run = (s: GameState, ...messages: Message[]) => dispatch(clear(s), ...messages)
const me = (s: GameState) => s.investigators[0]!
const patch = (s: GameState, p: Partial<Investigator>, n = 0): GameState => ({
  ...s,
  investigators: s.investigators.map((i, k) => (k === n ? { ...i, ...p } : i)),
})
const has = (s: GameState, label: string) => !!s.pending && labels(s).includes(label)
/** Answers every question with its first neutral choice until nothing is pending. */
function settle(s: GameState, prefer: string[] = []): GameState {
  for (let n = 0; s.pending && n < 60; n++) {
    const all = labels(s)
    const pick =
      [
        ...prefer,
        'choice.doneCommitting',
        'choice.applyResults',
        'choice.skip',
        'choice.pass',
        'choice.revealToken',
      ].find((l) => all.includes(l)) ?? all[0]!
    s = choose(s, pick)
  }
  return s
}
/** Answers neutrally until one of these labels is offered. */
function until(s: GameState, label: string): GameState {
  for (let n = 0; s.pending && !has(s, label) && n < 60; n++) {
    const all = labels(s)
    s = choose(
      s,
      [
        'choice.doneCommitting',
        'choice.revealToken',
        'choice.applyResults',
        'choice.skip',
        'choice.pass',
      ].find((l) => all.includes(l)) ?? all[0]!,
    )
  }
  expect(s.pending ? labels(s) : []).toContain(label)
  return s
}
function game(code: string, bag: ChaosToken[] = [0]): GameState {
  const s = clear(throughSetup(newTestGame({ players: [code, 'b'] }))),
    d = playerCardDef(code)!
  return patch(
    {
      ...s,
      interactive: true,
      activeTurn: code,
      phase: 'investigation',
      chaosBag: bag,
      assets: {},
    },
    {
      skills: d.skills!,
      health: d.health!,
      sanity: d.sanity!,
      hand: [],
      discard: [],
      resources: 10,
      deck: ['01088', '01088', '01087'],
      damage: 0,
      horror: 0,
      clues: 0,
      actionsRemaining: 3,
    },
  )
}
const put = (s: GameState, code: string, by = me(s).id) => {
  const before = new Set(Object.keys(s.assets))
  const r = run(s, { type: 'PutAssetIntoPlay', investigator: by, code })
  return { s: clear(r), id: Object.keys(r.assets).find((k) => !before.has(k))! }
}
const enemyAt = (s: GameState, card: EnemyCard, more: object = {}) => {
  const r = clear(run(s, spawnAt('A', card)))
  const e = Object.values(r.enemies)[0]!
  return { ...r, enemies: { [e.id]: { ...e, ...more } } }
}
const only = (s: GameState) => Object.values(s.enemies)[0]!
const test = (
  s: GameState,
  difficulty: number,
  more: Partial<Extract<Message, { type: 'BeginSkillTest' }>> = {},
) =>
  run(s, {
    type: 'BeginSkillTest',
    investigator: me(s).id,
    skill: 'willpower',
    difficulty,
    kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
    ...more,
  })
const draw = (s: GameState, code: string) =>
  run(s, { type: 'ResolveWeakness', investigator: me(s).id, code })
const act = (s: GameState, kind: string) => {
  const by = me(s).id
  const action = availableActions(s, by).find((a) => a.kind === kind)!
  return run(s, { type: 'TakeAction', investigator: by, action })
}
const play = (s: GameState, card: string) =>
  run(s, { type: 'TakeAction', investigator: me(s).id, action: { kind: 'play', card } })
const use = (s: GameState, label: string) => {
  const o = availableAbilities(s, me(s).id).find((a) => a.label === label)
  if (!o) return undefined
  const { target: _t, label: _l, params: _p, ...rest } = o
  return run(s, { type: 'UseAbility', investigator: me(s).id, ...rest })
}
/** Chooses a [fast] ability in their own turn's question. */
const fast = (s: GameState, label: string) => {
  const turn = run(s, { type: 'PlayerWindow', investigator: me(s).id })
  return has(turn, label) ? choose(turn, label) : undefined
}
const count = (s: GameState, t: ChaosToken) => s.chaosBag.filter((x) => x === t).length

describe('Wilson Richards', () => {
  it('discounts only the first Tool asset each round', () => {
    let s = patch(game('10001'), { hand: ['01087', '12088', '01016'] })
    expect(cardCost(s, '10001', '01087')).toBe(1)
    expect(cardCost(s, '10001', '01016')).toBe(4)
    s = settle(play(s, '01087'))
    expect(me(s).resources).toBe(9)
    expect(cardCost(s, '10001', '12088')).toBe(1)
    expect(cardCost({ ...s, round: s.round + 1 }, '10001', '12088')).toBe(0)
  })
  it('gets +1 skill value in tests on Tool assets only', () => {
    const tool = put(game('10001'), '01087')
    expect(skillTestValue(test(tool.s, 3, { source: tool.id })).total).toBe(4)
    expect(skillTestValue(test(tool.s, 3)).total).toBe(3)
    const gun = put(game('10001'), '01016')
    expect(skillTestValue(test(gun.s, 3, { source: gun.id })).total).toBe(3)
  })
  it('swaps a Tool in play for one in hand of equal or lower printed cost', () => {
    const { s: base, id } = put(game('10001', ['elderSign']), '01087')
    const s = until(test(patch(base, { hand: ['12088', '11021'] }), 3), 'choice.swapTools')
    expect(labels(s).filter((l) => l === 'choice.swapTools')).toHaveLength(1)
    const after = settle(choose(s, 'choice.swapTools'))
    expect(after.assets[id]).toBeUndefined()
    expect(Object.values(after.assets).map((a) => a.code)).toEqual(['12088'])
    expect([...me(after).hand].sort()).toEqual(['01087', '11021'])
    expect(me(after).resources).toBe(10)
  })
  it('resolves an ability of a discarded Tool or Weapon with Ad Hoc, once until it readies', () => {
    const { s: base, id } = put(game('10001', [1]), '11021')
    let s = settle(play(patch(base, { hand: ['10002', '01020', '01087'] }), '10002'))
    expect(s.assets[id]!.upgrades?.map((u) => u.code)).toEqual(['10002'])
    s = enemyAt(s, { ...ghoul, fight: 1, health: 9 })
    const label = availableAbilities(s, '10001').find((a) => a.key.startsWith(id + ':'))!.label
    const offered = until(use(s, label)!, 'choice.adHoc')
    const actions = me(offered).actionsRemaining
    const after = settle(choose(offered, 'choice.adHoc', { card: playerCardDef('01020')!.name }), [
      'ability.fightWith',
    ])
    expect(me(after).discard).toContain('01020')
    expect(after.assets[id]!.upgrades![0]!.exhausted).toBe(true)
    expect(me(after).actionsRemaining).toBe(actions)
    expect(Object.values(after.assets).map((a) => a.id)).toEqual([id])
    const readied = { ...after.assets[id]!, exhausted: false }
    const again = use({ ...clear(after), assets: { [id]: readied } }, label)!
    for (let t = again, n = 0; t.pending && n < 30; n++) {
      expect(has(t, 'choice.adHoc')).toBe(false)
      const all = labels(t)
      t = choose(
        t,
        ['choice.doneCommitting', 'choice.revealToken', 'choice.skip'].find((l) =>
          all.includes(l),
        ) ?? all[0]!,
      )
    }
  })
  it('sets the base skill value to 0 on his assets with Hasty Repairs, until discarded', () => {
    const { s: base, id } = put(game('10001'), '01087')
    const s = settle(draw(base, '10003'))
    expect(skillTestValue(test(s, 3, { source: id })).base).toBe(0)
    expect(skillTestValue(test(s, 3, { source: id })).total).toBe(1)
    expect(skillTestValue(test(s, 3)).total).toBe(3)
    const after = settle(use(clear(s), 'ability.discardTreachery')!)
    expect(me(after).actionsRemaining).toBe(1)
    expect(Object.values(after.treacheries)).toEqual([])
  })
})

describe('Marion Tavares', () => {
  it('has 1 fewer hand slot', () => {
    expect(slotCapacity(game('11001'), '11001', 'hand')).toBe(1)
    expect(slotCapacity(game('10001'), '10001', 'hand')).toBe(2)
  })
  it('draws after an event during her turn and may play a different one, once per round', () => {
    const s = patch(game('11001'), { hand: ['12089', '12089', '60115'], deck: ['01088', '01087'] })
    const offered = until(play(s, '12089'), 'ability.marionEvent')
    const next = choose(offered, 'ability.marionEvent')
    // Emergency Cache by another code is the same title, so it is not a different event.
    expect(me(next).hand).toContain('01088')
    const cards = next.pending!.question.choices.map((c) => c.params?.card)
    expect(cards).not.toContain(playerCardDef('12089')!.name)
    const before = me(next).actionsRemaining
    const played = choose(next, 'ability.playCard')
    expect(me(played).actionsRemaining).toBe(before)
    const after = settle(played)
    expect(me(after).discard).toEqual(expect.arrayContaining(['12089', '60115']))
    const second = play(clear(after), '12089')
    expect(has(second, 'ability.marionEvent')).toBe(false)
  })
  it('does not react to events played during another turn', () => {
    const s = { ...patch(game('11001'), { hand: ['12089'] }), activeTurn: 'b' }
    const r = run(s, { type: 'PlayCard', investigator: '11001', code: '12089', byEffect: true })
    expect(has(r, 'ability.marionEvent')).toBe(false)
  })
  it('draws an event from the top 3 cards with her elder sign', () => {
    const s = patch(game('11001', ['elderSign']), {
      deck: ['01087', '60115', '01088', '01023'],
    })
    const asked = until(test(s, 0), 'choice.takeCard')
    expect(JSON.stringify(asked.pending)).not.toContain('01023')
    const after = settle(asked, ['choice.takeCard'])
    expect(me(after).hand).toHaveLength(1)
    expect(['60115', '01088']).toContain(me(after).hand[0])
    expect(me(after).deck).toHaveLength(3)
  })
  it('returns Determined after a successful test of an event she played', () => {
    const run2 = (effectSource: string | undefined, bag: ChaosToken[]) => {
      const s = patch(game('11001', bag), { hand: ['11002'] })
      let r = test(s, 2, effectSource ? { effectSource } : {})
      r = choose(r, 'choice.commit')
      return settle(r, ['choice.determinedReturn'])
    }
    expect(me(run2('01022', [0])).hand).toEqual(['11002'])
    expect(me(run2(undefined, [0])).discard).toEqual(['11002'])
    expect(me(run2('01022', [-8])).discard).toEqual(['11002'])
  })
  it('takes 1 horror for each event with "I\'ll do it myself" until 3 events are discarded', () => {
    let s = settle(draw(game('11001'), '11003'))
    s = patch(clear(s), { hand: ['12089', '01087'] })
    s = settle(play(s, '12089'))
    expect(me(s).horror).toBe(1)
    s = settle(play(clear(s), '01087'))
    expect(me(s).horror).toBe(1)
    const two = patch(clear(s), { hand: ['12089', '60115', '01087'] })
    expect(fast(two, 'ability.discardThreeEvents')).toBeUndefined()
    const three = patch(clear(s), { hand: ['12089', '60115', '01023', '01087'], discard: [] })
    const actions = me(three).actionsRemaining
    let after = fast(three, 'ability.discardThreeEvents')!
    while (has(after, 'choice.discardEvent')) after = choose(after, 'choice.discardEvent')
    expect(me(after).hand).toEqual(['01087'])
    expect(Object.values(after.treacheries)).toEqual([])
    expect(me(after).actionsRemaining).toBe(actions)
  })
})

describe('Kōhaku Narukami', () => {
  const turn = (bag: ChaosToken[]) =>
    run(game('10012', bag), {
      type: 'Forced',
      trigger: { type: 'turnBegins', investigator: '10012' },
    })
  it('adds the token with fewer copies, or either one if tied', () => {
    const fewer = choose(until(turn([0, 'bless']), 'ability.kohakuTurn'), 'ability.kohakuTurn')
    expect(labels(fewer)).toEqual(['choice.kohakuAdd.curse'])
    expect(count(choose(fewer, 'choice.kohakuAdd.curse'), 'curse')).toBe(1)
    const tied = choose(until(turn([0]), 'ability.kohakuTurn'), 'ability.kohakuTurn')
    expect(labels(tied)).toEqual(['choice.kohakuAdd.bless', 'choice.kohakuAdd.curse'])
  })
  it('removes 2 bless and 2 curse tokens for an additional action', () => {
    const s = choose(
      until(turn([0, 'bless', 'bless', 'curse', 'curse']), 'ability.kohakuTurn'),
      'ability.kohakuTurn',
    )
    const after = choose(s, 'choice.kohakuAction')
    expect(after.chaosBag).toEqual([0])
    expect(me(after).actionsRemaining).toBe(4)
  })
  it('adds 1 bless and 1 curse token with the elder sign', () => {
    const after = settle(test(game('10012', ['elderSign']), 6))
    expect([count(after, 'bless'), count(after, 'curse')]).toEqual([1, 1])
  })
  it('resolves the more common token with the Book, also for others at the location', () => {
    const { s, id } = put(game('10012', [-3, 'bless', 'bless', 'curse']), '10013')
    const at = me(s).location
    const other = patch(s, { location: at, hand: [] }, 1)
    for (const by of ['10012', 'b']) {
      const offered = until(test(other, 1, { investigator: by }), 'ability.livingMyths.bless')
      expect(has(offered, 'ability.livingMyths.curse')).toBe(false)
      const chosen = choose(offered, 'ability.livingMyths.bless')
      expect(chosen.assets[id]!.exhausted).toBe(true)
      let revealed: ChaosToken | undefined
      for (let r = chosen, n = 0; r.pending && n < 30 && revealed === undefined; n++) {
        revealed = r.skillTest?.tokens[0]
        const all = labels(r)
        r = choose(
          r,
          ['choice.doneCommitting', 'choice.revealToken', 'choice.skip'].find((l) =>
            all.includes(l),
          ) ?? all[0]!,
        )
        revealed ??= r.skillTest?.tokens[0]
      }
      expect(revealed).toBe('bless')
    }
    const far = patch(s, { location: 'B', hand: [] }, 1)
    const alone = test(far, 1, { investigator: 'b' })
    expect(has(alone, 'ability.livingMyths.bless')).toBe(false)
  })
  it('replaces a reveal outside a skill test, of any investigator there', () => {
    registerPlayerCard({
      code: 'test-reveal',
      effect: (_s, by, step, d) =>
        step === 'token'
          ? [{ type: 'GainResources', investigator: by, amount: d.token === 'curse' ? 5 : 1 }]
          : [],
    })
    const { s } = put(game('10012', [0, 0, 'curse']), '10013')
    for (const n of [0, 1]) {
      const base = patch(patch(s, { resources: 0 }), { resources: 0, location: me(s).location }, 1)
      const by = base.investigators[n]!.id
      const asked = run(base, {
        type: 'RevealTokenOutsideTest',
        investigator: by,
        then: { type: 'PlayerCardEffect', code: 'test-reveal', investigator: by, step: 'token' },
      })
      expect(asked.pending!.investigator).toBe('10012')
      const after = choose(asked, 'ability.livingMyths.curse')
      expect(after.investigators[n]!.resources).toBe(5)
      expect([...after.chaosBag].sort()).toEqual([0, 0, 'curse'])
      expect(after.wouldReveal).toBeUndefined()
      const kept = choose(asked, 'choice.revealToken')
      expect(kept.investigators[n]!.resources).toBeGreaterThan(0)
      expect(kept.pending).toBeNull()
    }
  })
  it('is attacked once per test by a ready Weeping Yurei after a bless or curse token', () => {
    const s = clear(settle(draw(game('10012', ['bless', 'bless', 0]), '10014')))
    expect(only(s)).toMatchObject({ code: '10014', engagedWith: null, horror: 2 })
    const here = { ...s, enemies: { [only(s).id]: { ...only(s), location: me(s).location! } } }
    const seeded = (g: GameState) => ({ ...g, chaosBag: ['bless', 'bless'] as ChaosToken[] })
    expect(me(settle(test(seeded(here), 1))).horror).toBe(2)
    expect(me(settle(test({ ...here, chaosBag: [0] }, 1))).horror).toBe(0)
    const e = only(here)
    const tired = { ...here, enemies: { [e.id]: { ...e, exhausted: true } } }
    expect(me(settle(test(seeded(tired), 1))).horror).toBe(0)
  })
})

describe('Kymani Jones', () => {
  const tired = (more: object = {}, bag: ChaosToken[] = [0]) =>
    enemyAt(
      game('09008', bag),
      { ...ghoul, evade: 3, health: 3 },
      {
        exhausted: true,
        engagedWith: null,
        ...more,
      },
    )
  const engaged = (more: object = {}, bag: ChaosToken[] = [0]) =>
    tired({ engagedWith: '09008', ...more }, bag)
  it('engages an exhausted enemy without an action', () => {
    const s = tired()
    const after = fast(s, 'ability.kymaniEngage')!
    expect(only(after)).toMatchObject({ engagedWith: '09008', exhausted: true })
    expect(me(after).actionsRemaining).toBe(3)
    expect(fast(tired({ exhausted: false }), 'ability.kymaniEngage')).toBeUndefined()
  })
  it('adds intellect to evade an exhausted enemy and discards it by its remaining health', () => {
    const offered = until(act(engaged(), 'evade'), 'ability.kymaniEvade')
    const s = choose(offered, 'ability.kymaniEvade')
    expect(skillTestValue(s).total).toBe(7)
    expect(Object.values(settle(s).enemies)).toEqual([])
    // Declining it keeps the ordinary evasion.
    expect(only(settle(offered)).engagedWith).toBeNull()
    // Succeeding by less than X only evades.
    const less = choose(
      until(act(engaged({}, [-2]), 'evade'), 'ability.kymaniEvade'),
      'ability.kymaniEvade',
    )
    expect(only(settle(less))).toMatchObject({ engagedWith: null, exhausted: true })
    const hurt = choose(
      until(act(engaged({ damageTaken: 1 }, [-2]), 'evade'), 'ability.kymaniEvade'),
      'ability.kymaniEvade',
    )
    expect(Object.values(settle(hurt).enemies)).toEqual([])
  })
  it('does not add it against ready or Elite enemies', () => {
    expect(has(act(engaged({ exhausted: false }), 'evade'), 'ability.kymaniEvade')).toBe(false)
    expect(has(act(engaged({ traits: ['Elite'] }), 'evade'), 'ability.kymaniEvade')).toBe(false)
  })
  it('succeeds automatically with the elder sign beside an exhausted enemy', () => {
    const done = (s: GameState) => settle(test(s, 9)).log.map((l) => l.key)
    expect(done(tired({}, ['elderSign']))).toContain('log.testSuccess')
    expect(done(tired({ exhausted: false }, ['elderSign']))).toContain('log.testFailure')
  })
  it('takes up to 3 different basic actions with the Grappling Hook, without provoking', () => {
    const { s: base } = put(game('09008', [1]), '09009')
    let s = enemyAt(base, { ...ghoul, evade: 1, health: 9, damage: 3 }, { engagedWith: null })
    const clue = Object.fromEntries(
      Object.entries(s.locations).map(([id, l]) => [id, { ...l, shroud: 5, clues: 1 }]),
    )
    s = { ...s, locations: clue }
    s = use(s, 'ability.grapplingHook')!
    expect(me(s).actionsRemaining).toBe(1)
    expect(labels(s)).toEqual(
      expect.arrayContaining(['choice.extraAction.engage', 'choice.extraAction.investigate']),
    )
    // The enemy it engages is ready and would attack during the next two.
    s = until(choose(s, 'choice.extraAction.engage'), 'choice.extraAction.investigate')
    if (has(s, 'action.engage')) s = choose(s, 'action.engage')
    expect(only(s).engagedWith).toBe('09008')
    expect(has(s, 'choice.extraAction.engage')).toBe(false)
    s = choose(s, 'choice.extraAction.investigate')
    if (!s.skillTest) s = choose(s, labels(s)[0]!)
    expect(s.skillTest).toMatchObject({ skill: 'agility', kind: { type: 'investigate' } })
    s = until(s, 'choice.extraAction.evade')
    expect(me(s).clues).toBe(1)
    s = settle(choose(s, 'choice.extraAction.evade'))
    expect(only(s)).toMatchObject({ engagedWith: null, exhausted: true })
    expect([me(s).damage, me(s).actionsRemaining]).toEqual([0, 1])
    expect(use(clear(s), 'ability.grapplingHook')).toBeUndefined()
  })
  it('keeps 0 intellect while evading Agent Fletcher', () => {
    const s = clear(settle(draw(game('09008'), '09010')))
    const e = only(s)
    expect(e).toMatchObject({ code: '09010', engagedWith: '09008', evade: 3 })
    expect(e.keywords).toEqual(['alert', 'hunter'])
    const down = { ...s, enemies: { [e.id]: { ...e, exhausted: true } } }
    const r = choose(until(act(down, 'evade'), 'ability.kymaniEvade'), 'ability.kymaniEvade')
    expect(skillTestValue(r).total).toBe(5)
    const mind = test(down, 3, { skill: 'intellect', kind: { type: 'evade', enemy: e.id } })
    expect(skillTestValue(mind).base).toBe(0)
  })
})
