// Textos en inglés de las cartas citadas en cada caso; RR: Fast, Surge, Weakness, Myriad.
import { playerCardDef, type GameState, type Message } from '@lcg/engine'
import { choose, ghoul, labels } from '@lcg/engine/testing'
import { describe, expect, it } from 'vitest'
import { cardPool, starterDeckList, validateDeck } from './decks'
import { game, me, patch, run, table, withAsset } from './dunwich-pilot/testing'
import './campaign'

const testing = (s: GameState, bag: GameState['chaosBag'] = [0]) =>
  run(
    { ...s, phase: 'investigation', activeTurn: 'a', chaosBag: bag },
    {
      type: 'BeginSkillTest',
      investigator: 'a',
      skill: 'intellect',
      difficulty: 1,
      kind: { type: 'effect', source: 'x', onSuccess: [], onFail: [], onFailEach: [] },
    },
  )
const play = (s: GameState, code: string) =>
  run(patch({ hand: [code], resources: 5 })({ ...s, activeTurn: 'a' }), {
    type: 'PlayCard',
    investigator: 'a',
    code,
  })
const assetOf = (s: GameState, code: string) =>
  Object.values(s.assets).find((a) => a.code === code)!

describe('Voluntad del cosmos (12066)', () => {
  it('pone la perdición en la carta de jugador que elijas', () => {
    const s = play(withAsset(table(), '01018'), '12066')
    expect(s.pending!.question.prompt).toBe('prompt.cosmosDoom')
    const onAsset = choose(s, 'choice.asset')
    expect(assetOf(onAsset, '01018').doom).toBe(1)
    expect(me(onAsset).doom ?? 0).toBe(0)
    expect(me(choose(s, 'choice.investigator')).doom).toBe(1)
  })
  it('sin más cartas va al investigador, sin preguntar', () => {
    expect(me(play(table(), '12066')).doom).toBe(1)
  })
})

describe.each(['12064', '04199'])('Premonición (%s)', (code) => {
  it('se juega durante una prueba y su ficha se resuelve en ella', () => {
    let s = testing(patch({ hand: [code], resources: 5 })(table()), [-1])
    s = choose(s, 'ability.playFastFor')
    s = choose(s, 'ability.playCard')
    expect(s.sealed).toEqual([expect.objectContaining({ token: -1, code })])
    expect(s.chaosBag).toEqual([])
    expect(s.skillTest).not.toBeNull()
    s = choose(s, 'choice.revealToken')
    expect(s.sealed ?? []).toEqual([])
    expect(me(s).discard).toContain(code)
  })
})

describe('Exceso de celo (12100)', () => {
  const plain = { ...ghoul, code: 'plain-ghoul' }
  const drawn = (surge: boolean) => {
    const top = { ...plain, keywords: surge ? (['surge'] as const) : [] }
    const s = run(
      { ...table(), encounterDeck: [top, plain, plain, plain] as GameState['encounterDeck'] },
      { type: 'ResolveWeakness', investigator: 'a', code: '12100' } as Message,
    )
    return 4 - s.encounterDeck.length
  }
  it('la carta robada gana Oleada, que no se acumula con la impresa', () => {
    expect(drawn(false)).toBe(2)
    expect(drawn(true)).toBe(2)
  })
})

describe('Rito de sangre (05317)', () => {
  it('no deja elegir debilidades para descartar', () => {
    const s = run(
      patch({ hand: ['05317', '12101'], deck: [], resources: 5 })({ ...table(), activeTurn: 'a' }),
      {
        type: 'PlayCard',
        investigator: 'a',
        code: '05317',
      },
    )
    const offered = s.pending ? JSON.stringify(s.pending.question.choices) : ''
    expect(offered).not.toContain(playerCardDef('12101')!.name)
  })
})

describe('aliados que reciben daño y horror de otros', () => {
  it.each(['60157', '02106'])('%s puede recibir el horror de otro investigador', (code) => {
    const s = run(withAsset(game(['a', 'b']), code), {
      type: 'TakeDamage',
      investigator: 'b',
      damage: 0,
      horror: 1,
    })
    expect(JSON.stringify(s.pending?.question.choices ?? [])).toContain(assetOf(s, code).id)
  })
})

describe('Pipa (02116) y Analgésicos (02117)', () => {
  it.each([
    ['02116', { horror: 2 }, 'ability.pilotPipe'],
    ['02117', { damage: 2 }, 'ability.pilotPainkillers'],
  ] as const)('%s se ofrece en la fase de enemigos', (code, harm, label) => {
    const s = run(
      { ...patch(harm)(withAsset(table(), code, { uses: 3 })), phase: 'enemy', activeTurn: null },
      { type: 'InvestigatorFastWindow' },
    )
    expect(labels(s)).toContain(label)
  })
})

describe('construcción de mazos', () => {
  it('Doble (11058) es Miríada: hasta tres copias', () => {
    const deck = starterDeckList('trish', 'd', 'D')
    const cards = [...deck.cards.filter((c) => c !== '11058'), '11058', '11058', '11058']
    const keys = (list: string[]) =>
      validateDeck({ ...deck, cards: list }).problems.map((p) => p.key)
    expect(keys(cards)).not.toContain('deck.problem.tooManyCopies')
    expect(keys([...cards, '11058'])).toContain('deck.problem.tooManyCopies')
  })
  it('Akachi no admite cartas sin «Usos (cargas)» impreso', () => {
    const pool = cardPool('03004').map((c) => c.code)
    expect(pool).not.toContain('10035')
  })
})
