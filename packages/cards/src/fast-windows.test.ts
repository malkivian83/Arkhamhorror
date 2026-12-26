// RR "Fast": sin límite impreso, las capacidades [fast] se usan en cualquier ventana de jugador.
import { type GameState } from '@lcg/engine'
import { choose, labels, spawnAt, ghoul } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import { game, me, patch, run, table, withAsset } from './dunwich-pilot/testing'

const RATIONS = '60570'
const COP = '01018'
const KATANA = '10021'
const MATCHBOX = '10108'
const HEAL = 'choice.healDamageOf'
const hurt = (s: GameState) => patch({ damage: 2 })(s)
const window = (s: GameState, phase: GameState['phase']) =>
  run({ ...s, phase, activeTurn: null }, { type: 'InvestigatorFastWindow' })
const testing = (s: GameState) =>
  run(
    { ...s, phase: 'investigation', activeTurn: 'a' },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'intellect',
      difficulty: 1,
      kind: { type: 'effect', source: 'x', onSuccess: [], onFail: [], onFailEach: [] },
    },
  )
const foe = (s: GameState) => run(s, spawnAt(me(s).location!, ghoul))
const supplied = (s: GameState, code: string, uses = 3): GameState => ({
  ...s,
  assets: Object.fromEntries(
    Object.entries(s.assets).map(([id, a]) => [id, a.code === code ? { ...a, uses } : a]),
  ),
})

describe('capacidades rápidas de apoyos fuera de tu turno', () => {
  it('Raciones adicionales se usa en la fase de enemigos y paga su coste', () => {
    let s = window(supplied(withAsset(hurt(table()), RATIONS), RATIONS), 'enemy')
    expect(labels(s)).toContain(HEAL)
    s = choose(s, HEAL)
    expect(me(s).damage).toBe(1)
    const rations = Object.values(s.assets).find((a) => a.code === RATIONS)!
    expect([rations.exhausted, rations.uses]).toEqual([true, 2])
    expect(s.pending ? labels(s) : []).not.toContain(HEAL)
  })
  it('y durante una prueba de habilidad', () => {
    let s = testing(supplied(withAsset(hurt(table()), RATIONS), RATIONS))
    expect(labels(s)).toContain(HEAL)
    s = choose(s, HEAL)
    expect(me(s).damage).toBe(1)
    expect(s.skillTest).not.toBeNull()
  })
  it('en el turno de otro investigador, y una sola vez en el propio', () => {
    const two = supplied(withAsset(hurt(game(['a', 'b'])), RATIONS), RATIONS)
    const turnOf = (activeTurn: string) =>
      run(
        { ...two, phase: 'investigation', activeTurn },
        { type: 'PlayerWindow', investigator: activeTurn },
      )
    expect(labels(turnOf('b')).filter((l) => l === HEAL)).toHaveLength(1)
    expect(labels(turnOf('a')).filter((l) => l === HEAL)).toHaveLength(1)
  })
  it('Policía raso daña a un enemigo de su Lugar en la fase de enemigos', () => {
    const s = window(foe(withAsset(table(), COP)), 'enemy')
    expect(labels(s)).toContain('ability.discardToDamage')
    expect(Object.values(choose(s, 'ability.discardToDamage').enemies)[0]!.damageTaken).toBe(1)
  })
  it('una capacidad que inicia una prueba no se ofrece dentro de otra', () => {
    const armed = foe(withAsset(table(), KATANA))
    const katana = (s: GameState) => (s.pending ? JSON.stringify(s.pending.question) : '')
    expect(katana(window(armed, 'enemy'))).toContain('"skill":"agility"')
    expect(katana(testing(armed))).not.toContain('"kind":{"type":"fight"')
  })
  it('la limitada al turno de un investigador no aparece en otras fases', () => {
    const s = supplied(withAsset(table(), MATCHBOX), MATCHBOX)
    expect(window(s, 'upkeep').pending).toBeNull()
    expect(labels(testing(s))).toContain('choice.windowShroud')
  })
})
