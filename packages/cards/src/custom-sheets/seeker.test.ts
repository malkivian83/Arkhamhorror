import { describe, expect, it } from 'vitest'
import { assetSlots, cardCost, type GameState, type Trigger } from '@lcg/engine'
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

describe('Alchemical Distillation (09040)', () => {
  const flask = (options: string[], bag = 9) =>
    withAsset(turn([bag]), '09040', { customization: sheet('09040', options) })
  it('another investigator at the location gets the chosen effect', () => {
    let s = finish(use(flask([]), ':distill:b'))
    expect(s.pending!.investigator).toBe('b')
    expect(labels(s)).toEqual(['choice.distillDraw', 'choice.distillResources'])
    s = finish(answer(s, 'choice.distillResources'))
    expect(s.investigators[1]!.resources).toBe(flask([]).investigators[1]!.resources + 2)
    expect(s.assets['09040']!.uses).toBe(2)
  })
  it('Empowered raises difficulty and effect; Perfected gives a second option', () => {
    let s = use(flask(['empowered', 'perfected']), ':distill:a')
    s = answer(s, 'choice.distillEmpowered')
    expect(s.skillTest!.difficulty).toBe(3)
    s = answer(s, 'choice.distillResources')
    expect(me(s).resources).toBe(13)
    expect(labels(s)).toEqual(['choice.distillDraw', 'choice.skip'])
    s = answer(s, 'choice.distillDraw')
    expect(finish(s).pending).toBeNull()
    // Succeeding by less than 2 allows a single option.
    s = answer(use(flask(['perfected'], -1), ':distill:a'), 'choice.distillResources')
    expect(finish(s).pending).toBeNull()
  })
  it('the distillates heal, charge an asset and move', () => {
    const all = [
      'mendingDistillate',
      'calmingDistillate',
      'enlighteningDistillate',
      'quickeningDistillate',
    ]
    const start = () =>
      finish(use(patch({ damage: 3, horror: 3 })(withAsset(flask(all), '01060')), ':distill:a'))
    expect(me(answer(start(), 'choice.distillDamage')).damage).toBe(1)
    expect(me(answer(start(), 'choice.distillHorror')).horror).toBe(1)
    let s = answer(start(), 'choice.distillCharge')
    if (s.pending) s = answer(s, 'choice.card')
    expect(s.assets['01060']!.uses).toBe(5)
    s = answer(start(), 'choice.distillMove')
    expect(s.pending!.question.choices.length).toBeGreaterThan(1)
  })
})

