// Reglas comunes a todas las campañas comprobadas con cartas reales (doc 211, apartado 3).
import {
  createGame,
  enemyBehavior,
  getInvestigator,
  scenarioBehavior,
  registerScenario,
  type EnemyCard,
  type GameState,
} from '@lcg/engine'
import {
  choose,
  during,
  keep,
  labels,
  testInvestigator,
  testScenario,
  throughSetup,
} from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import { me, patch, run, table, withAsset } from './dunwich-pilot/testing'
import './index'
import { HEMLOCK_HOUSE, LIVING } from './hemlock-vale/hemlock-house'
import { HEATH } from './hemlock-vale/silent-heath'
import { ENCOUNTER_SETS, SETS } from './the-path-to-carcosa/encounter-sets'

const turn = (s: GameState): GameState => ({ ...s, activeTurn: 'a', phase: 'investigation' })
/** Hipocondría, en la zona de amenaza de `a`. */
const HYPOCHONDRIA = '01100'
const holder = () =>
  run(turn(patch({ deck: [HYPOCHONDRIA, '01088', '01088'] })(table())), {
    type: 'DrawCards',
    investigator: 'a',
    amount: 1,
  })
const lose = (amount: number) => ({ type: 'LoseActions' as const, investigator: 'a', amount })
const begin = { type: 'BeginTurn' as const, investigator: 'a' }

describe('acciones perdidas fuera de tu turno', () => {
  const mythos = (): GameState => ({ ...table(), activeTurn: null, phase: 'mythos' })
  it('se descuentan del siguiente turno y solo una vez', () => {
    let s = run(run(mythos(), lose(1)), lose(1))
    expect(me(s).nextTurnActionLoss).toBe(2)
    s = run({ ...s, phase: 'investigation' }, begin)
    expect(me(s).actionsRemaining).toBe(1)
    expect(me(run({ ...s, pending: null }, begin)).actionsRemaining).toBe(3)
  })
  it('durante tu turno se pierden en el acto y no arrastran penalización', () => {
    const s = run(turn(patch({ actionsRemaining: 1 })(table())), lose(2))
    expect(me(s).actionsRemaining).toBe(0)
    expect(me(s).nextTurnActionLoss ?? 0).toBe(0)
  })
  it('el turno de otro investigador también es fuera de tu turno', () => {
    const s = run({ ...table(), activeTurn: 'b', phase: 'investigation' }, lose(1))
    expect(me(s).nextTurnActionLoss).toBe(1)
  })
})

describe('daño y horror repartidos a la vez con un aliado', () => {
  const hurt = (s: GameState, damage: number, horror: number) =>
    run(s, { type: 'TakeDamage', investigator: 'a', damage, horror })
  const assign = (s: GameState, to: 'choice.assignToAsset' | 'choice.assignToInvestigator') => {
    while (/^prompt\.assign(Damage|Horror)$/.test(s.pending?.question.prompt ?? ''))
      s = choose(s, labels(s).includes(to) ? to : labels(s)[0]!)
    return s
  }
  it('Hipocondría responde una sola vez a los 3 puntos de daño', () => {
    const s = assign(hurt(withAsset(holder(), '01018'), 3, 0), 'choice.assignToInvestigator')
    expect([me(s).damage, me(s).horror + ally(s).horror]).toEqual([3, 1])
  })
  it('Policía raso absorbe 2 de daño y 2 de horror del mismo ataque', () => {
    const s = assign(hurt(turn(withAsset(table(), '01018')), 2, 2), 'choice.assignToAsset')
    expect([me(s).damage, me(s).horror]).toEqual([0, 0])
    expect(Object.values(s.assets)).toHaveLength(0)
    expect(me(s).discard).toEqual(['01018'])
  })
  it('quien cae a la vez por daño y horror elige el trauma', () => {
    const base = table()
    const { health, sanity } = getInvestigator(base, 'a')
    const s = assign(
      hurt(turn(withAsset(patch({ damage: health - 1, horror: sanity - 1 })(base), '01018')), 1, 1),
      'choice.assignToInvestigator',
    )
    expect(s.pending?.question.prompt).toBe('prompt.chooseTrauma')
  })
  const ally = (s: GameState) =>
    Object.values(s.assets).find((a) => a.code === '01018') ?? { horror: 0 }
})

