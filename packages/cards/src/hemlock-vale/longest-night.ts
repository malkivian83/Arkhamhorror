/**
 * La fiesta del Valle de la Cicuta, Escenario: La noche más larga (guía, pp. 46–50).
 * Granja Atwood con barreras, señuelos y trampas, mazo de Enemigos aparte, Los cautivos,
 * Ajax, códice y resoluciones. Las defensas y el mazo de Enemigos van en `scenarioMeta`.
 */
import {
  activeInvestigators,
  distancesFrom,
  getInvestigator,
  printedCode,
  push,
  registerAct,
  registerAgenda,
  registerEnemy,
  registerLocation,
  registerPlayerCard,
  registerPlayerCards,
  registerScenario,
  registerTreachery,
  residentAvailable,
  seedRng,
  shuffle,
  totalDoom,
  type AbilityOption,
  type Choice,
  type EncounterCard,
  type Enemy,
  type EnemyCard,
  type GameState,
  type InvestigatorId,
  type LocationCard,
  type LocationId,
  type Message,
  type ScenarioDefinition,
  type StoryEntry,
  type TokenEffect,
  type ValleyResident,
} from '@lcg/engine'
import type { ScenarioContext } from '../campaign-definition'
import { basicWeaknessesFor } from '../decks'
import { copies, effectTest, enemy, resignAbility, treachery } from '../scenario-helpers'
import { ENCOUNTER_SETS } from '../the-path-to-carcosa/encounter-sets'
import { hemlockValeChaosBag } from './chaos-bag'
import { SISTER } from './lost-sister'
import { daySetDeck } from './rock-encounters'
import { LONGEST_NIGHT } from './second-evening'
import { HEATH } from './silent-heath'
import {
  blightDeck,
  fire,
  transfigurationDeck,
  VALE_CODES,
  valeEnemyKeyword,
  valeSpecific,
} from './vale-encounters'
import { RESIDENTS } from './welcome'
import { NEXT_PRELUDE } from './written-in-rock'

export { LONGEST_NIGHT }

export const NIGHT = {
  reference: '10626',
  defenses: '10627',
  theOnslaught: '10628',
  theLongestNight: '10629',
  theFarmhouse: '10630',
  milkhouse: '10631',
  vineyard: '10632',
  coop: '10633',
  barn: '10634',
  pasture: '10635',
  bloodiedPaths: '10636',
  desolateHills: '10637',
  blightedCornfields: '10638',
  scorchedKnoll: '10639',
  rancidCrops: '10640',
  theCaptives: '10641',
  ajax: '10642',
  ursineHybrid: '10643',
  moltingHybrid: '10644',
  lupineHybrid: '10645',
  capraHybrid: '10646',
  equineHybrid: '10647',
  slitheringHybrid: '10648',
  endlessNight: '10649',
  incursion: '10650',
} as const

export type Defense = 'barrier' | 'decoy' | 'trap'
const DEFENSES: Defense[] = ['barrier', 'decoy', 'trap']

const entry = (key: string): StoryEntry => ({
  title: `story.hemlockVale.longestNight.${key}.title`,
  body: `story.hemlockVale.longestNight.${key}.body`,
})
const read = (state: GameState, key: string): Message[] =>
  state.interactive ? [{ type: 'Story', entry: entry(key) }] : []
const meta = (state: GameState, key: string) => Number(state.scenarioMeta?.[key] ?? 0)
const setMeta = (key: string, value: number): Message => ({ type: 'SetScenarioMeta', key, value })
const withMeta = (state: GameState, values: Record<string, number | string>): GameState => ({
  ...state,
  scenarioMeta: { ...state.scenarioMeta, ...values },
})
const specific = (key: string, data: Record<string, string | number | boolean> = {}): Message => ({
  type: 'ScenarioSpecific',
  key,
  data,
})
const ask = (investigator: InvestigatorId, prompt: string, choices: Choice[]): Message => ({
  type: 'Ask',
  investigator,
  question: { kind: 'chooseOne', prompt, choices },
})
const isHard = (state: GameState) => state.difficulty === 'hard' || state.difficulty === 'expert'
const lead = (state: GameState): InvestigatorId => activeInvestigators(state)[0]?.id ?? ''
/** [per_investigator]: los que empezaron la partida. */
const perInvestigator = (state: GameState) => state.investigators.length
const here = (state: GameState, investigator: InvestigatorId) =>
  getInvestigator(state, investigator).location

const chooseLocation = (
  state: GameState,
  investigator: InvestigatorId,
  options: LocationId[],
  then: (l: LocationId) => Message[],
  prompt = 'prompt.chooseLocation',
): Message[] =>
  options.length <= 1
    ? options[0]
      ? then(options[0])
      : []
    : [
        ask(
          investigator,
          prompt,
          options.map((l) => ({
            label: 'choice.location',
            params: { location: state.locations[l]!.name },
            target: { type: 'location', id: l },
            then: then(l),
          })),
        ),
      ]
const chooseEnemy = (
  investigator: InvestigatorId,
  enemies: Enemy[],
  then: (e: Enemy) => Message[],
): Message[] =>
  enemies.length <= 1
    ? enemies[0]
      ? then(enemies[0])
      : []
    : [
        ask(
          investigator,
          'prompt.chooseEnemy',
          enemies.map((e) => ({
            label: 'choice.enemy',
            params: { enemy: e.name },
            target: { type: 'enemy', id: e.id },
            then: then(e),
          })),
        ),
      ]

// ---------------------------------------------------------------------------
// Lugares (p. 48): cuadrícula con La granja en [4, 3]
// ---------------------------------------------------------------------------

const FARMHOUSE: [number, number] = [4, 3]
/** Granja Atwood: oeste (dos), este, sur y norte. */
const FARMS: [number, number][] = [
  [3, 3],
  [2, 3],
  [5, 3],
  [4, 4],
  [4, 2],
]
export const OUTER = {
  west: [1, 3],
  east: [6, 3],
  south: [4, 5],
  north: [4, 1],
} as const satisfies Record<string, [number, number]>
type Direction = keyof typeof OUTER

const place = (
  id: string,
  name: string,
  shroud: number,
  clueValue: number,
  unrevealedName?: string,
): LocationCard => ({
  id,
  name,
  shroud,
  clueValue,
  cluesPerInvestigator: true,
  connections: [],
  ...(unrevealedName ? { unrevealedName } : {}),
})
const farm = (id: string, name: string, shroud: number) => place(id, name, shroud, 1, 'Atwood Farm')
const farmhouse = place(NIGHT.theFarmhouse, 'The Farmhouse', 4, 2)
const farms = [
  farm(NIGHT.milkhouse, 'Milkhouse', 3),
  farm(NIGHT.vineyard, 'Vineyard', 3),
  farm(NIGHT.coop, 'Coop', 4),
  farm(NIGHT.barn, 'Barn', 3),
  farm(NIGHT.pasture, 'Pasture', 3),
]
const OUTER_FIELDS = [
  place(NIGHT.bloodiedPaths, 'Outer Fields', 2, 3),
  place(NIGHT.desolateHills, 'Outer Fields', 2, 3),
  place(NIGHT.blightedCornfields, 'Outer Fields', 3, 2),
  place(NIGHT.scorchedKnoll, 'Outer Fields', 3, 2),
  place(NIGHT.rancidCrops, 'Outer Fields', 3, 2),
]
const FIELD_CODES = new Set(OUTER_FIELDS.map((l) => l.id))
const isField = (location: LocationId) => FIELD_CODES.has(printedCode(location))
export const fields = (state: GameState) => Object.keys(state.locations).filter(isField)
export const outerField = (state: GameState, direction: Direction): LocationId | undefined =>
  Object.values(state.locations).find(
    (l) => l.position?.[0] === OUTER[direction][0] && l.position[1] === OUTER[direction][1],
  )?.id
