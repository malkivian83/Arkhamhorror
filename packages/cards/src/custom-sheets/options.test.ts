// The remaining options: printed values changed by the sheet and effects of other cards.
import { expect, it } from 'vitest'
import {
  assetTraits,
  assetVitals,
  dispatch,
  registerLocation,
  registerTreachery,
  type Message,
  cardCost,
  type GameState,
  type Treachery,
} from '@lcg/engine'
import { labels } from '@lcg/engine/testing'
import {
  finish,
  me,
  patch,
  playCard,
  run,
  use,
  withAsset,
  withEnemy,
} from '../dunwich-pilot/testing'
import { answer, owning, reactions, sheet, turn } from './testing'

const enter = (code: string, options: string[]) =>
  Object.values(
    finish(playCard(owning(code, options)(patch({ hand: [code] })(turn())), code)).assets,
  )[0]!
it('cards enter play with the values of their sheet', () => {
  expect([enter('09040', []).uses, enter('09040', ['refined']).uses]).toEqual([3, 5])
  expect([enter('09059', []).uses, enter('09059', ['fabricatedEvidence']).uses]).toEqual([3, 5])
  expect(assetTraits(enter('09022', ['heirloom']))).toContain('Relic')
  expect(cardCost(owning('09022', ['heirloom'])(turn()), 'a', '09022')).toBe(3)
  expect(cardCost(owning('09023', ['leatherGrip'])(turn()), 'a', '09023')).toBe(2)
})
it('Durable, Hallowed and Armored Carapace change what an asset can hold', () => {
  const vitals = (code: string, options: string[]) => {
    const s = withAsset(turn(), code, { customization: sheet(code, options) })
    return assetVitals(s.assets[code]!, s)
  }
  expect(vitals('09021', [])).toMatchObject({ health: 2, sanity: 2 })
  expect(vitals('09021', ['durable'])).toMatchObject({ health: 4, sanity: 2 })
  expect(vitals('09021', ['hallowed'])).toMatchObject({ health: 2, sanity: 4 })
  expect(vitals('09080', []).health ?? 0).toBe(0)
  expect(vitals('09080', ['armoredCarapace']).health).toBe(3)
})
it('Hexdrinker draws after soaking a treachery, not another effect', () => {
  const treachery: Treachery = {
    kind: 'treachery',
    id: 'hex',
    code: 'hex',
    name: 'Hex',
    keywords: [],
    placement: { type: 'limbo' },
  }
  const soak = (source: string): GameState => {
    const s = withAsset(turn(), '09021', { customization: sheet('09021', ['hexdrinker']) })
    return reactions({ ...s, treacheries: { hex: treachery } }, {
      type: 'afterDamageAssigned',
      investigator: 'a',
      source,
      dealt: [{ asset: '09021', damage: 1, horror: 0 }],
    } as never)
  }
  expect(labels(soak('Something else'))).not.toContain('ability.advancedTest')
  const s = answer(soak('Hex'), 'ability.advancedTest')
  expect(me(s).hand).toHaveLength(1)
  expect(s.assets['09021']!.exhausted).toBe(true)
})
it.each(['direct', 'test'])('Hexdrinker recognizes a drawn treachery (%s damage)', (how) => {
  const code = 'hex-' + how
  const hurt: Message = { type: 'TakeDamage', investigator: 'a', damage: 1, horror: 0 }
  registerTreachery({
    code,
    revelation: () =>
      how === 'direct'
        ? [hurt]
        : [
            {
              type: 'BeginSkillTest',
              investigator: 'a',
              skill: 'willpower',
              difficulty: 9,
              kind: {
                type: 'effect',
                source: 'Hex',
                onSuccess: [],
                onFail: [hurt],
                onFailEach: [],
              },
            },
          ],
  })
  const s = withAsset(turn([0]), '09021', { customization: sheet('09021', ['hexdrinker']) })
  let t = run(
    { ...s, encounterDeck: [{ kind: 'treachery', code, name: 'Hex', keywords: [] }] } as GameState,
    { type: 'DrawEncounterCard', investigator: 'a' },
  )
  for (let n = 0; n < 8 && !labels(t).includes('ability.advancedTest') && t.pending; n++) {
    const { choices } = t.pending.question
    const armor = choices.find((c) => c.target?.type === 'asset')
    t = armor
      ? dispatch({ ...t, pending: null }, ...armor.then)
      : answer(
          t,
          'choice.' + (labels(t).includes('choice.revealToken') ? 'revealToken' : 'applyResults'),
        )
  }
  expect(me(answer(t, 'ability.advancedTest')).hand).toHaveLength(1)
})
it('Search Warrant lets you ignore the triggered effects of the location', () => {
  registerLocation({
    code: 'warrant-room',
    forced: (_s, t) => (t.type === 'afterSkillTest' ? [{ type: 'PlaceDoom', amount: 1 }] : []),
  })
  const investigate = (options: string[]) => {
    const s = withAsset(turn(), '09059', { customization: sheet('09059', options) })
    const room = { ...s.locations[me(s).location!]!, id: 'warrant-room', clues: 1 }
    return finish(
      use(
        withEnemy(
          patch({ location: 'warrant-room' })({
            ...s,
            locations: { ...s.locations, 'warrant-room': room },
          }),
        ),
        ':investigate',
      ),
    )
  }
  expect(investigate([]).doom).toBe(1)
  const offered = investigate(['searchWarrant'])
  expect(labels(offered)).toContain('choice.ignoreTestTrigger.location')
  expect(answer(offered, 'choice.ignoreTestTrigger.location').doom).toBe(0)
})
it('damage and horror meet Trial and Error', () => {
  const s = turn()
  const theory = withAsset(s, '09041', {
    uses: 0,
    customization: sheet('09041', ['trialAndError']),
    abilityState: { round: s.round, criterion: 'dealt', chosen: '["dealt"]' },
  })
  const hurt = run(theory, {
    type: 'TakeDamage',
    investigator: 'a',
    damage: 1,
    horror: 0,
    source: 'Test',
  })
  expect(labels(hurt)).toContain('ability.advancedTest')
})
it('Sharpened Talent adds 2 to every skill during the granted action', () => {
  const act = (options: string[]) => {
    const s = owning('09061', options)(patch({ hand: ['09061'] })(turn([0])))
    const at = me(s).location!
    const hidden = {
      ...s,
      locations: { ...s.locations, [at]: { ...s.locations[at]!, shroud: 5, clues: 1 } },
    }
    const offered = answer(
      reactions(hidden, {
        type: 'afterSkillTest',
        investigator: 'a',
        kind: 'effect',
        succeeded: true,
        margin: 3,
      }),
      'ability.playCard',
      'action.investigate',
    )
    return me(finish(offered)).clues
  }
  expect(act([])).toBe(0)
  expect(act(['sharpenedTalent'])).toBe(1)
})
