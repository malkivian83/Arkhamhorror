import { describe, expect, it } from 'vitest'
import {
  assetSlots,
  assetTraits,
  availableAbilities,
  availableActions,
  attachedStat,
  type GameState,
} from '@lcg/engine'
import { labels } from '@lcg/engine/testing'
import {
  ability,
  finish,
  foe,
  me,
  patch,
  playCard,
  run,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'
import { answer, fast, here, neighbour, owning, reactions, sheet, turn } from './testing'

const fightValue = (s: GameState, e = foe(s)) => e.fight + attachedStat(s, e.id, 'fight')
const playable = (s: GameState, code: string) =>
  availableActions(s, 'a').some((x) => x.kind === 'play' && x.card === code)

describe('Living Ink (09079)', () => {
  const ink = (options: string[], recorded: string[], changes = {}) =>
    withAsset(turn([0]), '09079', { customization: sheet('09079', options, recorded), ...changes })
  const value = (s: GameState, skill: 'combat' | 'willpower', difficulty: number) =>
    run(
      finish(
        run(s, {
          type: 'BeginSkillTest',
          investigator: 'a',
          skill,
          difficulty,
          kind: {
            type: 'effect',
            source: 'Test',
            onSuccess: [{ type: 'GainResources', investigator: 'a', amount: 5 }],
            onFail: [],
            onFailEach: [],
          },
        }),
      ),
    ).investigators[0]!.resources > 10
  it('boosts the circled skills, with Vibrancy at the expense of the others', () => {
    expect(value(ink([], ['skill:combat']), 'combat', 4)).toBe(true)
    expect(value(ink([], ['skill:combat']), 'willpower', 4)).toBe(false)
    expect(value(ink([], ['skill:combat']), 'willpower', 3)).toBe(true)
    expect(value(ink(['vibrancy'], ['skill:combat']), 'combat', 5)).toBe(true)
    expect(value(ink(['vibrancy'], ['skill:combat']), 'willpower', 3)).toBe(false)
  })
  it('fades each turn and is discarded when empty', () => {
    const begin = (s: GameState) =>
      run(s, { type: 'Forced', trigger: { type: 'turnBegins', investigator: 'a' } })
    expect(begin(ink([], ['skill:combat'])).assets['09079']!.uses).toBe(2)
    expect(begin(ink([], ['skill:combat'], { uses: 1 })).assets['09079']).toBeUndefined()
    const s = answer(begin(ink(['subtleDepiction'], ['skill:combat'])), 'choice.inkIgnore')
    expect(s.assets['09079']!.uses).toBe(3)
    expect(value(s, 'combat', 4)).toBe(false)
  })
  it('Imbued Ink enters with 5 charges in an arcane slot, Shifting Ink on another', () => {
    const paint = (options: string[]) =>
      playCard(
        owning('09079', options, ['skill:combat'])(patch({ hand: ['09079'] })(turn())),
        '09079',
      )
    const only = (s: GameState) => Object.values(s.assets)[0]!
    expect(only(paint([]))).toMatchObject({ uses: 3, owner: 'a' })
    expect(only(paint(['imbuedInk'])).uses).toBe(5)
    expect(assetSlots(only(paint(['imbuedInk'])))).toEqual(['arcane'])
    const s = finish(answer(paint(['shiftingInk']), ['choice.controller', { name: 'B' }]))
    expect(only(s)).toMatchObject({ owner: 'b' })
    expect(only(s).customization).toMatchObject({ 'skill:combat': 0 })
  })
  it('Macabre Depiction regains a charge with a symbol', () => {
    const reveal = (token: number | 'skull') =>
      labels(
        reactions(ink(['macabreDepiction'], ['skill:combat']), {
          type: 'afterRevealChaosToken',
          investigator: 'a',
          token,
        } as never),
      )
    expect(reveal('skull')).toContain('ability.advancedTest')
    expect(reveal(0)).not.toContain('ability.advancedTest')
  })
})

describe('Summoned Servitor (09080)', () => {
  const summon = (options: string[], recorded: string[] = []) =>
    playCard(
      owning('09080', options, recorded)(patch({ hand: ['09080'] })(withAsset(turn(), '01035'))),
      '09080',
    )
  const beast = (options: string[]) => {
    const s = turn()
    return withAsset(s, '09080', {
      atLocation: me(s).location!,
      customization: sheet('09080', options),
    })
  }
  it('costs another asset and enters at your location', () => {
    let s = summon([])
    if (s.pending) s = answer(s, 'choice.discard')
    s = finish(s)
    const self = Object.values(s.assets)[0]!
    expect(self).toMatchObject({ code: '09080', atLocation: me(s).location })
    expect(me(s).discard).toContain('01035')
    s = finish(answer(summon(['dreamingCall', 'dominance'], ['slot:ally']), 'choice.returnToHand'))
    expect(me(s).hand).toEqual(['01035'])
    expect(assetSlots(Object.values(s.assets)[0]!)).toEqual(['arcane'])
    expect(assetTraits(self).length).toBeGreaterThan(0)
    // Without anything to give up it cannot be played.
    expect(playable(patch({ hand: ['09080'] })(turn()), '09080')).toBe(false)
    expect(playable(patch({ hand: ['09080'] })(withAsset(turn(), '01035')), '09080')).toBe(true)
  })
  const keys = (s: GameState) =>
    [...new Set(availableAbilities(s, 'a').map((o) => o.key.split(':servitor:')[1]))].filter(
      Boolean,
    )
  it('takes one action each turn, two different ones with the last option', () => {
    const all = ['claws', 'jaws', 'eyes']
    let s = withEnemy(neighbour(beast(all))[0])
    expect(keys(s).sort()).toEqual(['evade', 'fight', 'investigate', 'move'])
    s = finish(use(s, ':servitor:fight'))
    expect(foe(s).damageTaken).toBe(1)
    expect(me(s).actionsRemaining).toBe(3)
    expect(keys(s)).toEqual([])
    s = finish(
      use(withEnemy(neighbour(beast([...all, 'daemonicInfluence']))[0]), ':servitor:fight'),
    )
    expect(keys(s).sort()).toEqual(['evade', 'investigate', 'move'])
  })
  it('uses its base values of 4', () => {
    const s = here({ ...beast(['eyes']), chaosBag: [0] }, { shroud: 4, clues: 1 })
    expect(me(finish(use(s, ':servitor:investigate'))).clues).toBe(1)
  })
  it('moves on its own and Wings of Night let you follow', () => {
    const [s, to] = neighbour(beast([]))
    const t = use(s, ':servitor:move')
    expect(t.assets['09080']!.atLocation).toBe(to)
    expect(finish(t).investigators[0]!.location).not.toBe(to)
    const [w] = neighbour(beast(['wings']))
    const u = use(w, ':servitor:move')
    expect(u.pending!.question.choices).toHaveLength(2)
  })
  it('Armored Carapace soaks damage of anyone at its location', () => {
    const offered = (options: string[]) =>
      run(beast(options), {
        type: 'TakeDamage',
        investigator: 'b',
        damage: 1,
        horror: 0,
        source: 'Test',
      }).pending !== null
    expect(offered([])).toBe(false)
    expect(offered(['armoredCarapace'])).toBe(true)
  })
})

describe('Power Word (09081)', () => {
  const speak = (options: string[], enemy = {}, clues = 2) => {
    const s = here(
      owning(
        '09081',
        options,
      )(patch({ hand: ['09081'], damage: 3 })(withEnemy(turn(), enemy, 'a'))),
      { clues },
    )
    return finish(playCard(s, '09081'))
  }
  const orders = (s: GameState) => labels(use(s, ':parley'))
  it('attaches to a non-Elite enemy and commands it without provoking', () => {
    const s = speak([])
    expect(Object.values(s.treacheries)).toMatchObject([
      { code: '09081', owner: 'a', placement: { type: 'enemy' } },
    ])
    expect(orders(s)).toEqual(['choice.word_go', 'choice.word_cower'])
    const t = answer(use(s, ':parley'), 'choice.word_cower')
    expect(foe(t).exhausted).toBe(true)
    expect(me(t).damage).toBe(3)
    expect(orders({ ...t, enemies: { [foe(t).id]: { ...foe(t), exhausted: false } } })).toEqual([
      'choice.word_go',
    ])
    expect(
      playable(patch({ hand: ['09081'] })(withEnemy(turn(), { traits: ['Elite'] })), '09081'),
    ).toBe(false)
  })
  it('gives the unlocked commands', () => {
    const all = ['betray', 'mercy', 'confess', 'distract']
    const give = (command: string) => {
      let s = answer(use(speak(all), ':parley'), 'choice.word_' + command)
      if (s.pending) s = run(s, ...s.pending.question.choices[0]!.then, ...s.queue)
      return s
    }
    expect(foe(give('betray')).damageTaken).toBe(1)
    expect(me(give('mercy')).damage).toBe(2)
    expect(me(give('confess')).clues).toBe(1)
    expect(foe(give('distract')).exhausted).toBe(true)
    // The health of the enemy must reach the shroud.
    expect(orders(speak(all, { health: 1 }))).not.toContain('choice.word_confess')
  })
  it('Tonguetwister gives two, Bonded reaches one location away, Greater Control returns it', () => {
    let s = answer(use(speak(['tonguetwister', 'mercy']), ':parley'), 'choice.word_mercy')
    if (!labels(s).includes('choice.word_cower'))
      s = run(s, ...s.pending!.question.choices[0]!.then, ...s.queue)
    expect(labels(s)).toEqual(['choice.word_go', 'choice.word_cower', 'choice.skip'])
    const away = (options: string[]) => {
      const [t, to] = neighbour(speak(options))
      const e = foe(t)
      return ability(
        { ...t, enemies: { [e.id]: { ...e, location: to, engagedWith: null } } },
        ':parley',
      )
    }
    expect(away([])).toBeUndefined()
    expect(away(['bonded'])).toBeDefined()
    s = answer(fast(speak(['greaterControl'])), 'ability.powerWordReturn')
    expect(me(s).hand).toEqual(['09081'])
    expect(s.treacheries).toEqual({})
  })
  it('Thrice Spoken also commands the other named enemies', () => {
    let s = withEnemy(speak(['thriceSpoken']), { name: 'Second' })
    s = playCard(patch({ hand: ['09081'] })(s), '09081')
    s = finish(answer(s, ['choice.enemy', { enemy: 'Second' }]))
    s = answer(use(s, ':parley'), 'choice.word_cower')
    while (s.pending) s = answer(s, 'choice.enemy')
    expect(Object.values(s.enemies).map((e) => e.exhausted)).toEqual([true, true])
  })
})

describe('Makeshift Trap (09100)', () => {
  const trap = (options: string[], enemy = true) => {
    const s = owning('09100', options)(patch({ hand: ['09100'] })(turn()))
    return playCard(enemy ? withEnemy(s, { fight: 3 }) : s, '09100')
  }
  const time = (s: GameState) => Object.values(s.locationAttachments ?? {})[0]?.resources
  const tick = (s: GameState) => run(s, { type: 'Forced', trigger: { type: 'roundEnds' } } as never)
  it('weakens the enemies there and runs out in two rounds', () => {
    let s = trap([])
    expect(time(s)).toBe(2)
    expect(fightValue(s)).toBe(2)
    s = tick(s)
    expect(time(s)).toBe(1)
    s = tick(s)
    expect(time(s)).toBeUndefined()
    expect(me(s).discard).toEqual(['09100'])
    expect(fightValue(s)).toBe(3)
  })
  it('leaves Elite enemies alone', () => {
    const s = playCard(
      owning(
        '09100',
        [],
      )(patch({ hand: ['09100'] })(withEnemy(turn(), { fight: 3, traits: ['Elite'] }))),
      '09100',
    )
    expect(fightValue(s)).toBe(3)
  })
  it('Tripwire waits for an enemy, Improved Timer changes the uses', () => {
    expect(time(tick(trap(['tripwire'], false)))).toBe(2)
    expect(time(tick(trap(['tripwire'])))).toBe(1)
    expect(time(answer(trap(['improvedTimer']), ['choice.trapAttach', { n: 3 }]))).toBe(3)
  })
  it('Poisonous, Explosive Device and Remote Configuration', () => {
    const s = tick(trap(['poisonous']))
    expect(foe(s).damageTaken).toBe(1)
    const boom = finish(tick(tick(trap(['explosiveDevice']))))
    expect(foe(boom).damageTaken).toBe(3)
    expect(boom.investigators.map((i) => i.damage)).toEqual([3, 3])
    const [near, to] = neighbour(
      owning('09100', ['remoteConfiguration'])(patch({ hand: ['09100'] })(turn())),
    )
    const far = playCard(near, '09100')
    expect(
      far.pending!.question.choices.map((c) => c.target?.type === 'location' && c.target.id),
    ).toContain(to)
  })
  it('Net holds non-Elite enemies', () => {
    const go = (options: string[], traits: string[] = []) => {
      const s = playCard(
        owning('09100', options)(patch({ hand: ['09100'] })(withEnemy(turn(), { traits }))),
        '09100',
      )
      const [near, to] = neighbour(s)
      return foe(run(near, { type: 'MoveEnemy', enemy: foe(s).id, location: to })).location === to
    }
    expect(go([])).toBe(true)
    expect(go(['net'])).toBe(false)
    expect(go(['net'], ['Elite'])).toBe(true)
  })
})
