// RR: Costs, Slots, Doom, Hidden, Fight, Evade, Hand Size, Upkeep Phase, Weaknesses, Limits.
import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  cardCost,
  handSize,
  dispatch,
  playerCardDef,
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
import { newCampaign, startScenario } from '../campaign'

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
const upkeep = (s: GameState) => run(s, { type: 'UpkeepPhase' })
const code = (s: GameState, id: string) => s.assets[id]!

describe('Amina Zidane', () => {
  it('plays an asset for 3 less with 1 doom on it, once per round', () => {
    let s = patch(game('09011'), { hand: ['01060', '01059', '12089'], resources: 0 })
    expect(availableActions(s, '09011').some((a) => a.kind === 'play' && a.card === '01060')).toBe(
      true,
    )
    s = play(s, '01060')
    s = settle(s, ['choice.playModifier'])
    const shrivelling = Object.values(s.assets).find((a) => a.code === '01060')!
    expect(shrivelling).toMatchObject({ doom: 1, uses: 4 })
    expect(me(s).resources).toBe(0)
    // The limit is spent: Holy Rosary cannot be paid this round.
    expect(availableActions(s, '09011').some((a) => a.kind === 'play' && a.card === '01059')).toBe(
      false,
    )
  })
  it('may pay the full cost instead, and events get no discount', () => {
    const s = patch(game('09011'), { hand: ['01060', '12065'] })
    const paid = settle(play(s, '01060'), ['choice.playNormal', 'choice.skip'])
    const a = Object.values(paid.assets)[0]!
    expect([a.doom ?? 0, me(paid).resources]).toEqual([0, 7])
    expect(cardCost(s, '09011', '12065')).toBe(1)
  })
  it('moves all doom between cards at her location with the elder sign', () => {
    const { s: base, id } = put(game('09011', ['elderSign']), '01060')
    const s0 = enemyAt({ ...base, assets: { [id]: { ...code(base, id), doom: 2 } } }, ghoul)
    let s = until(test(s0, 5), 'choice.moveAllDoom')
    s = choose(s, 'choice.moveAllDoom')
    const to = s.pending!.question.choices.findIndex((c) => c.target?.type === 'enemy')
    s = settle(dispatch({ ...s, pending: null }, ...s.pending!.question.choices[to]!.then))
    expect(code(s, id).doom ?? 0).toBe(0)
    expect(only(s).doom).toBe(2)
  })
  it('resolves an action ability without its costs with Word of Woe, then recovers Word of Weal', () => {
    const { s: base, id } = put(game('09011', [1]), '01060')
    const s0 = enemyAt(
      patch(
        { ...base, assets: { [id]: { ...code(base, id), uses: 0 } } },
        {
          hand: ['09012'],
          discard: ['09013'],
        },
      ),
      { ...ghoul, fight: 2, health: 9 },
    )
    let s = until(fast(s0, 'action.playFast')!, 'choice.wordOfWoe')
    s = until(choose(s, 'choice.wordOfWoe'), 'choice.shuffleFromDiscard')
    s = choose(s, 'choice.shuffleFromDiscard')
    expect(code(s, id)).toMatchObject({ doom: 1, uses: 0, exhausted: false })
    expect(only(s).damageTaken).toBe(2)
    expect(me(s).deck).toContain('09013')
    expect(me(s).discard).toEqual(['09012'])
    expect([me(s).actionsRemaining, me(s).resources]).toEqual([3, 8])
  })
  it('adds her willpower with Word of Weal only in tests on an asset with doom', () => {
    const { s: base, id } = put(game('09011'), '01060')
    const s0 = patch(base, { hand: ['09013'] })
    const doomed = { ...s0, assets: { [id]: { ...code(s0, id), doom: 1 } } }
    const offered = test(doomed, 6, { source: id })
    expect(labels(offered).some((l) => l.startsWith('ability.') || l === 'action.play')).toBe(true)
    const reaction = labels(offered).find((l) => l !== 'choice.skip' && l !== 'choice.pass')!
    expect(skillTestValue(choose(offered, reaction)).total).toBe(6)
    expect(skillTestValue(test(s0, 6, { source: id })).total).toBe(3)
    expect(labels(test(s0, 6, { source: id }))).not.toContain(reaction)
  })
  it('moves 1 doom to the agenda with Deafening Silence, or shuffles it back', () => {
    const { s: base, id } = put(game('09011'), '01060')
    const before = base.doom
    const s = settle(draw({ ...base, assets: { [id]: { ...code(base, id), doom: 2 } } }, '09014'))
    expect(code(s, id).doom).toBe(1)
    expect(s.doom).toBe(before + 1)
    expect(me(s).discard).toEqual(['09014'])
    const none = settle(draw(base, '09014'))
    expect(me(none).deck).toContain('09014')
    expect(me(none).discard).toEqual([])
  })
})