describe('debilidades que llegan a la mano sin robarse', () => {
  const search = {
    type: 'SearchDeck' as const,
    investigator: 'a',
    traits: ['Tome'],
    to: 'hand' as const,
  }
  it('El Necronomicón encontrado con una búsqueda entra en juego', () => {
    let s = run(turn(patch({ deck: ['01009', '01088'] })(table())), search)
    if (s.pending) s = choose(s, 'choice.takeCard')
    expect(me(s).hand).not.toContain('01009')
    expect(Object.values(s.assets).map((a) => a.code)).toContain('01009')
  })
  it('una carta que no es debilidad se queda en la mano', () => {
    let s = run(turn(patch({ deck: ['01031', '01088'] })(table())), search)
    if (s.pending) s = choose(s, 'choice.takeCard')
    expect(me(s).hand).toContain('01031')
  })
  it('también se resuelve al recuperarla del descarte', () => {
    const s = run(turn(patch({ discard: [HYPOCHONDRIA], deck: ['01088'] })(table())), {
      type: 'DiscardToHand',
      investigator: 'a',
      code: HYPOCHONDRIA,
    })
    expect(me(s).hand).not.toContain(HYPOCHONDRIA)
    expect(Object.values(s.treacheries).map((t) => t.code)).toContain(HYPOCHONDRIA)
  })
})

registerScenario({ id: 'shared-rules-hunt' })
it('un cazador con dos caminos iguales cuenta como movido: Byakhee veloz no se para a medias', () => {
  const place = (id: string, connections: string[]) => ({
    id,
    name: id,
    shroud: 1,
    clueValue: 0,
    cluesPerInvestigator: false,
    connections,
  })
  const locations = [
    place('A', ['B', 'C']),
    place('B', ['A', 'D']),
    place('C', ['A', 'D']),
    place('D', ['B', 'C']),
  ]
  const card = Object.values(ENCOUNTER_SETS)
    .flat()
    .find((c) => c.code === SETS.swiftByakhee) as EnemyCard
  let s = throughSetup(
    createGame({
      seed: 1,
      interactive: true,
      investigators: [testInvestigator('a')],
      scenario: testScenario({ id: 'shared-rules-hunt', locations }),
    }),
  )
  s = during(s, keep, { type: 'SpawnEnemy', card, location: 'D', engageWith: null })
  s = during(s, (x) => ({ ...x, phase: 'enemy' }), { type: 'HuntersMove' })
  expect(s.pending?.question.prompt).toBe('prompt.chooseHunterPath')
  s = choose(s, 'choice.moveEnemyTo', { location: 'B' })
  const enemy = Object.values(s.enemies)[0]!
  expect(enemy).toMatchObject({ location: 'A', huntedRound: s.round })
  expect(enemy.noAttackRound).toBe(s.round)
})

describe('cantidades por investigador', () => {
  // Reglas de campaña del Valle: cuentan quienes empezaron, también los eliminados.
  const fallen = () => {
    const s = patch({ eliminated: true }, 'b')(table())
    return { ...s, campaignLog: { ...s.campaignLog!, notes: [] } }
  }
  it('la salud de Reina de progenie y de los Lugares vivos no baja cuando alguien cae', () => {
    const s = fallen()
    const queen = { code: HEATH.broodQueen } as never
    const health = (x: GameState) => enemyBehavior(HEATH.broodQueen)!.healthModifier!(x, queen)
    expect(health(s)).toBe(health(table()))
    expect(health(s)).toBeGreaterThan(0)
    const [living] = Object.values(LIVING)
    const bonus = (x: GameState) =>
      scenarioBehavior(HEMLOCK_HOUSE)!.enemyHealthModifier!(x, living!.card as never)
    expect(bonus(s)).toBe(living!.bonus * 2)
  })
})
