import { describe, expect, it } from 'vitest'
import { assetSlots, assetTraits, availableAbilities, cardCost, type GameState } from '@lcg/engine'
import { labels, spawnAt } from '@lcg/engine/testing'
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
import { answer, here, neighbour, owning, sheet, turn } from './testing'

describe("Hunter's Armor (09021)", () => {
  const armor = (options: string[]) =>
    withAsset(turn(), '09021', { customization: sheet('09021', options) })
  const hit = (s: GameState, who = 'a', source = 'Test') =>
    run(s, { type: 'TakeDamage', investigator: who, damage: 1, horror: 0, source })
  it('changes its cost, vitals, trait and slot only with completed options', () => {
    expect(cardCost(turn(), 'a', '09021')).toBe(4)
    expect(cardCost(owning('09021', ['lightweight'])(turn()), 'a', '09021')).toBe(3)
    expect(
      cardCost(patch({ customizations: { '09021': { lightweight: 1 } } })(turn()), 'a', '09021'),
    ).toBe(4)
    const own = (o: string[]) => armor(o).assets['09021']!
    expect(assetSlots(own([]))).toEqual(['body'])
    expect(assetSlots(own(['enchanted']))).toEqual(['arcane'])
    expect(assetTraits(own([]))).not.toContain('Relic')
    expect(assetTraits(own(['enchanted']))).toContain('Relic')
  })
  it('soaks for others at the location with Protective Runes', () => {
    const soak = (options: string[]) => {
      const s = hit(armor(options), 'b')
      return labels(s).some((l) => l.includes('sset'))
    }
    expect(soak([])).toBe(false)
    expect(soak(['protectiveRunes'])).toBe(true)
  })
  it('Armor of Thorns hits back the attacker, Hexdrinker draws from a treachery', () => {
    let s = withEnemy(armor(['armorOfThorns']), {}, 'a')
    s = run(s, { type: 'EnemyAttack', enemy: foe(s).id, investigator: 'a', exhaustAfter: false })
    for (let n = 0; n < 4 && labels(s).some((l) => l.includes('ssign')); n++) {
      const at = s.pending!.question.choices.findIndex((c) => c.target?.type === 'asset')
      s = answer(s, [
        s.pending!.question.choices[Math.max(at, 0)]!.label,
        (s.pending!.question.choices[Math.max(at, 0)]!.params ?? {}) as Record<string, string>,
      ])
    }
    expect(labels(s)).toContain('ability.advancedTest')
    s = answer(s, 'ability.advancedTest')
    expect(foe(s).damageTaken).toBe(1)
    expect(s.assets['09021']!.exhausted).toBe(true)
  })
})

describe('Runic Axe (09022)', () => {
  const armed = (options: string[], enemy = {}, uses = 4) =>
    withEnemy(
      withAsset(turn(), '09022', { uses, customization: sheet('09022', options) }),
      { fight: 1, ...enemy },
      'a',
    )
  it('replenishes 1 charge each round, 2 with Saga, up to 4', () => {
    const round = (options: string[], uses: number) =>
      finish(run(armed(options, {}, uses), { type: 'Forced', trigger: { type: 'roundBegins' } }))
        .assets['09022']!.uses
    expect(round([], 1)).toBe(2)
    expect(round(['saga'], 1)).toBe(3)
    expect(round(['saga'], 3)).toBe(4)
    expect(round([], 4)).toBe(4)
  })
  it('imbues each inscription once and deals the extra damage', () => {
    let s = answer(use(armed([]), ':fight'), 'choice.axe_power')
    expect(labels(s)).not.toContain('choice.axe_power')
    expect(labels(s)).not.toContain('choice.axe_glory')
    s = finish(answer(s, 'choice.axeAttack'))
    expect(foe(s).damageTaken).toBe(2)
    expect(s.assets['09022']!.uses).toBe(3)
  })
  it('Ancient Power stacks one inscription three times, Scriptweaver pairs two', () => {
    let s = answer(
      use(armed(['ancientPower']), ':fight'),
      'choice.axe_power',
      'choice.axe_power',
      'choice.axe_power',
    )
    expect(labels(s)).not.toContain('choice.axe_power')
    s = finish(answer(s, 'choice.axeAttack'))
    expect(foe(s).damageTaken).toBe(4)
    s = answer(
      use({ ...armed(['scriptweaver'], { fight: 6 }), chaosBag: [0] }, ':fight'),
      'choice.axe_power',
      ['choice.axe_accuracy', { n: 0 }],
    )
    expect(s.assets['09022']!.uses).toBe(3)
    expect(foe(finish(s)).damageTaken).toBe(2)
  })
  it('Glory, Elders and Fury reward the attack', () => {
    let s = answer(
      use(patch({ damage: 2 })(armed(['inscriptionGlory'], { health: 1 })), ':fight'),
      'choice.axe_glory',
      'choice.axeAttack',
      'choice.glory_damage',
    )
    s = finish(s)
    expect(me(s).damage).toBe(1)
    s = here(armed(['inscriptionElders']), { clues: 2, shroud: 2 })
    s = finish(answer(use(s, ':fight'), 'choice.axe_elders', 'choice.axeAttack'))
    expect(me(s).clues).toBe(1)
    s = here({ ...armed(['inscriptionElders']), chaosBag: [-1] }, { clues: 2, shroud: 4 })
    s = finish(answer(use(s, ':fight'), 'choice.axe_elders', 'choice.axeAttack'))
    expect(me(s).clues).toBe(0)
    s = withEnemy(armed(['inscriptionFury']), { name: 'Other' }, 'a')
    s = run(s, { ...ability(s, ':fight')!, type: 'UseAbility', investigator: 'a' })
    s = finish(answer(s, 'choice.axe_fury', 'choice.axeAttack'))
    expect(Object.values(s.enemies).map((e) => e.damageTaken)).toEqual([1, 1])
  })
  it('Hunt engages an enemy, even as the only way to have a target', () => {
    let s = withAsset(turn(), '09022', { customization: sheet('09022', ['inscriptionHunt']) })
    const [near, to] = neighbour(s)
    s = run(near, spawnAt(to))
    expect(availableAbilities(s, 'a').map((o) => o.label)).toContain('ability.axeHunt')
    s = answer(use(s, ':fight'), 'choice.axe_hunt')
    expect(s.pending!.question.choices.length).toBeGreaterThan(0)
    s = run(s, ...s.pending!.question.choices[0]!.then, ...s.queue)
    expect(me(s).location).toBe(to)
    expect(foe(finish(answer(s, 'choice.axeAttack'))).damageTaken).toBe(1)
  })
})