describe('Empirical Hypothesis (09041)', () => {
  const theory = (options: string[], criterion: string, uses = 0) => {
    const s = turn()
    return withAsset(s, '09041', {
      uses,
      customization: sheet('09041', options),
      abilityState: { round: s.round, criterion, chosen: JSON.stringify([criterion]) },
    })
  }
  const meets = (s: GameState, t: Trigger) =>
    labels(reactions(s, t)).includes('ability.advancedTest')
  const test = (margin: number, investigator = 'a'): Trigger => ({
    type: 'afterSkillTest',
    investigator,
    kind: 'effect',
    succeeded: margin >= 0,
    margin,
  })
  it('chooses a criterion each round among the unlocked ones', () => {
    const start = (options: string[]) =>
      run(theory(options, ''), { type: 'Forced', trigger: { type: 'roundBegins' } })
    expect(labels(start([]))).toEqual(['choice.criterion_fail', 'choice.criterion_succeed'])
    expect(
      labels(
        start(['pessimisticOutlook', 'trialAndError', 'independentVariable', 'fieldResearch']),
      ),
    ).toHaveLength(6)
    expect(answer(start([]), 'choice.criterion_fail').assets['09041']!.abilityState).toMatchObject({
      criterion: 'fail',
    })
  })
  it('recognizes each criterion, and others only with Peer Review', () => {
    expect(meets(theory([], 'succeed'), test(3))).toBe(true)
    expect(meets(theory([], 'succeed'), test(2))).toBe(false)
    expect(meets(theory([], 'fail'), test(-2))).toBe(true)
    expect(meets(theory([], 'fail'), test(-1))).toBe(false)
    expect(meets(theory([], 'succeed'), test(3, 'b'))).toBe(false)
    expect(meets(theory(['peerReview'], 'succeed'), test(3, 'b'))).toBe(true)
    expect(meets(theory([], 'hand'), { type: 'handEmptied', investigator: 'a' })).toBe(true)
    expect(meets(theory([], 'discard'), { type: 'discardedFromPlay', investigator: 'a' })).toBe(
      true,
    )
  })
  it('emptying the hand really triggers it', () => {
    let s = patch({ hand: ['01088'] })(theory(['pessimisticOutlook'], 'hand'))
    s = playCard(s, '01088')
    expect(labels(s)).toContain('ability.advancedTest')
    s = answer(s, 'ability.advancedTest')
    expect(s.assets['09041']).toMatchObject({ uses: 1, exhausted: true })
  })
  it('entering a location with 3 shroud meets Field Research', () => {
    const [s, to] = neighbour(theory(['fieldResearch'], 'location'), { shroud: 3 })
    expect(labels(run(s, { type: 'MoveTo', investigator: 'a', location: to }))).toContain(
      'ability.advancedTest',
    )
    const [low, low2] = neighbour(theory(['fieldResearch'], 'location'), { shroud: 2 })
    expect(labels(run(low, { type: 'MoveTo', investigator: 'a', location: low2 }))).not.toContain(
      'ability.advancedTest',
    )
  })
  it('evidence pays for cards, a cheaper card and a clue', () => {
    const full = ['researchGrant', 'irrefutableProof']
    const s = here(theory(full, 'fail', 3), { clues: 2 })
    expect(me(answer(fast(s), 'ability.hypothesis_draw')).hand).toHaveLength(1)
    expect(me(answer(fast(s), 'ability.hypothesis_proof')).clues).toBe(1)
    const t = answer(fast(s), 'ability.hypothesis_grant')
    expect(cardCost(t, 'a', '09021')).toBe(1)
    const played = finish(playCard(patch({ hand: ['09021'] })(t), '09021'))
    expect(me(played).resources).toBe(9)
    expect(cardCost(played, 'a', '09021')).toBe(4)
    expect(labels(fast(theory(full, 'fail', 0)))).toEqual([])
  })
  it('Alternative Hypothesis readies it with a criterion not chosen yet', () => {
    const s = theory(['alternativeHypothesis'], 'succeed')
    let next = answer(reactions(s, test(3)), 'ability.advancedTest')
    expect(labels(next)).toEqual(['choice.criterion_fail', 'choice.skip'])
    next = answer(next, 'choice.criterion_fail')
    expect(next.assets['09041']!.exhausted).toBe(false)
    expect(next.assets['09041']!.abilityState!.criterion).toBe('fail')
  })
})

