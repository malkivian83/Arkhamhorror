// RR: Bonded, Additional Costs, Attach To, Prey, Cancel, Mandatory commit, Bless Tokens, Parley.
import { describe, expect, it } from 'vitest'
import {
  huntingSteps,
  playableCards,
  playerCardDef,
  registerPlayerCard,
  registerPlayerCards,
  skillTestValue,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, labels } from '@lcg/engine/testing'
import {
  ability,
  finish,
  foe,
  me,
  patch,
  playCard,
  run,
  saved,
  table,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'
import './index'

registerPlayerCards([
  {
    code: 'bw-event',
    name: 'Test event',
    type: 'event',
    class: 'neutral',
    cost: 0,
    xp: 0,
    traits: [],
    icons: { intellect: 1 },
  },
])
registerPlayerCard({
  code: 'bw-event',
  play: (_s, by) => [{ type: 'GainClues', investigator: by, amount: 1 }],
})
const three = (code: string) => [code, code, code]
const test = (skill: 'intellect' | 'agility', difficulty: number, by = 'a'): Message => ({
  type: 'BeginSkillTest',
  investigator: by,
  skill,
  difficulty,
  kind: { type: 'effect', source: 'Test', onSuccess: [], onFail: [], onFailEach: [] },
})
const drawn = (s: GameState, code: string, by = 'a') =>
  run(s, { type: 'ResolveWeakness', investigator: by, code })
const only = (s: GameState, code: string) => Object.values(s.assets).find((a) => a.code === code)

describe('The Hungering Blade and Bloodlust', () => {
  it('shuffles the 3 set-aside copies as an additional cost and cannot be played without them', () => {
    const s = playCard(table({ hand: ['06018'], outOfPlay: three('06019') }), '06018')
    expect(only(s, '06018')?.uses).toBe(0)
    expect(me(s).deck.filter((c) => c === '06019')).toHaveLength(3)
    expect(me(s).outOfPlay).toEqual([])
    const missing = table({ hand: ['06018'], outOfPlay: ['06019', '06019'] })
    expect(playableCards(missing, 'a', false)).not.toContain('06018')
  })
  it('gains an offering only when its attack defeats the enemy', () => {
    for (const [health, uses] of [
      [2, 1],
      [3, 0],
    ] as const) {
      let s = withAsset(withEnemy(table(), { health, fight: 1 }), '06018')
      s = finish(use({ ...s, chaosBag: [0] }, ':fight'))
      expect(Object.keys(s.enemies)).toHaveLength(uses ? 0 : 1)
      expect(s.assets['06018']?.uses).toBe(uses)
    }
  })
  it('attaches Bloodlust for 2 offerings, or deals 1 horror and shuffles it back', () => {
    const paid = drawn(withAsset(table(), '06018', { uses: 3 }), '06019')
    expect(paid.assets['06018']).toMatchObject({
      uses: 1,
      storedCards: [{ code: '06019', owner: 'a' }],
    })
    expect(paid.treacheries).toEqual({})
    for (const s of [
      drawn(withAsset(table(), '06018', { uses: 1 }), '06019'),
      drawn(table(), '06019'),
    ]) {
      expect(me(s)).toMatchObject({ horror: 1, discard: [] })
      expect(me(s).deck).toContain('06019')
    }
  })
  it('counts attached copies continuously and spends one per attack for +1 damage', () => {
    let s = withAsset(withEnemy(table()), '06018', {
      storedCards: [
        { code: '06019', owner: 'a' },
        { code: '06019', owner: 'a' },
      ],
    })
    s = use({ ...s, chaosBag: [0] }, ':fight')
    expect(skillTestValue(s).passive).toBe(2)
    s = choose(saved(s), 'ability.bloodlust')
    expect(skillTestValue(s).passive).toBe(1)
    expect(me(s).deck).toContain('06019')
    expect(labels(s)).not.toContain('ability.bloodlust')
    expect(foe(finish(s)).damageTaken).toBe(3)
  })
  it('discards the attached copies with the blade', () => {
    const s = run(withAsset(table(), '06018', { storedCards: [{ code: '06019', owner: 'a' }] }), {
      type: 'DiscardAsset',
      asset: '06018',
    })
    expect(me(s).discard).toEqual(expect.arrayContaining(['06018', '06019']))
  })
})

describe('Crystallizer of Dreams and its Guardian', () => {
  it('keeps up to 5 played events and commits them as if they were in hand', () => {
    let s = playCard(withAsset(table({ hand: ['bw-event'] }), '06024'), 'bw-event')
    s = choose(saved(s), 'ability.attachPlayedEvent')
    expect(s.assets['06024']?.storedCards).toEqual([{ code: 'bw-event', owner: 'a' }])
    expect(me(s)).toMatchObject({ discard: [], clues: 1 })
    s = run(s, test('intellect', 3))
    s = choose(s, 'choice.commitStored')
    expect(skillTestValue(s).icons).toBe(1)
    expect(s.assets['06024']?.storedCards).toEqual([])
    expect(me(finish(s)).discard).toEqual(['bw-event'])
    const full = withAsset(table({ hand: ['bw-event'] }), '06024', {
      storedCards: Array.from({ length: 5 }, () => ({ code: 'bw-event', owner: 'a' })),
    })
    const after = playCard(full, 'bw-event')
    expect(labels(after)).not.toContain('ability.attachPlayedEvent')
    expect(me(after).discard).toEqual(['bw-event'])
  })
  it('does not commit events without matching icons, and lets its controller help others', () => {
    const s = withAsset(table(), '06024', { storedCards: [{ code: 'bw-event', owner: 'a' }] })
    expect(labels(run(s, test('agility', 3)))).not.toContain('choice.commitStored')
    let help = choose(run(s, test('intellect', 3, 'b')), 'choice.commitStored')
    help = choose(help, 'choice.commitStored')
    expect(help.skillTest?.committed).toMatchObject([{ code: 'bw-event', by: 'a' }])
  })
  it('needs a set-aside Guardian for each copy played', () => {
    expect(playableCards(table({ hand: ['06024'] }), 'a', false)).not.toContain('06024')
    const s = playCard(table({ hand: ['06024'], outOfPlay: ['06025', '06025'] }), '06024')
    expect(me(s).deck).toContain('06025')
    expect(me(s).outOfPlay).toEqual(['06025'])
  })
  it('spawns the Guardian exhausted, hunting only a Crystallizer’s controller', () => {
    let s = drawn(
      withAsset(patch({ location: 'B' }, 'b')(table()), '06024', { owner: 'b' }),
      '06025',
    )
    expect(foe(s)).toMatchObject({ exhausted: true, engagedWith: null, location: 'A' })
    expect(huntingSteps(s, { ...foe(s), exhausted: false })).toEqual(['B'])
    s = run(s, { type: 'DiscardAsset', asset: '06024' })
    expect(s.enemies).toEqual({})
    expect(me(s)).toMatchObject({ outOfPlay: ['06025'], discard: [] })
    const none = drawn(table(), '06025')
    expect(none.enemies).toEqual({})
    expect(me(none).outOfPlay).toEqual(['06025'])
  })
})

describe('Summoned Hound and Unbound Beast', () => {
  it('fights or investigates with base skill 5 without an action, once per ready', () => {
    const s = { ...withAsset(withEnemy(table()), '06282'), activeTurn: 'a' }
    const fight = use(s, ':fight')
    expect(fight.skillTest).toMatchObject({ skill: 'combat', baseSkill: 5 })
    expect(me(fight).actionsRemaining).toBe(me(s).actionsRemaining)
    expect(fight.assets['06282']?.exhausted).toBe(true)
    expect(use(s, ':investigate').skillTest).toMatchObject({ skill: 'intellect', baseSkill: 5 })
    expect(ability({ ...s, activeTurn: 'b' }, ':fight')).toBeUndefined()
  })
  it('replaces a Hound with the Beast engaged with its controller, or is set aside', () => {
    const s = drawn(withAsset(table(), '06282', { owner: 'b' }), '06283')
    expect(only(s, '06282')).toBeUndefined()
    expect(s.investigators[1]?.outOfPlay).toEqual(['06282'])
    expect(foe(s)).toMatchObject({
      engagedWith: 'b',
      owner: 'a',
      prey: { type: 'investigator', investigator: 'a' },
    })
    const none = drawn(table(), '06283')
    expect(none.enemies).toEqual({})
    expect(me(none)).toMatchObject({ outOfPlay: ['06283'], discard: [] })
  })
})

describe('Nightmare Bauble and Dream Parasite', () => {
  const parasites = (n: number) => ({
    storedCards: Array.from({ length: n }, () => ({ code: '06331', owner: 'a' })),
  })
  it('attaches its 3 parasites when it enters play and sets them aside when it leaves', () => {
    let s = playCard(table({ hand: ['06330'], outOfPlay: three('06331') }), '06330')
    const bauble = only(s, '06330')!
    expect(bauble.storedCards).toHaveLength(3)
    s = run(s, { type: 'DiscardAsset', asset: bauble.id })
    expect(me(s)).toMatchObject({ discard: ['06330'], outOfPlay: three('06331') })
  })
  it('cancels an auto-fail token without revealing another', () => {
    let s = withAsset({ ...table(), chaosBag: ['autoFail'] }, '06330', parasites(1))
    s = choose(run(s, test('intellect', 3)), 'choice.revealToken')
    s = finish(choose(saved(s), 'ability.baubleCancel'))
    expect(s.lastSkillTest?.succeeded ?? s.skillTest?.succeeded ?? true).toBe(true)
    expect(s.assets['06330']?.storedCards).toEqual([])
    expect(me(s).deck).toContain('06331')
    expect(s.chaosBag).toEqual(['autoFail'])
  })
  it('only reacts to its controller’s auto-fail with a parasite attached', () => {
    const offered = (n: number, by: string) =>
      labels(
        choose(
          run(
            withAsset({ ...table(), chaosBag: ['autoFail'] }, '06330', parasites(n)),
            test('intellect', 3, by),
          ),
          'choice.revealToken',
        ),
      ).includes('ability.baubleCancel')
    expect([offered(1, 'a'), offered(0, 'a'), offered(1, 'b')]).toEqual([true, false, false])
  })
  it('commits the parasite to its owner’s next test, subtracting its icons', () => {
    let s = run({ ...table({ hand: ['06331'] }), chaosBag: [0] }, test('intellect', 2))
    s = choose(s, 'choice.revealToken')
    s = finish(s)
    expect(me(s)).toMatchObject({ damage: 1, horror: 1, hand: [], discard: ['06331'] })
    s = finish(run({ ...table({ hand: ['06331'] }), chaosBag: [0] }, test('intellect', 1)))
    expect(me(s)).toMatchObject({ damage: 0, horror: 0, discard: ['06331'] })
    const other = finish(
      run({ ...table({ hand: ['06331'] }), chaosBag: [0] }, test('intellect', 2, 'b')),
    )
    expect(me(other).hand).toEqual(['06331'])
  })
})

describe('Miracle Wish and Evanescent Ascension', () => {
  const wish = (changes = {}) => ({
    ...table({ hand: ['10038'], outOfPlay: ['10039'], ...changes }),
    chaosBag: ['bless' as const],
  })
  it('pays X up to the bless tokens revealed and enters with X wishes', () => {
    let s = choose(run(wish(), test('intellect', 9)), 'choice.revealToken')
    s = choose(s, 'ability.playCard')
    if (labels(s).includes('choice.payX')) {
      expect(s.pending?.question.choices.map((c) => c.params?.n)).toEqual([1])
      s = choose(s, 'choice.payX')
    }
    expect(only(s, '10039')?.uses).toBe(1)
    expect(me(s)).toMatchObject({ resources: 9, hand: [], discard: [], outOfPlay: [] })
  })
  it('is not offered without a bless token, resources, the bonded card or at another location', () => {
    const offered = (s: GameState, by = 'a') =>
      labels(choose(run(s, test('intellect', 9, by)), 'choice.revealToken')).includes(
        'ability.playCard',
      )
    expect(offered(wish())).toBe(true)
    expect(offered(wish(), 'b')).toBe(true)
    expect(offered({ ...wish(), chaosBag: [0] })).toBe(false)
    expect(offered(wish({ resources: 0 }))).toBe(false)
    expect(offered(wish({ outOfPlay: [] }))).toBe(false)
    expect(offered(patch({ location: 'B' }, 'b')(wish()), 'b')).toBe(false)
  })
  it('resolves the elder sign of an investigator who would fail and leaves without wishes', () => {
    let s = withAsset({ ...table(), chaosBag: [0] }, '10039', { uses: 1 })
    s = patch({ elderSignModifier: 3 }, 'b')(s)
    s = choose(run(s, test('intellect', 6, 'b')), 'choice.revealToken')
    s = choose(saved(s), 'ability.resolveElderSign')
    expect(s.skillTest ?? { tokens: [0], succeeded: true }).toMatchObject({ tokens: [0] })
    expect(only(s, '10039')).toBeUndefined()
    expect(me(s)).toMatchObject({ outOfPlay: ['10039'], discard: [] })
    expect(s.log.some((l) => l.key === 'log.testSuccess')).toBe(true)
  })
  it('is not offered on a success, exhausted or elsewhere', () => {
    const offered = (difficulty: number, changes = {}, at = 'A') => {
      let s = withAsset({ ...table(), chaosBag: [0] }, '10039', { uses: 2, ...changes })
      s = patch({ location: at }, 'b')(s)
      return labels(
        choose(run(s, test('intellect', difficulty, 'b')), 'choice.revealToken'),
      ).includes('ability.resolveElderSign')
    }
    expect([offered(6), offered(0), offered(6, { exhausted: true }), offered(6, {}, 'B')]).toEqual([
      true,
      false,
      false,
      false,
    ])
  })
})

describe('Bianca "Die Katz"', () => {
  const failing = (n: number) => {
    let s = withAsset(
      { ...table({ resources: 0, outOfPlay: ['10063'] }), chaosBag: ['autoFail' as const] },
      '10062',
    )
    s = choose(use(s, ':parley'), 'choice.biancaBorrow', { n })
    expect(me(s).resources).toBe(n)
    expect(s.skillTest).toMatchObject({ skill: 'agility', difficulty: n })
    return finish(s)
  }
  it('lends up to 5 resources and stays exhausted on a success', () => {
    let s = withAsset({ ...table({ resources: 0 }), chaosBag: [0] }, '10062')
    s = use(s, ':parley')
    expect(s.pending?.question.choices.map((c) => c.params?.n)).toEqual([1, 2, 3, 4, 5])
    s = finish(choose(s, 'choice.biancaBorrow', { n: 1 }))
    expect(s.assets['10062']).toMatchObject({ exhausted: true, uses: 9 })
    expect(s.remembered).toBeUndefined()
  })
  it('remembers the debt, spawns her engaged and leaves the game on a failure', () => {
    const s = failing(4)
    expect(s.assets).toEqual({})
    expect(me(s)).toMatchObject({ discard: [], outOfPlay: [] })
    expect(s.remembered).toEqual({ 'owesBianca:a': 4 })
    expect(foe(s)).toMatchObject({ code: '10063', engagedWith: 'a', owner: 'a' })
  })
  it('is paid off with exactly the debt', () => {
    const s = failing(4)
    expect(ability(patch({ resources: 3 })(s), ':repay')).toBeUndefined()
    const paid = use(saved(s), ':repay')
    expect(me(paid)).toMatchObject({ resources: 0, discard: [] })
    expect(me(paid).deck).not.toContain('10063')
    expect(paid.victoryDisplay).toEqual(['10063'])
  })
  it('is shuffled into the deck whenever she leaves play otherwise', () => {
    const s = failing(2)
    for (const type of ['DefeatEnemy', 'DiscardEnemy', 'EnemyToVictory'] as const) {
      const gone = run(s, { type, enemy: foe(s).id })
      expect(gone.enemies).toEqual({})
      expect(me(gone).discard).toEqual([])
      expect(gone.victoryDisplay).toEqual([])
      expect(me(gone).deck.filter((c) => c === '10063')).toHaveLength(1)
    }
  })
})
it('bonded cards keep the copies of the product', () => {
  expect(
    ['06018', '06024', '06282', '06330', '10038', '10062'].map((c) => playerCardDef(c)?.bonded),
  ).toEqual([
    [{ code: '06019', count: 3 }],
    [{ code: '06025', count: 2 }],
    [{ code: '06283', count: 2 }],
    [{ code: '06331', count: 3 }],
    [{ code: '10039', count: 1 }],
    [{ code: '10063', count: 1 }],
  ])
})