describe('Charlie Kane', () => {
  it('has 4 ally slots', () => {
    expect(slotCapacity(game('09018'), '09018', 'ally')).toBe(4)
  })
  it('exhausts Allies during his tests for 1 plus their matching icons', () => {
    // Beat Cop has a combat icon, Bonnie Walsh two wild icons.
    const cop = put(game('09018'), '01018')
    const bonnie = put(cop.s, '09019')
    let s = until(test(bonnie.s, 9), 'ability.charlieAlly')
    expect(skillTestValue(s).total).toBe(1)
    const pick = (t: GameState, id: string) => {
      const c = t.pending!.question.choices.find(
        (x) =>
          x.label === 'ability.charlieAlly' && x.target?.type === 'asset' && x.target.id === id,
      )!
      return dispatch({ ...t, pending: null }, ...c.then)
    }
    s = pick(s, cop.id)
    expect(skillTestValue(s).total).toBe(2)
    s = pick(until(s, 'ability.charlieAlly'), bonnie.id)
    // Bonnie readies the Beat Cop, which can be exhausted again.
    s = choose(until(s, 'ability.bonnieReady'), 'ability.bonnieReady')
    expect([code(s, cop.id).exhausted, code(s, bonnie.id).exhausted]).toEqual([false, true])
    expect(skillTestValue(s).total).toBe(5)
    s = pick(until(s, 'ability.charlieAlly'), cop.id)
    expect(skillTestValue(s).total).toBe(6)
    // In a combat test, the Beat Cop's icon matches.
    s = pick(until(test(cop.s, 9, { skill: 'combat' }), 'ability.charlieAlly'), cop.id)
    expect(skillTestValue(s).total).toBe(
      skillTestValue(test(cop.s, 9, { skill: 'combat' })).total + 2,
    )
  })
  it('gives Bonnie Walsh one use per round, only for other exhausted Allies', () => {
    const cop = put(game('09018'), '01018')
    const { s, id } = put(cop.s, '09019')
    const tap = (t: GameState, ...ids: string[]) =>
      run(
        { ...t, assets: { ...t.assets, [cop.id]: { ...code(t, cop.id), exhausted: true } } },
        ...ids.map((asset): Message => ({ type: 'ExhaustAsset', asset })),
      )
    expect(run(s, { type: 'ExhaustAsset', asset: id }).pending).toBeNull()
    const once = choose(tap(s, id), 'ability.bonnieReady')
    expect(code(once, cop.id).exhausted).toBe(false)
    const again = {
      ...once,
      assets: { ...once.assets, [id]: { ...code(once, id), exhausted: false } },
    }
    expect(tap(again, id).pending).toBeNull()
    // Exhausting her while she is already exhausted does nothing.
    expect(
      tap({ ...s, assets: { ...s.assets, [id]: { ...code(s, id), exhausted: true } } }, id).pending,
    ).toBeNull()
  })
  it('gets +3 and readies an Ally with the elder sign', () => {
    const { s: base, id } = put(game('09018', ['elderSign']), '01018')
    const s = settle(
      test({ ...base, assets: { [id]: { ...code(base, id), exhausted: true } } }, 4, {
        kind: {
          type: 'effect',
          source: 'test',
          onSuccess: [{ type: 'GainResources', investigator: '09018', amount: 1 }],
          onFail: [],
          onFailEach: [],
        },
      }),
      ['choice.readyAlly'],
    )
    expect(code(s, id).exhausted).toBe(false)
    expect(me(s).resources).toBe(11)
  })
  it('exhausts or damages each Ally with Burden of Leadership, or shuffles it back', () => {
    const cop = put(game('09018'), '01018')
    const { s, id } = put(cop.s, '09019')
    const tired = {
      ...s,
      assets: { ...s.assets, [cop.id]: { ...code(s, cop.id), exhausted: true } },
    }
    const first = draw(tired, '09020')
    const after = settle(first, ['choice.exhaustAsset'])
    expect(code(after, cop.id)).toMatchObject({ damage: 1, horror: 1 })
    expect(code(after, id)).toMatchObject({ damage: 0, horror: 0 })
    expect(me(after).discard).toEqual(['09020'])
    expect(me(settle(draw(game('09018'), '09020'))).deck).toContain('09020')
  })
})

