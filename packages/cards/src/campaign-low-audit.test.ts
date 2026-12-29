import {
  enemyBehavior,
  scenarioBehavior,
  treacheryBehavior,
  type Enemy,
  type GameState,
} from '@lcg/engine'
import { describe, expect, it } from 'vitest'
import './index'
import { CODES as FOF, PART_TWO } from './fortune-and-folly/cards'

const location = (id: string, more = {}) => ({ id, name: id, clues: 0, connections: [], ...more })
const base = {
  round: 2,
  phase: 'investigation',
  activeTurn: 'a',
  investigators: [
    { id: 'a', location: 'x', horror: 2, actionsRemaining: 3 },
    { id: 'b', location: 'y', horror: 0, actionsRemaining: 3 },
  ],
  locations: { x: location('x'), y: location('y') },
  enemies: {},
  assets: {},
  treacheries: {},
  scenarioMeta: {},
} as unknown as GameState

// Defectos bajos de campaña (auditoría): reglas que se comprueban sin montar el escenario.
describe('Campañas: reglas propias de cartas', () => {
  it('Sacerdote gul: fuera de Tu casa no tiene instrucción de Aparición', () => {
    const spawn = enemyBehavior('01116')?.spawn
    expect(spawn!(base, 'a')).toBeNull()
  })

  it('Un público difícil encarece Parlamentar en 1 acción por copia', () => {
    expect(treacheryBehavior('03083')?.parleyActions).toBe(1)
  })

  it('el Carrito protege en su Lugar durante la ronda, también de quien llegue después', () => {
    const canEngage = scenarioBehavior(PART_TWO)!.canEnemyEngage!
    const s = { ...base, scenarioMeta: { 'fof:cart:a': '2:x' } } as unknown as GameState
    const enemy = (at: string) => ({ id: 'late', code: 'z', location: at }) as unknown as Enemy
    expect(FOF.theFace).toBeDefined()
    expect(canEngage(s, enemy('x'), 'a')).toBe(false)
    expect(canEngage(s, enemy('y'), 'a')).not.toBe(false)
    expect(canEngage({ ...s, round: 3 }, enemy('x'), 'a')).not.toBe(false)
  })
})