describe('Custom Modifications (09023)', () => {
  const gun = (options: string[], enemy = {}, by = 'a') => {
    const s = withEnemy(turn(), { fight: 1, ...enemy }, by)
    return run(owning('09023', options)(patch({ discard: ['09023'] })(withAsset(s, '01016'))), {
      type: 'AttachEventToAsset',
      asset: '01016',
      investigator: 'a',
      code: '09023',
      trait: 'Firearm',
      limitPerAsset: true,
    })
  }
  it('attaches to a firearm and redraws a token once', () => {
    let s = playCard(
      owning('09023', [])(patch({ hand: ['09023'] })(withAsset(turn(), '01016'))),
      '09023',
    )
    s = finish(s)
    expect(s.assets['01016']!.upgrades).toMatchObject([{ code: '09023', owner: 'a' }])
    s = answer(use({ ...gun([]), chaosBag: [-8, 9] }, '01016'), 'ability.advancedTest')
    expect(s.assets['01016']!.upgrades![0]!.exhausted).toBe(true)
  })
  it('Extended Stock and Quicksilver Bullets improve the attack', () => {
    const damage = (options: string[], bag: number) =>
      foe(finish(use({ ...gun(options), chaosBag: [bag] }, '01016'))).damageTaken
    // Base combat 3 +1 of the .45 Automatic against fight 1.
    expect(damage([], 0)).toBe(2)
    expect(damage(['quicksilverBullets'], 0)).toBe(3)
    expect(damage(['quicksilverBullets'], -1)).toBe(2)
    expect(damage(['extendedStock', 'quicksilverBullets'], -2)).toBe(3)
  })
  it('Notched Sight spares the investigator engaged with the target', () => {
    const hurt = (options: string[]) =>
      finish(use({ ...gun(options, { fight: 9 }, 'b'), chaosBag: [-5] }, '01016')).investigators[1]!
        .damage
    expect(hurt([])).toBeGreaterThan(0)
    expect(hurt(['notchedSight'])).toBe(0)
  })
  it('Counterbalance draws with another upgrade; Extended Magazine follows other events', () => {
    const attach = (options: string[]) =>
      me(
        run(patch({ discard: ['60172'] })(gun(options)), {
          type: 'AttachEventToAsset',
          asset: '01016',
          investigator: 'a',
          code: '60172',
          trait: 'Firearm',
        }),
      ).hand.length
    expect(attach(['counterbalance']) - attach([])).toBe(1)
    const reload = (options: string[], source: string) =>
      run(gun(options), { type: 'AddUses', asset: '01016', amount: 3, effectSource: source })
        .assets['01016']!.uses
    expect(reload([], '02113')).toBe(7)
    expect(reload(['extendedMagazine'], '01024')).toBe(8)
    expect(reload(['extendedMagazine'], '09023')).toBe(7)
  })
})