describe('George Barnaby', () => {
  it('has as many cards of hand size as cards beneath him', () => {
    const s = patch(game('11017'), { beneath: ['12094', '12039'] })
    expect([handSize(game('11017'), '11017'), handSize(s, '11017')]).toEqual([0, 2])
    expect(handSize(patch(s, { beneath: Array(6).fill('12094') as string[] }), '11017')).toBe(5)
  })
  it('places a discarded card beneath him and draws 1, once per phase', () => {
    const s = patch(game('11017'), { hand: ['12094', '12039'] })
    const lose = (t: GameState, card: string) =>
      run(t, { type: 'DiscardFromHand', investigator: '11017', card })
    const once = settle(
      choose(until(lose(s, '12094'), 'ability.georgeStore'), 'ability.georgeStore'),
    )
    expect(me(once)).toMatchObject({ beneath: ['12094'], discard: [], hand: ['12039', '01088'] })
    expect(lose(once, '12039').pending).toBeNull()
    // Never more than 5 cards beneath him.
    expect(
      lose(patch(s, { beneath: Array(5).fill('01088') as string[] }), '12094').pending,
    ).toBeNull()
  })
  it('commits cards beneath him as if they were in hand, and they are then discarded', () => {
    const s0 = patch(game('11017'), { beneath: ['12094', '01088'] })
    let s = until(test(s0, 4), 'choice.commitBeneath')
    // Only the card with a matching icon.
    expect(labels(s).filter((l) => l === 'choice.commitBeneath')).toHaveLength(1)
    s = choose(s, 'choice.commitBeneath')
    expect(skillTestValue(s).total).toBe(4)
    expect(me(s).beneath).toEqual(['01088'])
    s = settle(s)
    expect(me(s).discard).toEqual(['12094'])
    expect(me(s).beneath).toEqual(['01088'])
  })
  it('draws 1 card with the elder sign, at +1', () => {
    const s = until(test(game('11017', ['elderSign']), 3), 'choice.applyResults')
    expect(s.skillTest!.modifiedSkill).toBe(3)
    expect(me(s).hand).toEqual(['01088'])
  })
  it('may place opening cards beneath him', () => {
    let s = run(patch(game('11017'), { hand: ['12094', '12039', '01088'] }), {
      type: 'PlayerCardEffect',
      code: '11017',
      investigator: '11017',
      step: 'opening',
    })
    s = choose(choose(s, 'choice.storeBeneath'), 'choice.storeBeneath')
    s = choose(s, 'choice.openingBeneathDone')
    expect(me(s)).toMatchObject({ beneath: ['12094', '12039'], hand: ['01088'] })
    const start = throughSetup(
      startScenario(newCampaign('night-of-the-zealot', ['george'], 'standard', 3), 3, true),
    )
    expect(me(start).hand.length + (me(start).beneath?.length ?? 0)).toBeGreaterThan(0)
  })
  it('swaps cards with Grim Resolve after the test, never for a weakness', () => {
    const s0 = patch(game('11017'), {
      hand: ['11018', '12039', '11019'],
      beneath: ['12094', '01088'],
    })
    let s = until(test(s0, 3), 'choice.commit')
    s = until(choose(s, 'choice.commit'), 'choice.takeBeneath')
    expect(s.skillTest).toBeNull()
    s = choose(s, 'choice.takeBeneath')
    // The only non-weakness card in hand is swapped without asking.
    s = settle(s)
    expect(me(s)).toMatchObject({ hand: ['12094', '11019'], beneath: ['12039', '01088'] })
  })
  it('discards the cards beneath him with Cast Adrift, or shuffles it back', () => {
    const s = settle(draw(patch(game('11017'), { beneath: ['12094', '12039'] }), '11019'))
    expect(me(s).beneath ?? []).toEqual([])
    expect([...me(s).discard].sort()).toEqual(['11019', '12039', '12094'])
    expect(me(settle(draw(game('11017'), '11019'))).deck).toContain('11019')
  })
})