const isRevealed = (state: GameState, code: string) => !!state.locations[code]?.revealed
const neighbours = (state: GameState, location: LocationId) =>
  (state.locations[location]?.connections ?? []).filter((l) => state.locations[l])

// ---------------------------------------------------------------------------
// Barreras, señuelos y trampas (p. 47)
// ---------------------------------------------------------------------------

const barrierKey = (a: LocationId, b: LocationId) => `barrier:${[a, b].sort().join('|')}`
export const barriersBetween = (state: GameState, a: LocationId, b: LocationId) =>
  meta(state, barrierKey(a, b))
/** Lugares con los que `location` comparte alguna barrera. */
const barredNeighbours = (state: GameState, location: LocationId) =>
  neighbours(state, location).filter((l) => barriersBetween(state, location, l) > 0)
export const hasToken = (state: GameState, kind: Defense, location: LocationId) =>
  kind === 'barrier'
    ? barredNeighbours(state, location).length > 0
    : meta(state, `${kind}:${location}`) > 0
/** Un señuelo y una trampa como máximo por Lugar, y ninguno en La granja. */
const canHold = (state: GameState, kind: Defense, location: LocationId) =>
  kind === 'barrier'
    ? neighbours(state, location).length > 0
    : printedCode(location) !== NIGHT.theFarmhouse && !hasToken(state, kind, location)
const defense = (key: string, kind: Defense, location: LocationId, by: InvestigatorId): Message =>
  specific(key, { kind, location, investigator: by })
const addBarrier = (a: LocationId, b: LocationId, amount: number): Message =>
  specific('barrier', { a, b, amount })

/** Coloca una defensa «en» el Lugar. */
function placeDefense(
  state: GameState,
  kind: Defense,
  location: LocationId,
  by: InvestigatorId,
): Message[] {
  if (kind === 'barrier')
    return chooseLocation(
      state,
      by,
      neighbours(state, location),
      (l) => [addBarrier(location, l, 1)],
      'prompt.hemlockVale.barrierBetween',
    )
  // Cabaña de ordeñado: al ir a colocar aquí un señuelo o una trampa, puedes ponerlo en uno adyacente.
  const options = [
    location,
    ...(printedCode(location) === NIGHT.milkhouse && isRevealed(state, location)
      ? neighbours(state, location)
      : []),
  ].filter((l) => canHold(state, kind, l))
  return chooseLocation(state, by, options, (l) => [setMeta(`${kind}:${l}`, 1)])
}
const placeable = (state: GameState, kind: Defense, location: LocationId) =>
  canHold(state, kind, location) ||
  (printedCode(location) === NIGHT.milkhouse &&
    isRevealed(state, location) &&
    neighbours(state, location).some((l) => canHold(state, kind, l)))

/** Retira una defensa del Lugar (la barrera, a elección si hay en varios lados). */
function removeDefense(
  state: GameState,
  kind: Defense,
  location: LocationId,
  by: InvestigatorId,
): Message[] {
  if (kind !== 'barrier') return [setMeta(`${kind}:${location}`, 0)]
  return chooseLocation(
    state,
    by,
    barredNeighbours(state, location),
    (l) => [addBarrier(location, l, -1)],
    'prompt.hemlockVale.barrierBetween',
  )
}
const kindChoice = (kind: Defense, verb: 'place' | 'remove' | 'move', then: Message[]): Choice => ({
  label: `choice.hemlockVale.${verb}Defense.${kind}`,
  then,
})

// ---------------------------------------------------------------------------
// Enemigos
// ---------------------------------------------------------------------------

const hybrid = (
  code: string,
  name: string,
  stats: [fight: number, health: number, evade: number, damage: number, horror: number],
  keywords: EnemyCard['keywords'],
  elite = false,
): EnemyCard =>
  enemy({
    code,
    name,
    traits: ['Creature', 'Monster', 'Mutated', ...(elite ? ['Elite'] : [])],
    fight: stats[0],
    health: stats[1],
    evade: stats[2],
    damage: stats[3],
    horror: stats[4],
    keywords,
  })
export const starvingAbomination: EnemyCard = {
  ...hybrid(
    NIGHT.ursineHybrid,
    'Ursine Hybrid',
    [5, 6, 3, 3, 2],
    ['hunter', 'massive', 'retaliate'],
    true,
  ),
  victory: 2,
}
const DIRECTIONS: Record<string, Direction> = {
  '10644a': 'east',
  '10644b': 'south',
  '10644c': 'west',
  '10645a': 'north',
  '10645b': 'east',
  '10645c': 'south',
  '10647a': 'north',
  '10647b': 'east',
  '10647c': 'west',
}
export const molting = (letter: string) =>
  hybrid(`${NIGHT.moltingHybrid}${letter}`, 'Molting Hybrid', [2, 3, 4, 0, 1], ['aloof'])
export const lupine = (letter: string) =>
  hybrid(`${NIGHT.lupineHybrid}${letter}`, 'Lupine Hybrid', [3, 4, 1, 1, 1], ['retaliate'], true)
export const capra = hybrid(NIGHT.capraHybrid, 'Capra Hybrid', [3, 5, 3, 1, 2], ['alert'], true)
export const equine = (letter: string) =>
  hybrid(`${NIGHT.equineHybrid}${letter}`, 'Equine Hybrid', [2, 3, 2, 2, 0], [])
export const slithering = hybrid(
  NIGHT.slitheringHybrid,
  'Slithering Hybrid',
  [3, 2, 2, 0, 2],
  ['aloof'],
)
const LETTERS = ['a', 'b', 'c']
/** Las 14 cartas de dorso rojo que quedan tras poner en juego al Híbrido úrsido. */
export const enemyDeckCards: EnemyCard[] = [
  ...LETTERS.map(molting),
  ...LETTERS.map(lupine),
  ...copies(capra, 3),
  ...LETTERS.map(equine),
  ...copies(slithering, 2),
]

const family = (e: { code: string }) => e.code.slice(0, 5)
const ignores = (e: Enemy, kind: Defense): boolean => {
  switch (family(e)) {
    case NIGHT.ursineHybrid:
      return kind !== 'trap'
    case NIGHT.moltingHybrid:
      return kind === 'barrier'
    case NIGHT.capraHybrid:
      return kind === 'decoy'
    case NIGHT.equineHybrid:
      return kind === 'trap'
    case NIGHT.slitheringHybrid:
      return true
  }
  return false
}
/** Campos exteriores con más o menos Enemigos. */
function fieldsByEnemies(state: GameState, most: boolean): LocationId[] {
  const count = (l: LocationId) =>
    Object.values(state.enemies).filter((e) => e.location === l).length
  const all = fields(state)
  const target = (most ? Math.max : Math.min)(...all.map(count))
  return all.filter((l) => count(l) === target)
}

registerEnemy({
  code: NIGHT.ursineHybrid,
  healthModifier: (state) => 3 * perInvestigator(state),
})
for (const card of enemyDeckCards.filter((c, i, all) => all.indexOf(c) === i)) {
  if (card.code === NIGHT.capraHybrid || card.code === NIGHT.slitheringHybrid) continue
  registerEnemy({
    code: card.code,
    patrol: () => [NIGHT.theFarmhouse],
    spawn: (state) => {
      const l = outerField(state, DIRECTIONS[card.code]!)
      return l ? [l] : []
    },
    // Al ir a recibir cualquier cantidad de daño, se reduce a 1 (mudado y equino).
    ...(family(card) === NIGHT.lupineHybrid
      ? {
          forced: (_state, trigger, self) =>
            trigger.type === 'afterEnemyAttack' && trigger.enemy === self.id && self.damageTaken > 0
              ? [{ type: 'HealEnemy', enemy: self.id, amount: 1 }]
              : [],
        }
      : { damageTaken: (_state, _self, amount) => ({ amount: Math.min(1, amount) }) }),
  })
}
registerEnemy({
  code: NIGHT.capraHybrid,
  patrol: () => [NIGHT.theFarmhouse],
  spawn: (state) => fieldsByEnemies(state, false),
})
registerEnemy({
  code: NIGHT.slitheringHybrid,
  patrol: () => [NIGHT.theFarmhouse],
  spawn: (state) => fieldsByEnemies(state, true),
  damageTaken: (_state, _self, amount, source) => ({
    amount: source.code === VALE_CODES.fire ? 0 : amount,
  }),
})

