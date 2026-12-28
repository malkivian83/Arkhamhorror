// RR: Enemy Phase (3.3), Forced Abilities, Modifiers, Prey, Weakness.
import {
  bestByPrey,
  dispatch,
  registerTreachery,
  type Enemy,
  type GameState,
  type Message,
} from '@lcg/engine'
import { choose, ghoul, labels } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import { game, me, patch, run, withAsset } from './dunwich-pilot/testing'

const enemy = (id: string, engagedWith: string | null, changes: Partial<Enemy> = {}): Enemy => ({
  ...ghoul,
  id,
  damage: 1,
  horror: 0,
  health: 9,
  maxHealth: 9,
  damageTaken: 0,
  location: 'A',
  engagedWith,
  exhausted: false,
  ...changes,
})
const base = (players = ['a', 'b']): GameState => ({
  ...game(players),
  pending: null,
  queue: [],
  interactive: true,
})
const withEnemies = (s: GameState, ...list: Enemy[]): GameState => ({
  ...s,
  enemies: Object.fromEntries(list.map((e) => [e.id, e])),
})

describe('ataques de la fase de enemigos', () => {
  const queued = (s: GameState) => dispatch(s, { type: 'EnemiesAttack' } as Message)
  it('un enemigo que pasa a otro investigador antes de su turno le ataca a él', () => {
    // «a» cae ante e1; e2 queda libre y se enfrenta a «b», que aún no ha recibido ataques.
    let s = withEnemies(base(), enemy('e1', 'a', { damage: 20 }), enemy('e2', 'a'))
    s = choose(queued(s), 'choice.attackFirst')
    for (let n = 0; s.pending && n < 10; n++) s = choose(s, labels(s)[0]!)
    expect(s.investigators.find((i) => i.id === 'a')!.eliminated).toBe(true)
    expect(s.investigators.find((i) => i.id === 'b')!.damage).toBe(1)
    expect(s.enemies.e2!.exhausted).toBe(true)
  })
  it('cada enemigo ataca una sola vez a cada investigador', () => {
    let s = queued(withEnemies(base(), enemy('e1', 'a'), enemy('e2', 'a')))
    for (let n = 0; s.pending && n < 10; n++) s = choose(s, labels(s)[0]!)
    expect(me(s).damage).toBe(2)
  })
  it('un masivo ataca una vez a cada uno y después se agota', () => {
    let s = queued(withEnemies(base(), enemy('m', null, { keywords: ['massive'] })))
    for (let n = 0; s.pending && n < 10; n++) s = choose(s, labels(s)[0]!)
    expect(s.investigators.map((i) => i.damage)).toEqual([1, 1])
    expect(s.enemies.m!.exhausted).toBe(true)
  })
})

describe('presa con modificadores activos', () => {
  it('cuenta la bonificación de los apoyos a la habilidad', () => {
    // 01018 Beat Cop: +1 combat.
    const s = withAsset(base(), '01018')
    const best = (x: GameState) =>
      bestByPrey(x.investigators, { type: 'highestSkill', skill: 'combat' }, x).map((i) => i.id)
    expect(best(base())).toEqual(['a', 'b'])
    expect(best(s)).toEqual(['a'])
    expect(
      bestByPrey(s.investigators, { type: 'lowestSkill', skill: 'combat' }, s).map((i) => i.id),
    ).toEqual(['b'])
  })
})

describe('orden de los obligados', () => {
  it('las cartas de escenario se resuelven antes que las debilidades de jugador', () => {
    for (const code of ['test-order-own', 'test-order-scenario'])
      registerTreachery({
        code,
        revelation: () => [],
        forced: (_s, trigger) =>
          trigger.type === 'enemyPhaseEnds'
            ? [{ type: 'GainResources', investigator: 'a', amount: 1 }]
            : [],
      })
    const s = base()
    const treachery = (id: string, owner?: string) => ({
      id,
      code: id,
      name: id,
      placement: { type: 'threatArea' as const, investigator: 'a' },
      ...(owner ? { owner } : {}),
    })
    const end = run(
      {
        ...s,
        treacheries: {
          own: treachery('test-order-own', 'a'),
          scenario: treachery('test-order-scenario'),
        } as unknown as GameState['treacheries'],
      },
      { type: 'Forced', trigger: { type: 'enemyPhaseEnds' } },
    )
    const order = end.log
      .filter((l) => l.key === 'log.effectTriggered')
      .map((l) => l.params?.source)
    expect(order.slice(-2)).toEqual(['test-order-scenario', 'test-order-own'])
  })
})

describe('Favor de Hermes', () => {
  it('el movimiento adicional sigue disponible al gastar las tres acciones', () => {
    let s = run(
      {
        ...patch({ deck: ['01088', '01088'] })(base(['a'])),
        boons: ['hermes'],
        phase: 'investigation',
      },
      { type: 'BeginTurn', investigator: 'a' },
    )
    for (let n = 0; n < 3; n++) s = choose(s, 'action.resource')
    expect(me(s).actionsRemaining).toBe(0)
    expect(s.activeTurn).toBe('a')
    expect(labels(s)).toContain('action.move')
    expect(labels(s)).not.toContain('action.resource')
  })
})

describe('descartar hasta un tamaño de mano', () => {
  it('no ofrece debilidades y se detiene si solo quedan ellas', () => {
    // 12101 is a weakness.
    let s = run(patch({ hand: ['01088', '01089', '12101'] })(base()), {
      type: 'DiscardDownTo',
      investigator: 'a',
      size: 0,
    })
    expect(s.pending!.question.choices.map((c) => c.params?.card)).toEqual(['01088', '01089'])
    s = choose(s, 'choice.discard')
    expect(me(s).hand).toEqual(['12101'])
    expect(s.pending).toBeNull()
  })
})
