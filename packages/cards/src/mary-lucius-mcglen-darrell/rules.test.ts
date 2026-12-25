// RR: Investigator Setup, Bless/Curse Tokens, Uses, Limits, Weaknesses, Skill Tests ST.2/ST.4.
import { describe, expect, it } from 'vitest'
import {
  deckOptionAllows,
  dispatch,
  playerCardDef,
  type ChaosToken,
  type EnemyCard,
  type GameState,
  type Investigator,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels, newTestGame, spawnAt, throughSetup } from '@lcg/engine/testing'
import '../index'
import { evidenceSources } from './register'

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
const count = (s: GameState, token: ChaosToken) => s.chaosBag.filter((t) => t === token).length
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

describe('Sister Mary', () => {
  const token = (s: GameState) => run(s, { type: 'Forced', trigger: { type: 'roundEnds' } })
  it('adds 2 bless tokens during setup and 1 when the round ends', () => {
    const s = throughSetup(newTestGame({ players: ['07001'] }))
    expect(count(s, 'bless')).toBe(2)
    const ended = token(game('07001'))
    expect(count(choose(ended, 'ability.addBless'), 'bless')).toBe(1)
  })
  it('offers nothing at the end of the round without bless tokens in the pool', () => {
    expect(has(token(game('07001', Array(10).fill('bless'))), 'ability.addBless')).toBe(false)
  })
  it('elder sign adds a bless token only after a success', () => {
    const at = (n: number) => settle(test(game('07001', ['elderSign']), n))
    expect(count(at(5), 'bless')).toBe(1)
    expect(count(at(6), 'bless')).toBe(0)
  })
  it('Guardian Angel takes damage dealt nearby and adds that many bless tokens', () => {
    const { s, id } = put(game('07001'), '07006')
    const hit = (state: GameState) =>
      run(state, { type: 'TakeDamage', investigator: 'b', damage: 2, horror: 1 })
    for (const where of ['A', 'B']) {
      const base = patch(patch(s, { location: 'A' }), { location: where }, 1)
      let r = hit(base)
      while (has(r, 'choice.assignToAsset')) r = choose(r, 'choice.assignToAsset')
      expect(r.assets[id]!.damage).toBe(2)
      expect(count(choose(r, 'ability.addBless'), 'bless')).toBe(2)
    }
    const far = hit(patch(patch(s, { location: 'A' }), { location: 'C' }, 1))
    expect(has(far, 'choice.assignToAsset')).toBe(false)
  })
  it('Guardian Angel still adds the tokens when that damage defeats it', () => {
    const { s, id } = put(game('07001'), '07006')
    let r = run(s, { type: 'TakeDamage', investigator: '07001', damage: 3, horror: 0 })
    while (has(r, 'choice.assignToAsset')) r = choose(r, 'choice.assignToAsset')
    r = settle(choose(r, 'ability.addBless'))
    expect(count(r, 'bless')).toBe(3)
    expect(r.assets[id]).toBeUndefined()
  })
  it('Crisis of Faith resolves once per bless token', () => {
    let s = draw(game('07001', [0, 'bless', 'bless', 'bless']), '07007')
    s = choose(s, 'choice.crisisCurse')
    s = choose(s, 'choice.crisisHorror')
    s = choose(s, 'choice.crisisCurse')
    s = settle(s)
    expect([count(s, 'bless'), count(s, 'curse'), me(s).horror]).toEqual([1, 2, 1])
    expect(me(s).discard).toContain('07007')
  })
  it('Crisis of Faith only deals horror without curse tokens in the pool', () => {
    const s = settle(draw(game('07001', ['bless', ...Array(10).fill('curse')]), '07007'))
    expect([count(s, 'bless'), me(s).horror]).toEqual([1, 1])
  })
})