// ---------------------------------------------------------------------------
// El mazo de Enemigos (p. 47): en `scenarioMeta`, con su propia pila de descartes
// ---------------------------------------------------------------------------

const list = (state: GameState, key: string): string[] =>
  String(state.scenarioMeta?.[key] ?? '')
    .split(',')
    .filter(Boolean)
export const enemyDeck = (state: GameState) => list(state, 'enemyDeck')
export const enemyDiscard = (state: GameState) => list(state, 'enemyDiscard')
const setLists = (state: GameState, deck: string[], discard: string[]) =>
  withMeta(state, { enemyDeck: deck.join(','), enemyDiscard: discard.join(',') })

/** Vacío, se baraja su pila de descartes para volver a formarlo. */
function refill(state: GameState): GameState {
  if (enemyDeck(state).length || !enemyDiscard(state).length) return state
  const [deck, rng] = shuffle(enemyDiscard(state), state.rng)
  return setLists({ ...state, rng }, deck, [])
}

export function longestNightEncounters(): EncounterCard[] {
  return [
    ...copies(endlessNight, 2),
    ...copies(incursion, 4),
    ...daySetDeck(2),
    ...blightDeck,
    ...transfigurationDeck,
    ...ENCOUNTER_SETS.chillingCold,
    ...ENCOUNTER_SETS.midnightMasksTreacheries,
    ...ENCOUNTER_SETS.strikingFear,
  ]
}
let encounterEnemies: Map<string, EnemyCard> | undefined
const enemyByCode = (code: string): EnemyCard | undefined => {
  encounterEnemies ??= new Map(
    [starvingAbomination, ...enemyDeckCards, ...longestNightEncounters()]
      .filter((c): c is EnemyCard => c.kind === 'enemy')
      .map((c) => [c.code, c]),
  )
  return encounterEnemies.get(code)
}

// ---------------------------------------------------------------------------
// Traiciones
// ---------------------------------------------------------------------------

const endlessNight = treachery({
  code: NIGHT.endlessNight,
  name: 'Endless Night',
  traits: ['Terror'],
  keywords: ['peril'],
})
const incursion = treachery({
  code: NIGHT.incursion,
  name: 'Incursion',
  traits: ['Scheme'],
  keywords: [],
})
registerTreachery({
  code: NIGHT.endlessNight,
  revelation: (state, investigator) => [
    ask(investigator, 'prompt.chooseEffect', [
      ...(state.doom > 0
        ? [{ label: 'choice.hemlockVale.removeAgendaDoom', then: [specific('removeDoom')] }]
        : []),
      {
        label: 'choice.hemlockVale.damageCaptives',
        params: { n: 2 },
        then: [specific('damageCaptives', { amount: 2 })],
      },
      {
        label: 'choice.hemlockVale.directDamageAndHorror',
        params: { n: 3 },
        then: [{ type: 'TakeDamage', investigator, damage: 3, horror: 3, direct: true }],
      },
    ]),
  ],
})
registerTreachery({
  code: NIGHT.incursion,
  revelation: (state, investigator) => [
    specific('incursionBegins'),
    effectTest(investigator, 'Incursion', 'agility', Math.ceil(totalDoom(state) / 2), {
      onFailEach: [specific('incursion', { investigator })],
    }),
  ],
})

// ---------------------------------------------------------------------------
// Los cautivos y Ajax
// ---------------------------------------------------------------------------

registerPlayerCards([
  {
    code: NIGHT.theCaptives,
    name: 'The Captives',
    story: true,
    type: 'asset' as const,
    class: 'neutral',
    traits: ['Innocent', 'Mutated'],
    health: 10,
  },
  {
    code: NIGHT.ajax,
    name: 'Ajax',
    story: true,
    unique: true,
    type: 'asset' as const,
    class: 'neutral',
    cost: 2,
    slots: ['ally'],
    traits: ['Ally', 'Creature'],
    health: 2,
  },
])
export const captives = (state: GameState) =>
  Object.values(state.placedAssets ?? {}).find((a) => a.code === NIGHT.theCaptives)

registerPlayerCard({
  code: NIGHT.ajax,
  // Tu primera acción de cada ronda no provoca ataques de oportunidad.
  ignoresOpportunityAttacks: (state, self) =>
    (getInvestigator(state, self.owner).actionsTaken ?? 0) === 0,
  abilities: (state, self, investigator) => {
    if (self.owner !== investigator)
      // Cualquier jugador en el Lugar de Ajax puede tomar su control.
      return here(state, self.owner) !== null &&
        here(state, self.owner) === here(state, investigator)
        ? [
            {
              key: `${self.id}:take`,
              label: 'ability.hemlockVale.takeAjax',
              actions: 1,
              provokes: true,
              then: [{ type: 'TransferAssets', transfers: [{ asset: self.id, to: investigator }] }],
            },
          ]
        : []
    if (self.exhausted) return []
    const targets =
      state.scenarioId === LONGEST_NIGHT
        ? fields(state).filter((l) => l !== here(state, investigator))
        : []
    return [
      {
        key: `${self.id}:ride`,
        label: 'ability.hemlockVale.rideAjax',
        actions: 1,
        provokes: true,
        actionKind: 'move',
        costs: [{ type: 'ExhaustAsset', asset: self.id }],
        then: [
          ask(investigator, 'prompt.chooseEffect', [
            {
              label: 'choice.hemlockVale.moveTwice',
              then: [
                {
                  type: 'ChooseMove',
                  investigator,
                  mandatory: true,
                  then: [{ type: 'ChooseMove', investigator }],
                },
              ],
            },
            ...targets.map((l): Choice => ({
              label: 'choice.location',
              params: { location: state.locations[l]!.name },
              target: { type: 'location', id: l },
              then: [{ type: 'MoveTo', investigator, location: l }],
            })),
          ]),
        ],
      },
    ]
  },
})

// ---------------------------------------------------------------------------
// Capacidades de los Lugares
// ---------------------------------------------------------------------------

const locationAbility = (
  location: LocationId,
  key: string,
  label: string,
  rest: Partial<AbilityOption> & { then: Message[] },
): AbilityOption => ({
  key: `${location}:${key}`,
  label: `ability.hemlockVale.${label}`,
  actions: 0,
  provokes: false,
  target: { type: 'location', id: location },
  ...rest,
})
const moveAbility = (location: LocationId, investigator: InvestigatorId, costs?: Message[]) =>
  locationAbility(location, 'move', costs ? 'farmhouseMove' : 'pastureMove', {
    actionKind: 'move',
    ...(costs ? { costs } : {}),
    then: [{ type: 'ChooseMove', investigator, mandatory: true }],
  })

registerLocation({
  code: NIGHT.theFarmhouse,
  abilities: (state, self, investigator) => {
    const cost = perInvestigator(state)
    return [
      ...(state.activeTurn === investigator &&
      getInvestigator(state, investigator).resources >= cost
        ? [
            moveAbility(self.id, investigator, [
              { type: 'SpendResources', investigator, amount: cost },
            ]),
          ]
        : []),
      locationAbility(self.id, 'clue', 'farmhouseClue', {
        actions: 1,
        provokes: true,
        limit: { per: 'round', group: true },
        then: [{ type: 'GainClues', investigator, amount: 1 }],
      }),
    ]
  },
})
for (const code of [NIGHT.milkhouse, NIGHT.coop])
  registerLocation({
    code,
    abilities: (state, self, investigator) =>
      state.setAside.some((c) => c.code === VALE_CODES.fire)
        ? [
            locationAbility(self.id, 'fire', 'drawFire', {
              actions: 1,
              provokes: true,
              limit: { per: 'round' },
              then: [specific('startFire', { investigator })],
            }),
          ]
        : [],
  })
