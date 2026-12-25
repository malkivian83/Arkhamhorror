// RR: Additional Actions, Parley, Ownership and Control, As If, Limits, Weaknesses.
import { describe, expect, it } from 'vitest'
import {
  availableAbilities,
  availableActions,
  dispatch,
  playerCardDef,
  turnStartedAt,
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
function settle(s: GameState): GameState {
  for (let n = 0; s.pending && n < 60; n++) {
    const all = labels(s)
    const pick =
      ['choice.doneCommitting', 'choice.applyResults', 'choice.skip', 'choice.pass'].find((l) =>
        all.includes(l),
      ) ?? all[0]!
    s = choose(s, pick)
  }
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
const put = (s: GameState, code: string, uses?: number) => {
  const before = new Set(Object.keys(s.assets))
  let r = run(s, { type: 'PutAssetIntoPlay', investigator: me(s).id, code })
  const id = Object.keys(r.assets).find((k) => !before.has(k))!
  if (uses !== undefined) r = { ...r, assets: { ...r.assets, [id]: { ...r.assets[id]!, uses } } }
  return { s: clear(r), id }
}
const enemyAt = (s: GameState, card: EnemyCard, location: string) =>
  clear(run(s, spawnAt(location, card)))
const test = (
  s: GameState,
  difficulty: number,
  skill: 'willpower' | 'combat' | 'agility' = 'willpower',
  by = me(s).id,
) =>
  run(s, {
    type: 'BeginSkillTest',
    investigator: by,
    skill,
    difficulty,
    kind: { type: 'effect', source: 'test', onSuccess: [], onFail: [], onFailEach: [] },
  })
const draw = (s: GameState, code: string) =>
  run(s, { type: 'ResolveWeakness', investigator: me(s).id, code })

const act = (s: GameState, kind: string, enemy?: string) => {
  const by = me(s).id
  const action = availableActions(s, by).find(
    (a) => a.kind === kind && (!enemy || ('enemy' in a && a.enemy === enemy)),
  )
  return action ? run(s, { type: 'TakeAction', investigator: by, action }) : undefined
}
const use = (
  s: GameState,
  label: string,
  match: (params: Record<string, unknown>) => boolean = () => true,
) => {
  const o = availableAbilities(s, me(s).id).find((a) => a.label === label && match(a.params ?? {}))
  if (!o) return undefined
  const { target: _t, label: _l, params: _p, ...rest } = o
  return run(s, { type: 'UseAbility', investigator: me(s).id, ...rest })
}
const only = (s: GameState) => Object.values(s.enemies)[0]!
const setEnemy = (s: GameState, p: object): GameState => ({
  ...s,
  enemies: { ...s.enemies, [only(s).id]: { ...only(s), ...p } },
})
const tough = { ...ghoul, fight: 1, health: 4, evade: 1 }

describe('Tony Morgan', () => {
  it('uses his additional action only against an enemy with bounties, before the others', () => {
    let s = enemyAt(game('06003'), tough, 'A')
    s = patch(s, { actionsRemaining: 0 })
    expect(availableActions(s, '06003')).toEqual([])
    s = setEnemy(s, { bounties: 1 })
    expect(new Set(availableActions(s, '06003').map((a) => a.kind))).toEqual(
      new Set(['fight', ...(only(s).engagedWith ? [] : ['engage'])]),
    )
    const after = settle(act(patch(s, { actionsRemaining: 2 }), 'fight')!)
    expect(me(after).actionsRemaining).toBe(2)
    const again = settle(act(clear(after), 'fight')!)
    expect(me(again).actionsRemaining).toBe(1)
  })
  it('moves 1-3 bounties to an enemy entering play, up to its health, and collects them', () => {
    const { s: base, id } = put(game('06003'), '06010')
    expect(base.assets[id]!.uses).toBe(6)
    let s = run(base, spawnAt('A', { ...tough, health: 2, keywords: ['aloof'] }))
    s = choose(s, 'ability.placeBounties')
    expect(labels(s).filter((l) => l === 'choice.bounties')).toHaveLength(2)
    s = settle(choose(s, 'choice.bounties', { n: 2 }))
    expect(s.assets[id]!.uses).toBe(4)
    expect(only(s).bounties).toBe(2)
    const won = settle(
      run(s, { type: 'DamageEnemy', enemy: only(s).id, amount: 2, by: '06003' } as Message),
    )
    expect(me(won).resources).toBe(12)
    const other = settle(
      run(s, { type: 'DamageEnemy', enemy: only(s).id, amount: 2, by: 'b' } as Message),
    )
    expect(me(other).resources).toBe(10)
  })
  it('elder sign returns a bounty to the contracts', () => {
    const { s, id } = put(game('06003', ['elderSign']), '06010')
    expect(settle(test(s, 1)).assets[id]!.uses).toBe(7)
  })
  it('.38 Long Colt adds the bounties, 1 damage, and earns one when it defeats the enemy', () => {
    const colt = put(put(game('06003'), '06010').s, '06011')
    let s = setEnemy(enemyAt(colt.s, { ...tough, fight: 7, health: 2 }, 'A'), { bounties: 2 })
    const contracts = Object.values(s.assets).find((a) => a.code === '06010')!.id
    s = use(s, 'ability.fightWith')!
    s = settle(s)
    expect(s.assets[colt.id]!.uses).toBe(2)
    expect(Object.values(s.enemies)).toEqual([])
    expect(s.assets[contracts]!.uses).toBe(7)
    expect(me(s).resources).toBe(12)
  })
  it('plays the second Colt for free after the first', () => {
    let s = patch(game('06003'), { hand: ['06011', '06011'], resources: 3 })
    s = run(s, { type: 'PlayCard', investigator: '06003', code: '06011' })
    s = settle(choose(s, 'ability.playCard'))
    expect(Object.values(s.assets).filter((a) => a.code === '06011')).toHaveLength(2)
    expect(me(s).resources).toBe(0)
  })
  it("Tony's Quarry spawns farthest away with 1 doom and 1 bounty", () => {
    const s = settle(draw(game('06003'), '06012'))
    expect(only(s)).toMatchObject({ doom: 1, bounties: 1, engagedWith: null })
    expect(only(s).location).not.toBe(me(s).location)
  })
})

describe('Alessandra Zorzi', () => {
  const beguiled = (bag: ChaosToken[] = [0]) => {
    let s = patch(enemyAt(game('10009', bag), { ...tough, evade: 3 }, 'A'), { hand: ['10010'] })
    s = settle(run(s, { type: 'PlayCard', investigator: '10009', code: '10010' }))
    expect(Object.values(s.treacheries).map((t) => t.code)).toEqual(['10010'])
    const locations = Object.fromEntries(
      Object.entries(s.locations).map(([k, l]) => [k, { ...l, revealed: true }]),
    )
    return clear({ ...s, locations })
  }
  it('pays for a parley, and nothing else, with her additional action', () => {
    const s = patch(beguiled(), { actionsRemaining: 0 })
    expect(availableActions(s, '10009')).toEqual([])
    expect(
      availableAbilities(s, '10009')
        .filter((a) => a.actions > 0)
        .every((a) => a.parley),
    ).toBe(true)
    const moved = settle(use(s, 'ability.beguileMove')!)
    expect(only(moved).location).not.toBe('A')
    expect(me(moved).actionsRemaining).toBe(0)
    expect(use(clear(moved), 'ability.beguileMove')).toBeUndefined()
  })
  it('Beguile works from anywhere, investigates there and is discarded after failing', () => {
    const away = settle(use(beguiled(), 'ability.beguileMove')!)
    const there = only(away).location
    const ready = (bag: ChaosToken[]): GameState => ({
      ...clear(away),
      chaosBag: bag,
      locations: {
        ...away.locations,
        [there]: { ...away.locations[there]!, revealed: true, clues: 2, shroud: 2 },
      },
    })
    const won = settle(use(ready([0]), 'ability.beguileInvestigate')!)
    expect(me(won)).toMatchObject({ clues: 1, location: 'A' })
    expect(Object.values(won.treacheries)).toHaveLength(1)
    const lost = settle(use(ready(['autoFail']), 'ability.beguileInvestigate')!)
    expect(Object.values(lost.treacheries)).toEqual([])
    expect(me(lost).discard).toContain('10010')
  })
  it('elder sign evades a non-Elite enemy after a success', () => {
    const s = enemyAt(game('10009', ['elderSign']), { ...tough }, 'A')
    let won = test(s, 1)
    for (let n = 0; won.pending && !has(won, 'choice.enemy') && n < 9; n++)
      won = choose(won, labels(won)[0]!)
    if (won.pending) won = settle(choose(won, 'choice.enemy'))
    expect(only(won).exhausted).toBe(true)
    expect(only(settle(test(s, 9))).exhausted).toBe(false)
  })
  it('Zamacona gets 1 doom only for her first parley each round and cannot be beguiled by parley', () => {
    let s = settle(draw(game('10009'), '10011'))
    expect(s.locations[only(s).location]!.id).not.toBe('A')
    const parley = (x: GameState, by = '10009') =>
      settle(run(x, { type: 'AfterParley', investigator: by, location: 'A' }))
    s = parley(parley(parley(s, 'b')))
    expect(only(s).doom).toBe(1)
    expect(only(parley({ ...s, round: s.round + 1 })).doom).toBe(2)
  })
  it('Zamacona stays with her when there is no empty location', () => {
    let s = game('10009')
    for (const l of Object.keys(s.locations)) s = enemyAt(s, { ...tough, keywords: ['aloof'] }, l)
    s = settle(draw(s, '10011'))
    expect(Object.values(s.enemies).find((e) => e.code === '10011')).toMatchObject({
      location: 'A',
      engagedWith: '10009',
    })
  })
})

describe('Bob Jenkins', () => {
  const together = (hand: string[], p: Partial<Investigator> = {}) =>
    patch(patch(game('08016'), { resources: 1, ...p }), { hand, resources: 2, location: 'A' }, 1)
  it('plays an Item from another hand under their control, sharing its cost', () => {
    let s = use(together(['01087', '01018', '01086']), 'ability.bobAsk')!
    expect(s.pending!.investigator).toBe('b')
    s = choose(s, 'choice.bobReveal')
    expect(labels(s).filter((l) => l === 'choice.bobPlay')).toHaveLength(2)
    s = choose(s, 'choice.bobPlay')
    expect(s.pending!.investigator).toBe('b')
    expect(labels(s).filter((l) => l === 'choice.bobPay')).toHaveLength(2)
    s = settle(choose(s, 'choice.bobPay', { n: 1 }))
    const lamp = Object.values(s.assets)[0]!
    expect(lamp).toMatchObject({ code: '01087', owner: 'b' })
    expect(lamp.originalOwner).toBeUndefined()
    expect(s.investigators.map((i) => i.resources)).toEqual([0, 1])
    expect(s.investigators[1]!.hand).toEqual(['01018', '01086'])
    expect(me(s).actionsRemaining).toBe(3)
    expect(use(clear(s), 'ability.bobAsk')).toBeUndefined()
  })
  it('a refusal costs nothing and reveals nothing', () => {
    const s = settle(use(together(['01087']), 'ability.bobAsk')!)
    expect(Object.values(s.assets)).toEqual([])
    expect(use(clear(s), 'ability.bobAsk')).toBeDefined()
  })
  it('his additional action also plays his own Items, but no other card', () => {
    const s = patch(game('08016'), { hand: ['01087', '01088', '01018'], actionsRemaining: 0 })
    expect(availableActions(s, '08016')).toEqual([{ kind: 'play', card: '01087' }])
  })
  it('elder sign counts the Items he controls', () => {
    const s = put(put(game('08016', ['elderSign']), '01087').s, '01018').s
    const at = (n: number) =>
      run(s, {
        type: 'BeginSkillTest',
        investigator: '08016',
        skill: 'willpower',
        difficulty: n,
        kind: {
          type: 'effect',
          source: 'x',
          onFail: [],
          onFailEach: [],
          onSuccess: [{ type: 'GainResources', investigator: '08016', amount: 1 }],
        },
      })
    // Willpower 2 + 1 Item (Beat Cop is not one).
    expect(me(settle(at(3))).resources).toBe(11)
    expect(me(settle(at(4))).resources).toBe(10)
  })
  it('Shrewd Dealings makes Items cheaper and lets him hand them over', () => {
    let s = put(together([], { resources: 5, hand: ['01087', '01018'] }), '08017').s
    s = run(s, { type: 'PlayCard', investigator: '08016', code: '01087' })
    s = settle(choose(s, 'choice.investigator', { name: s.investigators[1]!.name }))
    expect(me(s).resources).toBe(4)
    expect(Object.values(s.assets).find((a) => a.code === '01087')).toMatchObject({
      owner: 'b',
      originalOwner: '08016',
    })
  })
  it.each([
    [11, 1],
    [10, 2],
    [5, 3],
    [0, 4],
  ])('Greed with %i resources: %i horror', (resources, horror) => {
    const s = settle(draw(patch(game('08016'), { resources }), '08018'))
    expect(me(s).horror).toBe(horror)
  })
})

describe('Carson Sinclair', () => {
  const together = (bag: ChaosToken[] = [0]) =>
    patch(game('09001', bag), { location: 'A', deck: ['01088'], hand: ['01088'], resources: 0 }, 1)
  it('gives another investigator an action, once per round each, before his own actions', () => {
    let s = use(together(), 'ability.carsonAction')!
    expect(s.pending!.investigator).toBe('b')
    s = settle(choose(s, 'action.resource'))
    expect(s.investigators[1]!.resources).toBe(1)
    expect(me(s).actionsRemaining).toBe(3)
    expect(s.activeTurn).toBe('09001')
    expect(use(clear(s), 'ability.carsonAction')).toBeUndefined()
    expect(availableActions(patch(clear(s), { actionsRemaining: 0 }), '09001')).toEqual([])
  })
  it('may draw when another investigator there resolves their elder sign', () => {
    const reach = (s: GameState) => {
      for (let n = 0; s.pending && !has(s, 'ability.drawCard') && n < 9; n++) s = settleOnce(s)
      return s
    }
    const settleOnce = (s: GameState) =>
      choose(s, labels(s).find((l) => l === 'choice.doneCommitting') ?? labels(s)[0]!)
    expect(has(reach(test(together(['elderSign']), 1, 'willpower', 'b')), 'ability.drawCard')).toBe(
      true,
    )
    expect(has(reach(test(together([0]), 1, 'willpower', 'b')), 'ability.drawCard')).toBe(false)
    expect(me(settle(test(together(['elderSign']), 1))).hand).toHaveLength(1)
  })
  it('"As you wish" is only for other tests and draws for the right investigator', () => {
    const commit = (difficulty: number) => {
      const s = test(patch(together(), { hand: ['09002'] }), difficulty, 'willpower', 'b')
      const r = clear(s)
      const done = dispatch({ ...r, skillTest: s.skillTest }, {
        type: 'CommitCard',
        investigator: '09001',
        code: '09002',
      } as Message)
      expect(me(done).helpedAtTurn).toBeDefined()
      expect(done.skillTest!.committed).toHaveLength(1)
      return done
    }
    commit(1)
    const own = test(patch(together(), { hand: ['09002'] }), 1)
    expect(labels(own)).not.toContain('choice.commit')
  })
  it('Selfless to a Fault leaves with 1 horror only after a turn without helping', () => {
    const s = settle(draw(together(), '09003'))
    const end = (x: GameState) =>
      settle(run(x, { type: 'Forced', trigger: { type: 'turnEnds', investigator: '09001' } }))
    const lonely = end(s)
    expect(me(lonely).horror).toBe(1)
    expect(me(lonely).deck).toContain('09003')
    const kept = end(patch(s, { helpedAtTurn: turnStartedAt(s) }))
    expect(me(kept).horror).toBe(0)
    expect(Object.values(kept.treacheries)).toHaveLength(1)
  })
})