describe('Lucius Galloway', () => {
  const evade = (difficulty: number, bag: ChaosToken[] = [0], clues = 2) => {
    const s = patch(game('11004', bag), { location: 'A' })
    const e = enemyAt(
      { ...s, locations: { ...s.locations, A: { ...s.locations.A!, revealed: true, clues } } },
      { ...ghoul, evade: difficulty },
      'A',
    )
    const enemy = Object.values(e.enemies)[0]!
    return run(e, {
      type: 'BeginSkillTest',
      investigator: '11004',
      skill: 'agility',
      difficulty,
      kind: { type: 'evade', enemy: enemy.id },
    })
  }
  const until = (s: GameState, label: string) => {
    for (let n = 0; s.pending && !has(s, label) && n < 20; n++)
      s = choose(s, labels(s).find((l) => /doneCommitting|applyResults/.test(l)) ?? labels(s)[0]!)
    return s
  }
  it('discovers 1 clue after evading by 2 or more, not by 1', () => {
    const s = settle(choose(until(evade(3), 'ability.discoverClue'), 'ability.discoverClue'))
    expect(me(s).clues).toBe(1)
    expect(until(evade(4), 'ability.discoverClue').pending).toBeNull()
    expect(until(evade(3, [0], 0), 'ability.discoverClue').pending).toBeNull()
  })
  it('elder sign counts the enemies at his location', () => {
    let s = patch(game('11004', ['elderSign']), { location: 'A' })
    s = enemyAt(enemyAt(s, ghoul, 'A'), ghoul, 'A')
    const r = test(s, 4)
    // Willpower 2 + 2 enemies succeeds against 4, not against 5.
    const outcome = (state: GameState) => {
      let seen: boolean | null | undefined
      for (let n = 0; state.pending && n < 20; n++) {
        seen = state.skillTest?.succeeded ?? seen
        state = choose(state, labels(state)[0]!)
      }
      return seen
    }
    expect(outcome(r)).toBe(true)
    expect(outcome(test(s, 5))).toBe(false)
  })
  it('Book of Verse gives +1 after revealing and draws on success by exactly 0', () => {
    const { s, id } = put(game('11004'), '11005')
    expect(s.assets[id]!.uses).toBe(1)
    const used = (n: number) =>
      settle(choose(until(test(s, n), 'ability.bookOfVerse'), 'ability.bookOfVerse'))
    expect(me(used(3)).hand).toHaveLength(1)
    expect(used(3).assets[id]!.uses).toBe(0)
    expect(me(used(2)).hand).toHaveLength(0)
    expect(me(used(4)).hand).toHaveLength(0)
  })
  it('Book of Verse replenishes only with the first clue of each round', () => {
    const { s, id } = put(game('11004'), '11005', 0)
    const find = (state: GameState) =>
      settle(run(state, { type: 'DiscoverClues', investigator: '11004', location: 'A', amount: 1 }))
    const open = { ...s, locations: { ...s.locations, A: { ...s.locations.A!, clues: 5 } } }
    let r = find(open)
    expect(r.assets[id]!.uses).toBe(1)
    r = { ...r, assets: { ...r.assets, [id]: { ...r.assets[id]!, uses: 0 } } }
    expect(find(r).assets[id]!.uses).toBe(0)
    expect(find({ ...r, round: r.round + 1 }).assets[id]!.uses).toBe(1)
  })
  it('Dreams of the Flood waits for the first clue of his turn', () => {
    const s = settle(draw(game('11004'), '11006'))
    const dreams = (state: GameState) =>
      Object.values(state.treacheries).filter((t) => t.code === '11006').length
    expect(dreams(s)).toBe(1)
    const open = { ...s, locations: { ...s.locations, A: { ...s.locations.A!, clues: 5 } } }
    const find = (state: GameState) =>
      settle(run(state, { type: 'DiscoverClues', investigator: '11004', location: 'A', amount: 1 }))
    const other = find({ ...open, activeTurn: 'b' })
    expect([dreams(other), me(other).horror]).toEqual([1, 0])
    const own = find(open)
    expect([dreams(own), me(own).horror]).toEqual([0, 1])
    expect(me(own).deck).toContain('11006')
  })
})

describe('Michael McGlen', () => {
  it('gains 1 resource per Firearm each round after spending ammo', () => {
    const a = put(game('11011'), '01047'),
      b = put(a.s, '01016')
    const spend = (s: GameState, asset: string) => run(s, { type: 'SpendUses', asset, amount: 1 })
    let s = choose(spend(b.s, a.id), 'ability.mcglenAmmo')
    expect(me(s).resources).toBe(11)
    expect(has(spend(s, a.id), 'ability.mcglenAmmo')).toBe(false)
    s = choose(spend(s, b.id), 'ability.mcglenAmmo')
    expect(me(s).resources).toBe(12)
  })
  it('ignores uses other than ammo and ammo of others', () => {
    const { s, id } = put(game('11011'), '01087')
    expect(run(s, { type: 'SpendUses', asset: id, amount: 1 }).pending).toBeNull()
    const gun = put(s, '01016')
    const lent = {
      ...gun.s,
      assets: { ...gun.s.assets, [gun.id]: { ...gun.s.assets[gun.id]!, owner: 'b' } },
    }
    expect(run(lent, { type: 'SpendUses', asset: gun.id, amount: 1 }).pending).toBeNull()
  })
  it('elder sign may place 1 ammo on a Firearm', () => {
    const { s, id } = put(game('11011', ['elderSign']), '01016')
    let r = test(s, 1)
    while (!has(r, 'choice.mcglenAmmo')) r = choose(r, labels(r)[0]!)
    expect(choose(r, 'choice.mcglenAmmo').assets[id]!.uses).toBe(5)
  })
  it('Viola Case holds 2 extra Firearms and finds one when played', () => {
    let { s } = put(game('11011'), '11012')
    for (const code of ['01016', '01016', '01047', '01047']) s = put(s, code).s
    expect(Object.values(s.assets)).toHaveLength(5)
    const over = run(s, { type: 'PutAssetIntoPlay', investigator: '11011', code: '01016' })
    expect(over.pending).not.toBeNull()
    const base = patch(game('11011'), {
      hand: ['11012'],
      deck: ['01088', '01016', ...Array(8).fill('01088')],
    })
    let r = run(base, { type: 'PlayCard', investigator: '11011', code: '11012' })
    r = choose(r, 'choice.slotSearch')
    r = settle(
      choose(
        r,
        labels(r).find((l) => l !== 'choice.skip' && !/none/i.test(l))!,
      ),
    )
    expect(me(r).hand).toContain('01016')
  })
  it('Confiscation shuffles every Firearm, or deals damage and returns', () => {
    let { s } = put(game('11011'), '01016')
    s = put(put(s, '01047').s, '01076').s
    const lost = settle(draw(s, '11013'))
    expect(Object.values(lost.assets).map((a) => a.code)).toEqual(['01076'])
    expect(me(lost).deck).toEqual(expect.arrayContaining(['01016', '01047']))
    expect([me(lost).damage, me(lost).discard.includes('11013')]).toEqual([0, true])
    const none = settle(draw(game('11011'), '11013'))
    expect([me(none).damage, me(none).deck.includes('11013')]).toEqual([1, true])
  })
  it('may include Firearms and cards that name them from any class', () => {
    const allows = (code: string) =>
      playerCardDef('11011')!.deckOptions!.some((o) => deckOptionAllows(o, playerCardDef(code)!))
    // .45 Automatic, Extra Ammunition and Warning Shot (Guardian); not Machete.
    expect(['01016', '01026', '05229', '01020'].map(allows)).toEqual([true, true, true, false])
  })
})