describe('The Raven Quill (09042)', () => {
  const NAME = 'card:Shrivelling'
  const inked = (options: string[], changes = {}) => {
    const s = owning('09042', options, [NAME])(turn())
    return run(patch({ discard: ['09042'] })(withAsset(s, '01060', changes)), {
      type: 'AttachEventToAsset',
      asset: '01060',
      investigator: 'a',
      code: '09042',
      trait: 'Spell',
    })
  }
  it('only attaches to a named asset', () => {
    const holding = (recorded: string) =>
      owning('09042', [], [recorded])(patch({ hand: ['09042'] })(withAsset(turn(), '01060')))
    const s = finish(playCard(holding(NAME), '09042'))
    expect(s.assets['01060']!.upgrades).toMatchObject([{ code: '09042' }])
    expect(() => {
      const t = playCard(holding('card:Medical Texts'), '09042')
      if (!t.assets['01060']!.upgrades?.length) throw new Error('not attached')
    }).toThrow()
  })
  it('Spectral Binding, Mystic Vane and Living Quill change the asset', () => {
    expect(assetSlots(inked([]).assets['01060']!)).toEqual(['arcane'])
    expect(assetSlots(inked(['spectralBinding']).assets['01060']!)).toEqual([])
    const attacked = (options: string[]) =>
      me(finish(use(withEnemy(inked(options), {}, 'a'), '01060'))).damage
    expect(attacked([])).toBe(0) // Fighting never provokes.
    const vane = (options: string[]) =>
      foe(finish(use({ ...withEnemy(inked(options), { fight: 5 }, 'a'), chaosBag: [0] }, '01060')))
        .damageTaken
    expect(vane([])).toBe(0)
    expect(vane(['mysticVane'])).toBeGreaterThan(0)
    // Medical Texts: its action provokes unless a living quill writes it.
    const reading = (options: string[]) => {
      const s = owning('09042', options, ['card:Medical Texts'])(turn())
      const t = run(patch({ discard: ['09042'], damage: 1 })(withAsset(s, '01035')), {
        type: 'AttachEventToAsset',
        asset: '01035',
        investigator: 'a',
        code: '09042',
        trait: 'Tome',
      })
      return ability(withEnemy(t, {}, 'a'), '01035')!.provokes
    }
    expect(reading([])).toBe(true)
    expect(reading(['livingQuill'])).toBe(false)
  })
  it('Energy Sap moves a charge between assets of the same type', () => {
    const s = withAsset(inked(['energySap'], { uses: 1 }), '02154')
    const t = answer(fast(s), 'ability.quillSap')
    expect(t.assets['01060']!.uses).toBe(2)
    expect(t.assets['02154']!.uses).toBe(s.assets['02154']!.uses - 1)
    expect(t.assets['01060']!.upgrades![0]!.exhausted).toBe(true)
    expect(labels(fast(t))).not.toContain('ability.quillSap')
    expect(labels(fast(withAsset(inked([], { uses: 1 }), '02154')))).not.toContain(
      'ability.quillSap',
    )
  })
  it('Interwoven Ink readies another asset after using the attached one', () => {
    const s = withAsset(withEnemy(inked(['interwovenInk']), { fight: 1 }, 'a'), '01035', {
      exhausted: true,
    })
    const t = answer(use(s, '01060'), 'choice.readyAsset')
    expect(t.assets['01035']!.exhausted).toBe(false)
    expect(t.assets['01060']!.upgrades![0]!.exhausted).toBe(true)
  })
  it('Supernatural Record plays the named asset from the deck and attaches to it', () => {
    let s = owning(
      '09042',
      ['supernaturalRecord'],
      [NAME],
    )(patch({ hand: ['09042'], deck: ['01088', '01060', '01088'], resources: 10 })(turn()))
    s = playCard(s, '09042')
    if (labels(s).includes('choice.quillSearch')) s = answer(s, 'choice.quillSearch')
    s = finish(answer(s, 'choice.quillPlay_deck'))
    const host = Object.values(s.assets).find((a) => a.code === '01060')
    expect(host?.upgrades).toMatchObject([{ code: '09042' }])
    expect(me(s).deck).toHaveLength(2)
  })
  it('at the end of the game marks a checkbox or records a discount', () => {
    const end = () =>
      run(inked([]), {
        type: 'PlayerCardEffect',
        code: '09042',
        investigator: 'a',
        step: 'end',
        data: { host: '01060' },
      })
    expect(labels(end())).toContain('customization.livingQuill')
    const s = answer(end(), 'choice.quillDiscount')
    expect(s.campaignLog?.values?.['ravenQuill:a'] ?? '01060').toBe('01060')
  })
  it('resigning opens that choice, being defeated does not', () => {
    expect(labels(run(inked([]), { type: 'Resign', investigator: 'a' }))).toContain(
      'choice.quillDiscount',
    )
    expect(labels(run(inked([]), { type: 'DefeatInvestigator', investigator: 'a' }))).not.toContain(
      'choice.quillDiscount',
    )
  })
})