registerLocation({
  code: NIGHT.vineyard,
  abilities: (state, self, investigator) => {
    const targets = Object.values(state.enemies).filter(
      (e) =>
        e.location === self.id && e.engagedWith !== investigator && !e.keywords.includes('massive'),
    )
    return state.activeTurn === investigator && targets.length
      ? [
          locationAbility(self.id, 'engage', 'vineyardEngage', {
            limit: { per: 'turn' },
            then: chooseEnemy(investigator, targets, (e) => [
              { type: 'EngageEnemy', enemy: e.id, investigator },
            ]),
          }),
        ]
      : []
  },
  // Cuando un Enemigo entre aquí, cúrale 1 daño.
  forced: (state, trigger, self) =>
    trigger.type === 'enemyEntersLocation' &&
    trigger.location === self.id &&
    (state.enemies[trigger.enemy]?.damageTaken ?? 0) > 0
      ? [{ type: 'HealEnemy', enemy: trigger.enemy, amount: 1 }]
      : [],
})
registerLocation({
  code: NIGHT.barn,
  // Al revelarse, Ajax se coloca aquí (códice Ω).
  onReveal: (state, self) =>
    meta(state, 'ajax')
      ? []
      : [
          setMeta('ajax', 1),
          {
            type: 'PlaceAsset',
            code: NIGHT.ajax,
            name: 'Ajax',
            placement: { type: 'location', location: self.id },
          },
        ],
})
registerLocation({
  code: NIGHT.pasture,
  abilities: (state, self, investigator) =>
    state.activeTurn === investigator && hasToken(state, 'trap', self.id)
      ? [moveAbility(self.id, investigator)]
      : [],
})
registerLocation({
  code: NIGHT.bloodiedPaths,
  abilities: (state, self, investigator) => {
    const targets = Object.values(state.enemies).filter((e) => e.location === self.id)
    return targets.length
      ? [
          locationAbility(self.id, 'drive', 'driveEnemy', {
            actions: 1,
            provokes: true,
            limit: { per: 'game', group: true },
            then: chooseEnemy(investigator, targets, (e) =>
              chooseLocation(state, investigator, neighbours(state, self.id), (l) => [
                { type: 'MoveEnemy', enemy: e.id, location: l },
              ]),
            ),
          }),
        ]
      : []
  },
})
registerLocation({
  code: NIGHT.desolateHills,
  abilities: (state, self, investigator) =>
    state.activeTurn === investigator && enemyDeck(state).length
      ? [
          locationAbility(self.id, 'scout', 'scoutEnemies', {
            limit: { per: 'game', group: true },
            then: [specific('scout', { investigator, left: perInvestigator(state), kept: '' })],
          }),
        ]
      : [],
})
/** Qué defensa colocan y desplazan los otros tres Campos exteriores. */
const FIELD_DEFENSE: Record<string, Defense> = {
  [NIGHT.blightedCornfields]: 'barrier',
  [NIGHT.scorchedKnoll]: 'trap',
  [NIGHT.rancidCrops]: 'decoy',
}
for (const [code, kind] of Object.entries(FIELD_DEFENSE))
  registerLocation({
    code,
    abilities: (state, self, investigator) =>
      state.activeTurn === investigator &&
      Object.keys(state.locations).some((l) => hasToken(state, kind, l))
        ? [
            locationAbility(self.id, 'shift', `moveDefense.${kind}`, {
              limit: { per: 'turn' },
              then: [specific('shiftFrom', { kind, investigator })],
            }),
          ]
        : [],
  })

// ---------------------------------------------------------------------------
// Plan y acto
// ---------------------------------------------------------------------------

const controlledResidents = (state: GameState) =>
  (Object.keys(RESIDENTS) as ValleyResident[]).flatMap((resident) => {
    const asset = Object.values(state.assets).find((a) => a.code === RESIDENTS[resident].code)
    return asset ? [{ resident, asset }] : []
  })

registerAgenda({
  code: NIGHT.theOnslaught,
  // La perdición de las demás cartas resta en vez de sumar.
  thresholdDoom: (state) => state.doom - (totalDoom(state) - state.doom),
  // Después de colocar perdición en este plan, cada investigador roba un Enemigo.
  forced: (state, trigger) =>
    trigger.type === 'afterDoomPlaced'
      ? activeInvestigators(state).map((i) => specific('drawEnemy', { investigator: i.id }))
      : [],
  // Un último sacrificio.
  onAdvance: (state) => [
    ask(lead(state), 'prompt.hemlockVale.finalSacrifice', [
      {
        label: 'choice.hemlockVale.eachMentalTrauma',
        // Quien se retiró no está derrotado.
        then: state.investigators
          .filter((i) => !i.eliminated || i.resigned)
          .map((i): Message => ({ type: 'SufferTrauma', mental: 1, investigator: i.id })),
      },
      ...controlledResidents(state).map(({ resident, asset }): Choice => ({
        label: 'choice.hemlockVale.sacrificeResident',
        params: { card: asset.code },
        then: [
          { type: 'RecordResidentNote', resident, note: `${resident}SacrificedThemselves` },
          { type: 'CrossOutResident', resident },
          { type: 'RemoveAssetFromGame', asset: asset.id },
        ],
      })),
    ]),
    { type: 'AdvanceAct' },
  ],
})
registerAct({
  code: NIGHT.theLongestNight,
  abilities: (state, _self, investigator) => {
    const at = here(state, investigator)
    if (at === null) return []
    const kinds = DEFENSES.filter((kind) => placeable(state, kind, at))
    return [
      ...(state.activeTurn === investigator &&
      getInvestigator(state, investigator).clues > 0 &&
      kinds.length
        ? [
            {
              key: 'night:defend',
              label: 'ability.hemlockVale.placeDefense',
              actions: 0,
              provokes: false,
              costs: [{ type: 'SpendClues' as const, investigator, amount: 1 }],
              then: [
                ask(
                  investigator,
                  'prompt.hemlockVale.chooseDefense',
                  kinds.map((kind) =>
                    kindChoice(kind, 'place', [defense('place', kind, at, investigator)]),
                  ),
                ),
              ],
            },
          ]
        : []),
      resignAbility(investigator, 'night:resign'),
    ]
  },
  onAdvance: (state) => [
    specific('resolution', { r: (captives(state)?.damage ?? 0) <= 4 ? 1 : 2 }),
  ],
})

// ---------------------------------------------------------------------------
// Tarjeta de referencia
// ---------------------------------------------------------------------------

function tokenEffect(state: GameState, token: string, investigator: InvestigatorId): TokenEffect {
  const hard = isHard(state)
  const at = here(state, investigator)
  const barrier = at === null ? [] : [defense('place', 'barrier', at, investigator)]
  const nearest = [specific('nearestAttacks', { investigator })]
  const remove = [specific('removeDefense', { investigator })]
  switch (token) {
    case 'skull': {
      const doom = totalDoom(state)
      return { modifier: -(hard ? doom : Math.ceil(doom / 2)) }
    }
    case 'cultist':
      return hard ? { modifier: -3, onSuccess: barrier } : { modifier: -2, immediate: barrier }
    case 'tablet':
      return hard
        ? { modifier: -4, immediate: nearest }
        : { modifier: -1, revealAnother: true, onFail: nearest }
    case 'elderThing':
      return hard ? { modifier: -5, immediate: remove } : { modifier: -4, onFail: remove }
  }
  return { modifier: 0 }
}

// ---------------------------------------------------------------------------
// Introducción y preparación (pp. 46–47)
// ---------------------------------------------------------------------------