describe('Patrice Hathaway', () => {
  const many = Array(12).fill('01088') as string[]
  it('has 5 cards of hand size', () => {
    expect(handSize(game('06005'), '06005')).toBe(5)
  })
  it('replaces her hand each upkeep, keeping weaknesses', () => {
    const s = settle(
      upkeep(patch(game('06005'), { hand: ['12094', '01080', '06017'], deck: many })),
    )
    expect([...me(s).hand].sort()).toEqual(['01088', '01088', '01088', '01088', '06017'])
    expect([...me(s).discard].sort()).toEqual(['01080', '12094'])
    expect(me(s).deck).toHaveLength(8)
  })
  it('shuffles all but 1 card of her discard pile after an elder sign test', () => {
    const s0 = patch(game('06005', ['elderSign']), {
      discard: ['12094', '01080', '01088'],
      deck: [],
    })
    let s = until(test(s0, 5), 'choice.patriceKeep')
    expect(s.skillTest).toBeNull()
    s = settle(choose(s, 'choice.patriceKeep'))
    expect(me(s).discard).toEqual(['12094'])
    expect([...me(s).deck].sort()).toEqual(['01080', '01088'])
  })
  it('discards a card with her Violin to give 1 resource or 1 card at her location', () => {
    const { s: base, id } = put(game('06005'), '06016')
    const s0 = patch(base, { hand: ['06017', '12094'] })
    // The weakness cannot be chosen: the other card is discarded without asking.
    const s = fast(s0, 'ability.violin')!
    expect(me(s).discard).toEqual(['12094'])
    const gained = choose(s, 'choice.violinResource')
    expect(me(gained).resources).toBe(11)
    expect(code(gained, id).exhausted).toBe(true)
    expect(me(choose(s, 'choice.violinDraw')).hand).toEqual(['06017', '01088'])
    expect(fast(patch(base, { hand: ['06017'] }), 'ability.violin')).toBeUndefined()
  })
})

describe('Watcher from Another Dimension', () => {
  const held = (bag: ChaosToken[] = [0], hand: string[] = ['06017']) =>
    patch(game('06005', bag), {
      hand,
      skills: { willpower: 4, intellect: 2, combat: 5, agility: 5 },
    })
  it('is added to hand when drawn and nothing discards it from there', () => {
    const s = settle(draw(game('06005'), '06017'))
    expect(me(s).hand).toEqual(['06017'])
    expect(s.enemies).toEqual({})
    const drawn = settle(
      run(patch(game('06005'), { deck: ['06017', '01088'] }), {
        type: 'DrawCards',
        investigator: '06005',
        amount: 1,
      }),
    )
    expect(me(drawn).hand).toEqual(['06017'])
    for (const m of [
      { type: 'DiscardFromHand', investigator: '06005', card: '06017' },
      { type: 'DiscardRandomFromHand', investigator: '06005', amount: 1 },
      { type: 'ChooseDiscardFromHand', investigator: '06005', amount: 1 },
    ] as Message[])
      expect(me(settle(run(s, m))).hand).toEqual(['06017'])
  })
  it.each(['fight', 'evade'])('is discarded from hand by a successful %s', (kind) => {
    const s0 = held()
    expect(availableActions(s0, 'b').some((a) => a.kind === kind)).toBe(false)
    const s = settle(act(s0, kind))
    expect(me(s)).toMatchObject({ hand: [], discard: ['06017'], damage: 0 })
    expect(s.enemies).toEqual({})
  })
  it.each(['fight', 'evade'])('spawns engaged with her after a failed %s', (kind) => {
    const s = settle(act(held([-4]), kind))
    expect(me(s)).toMatchObject({ hand: [], discard: [] })
    expect(only(s)).toMatchObject({
      code: '06017',
      engagedWith: '06005',
      exhausted: false,
      fight: 5,
      health: 2,
      evade: 5,
      damageTaken: 0,
    })
  })
  it('can be fought with a weapon, spending its use', () => {
    const { s: base, id } = put(held([0]), '01060')
    const s = settle(
      use(base, availableAbilities(base, '06005').find((a) => a.key.startsWith(id))!.label)!,
    )
    expect(code(s, id).uses).toBe(3)
    // Willpower 4 fails against 5.
    expect(only(s).code).toBe('06017')
  })
  it('attacks from hand when the deck runs out, and stays in hand', () => {
    const one = (hand: string[], deck: string[]) =>
      settle(
        run(patch(held([0], hand), { deck, discard: [] }), {
          type: 'DrawCards',
          investigator: '06005',
          amount: 1,
        }),
      )
    const hit = one(['06017'], ['01088'])
    expect(me(hit).damage).toBe(3)
    expect(me(hit).hand).toEqual(['06017', '01088'])
    expect(me(one(['06017'], ['01088', '01088'])).damage).toBe(0)
    // Drawn as the last card: it was not in hand when the deck ran out.
    expect(me(one([], ['06017'])).damage).toBe(0)
  })
})