describe('Darrell Simmons', () => {
  it("begins the game with Darrell's Kodak in play", () => {
    const s = throughSetup(newTestGame({ players: ['09015'] }))
    expect(Object.values(s.assets).map((a) => a.code)).toEqual(['09016'])
  })
  it('spends 1 evidence for -2 difficulty once per test at his location', () => {
    const { s, id } = put(game('09015'), '09016', 3)
    const both = patch(patch(s, { location: 'A' }), { location: 'A' }, 1)
    for (const by of ['09015', 'b']) {
      const r = choose(test(both, 5, 'willpower', by), 'ability.darrellEvidence')
      expect([r.skillTest!.difficulty, r.assets[id]!.uses]).toEqual([3, 2])
      expect(has(r, 'ability.darrellEvidence')).toBe(false)
    }
    const away = patch(both, { location: 'B' }, 1)
    expect(has(test(away, 5, 'willpower', 'b'), 'ability.darrellEvidence')).toBe(false)
  })
  it('elder sign places evidence on any asset, which can be spent later', () => {
    const { s, id } = put(game('09015', ['elderSign']), '01087')
    const uses = s.assets[id]!.uses
    let r = test(s, 1)
    while (r.pending && !r.assets[id]!.abilityState?.evidence) r = choose(r, labels(r)[0]!)
    r = settle(r)
    expect(r.assets[id]!.uses).toBe(uses)
    const next = choose(test(r, 5), 'ability.darrellEvidence')
    expect(next.skillTest!.difficulty).toBe(3)
    expect(next.assets[id]!.abilityState!.evidence).toBe(0)
  })
  it('the Kodak marks enemies and treacheries that enter play anywhere', () => {
    const { s, id } = put(game('09015'), '09016')
    let r = run(s, { type: 'SpawnEnemy', card: ghoul, location: 'C', engageWith: null })
    r = choose(r, 'ability.kodakPlace')
    expect(Object.values(r.enemies)[0]!.evidence).toBe(1)
    expect(r.assets[id]!.exhausted).toBe(true)
    const t = choose(draw(s, '11006'), 'ability.kodakPlace')
    expect(Object.values(t.treacheries)[0]!.evidence).toBe(1)
    // Resolved and discarded without entering play.
    expect(has(draw(s, '11013'), 'ability.kodakPlace')).toBe(false)
  })
  it('discovering clues moves that much evidence from that location or from none', () => {
    const { s, id } = put(game('09015'), '09016')
    let r = enemyAt(enemyAt(enemyAt(s, ghoul, 'A'), ghoul, 'A'), ghoul, 'C')
    r = {
      ...r,
      enemies: Object.fromEntries(
        Object.entries(r.enemies).map(([k, e]) => [k, { ...e, evidence: 1 }]),
      ),
      locations: { ...r.locations, A: { ...r.locations.A!, clues: 5 } },
    }
    expect(evidenceSources(r, 'A')).toHaveLength(2)
    const find = (amount: number) =>
      choose(
        run(r, { type: 'DiscoverClues', investigator: '09015', location: 'A', amount }),
        'ability.kodakMove',
      )
    const one = choose(find(1), 'choice.moveEvidence')
    expect([one.assets[id]!.uses, evidenceSources(one, 'A').length]).toEqual([1, 1])
    const all = settle(find(3))
    expect([all.assets[id]!.uses, evidenceSources(all, 'A').length]).toEqual([2, 0])
    expect(evidenceSources(all, 'C')).toHaveLength(1)
  })
  it('Ruined Film removes 4 evidence and deals horror for the rest', () => {
    const lost = (n: number) => {
      const { s, id } = put(game('09015'), '09016', n)
      const r = settle(draw(s, '09017'))
      return [r.assets[id]!.uses, me(r).horror]
    }
    expect(lost(5)).toEqual([1, 0])
    expect(lost(1)).toEqual([0, 3])
  })
})