const DANCERS: ValleyResident[] = [
  'leahAtwood',
  'simeonAtwood',
  'williamHemlock',
  'riverHawthorne',
  'gideonMizrah',
  'judithPark',
  'theoPeters',
]
const danced = (state: GameState): ValleyResident[] =>
  DANCERS.filter(
    (r) =>
      residentAvailable(state.campaignLog, r) &&
      !!state.campaignLog?.valley?.residents[r].notes.includes(`${r}SharedADance`),
  )
const helenDanced = (state: GameState) =>
  !!state.campaignLog?.notes.includes('hemlockValeHelenSharedADance')
export const FACED_ALONE = 'hemlockValeFacedTheLongestNightAlone'

const story = (key: string, choices?: Choice[]): Message => ({
  type: 'Story',
  entry: entry(key),
  ...(choices ? { choices } : {}),
})
const addTokens = (...tokens: ('cultist' | 'tablet' | 'skull' | 'elderThing')[]): Message => ({
  type: 'AddChaosTokens',
  tokens,
})

function introMessages(state: GameState): Message[] {
  const dances = danced(state).length + (helenDanced(state) ? 1 : 0)
  return [
    story('intro1', [
      {
        label: 'choice.hemlockVale.confrontMotherRachel',
        then: [story('intro2'), addTokens('tablet')],
      },
      { label: 'choice.hemlockVale.keepHidden', then: [story('intro3'), addTokens('skull')] },
    ]),
    story('intro4'),
    ...(dances >= 2
      ? [story('intro5'), addTokens('cultist')]
      : dances === 1
        ? [story('intro6'), addTokens('cultist', 'elderThing')]
        : [
            story('intro7'),
            { type: 'RecordNote', note: FACED_ALONE } as Message,
            addTokens('elderThing'),
          ]),
    story('intro8'),
  ]
}

/** Cada investigador empieza en un Lugar de su elección. */
const chooseStart = (state: GameState): Message[] =>
  activeInvestigators(state).map((i) =>
    ask(
      i.id,
      'prompt.chooseStartingLocation',
      Object.values(state.locations).map((l) => ({
        label: 'choice.location',
        params: { location: l.name },
        target: { type: 'location', id: l.id },
        then: [{ type: 'MoveTo', investigator: i.id, location: l.id }],
      })),
    ),
  )

/** Dra. Marquez, los que compartieron un baile y Helen, repartidos equitativamente. */
function giveAllies(state: GameState): Message[] {
  const codes = [
    HEATH.drRosaMarquez,
    ...danced(state).map((r) => RESIDENTS[r].code),
    ...(helenDanced(state) ? [SISTER.helenPeters] : []),
  ]
  return codes.map((code) => specific('giveAlly', { code }))
}

export function longestNight(
  context: ScenarioContext,
  encounterDeck?: EncounterCard[],
): ScenarioDefinition {
  const [outer, rng] = shuffle(OUTER_FIELDS, seedRng(context.seed))
  const [atwood, rng2] = shuffle(farms, rng)
  const [deck] = shuffle(
    enemyDeckCards.map((c) => c.code),
    rng2,
  )
  // Se retira 1 Campo exterior al azar.
  const west = outer[0]!
  const wounded = context.log.notes.includes('hemlockValeTheBearWasWounded')
  const n = context.investigators.length
  return {
    id: LONGEST_NIGHT,
    setupInstructions: entry('setup'),
    grid: true,
    locations: [
      { ...farmhouse, position: FARMHOUSE },
      ...atwood.map((l, i) => ({ ...l, position: FARMS[i]! })),
      ...(['west', 'east', 'south', 'north'] as const).map((d, i) => ({
        ...outer[i]!,
        position: [...OUTER[d]] as [number, number],
      })),
    ],
    startingLocation: null,
    agendas: [{ code: NIGHT.theOnslaught, name: 'The Onslaught', doomThreshold: 10 }],
    acts: [
      {
        code: NIGHT.theLongestNight,
        name: 'The Longest Night',
        clueThreshold: 0,
        cluesPerInvestigator: false,
        advanceTiming: 'objective',
      },
    ],
    encounterDeck: encounterDeck ?? longestNightEncounters(),
    setAside: copies(fire, 5),
    chaosBag: hemlockValeChaosBag(context),
    tokenValues: {},
    setup: [
      { type: 'SetValleyTime', day: 2, time: 'night' },
      specific('intro'),
      { type: 'SetScenarioMeta', key: 'enemyDeck', value: deck.join(',') },
      {
        type: 'PlaceAsset',
        code: NIGHT.theCaptives,
        name: 'The Captives',
        placement: { type: 'location', location: NIGHT.theFarmhouse },
      },
      specific('chooseStart'),
      // El oso herido entra con 2 daños por investigador y agotado.
      {
        type: 'SpawnEnemy',
        card: starvingAbomination,
        location: west.id,
        engageWith: null,
        ...(wounded ? { entersExhausted: true, initialDamage: 2 * n } : {}),
      },
      ...copies<Message>(specific('prepare', { kind: 'barrier' }), n),
      specific('prepare', { kind: 'decoy' }),
      specific('prepare', { kind: 'trap' }),
      specific('startingClues'),
      specific('allies'),
    ],
  }
}

// ---------------------------------------------------------------------------
// Códice (pp. 49–50)
// ---------------------------------------------------------------------------

const RESIDENT_BY_CODEX = new Map(
  (Object.keys(RESIDENTS) as ValleyResident[]).map((r) => [RESIDENTS[r].codex, r]),
)

/** Enemigos más cercanos a un Lugar que cumplen `matches`. */
function nearestTo(state: GameState, from: LocationId | null, matches: (e: Enemy) => boolean) {
  if (from === null) return []
  const distances = distancesFrom(state, from)
  const options = Object.values(state.enemies).filter(
    (e) => !e.global && matches(e) && distances.has(e.location),
  )
  const best = Math.min(...options.map((e) => distances.get(e.location)!))
  return options.filter((e) => distances.get(e.location) === best)
}

function nightCodex(state: GameState, n: number, investigator: InvestigatorId): Message[] {
  const resident = RESIDENT_BY_CODEX.get(n)
  if (!resident || meta(state, `codex:${n}`)) return []
  const effects = (): Message[] => {
    switch (n) {
      case 2:
        return chooseEnemy(
          investigator,
          nearestTo(state, here(state, investigator), () => true),
          (e) => [{ type: 'DamageEnemy', enemy: e.id, amount: 3, by: investigator }],
        )
      case 3:
      case 7: {
        const kind = n === 3 ? 'decoy' : 'trap'
        return chooseLocation(
          state,
          investigator,
          Object.keys(state.locations).filter((l) => placeable(state, kind, l)),
          (l) => [defense('place', kind, l, investigator)],
        )
      }
      case 4:
        return activeInvestigators(state).map((i) => ({
          type: 'GainClues',
          investigator: i.id,
          amount: 1,
        }))
      case 5:
        return chooseEnemy(
          investigator,
          Object.values(state.enemies).filter((e) => !e.traits?.includes('Elite')),
          (e) =>
            chooseLocation(
              state,
              investigator,
              Object.keys(state.locations).filter((l) => l !== e.location),
              (l) => [{ type: 'MoveEnemy', enemy: e.id, location: l }],
            ),
        )
      case 6:
        return [setMeta('gideonDiscards', 1)]
      case 8: {
        const at = here(state, investigator)
        const kinds = at === null ? [] : DEFENSES.filter((kind) => hasToken(state, kind, at))
        return kinds.length
          ? [
              ask(investigator, 'prompt.hemlockVale.chooseDefense', [
                ...kinds.map((kind) =>
                  kindChoice(kind, 'move', [
                    specific('shiftFrom', { kind, investigator, location: at!, ride: true }),
                  ]),
                ),
                { label: 'choice.skip', then: [] },
              ]),
            ]
          : []
      }
    }
    return []
  }
  return [
    setMeta(`codex:${n}`, 1),
    ...read(state, `codex${n}`),
    { type: 'RecordResidentNote', resident, note: `${resident}SupportedTheInvestigators` },
    ...effects(),
  ]
}

