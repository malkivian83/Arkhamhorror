import {
  assetBehavior,
  createGame,
  dispatch,
  emptyCampaignLog,
  newValley,
  scenarioBehavior,
  treacheryBehavior,
  type GameState,
} from '@lcg/engine'
import { testInvestigator, throughSetup, choose } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import './dawn-second-day'
import { HEMLOCK_HOUSE, hemlockHouse, HOUSE } from './hemlock-house'
import { miasmaticShadow, VALE_CODES } from './vale-encounters'

const players = ['a', 'b']
const log = (time: 'day' | 'night' = 'night') => ({
  ...emptyCampaignLog(players),
  valley: { ...newValley(), day: 1 as const, time },
})
const start = (time: 'day' | 'night' = 'night'): GameState => ({
  ...throughSetup(
    createGame({
      seed: 5,
      scenario: hemlockHouse({
        difficulty: 'standard',
        seed: 5,
        investigators: players,
        log: log(time),
      }),
      investigators: players.map((id) => testInvestigator(id)),
      campaignLog: log(time),
    }),
  ),
  pending: null,
  queue: [],
})
const run = (state: GameState): GameState => {
  let next = state
  while (next.pending) next = choose(next, next.pending.question.choices[0]!.label)
  return next
}
const spawnShadow = (state: GameState) => {
  const spawned = run(
    dispatch(state, {
      type: 'SpawnEnemy',
      card: miasmaticShadow,
      location: HOUSE.foyer,
      engageWith: null,
    }),
  )
  return [
    spawned,
    Object.values(spawned.enemies).find((e) => e.code === VALE_CODES.miasmaticShadow)!,
  ] as const
}

// Cartas 10724, 10729 y 10743.
describe('Encuentros del Valle', () => {
  it('la Sombra miasmática solo recibe daño de Hechizos, Reliquias, Ciencia o Encuentros', () => {
    const [game, shadow] = spawnShadow(start())
    const punched = run(
      dispatch(game, { type: 'DamageEnemy', enemy: shadow.id, amount: 2, by: 'a' }),
    )
    expect(punched.enemies[shadow.id]!.damageTaken).toBe(0)
    const burned = run(
      dispatch(game, {
        type: 'DamageEnemy',
        enemy: shadow.id,
        amount: 2,
        source: { encounter: true },
      }),
    )
    expect(burned.enemies[shadow.id]!.damageTaken).toBe(2)
  })

  it('de noche, la Sombra miasmática es Escurridiza', () => {
    const keyword = scenarioBehavior(HEMLOCK_HOUSE)!.enemyKeyword!
    const [night, shadow] = spawnShadow(start())
    const [day, dayShadow] = spawnShadow(start('day'))
    expect(keyword(night, shadow, 'elusive')).toBe(true)
    expect(keyword(day, dayShadow, 'elusive')).toBeNull()
  })

  it('¡Fuego! inflige 1 daño directo al final de la ronda a lo que hay en su Lugar', () => {
    const game = start()
    const burning = run(dispatch(game, { type: 'ScenarioSpecific', key: 'fire' }))
    const fire = Object.values(burning.treacheries).find((t) => t.code === VALE_CODES.fire)!
    expect(fire.placement.type).toBe('location')
    const location = fire.placement.type === 'location' ? fire.placement.location : ''
    // Fila más alta, columna más a la izquierda: el Dormitorio del piso 4.
    expect(burning.locations[location]!.position).toEqual([2, 1])
    const inside = {
      ...burning,
      investigators: burning.investigators.map((i) => ({ ...i, location })),
    }
    const ended = run(dispatch(inside, { type: 'Forced', trigger: { type: 'roundEnds' } }))
    expect(ended.investigators.every((i) => i.damage === 1)).toBe(true)
  })

  it('Desecación: jugar una carta cuesta 1 daño y al final de la ronda se descarta una copia', () => {
    const game = start()
    const withCard: GameState = {
      ...game,
      treacheries: {
        t1: {
          id: 't1',
          kind: 'treachery',
          code: VALE_CODES.desiccation,
          name: 'Desiccation',
          traits: ['Blight'],
          keywords: [],
          placement: { type: 'agenda' },
        },
      },
    }
    const played = run(
      dispatch(withCard, {
        type: 'Forced',
        trigger: { type: 'afterPlayCard', investigator: 'a', code: '01088' },
      }),
    )
    expect(played.investigators[0]!.damage).toBe(1)
    const ended = run(dispatch(withCard, { type: 'Forced', trigger: { type: 'roundEnds' } }))
    expect(ended.treacheries.t1).toBeUndefined()
  })
})

it('Podredumbre fúngica deja en blanco la carta a la que está vinculada', () => {
  const held = dispatch(start(), {
    type: 'PutAssetIntoPlay',
    investigator: 'a',
    code: '10714',
  })
  const doll = Object.values(held.assets).find((x) => x.code === '10714')!
  expect(assetBehavior(held, doll)?.reactions).toBeDefined()
  const rot = {
    id: 'rot',
    kind: 'treachery' as const,
    code: VALE_CODES.fungalRot,
    name: 'Fungal Rot',
    traits: ['Hazard', 'Blight'],
    keywords: [],
    placement: { type: 'threatArea' as const, investigator: 'a' },
  }
  const rotted = run(
    dispatch(
      { ...held, treacheries: { rot } },
      { type: 'ScenarioSpecific', key: 'vale:attach', data: { treachery: 'rot', asset: doll.id } },
    ),
  )
  expect(assetBehavior(rotted, doll)?.reactions).toBeUndefined()
})

it('Fulgor empíreo de día descarta 2 cartas aunque la mano haya cambiado', () => {
  const [test] = treacheryBehavior('10730')!.revelation!(start('day'), 'a', {} as never)
  expect(JSON.stringify(test)).toContain(
    '"type":"ChooseDiscardFromHand","investigator":"a","amount":2',
  )
})

describe('Encuentros del Valle: costes y opciones', () => {
  it('cada Desecación en juego cobra 1 daño por carta jugada', () => {
    const copy = (id: string) => ({
      id,
      code: VALE_CODES.desiccation,
      name: 'Desiccation',
      placement: { type: 'agenda' as const },
    })
    const game = { ...start(), treacheries: { x: copy('x'), y: copy('y') } } as unknown as GameState
    const played = run(
      dispatch(game, {
        type: 'Forced',
        trigger: { type: 'afterPlayCard', investigator: 'a', code: '01086' } as never,
      }),
    )
    expect(played.investigators[0]!.damage - game.investigators[0]!.damage).toBe(2)
  })
  it('Mutaciones extrañas no deja descartar con la mano vacía', () => {
    const game = start()
    const send = (hand: string[]) =>
      dispatch(
        { ...game, investigators: game.investigators.map((i) => ({ ...i, hand })) },
        { type: 'ScenarioSpecific', key: 'strangeMutations', data: { investigator: 'a' } },
      )
    expect(run(send([])).investigators[0]!.horror).toBe(game.investigators[0]!.horror + 2)
    expect(send(['01088']).pending?.question.choices).toHaveLength(2)
  })
})