// ---------------------------------------------------------------------------
// Resoluciones (p. 50)
// ---------------------------------------------------------------------------

export function resolutionMessages(state: GameState, r: number): Message[] {
  const defeated = state.investigators.filter((i) => i.eliminated && !i.resigned)
  const survivors = state.investigators.filter((i) => !defeated.includes(i))
  const devoured: Message[] = defeated.length
    ? [
        ...read(state, 'investigatorDefeat'),
        ...defeated.map((i): Message => ({ type: 'KillInvestigators', investigator: i.id })),
      ]
    : []
  const end = (resolution: number): Message => ({
    type: 'EndScenario',
    outcome: { type: 'resolution', resolution },
    told: true,
  })
  if (!survivors.length)
    return [...devoured, { type: 'RecordNote', note: 'campaignLost' }, end(Math.max(r, 3))]
  const resolved = r || 3
  const harm = captives(state)?.damage ?? 0
  const note = (n: string): Message => ({ type: 'RecordNote', note: n })
  const xp = (amount: number, victory = false): Message[] =>
    survivors.map((i) => ({
      type: 'EarnExperience',
      amount,
      investigator: i.id,
      ...(victory ? { victory: true } : {}),
    }))
  const ajax = Object.values(state.assets).some((a) => a.code === NIGHT.ajax)
  const toDeck = (code: string): Message =>
    ask(
      survivors[0]!.id,
      'prompt.hemlockVale.addToDeck',
      survivors.map((i) => ({
        label: 'choice.hemlockVale.addToDeckOf',
        params: { card: code, name: i.name },
        then: [{ type: 'AddStoryAsset', investigator: i.id, code }],
      })),
    )
  return [
    ...devoured,
    ...read(state, `resolution${resolved}`),
    ...(resolved === 1
      ? [...xp(harm === 0 ? 5 : harm <= 2 ? 4 : 3), note('hemlockValeCaptivesWereSaved')]
      : resolved === 2
        ? [...xp(harm <= 6 ? 3 : harm <= 8 ? 2 : 1), note('hemlockValeManyCaptivesDied')]
        : [
            specific('madness', { who: survivors.map((i) => i.id).join(',') }),
            note('hemlockValeAllCaptivesDied'),
          ]),
    ...read(state, 'resolution4'),
    ...(ajax ? [toDeck(NIGHT.ajax)] : []),
    toDeck(HEATH.drRosaMarquez),
    ...xp(0, true),
    note('hemlockValeDrMarquezHasAPlan'),
    { type: 'SurveyArea', area: 'southernFields' },
    { type: 'ChooseValleyRoute', scenario: NEXT_PRELUDE['night:2']! },
    end(resolved),
  ]
}

// ---------------------------------------------------------------------------
// Escenario
// ---------------------------------------------------------------------------

registerScenario({
  id: LONGEST_NIGHT,
  sequentialEnemyMovement: true,
  // La perdición que coloque el efecto de una carta en el plan va a Los cautivos.
  replaceDoom: (state, message) =>
    message.type === 'PlaceDoom' && state.phaseStep !== 'placeDoom'
      ? [specific('captivesDoom', { amount: message.amount })]
      : null,
  // Barreras: el movimiento por palabra clave retira una y se cancela.
  keywordMove: (state, e, to) => {
    if (!ignores(e, 'barrier') && barriersBetween(state, e.location, to) > 0)
      return [addBarrier(e.location, to, -1)]
    // Pastizal: tras entrar por una palabra clave, sin barreras aquí, la resuelve otra vez.
    if (printedCode(to) === NIGHT.pasture && isRevealed(state, to))
      return [
        { type: 'MoveEnemy', enemy: e.id, location: to },
        specific('pasture', { enemy: e.id, location: to }),
      ]
    return null
  },
  // El Híbrido úrsido, al moverse, tiene conectados entre sí todos los Campos.
  enemyConnections: (state, location, mover) =>
    mover?.code === NIGHT.ursineHybrid && isField(location)
      ? fields(state).filter((l) => l !== location)
      : [],
  enemyPrey: (state, e) =>
    e.code === NIGHT.ursineHybrid && lead(state)
      ? { type: 'investigator', investigator: lead(state) }
      : undefined,
  // Los Enemigos que no son Debilidad van a la pila de descartes del mazo de Enemigos.
  discardEncounterCard: (state, card) =>
    card.kind === 'enemy' && enemyByCode(card.code)
      ? setLists(state, enemyDeck(state), [...enemyDiscard(state), card.code])
      : null,
  shroudModifier: (state, location) =>
    printedCode(location.id) === NIGHT.coop &&
    location.revealed &&
    hasToken(state, 'decoy', location.id)
      ? -2
      : 0,
  enemyStat: (state, e) =>
    printedCode(e.location) === NIGHT.coop && isRevealed(state, e.location) ? 1 : 0,
  enemyDamageModifier: (state, e) =>
    printedCode(e.location) === NIGHT.barn && isRevealed(state, e.location) ? 1 : 0,
  enemyKeyword: (state, e, keyword) => valeEnemyKeyword(state, e, keyword),
  tokenEffect,
  abilities: (state, _self, investigator) => {
    // Ajax, sin controlar, en tu Lugar: tomar su control (códice Ω).
    const ajax = Object.values(state.placedAssets ?? {}).find((a) => a.code === NIGHT.ajax)
    return ajax?.placement.type === 'location' &&
      ajax.placement.location === here(state, investigator)
      ? [
          {
            key: 'night:ajax',
            label: 'ability.hemlockVale.takeAjax',
            actions: 1,
            provokes: true,
            then: [
              ...(meta(state, 'codex:omega')
                ? []
                : [setMeta('codex:omega', 1), ...read(state, 'codexOmega')]),
              { type: 'TakeControlOfPlaced', placed: ajax.id, investigator, noSlot: true },
            ],
          },
        ]
      : []
  },
  forced: (state, trigger) => {
    // Al ir a entrar un Enemigo: primero el señuelo y luego la trampa.
    if (trigger.type === 'enemyWouldEnterLocation')
      return [specific('enters', { enemy: trigger.enemy, location: trigger.location })]
    // Quien estaba enfrentado sigue sin estarlo si un señuelo lo ha detenido.
    if (
      trigger.type === 'enemyEntersLocation' &&
      meta(state, `lured:${trigger.enemy}`) === state.round &&
      state.enemies[trigger.enemy]?.engagedWith
    )
      return [{ type: 'DisengageEnemy', enemy: trigger.enemy }]
    if (trigger.type === 'enemyPhaseEnds') return [specific('captivesUnderAttack')]
    return []
  },
  reactions: (state, trigger) => {
    if (trigger.type !== 'afterDiscoverClues' || !trigger.last) return []
    const by = trigger.investigator
    const code = printedCode(trigger.location)
    const kind = FIELD_DEFENSE[code]
    const marquez = Object.values(state.assets).find((a) => a.code === HEATH.drRosaMarquez)
    return [
      ...(kind && placeable(state, kind, trigger.location)
        ? [
            {
              key: `night:${code}`,
              investigator: by,
              label: `ability.hemlockVale.lastClueDefense.${kind}`,
              then: [defense('place', kind, trigger.location, by)],
            },
          ]
        : []),
      ...(code === NIGHT.bloodiedPaths &&
      !meta(state, 'bloodiedHeal') &&
      (captives(state)?.damage ?? 0) > 0
        ? [
            {
              key: 'night:heal',
              investigator: by,
              label: 'ability.hemlockVale.healCaptives',
              then: [setMeta('bloodiedHeal', 1), specific('healCaptives', { amount: 2 })],
            },
          ]
        : []),
      ...(marquez?.owner === by &&
      trigger.location === here(state, by) &&
      !meta(state, 'codex:theta')
        ? [
            {
              key: 'night:theta',
              investigator: by,
              label: 'ability.hemlockVale.codexTheta',
              then: [
                setMeta('codex:theta', 1),
                ...read(state, 'codexTheta'),
                defense('place', 'barrier', here(state, by)!, by),
                defense('place', 'barrier', here(state, by)!, by),
              ],
            },
          ]
        : []),
    ]
  },
  onAllInvestigatorsEliminated: (state) => resolutionMessages(state, 0),
  specific: (state, key, data) => {
    if (key === 'resolution') return push(state, ...resolutionMessages(state, Number(data.r)))
    if (key === 'codex')
      return push(state, ...nightCodex(state, Number(data.n), String(data.investigator)))
    return valeSpecific(state, key, data) ?? nightSpecific(state, key, data)
  },
})

/** Ataca «como si fuese la fase de Enemigos»: al enfrentado, o a Los cautivos en La granja. */
function attackNow(state: GameState, id: string): GameState {
  const e = state.enemies[id]
  if (!e || e.exhausted) return state
  const massive = e.keywords.includes('massive')
  const targets = massive
    ? activeInvestigators(state).filter((i) => i.location === e.location)
    : e.engagedWith
      ? [getInvestigator(state, e.engagedWith)]
      : []
  if (!targets.length) return attackCaptives(state, id)
  return push(
    state,
    ...targets.map((i): Message => ({
      type: 'EnemyAttack',
      enemy: id,
      investigator: i.id,
      exhaustAfter: !massive,
    })),
    ...(massive ? [{ type: 'ExhaustEnemy', enemy: id } as Message] : []),
  )
}

/** Un Enemigo preparado y sin enfrentar en La granja ataca a Los cautivos (horror como daño). */
function attackCaptives(state: GameState, id: string): GameState {
  const e = state.enemies[id]
  if (!e || e.exhausted || e.engagedWith || printedCode(e.location) !== NIGHT.theFarmhouse)
    return state
  if (
    e.keywords.includes('massive') &&
    activeInvestigators(state).some((i) => i.location === e.location)
  )
    return state
  return push(
    state,
    specific('damageCaptives', { amount: e.damage + e.horror }),
    { type: 'ExhaustEnemy', enemy: id },
    ...(family(e) === NIGHT.lupineHybrid && e.damageTaken > 0
      ? [{ type: 'HealEnemy', enemy: id, amount: 1 } as Message]
      : []),
  )
}

export function nightSpecific(
  state: GameState,
  key: string,
  data: Record<string, string | number | boolean>,
): GameState {
  const investigator = String(data.investigator ?? '')
  const kind = String(data.kind ?? '') as Defense
  const amount = Number(data.amount ?? 0)
  switch (key) {
    case 'intro':
      return state.interactive
        ? push(state, ...introMessages(state))
        : push(state, specific('introDefault'))
    case 'introDefault':
      return push(
        state,
        ...introMessages(state).flatMap((m) =>
          m.type === 'Story' ? (m.choices?.[0]?.then.filter((t) => t.type !== 'Story') ?? []) : [m],
        ),
      )
    case 'chooseStart':
      return push(state, ...chooseStart(state))
    case 'startingClues': {
      const alone = !!state.campaignLog?.notes.includes(FACED_ALONE)
      const supplies = !!state.campaignLog?.notes.includes('hemlockValeMarquezSupplies')
      return push(
        state,
        ...activeInvestigators(state).flatMap((i): Message[] => [
          { type: 'GainClues', investigator: i.id, amount: alone ? 3 : 2 },
          ...(supplies
            ? [{ type: 'GainResources', investigator: i.id, amount: 2 } as Message]
            : []),
        ]),
      )
    }
    case 'allies':
      return push(state, ...giveAllies(state))
    case 'giveAlly': {
      const code = String(data.code)
      const all = activeInvestigators(state)
      const owned = (id: string) =>
        Object.values(state.assets).filter(
          (a) =>
            a.owner === id &&
            (a.code === HEATH.drRosaMarquez ||
              a.code === SISTER.helenPeters ||
              Object.values(RESIDENTS).some((r) => r.code === a.code)),
        ).length
      const fewest = Math.min(...all.map((i) => owned(i.id)))
      // Helen Peters sale del mazo del investigador que la llevaba.
      const bearer = state.investigators.find((i) =>
        [...i.deck, ...i.hand, ...i.discard].includes(code),
      )
      const without = (cards: string[]) => {
        const at = cards.indexOf(code)
        return at < 0 ? cards : cards.filter((_, n) => n !== at)
      }
      const next: GameState = bearer
        ? {
            ...state,
            investigators: state.investigators.map((i) =>
              i.id !== bearer.id
                ? i
                : i.deck.includes(code)
                  ? { ...i, deck: without(i.deck) }
                  : i.hand.includes(code)
                    ? { ...i, hand: without(i.hand) }
                    : { ...i, discard: without(i.discard) },
            ),
          }
        : state
      const put = (to: InvestigatorId): Message => ({
        type: 'PutAssetIntoPlay',
        investigator: to,
        code,
        noSlot: true,
        ...(bearer && bearer.id !== to ? { originalOwner: bearer.id } : {}),
      })
      const options = all.filter((i) => owned(i.id) === fewest)
      return push(
        next,
        ...(options.length <= 1
          ? options.map((i) => put(i.id))
          : [
              ask(
                lead(state),
                'prompt.hemlockVale.takeControl',
                options.map((i) => ({
                  label: 'choice.investigator',
                  params: { name: i.name },
                  then: [put(i.id)],
                })),
              ),
            ]),
      )
    }
    case 'prepare': {
      const by = lead(state)
      return push(
        state,
        ...chooseLocation(
          state,
          by,
          Object.keys(state.locations).filter((l) => placeable(state, kind, l)),
          (l) => [defense('place', kind, l, by)],
          `prompt.hemlockVale.prepareDefense.${kind}`,
        ),
      )
    }
    case 'place':
      return state.locations[String(data.location)]
        ? push(state, ...placeDefense(state, kind, String(data.location), investigator))
        : state
    case 'barrier': {
      const k = barrierKey(String(data.a), String(data.b))
      return withMeta(state, { [k]: Math.max(0, meta(state, k) + amount) })
    }
    case 'removeDefense': {
      const at = here(state, investigator)
      if (at === null) return state
      const kinds = DEFENSES.filter((k) => hasToken(state, k, at))
      if (!kinds.length) return state
      return push(
        state,
        ...(kinds.length === 1
          ? removeDefense(state, kinds[0]!, at, investigator)
          : [
              ask(
                investigator,
                'prompt.hemlockVale.chooseDefense',
                kinds.map((k) =>
                  kindChoice(k, 'remove', removeDefense(state, k, at, investigator)),
                ),
              ),
            ]),
      )
    }
    case 'shiftFrom': {
      // Elige una defensa de cualquier Lugar (o del indicado) y muévela a otro.
      const from = data.location ? [String(data.location)] : Object.keys(state.locations)
      return push(
        state,
        ...chooseLocation(
          state,
          investigator,
          from.filter((l) => hasToken(state, kind, l)),
          (l) => [
            ...removeDefense(state, kind, l, investigator),
            specific('shiftTo', { kind, investigator, from: l, ride: !!data.ride }),
          ],
        ),
      )
    }
    case 'shiftTo':
      return push(
        state,
        ...chooseLocation(
          state,
          investigator,
          Object.keys(state.locations).filter((l) => l !== data.from && placeable(state, kind, l)),
          (l) => [
            defense('place', kind, l, investigator),
            // Códice 8: dejas de estar enfrentado y te mueves a ese Lugar.
            ...(data.ride
              ? ([
                  { type: 'DisengageAll', investigator },
                  { type: 'MoveTo', investigator, location: l },
                ] as Message[])
              : []),
          ],
        ),
      )
    case 'enters': {
      const e = state.enemies[String(data.enemy)]
      const location = String(data.location)
      if (!e) return state
      const decoy = hasToken(state, 'decoy', location) && !ignores(e, 'decoy')
      const trap = hasToken(state, 'trap', location) && !ignores(e, 'trap')
      if (!decoy && !trap) return state
      const source = { code: NIGHT.defenses, encounter: true }
      return push(
        withMeta(state, {
          ...(decoy ? { [`decoy:${location}`]: 0, [`lured:${e.id}`]: state.round } : {}),
          ...(trap ? { [`trap:${location}`]: 0 } : {}),
        }),
        ...(decoy
          ? ([
              ...(e.engagedWith ? [{ type: 'DisengageEnemy', enemy: e.id }] : []),
              { type: 'ExhaustEnemy', enemy: e.id },
              { type: 'EnemyStaysExhausted', enemy: e.id },
              { type: 'DamageEnemy', enemy: e.id, amount: 1, source },
            ] as Message[])
          : []),
        ...(trap ? [{ type: 'DamageEnemy', enemy: e.id, amount: 2, source } as Message] : []),
      )
    }
    case 'pasture': {
      const e = state.enemies[String(data.enemy)]
      const location = String(data.location)
      return e &&
        e.location === location &&
        !e.exhausted &&
        !e.engagedWith &&
        !hasToken(state, 'barrier', location)
        ? push(state, { type: 'MoveHuntingEnemy', enemy: e.id })
        : state
    }
    case 'drawEnemy': {
      const next = refill(state)
      const [code, ...rest] = enemyDeck(next)
      if (!code || getInvestigator(state, investigator).eliminated) return next
      // Códice 6: la próxima carta se descarta en vez de robarse.
      if (meta(next, 'gideonDiscards'))
        return withMeta(setLists(next, rest, [...enemyDiscard(next), code]), { gideonDiscards: 0 })
      const card = enemyByCode(code)
      return push(
        setLists(next, rest, enemyDiscard(next)),
        ...(card ? [{ type: 'ResolveEncounterCard', investigator, card } as Message] : []),
      )
    }
    case 'scout': {
      // Mira las primeras cartas: descarta las que quieras y devuelve el resto en orden.
      const deck = enemyDeck(state)
      const left = Math.min(Number(data.left), deck.length)
      const kept = String(data.kept).split(',').filter(Boolean)
      if (left <= 0) return setLists(state, [...kept, ...deck], enemyDiscard(state))
      const top = deck.slice(0, left)
      return push(
        state,
        ask(
          investigator,
          'prompt.hemlockVale.scoutEnemies',
          top.flatMap((code, n): Choice[] => [
            {
              label: 'choice.hemlockVale.scoutKeep',
              params: { card: code },
              then: [specific('scouted', { investigator, left, kept: kept.join(','), n })],
            },
            {
              label: 'choice.hemlockVale.scoutDiscard',
              params: { card: code },
              then: [
                specific('scouted', { investigator, left, kept: kept.join(','), n, discard: true }),
              ],
            },
          ]),
        ),
      )
    }
    case 'scouted': {
      const deck = enemyDeck(state)
      const n = Number(data.n)
      const code = deck[n]!
      const kept = String(data.kept).split(',').filter(Boolean)
      return push(
        setLists(
          state,
          deck.filter((_, i) => i !== n),
          data.discard ? [...enemyDiscard(state), code] : enemyDiscard(state),
        ),
        specific('scout', {
          investigator,
          left: Number(data.left) - 1,
          kept: (data.discard ? kept : [...kept, code]).join(','),
        }),
      )
    }
    case 'startFire': {
      const at = state.setAside.findIndex((c) => c.code === VALE_CODES.fire)
      const card = state.setAside[at]
      if (!card) return state
      return push(
        { ...state, setAside: state.setAside.filter((_, n) => n !== at) },
        { type: 'ResolveEncounterCard', investigator, card },
        specific('shuffleFire'),
      )
    }
    case 'shuffleFire': {
      const at = state.setAside.findIndex((c) => c.code === VALE_CODES.fire)
      const card = state.setAside[at]
      if (!card) return state
      const [encounterDeck, rng] = shuffle([...state.encounterDeck, card], state.rng)
      return {
        ...state,
        rng,
        encounterDeck,
        setAside: state.setAside.filter((_, n) => n !== at),
      }
    }
    case 'removeDoom':
      return { ...state, doom: Math.max(0, state.doom - 1) }
    case 'captivesDoom':
    case 'healCaptives': {
      const target = captives(state)
      if (!target) return state
      return {
        ...state,
        placedAssets: {
          ...state.placedAssets,
          [target.id]:
            key === 'captivesDoom'
              ? { ...target, doom: (target.doom ?? 0) + amount }
              : { ...target, damage: Math.max(0, target.damage - amount) },
        },
      }
    }
    case 'damageCaptives': {
      const target = captives(state)
      return target
        ? push(state, { type: 'DamagePlacedAsset', placed: target.id, damage: amount, horror: 0 })
        : state
    }
    case 'placedDefeated':
      // Obligado – Cuando Los cautivos sean derrotados: (→R3).
      return captives(state)?.id === data.placed
        ? push(state, specific('resolution', { r: 3 }))
        : state
    case 'captivesUnderAttack':
      return push(
        state,
        ...Object.values(state.enemies)
          .filter((e) => printedCode(e.location) === NIGHT.theFarmhouse)
          .map((e) => specific('captivesAttacked', { enemy: e.id })),
      )
    case 'captivesAttacked':
      return attackCaptives(state, String(data.enemy))
    case 'nearestAttacks':
      return push(
        state,
        ...chooseEnemy(
          investigator,
          nearestTo(state, here(state, investigator), () => true),
          (e) => [specific('asEnemyPhase', { enemy: e.id })],
        ),
      )
    case 'asEnemyPhase':
      return push(
        state,
        { type: 'ReadyEnemy', enemy: String(data.enemy) },
        { type: 'MoveHuntingEnemy', enemy: String(data.enemy) },
        specific('engageNow', { enemy: String(data.enemy) }),
        specific('attackNow', { enemy: String(data.enemy) }),
      )
    case 'engageNow': {
      const e = state.enemies[String(data.enemy)]
      return e && !e.exhausted && !e.engagedWith
        ? push(state, { type: 'CheckEngagement', location: e.location, enemies: [e.id] })
        : state
    }
    case 'attackNow':
      return attackNow(state, String(data.enemy))
    case 'incursionBegins':
      return withMeta(state, { incursion: '' })
    case 'incursion': {
      // Cada punto de fallo: un Enemigo Mutado distinto, el más cercano a La granja.
      const chosen = list(state, 'incursion')
      return push(
        state,
        ...chooseEnemy(
          investigator,
          nearestTo(
            state,
            NIGHT.theFarmhouse,
            (e) => !!e.traits?.includes('Mutated') && !chosen.includes(e.id),
          ),
          (e) => [
            { type: 'SetScenarioMeta', key: 'incursion', value: [...chosen, e.id].join(',') },
            specific('asEnemyPhase', { enemy: e.id }),
          ],
        ),
      )
    }
    case 'madness': {
      let rng = state.rng
      const messages = String(data.who)
        .split(',')
        .filter(Boolean)
        .flatMap((id): Message[] => {
          const [pool, next] = shuffle(basicWeaknessesFor(state, id, ['Madness']), rng)
          rng = next
          return pool[0] ? [{ type: 'AddStoryAsset', investigator: id, code: pool[0] }] : []
        })
      return push({ ...state, rng }, ...messages)
    }
  }
  return state
}
