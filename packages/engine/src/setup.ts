import { bondedCardsFor } from './bonded'
import {
  investigatorBehavior,
  playerCardBehavior,
  playerCardDef,
  scenarioBehavior,
} from './content'
import { EngineError } from './errors'
import { recomputeConnections } from './state'
import { shuffle, seedRng } from './rng'
import type {
  Boon,
  Act,
  CampaignLog,
  Agenda,
  CardCode,
  ChaosToken,
  Difficulty,
  EncounterCard,
  GameState,
  Investigator,
  InvestigatorId,
  Location,
  LocationCard,
  LocationId,
  Message,
  ScenarioTokenValues,
  SkillType,
  StoryEntry,
  ValleyCarry,
} from './types'

/**
 * Forma del estado guardado, no de las reglas. Una partida guardada contiene la mesa completa y
 * sigue jugándose con las reglas nuevas: corregir una carta o una regla **no** cambia este número.
 * Se sube solo si un estado antiguo ya no se puede interpretar; entonces los guardados locales se
 * rechazan y las mesas en línea se reconstruyen repitiendo sus decisiones hasta donde encajen.
 * Lo mismo vale para el `rulesVersion` de cada escenario.
 */
export const ENGINE_VERSION = 1

export type { LocationCard } from './types'

/** Todo lo necesario para preparar un escenario. */
export interface ScenarioDefinition {
  id: string
  /** Prólogo de la campaña (solo en su primer escenario). */
  prologue?: StoryEntry
  /** Introducción que se lee antes de empezar, en una o varias partes (solo en la mesa). */
  intro?: StoryEntry | StoryEntry[]
  /** Pasos de preparación de la guía, que la mesa muestra antes de empezar. */
  setupInstructions?: StoryEntry
  /** Localizaciones en juego al empezar (sin revelar). */
  locations: LocationCard[]
  /** Localizaciones apartadas, para efectos del escenario. */
  setAsideLocations?: LocationCard[]
  /** Con null, los mensajes de preparación del escenario colocan a los investigadores. */
  startingLocation: LocationId | null
  startingResources?: number
  /** Cartas iniciales y recursos adicionales de algunos investigadores (Los confines de la Tierra). */
  startingBonuses?: Record<InvestigatorId, { openingHand?: number; resources?: number }>
  /** El investigador jefe empieza aquí y los demás en `startingLocation` (Excelsior). */
  leadStartingLocation?: LocationId
  /** Investigadores que empiezan en otro Lugar (Lola Hayes en Bastidores). */
  investigatorStartingLocations?: Record<InvestigatorId, LocationId>
  /** Cada investigador elige dónde empezar entre estas (El juramento inconfesable). */
  startingLocationChoices?: LocationId[]
  agendas: Agenda[]
  /** Segundo mazo de Plan, en juego a la vez que el primero (Surgen estrellas negras). */
  secondAgendas?: Agenda[]
  acts: Act[]
  encounterDeck: EncounterCard[]
  /** Cartas apartadas, fuera de juego, que usarán los efectos del escenario. */
  setAside?: EncounterCard[]
  chaosBag: ChaosToken[]
  /** Valores fijos de los símbolos (si el escenario no registra `tokenEffect`). */
  tokenValues: ScenarioTokenValues
  /** Pasos de preparación del escenario (perdición inicial, apoyos…). */
  setup?: Message[]
  /**
   * Preludios de La fiesta del Valle de la Cicuta: no hay mazo de Encuentros, así que
   * no se roba en la fase de Mitos ni se puede robar, buscar o mirar en él.
   */
  noEncounterDeck?: boolean
  /** Los Lugares forman una cuadrícula: los adyacentes están conectados. */
  grid?: boolean
}

export interface InvestigatorSetup {
  taboo?: '1.2'
  customizations?: Investigator['customizations']
  id: string
  name: string
  skills: Record<SkillType, number>
  health: number
  sanity: number
  elderSignModifier?: number
  deck: CardCode[]
  /** En campaña: cada trauma físico/mental empieza el escenario como 1 daño/horror. */
  physicalTrauma?: number
  mentalTrauma?: number
  /**
   * Viene de un preludio que es la misma partida (La fiesta del Valle de la Cicuta):
   * conserva esta mano como inicial, sin mulligan, estos recursos, pistas y apoyo.
   */
  carried?: ValleyCarry
  /** Perdición sobre la carta de Investigador al empezar. */
  startingDoom?: number
}

export interface NewGameOptions {
  boons?: Boon[]
  weaknessChoices?: Record<string, CardCode[]>
  seed: number
  difficulty?: Difficulty
  /** Pausas en las pruebas de habilidad para la mesa de juego. */
  interactive?: boolean
  scenario: ScenarioDefinition
  investigators: InvestigatorSetup[]
  /** Registro de campaña del escenario anterior (o uno vacío al empezar). */
  campaignLog?: CampaignLog
}

/** Registro de campaña vacío para estos investigadores. */
export function emptyCampaignLog(investigators: InvestigatorId[]): CampaignLog {
  return {
    notes: [],
    crossedOut: [],
    values: {},
    chaosTokens: [],
    investigators: Object.fromEntries(
      investigators.map((id) => [
        id,
        { xp: 0, physicalTrauma: 0, mentalTrauma: 0, storyAssets: [] },
      ]),
    ),
  }
}

/**
 * Prepara la partida según "Setup" del reglamento, en el orden de la guía:
 * prólogo, elegir jefe, introducción, investigadores (apoyos permanentes,
 * recursos, mano inicial sin debilidades), mulligan, pasos de preparación del
 * escenario y colocación en la localización inicial (que se revela al entrar).
 */
export function prepareGame({
  seed,
  scenario,
  investigators,
  difficulty = 'standard',
  interactive = false,
  campaignLog,
  boons = [],
  weaknessChoices = {},
}: NewGameOptions): GameState {
  if (investigators.length < 1 || investigators.length > 4) {
    throw new EngineError('Una partida admite de 1 a 4 investigadores')
  }
  if (new Set(investigators.map((i) => i.id)).size !== investigators.length) {
    throw new EngineError('Cada jugador debe usar un investigador distinto')
  }
  const { startingLocation } = scenario
  if (startingLocation !== null && !scenario.locations.some((l) => l.id === startingLocation)) {
    throw new EngineError('El Lugar inicial no está en juego')
  }
  // Con dos mazos de Plan puede no haber mazo de Acto al empezar.
  if (scenario.agendas.length === 0 || (scenario.acts.length === 0 && !scenario.secondAgendas)) {
    throw new EngineError('El escenario necesita al menos un plan y un acto')
  }

  let rng = seedRng(seed)
  // Las cartas permanentes no van en el mazo: empiezan en juego.
  const permanents = (setup: InvestigatorSetup) =>
    setup.deck.filter((code) => playerCardBehavior(code)?.permanent)
  const bonus = (setup: InvestigatorSetup, key: 'openingHand' | 'resources') =>
    permanents(setup).reduce(
      (n, code) => n + (playerCardBehavior(code)?.permanent?.[key] ?? 0),
      scenario.startingBonuses?.[setup.id]?.[key] ?? 0,
    )
  const players: Investigator[] = investigators.map((setup) => {
    const bonded = bondedCardsFor(setup.deck)
    // Lo conservado del preludio no está en el mazo (una copia de cada carta).
    const kept = [
      ...(setup.carried?.hand ?? []),
      ...(setup.carried?.asset ? [setup.carried.asset] : []),
    ]
    const remaining = [...setup.deck]
    for (const code of kept) {
      const index = remaining.indexOf(code)
      if (index >= 0) remaining.splice(index, 1)
    }
    let deck: CardCode[]
    ;[deck, rng] = shuffle(
      remaining.filter(
        (code) =>
          !playerCardDef(code)?.bondedCard &&
          !playerCardBehavior(code)?.permanent &&
          !investigatorBehavior(setup.id)?.startingAssets?.includes(code),
      ),
      rng,
    )
    // Even an unmarked sheet belongs to the player when all copies leave play.
    const sheets = Object.fromEntries(
      setup.deck.filter((c) => playerCardDef(c)?.customizable).map((c) => [c, {}]),
    )
    return {
      id: setup.id,
      ...(setup.taboo ? { taboo: setup.taboo } : {}),
      ...(setup.deck.some((code) => playerCardBehavior(code)?.cannotEarnExperience)
        ? { cannotEarnExperience: true }
        : {}),
      ...(setup.customizations || Object.keys(sheets).length
        ? {
            customizations: Object.fromEntries(
              Object.entries({ ...sheets, ...setup.customizations }).map(([c, s]) => [c, { ...s }]),
            ),
          }
        : {}),
      name: setup.name,
      skills: { ...setup.skills },
      health: setup.health,
      sanity: setup.sanity,
      elderSignModifier: setup.elderSignModifier ?? 0,
      damage: Math.max(setup.physicalTrauma ?? 0, setup.carried?.damage ?? 0),
      ...(setup.startingDoom ? { doom: setup.startingDoom } : {}),
      horror: Math.max(setup.mentalTrauma ?? 0, setup.carried?.horror ?? 0),
      resources: 0,
      clues: setup.carried?.clues ?? 0,
      location: null,
      actionsRemaining: 0,
      turnTaken: false,
      eliminated: false,
      resigned: false,
      deck,
      hand: [...(setup.carried?.hand ?? [])],
      discard: [],
      // RR Bonded: bonded cards begin the game set aside, out of play.
      ...(bonded.length ? { outOfPlay: bonded } : {}),
    }
  })

  const [encounterDeck, rngAfterEncounter] = shuffle(scenario.encounterDeck, rng)
  rng = rngAfterEncounter

  const locations: Record<LocationId, Location> = {}
  for (const card of scenario.locations) {
    locations[card.id] = { ...card, connections: [...card.connections], revealed: false, clues: 0 }
  }

  const story = (entries: StoryEntry | StoryEntry[] | undefined): Message[] =>
    interactive && entries
      ? [entries].flat().map((entry): Message => ({
          type: 'Story',
          entry,
          ...(entry.choices ? { choices: entry.choices } : {}),
        }))
      : []
  const setupMessages: Message[] = [
    ...story(scenario.prologue),
    { type: 'ChooseLead' },
    ...story(scenario.intro),
    ...investigators.flatMap((setup): Message[] => [
      ...(investigatorBehavior(setup.id)?.startingAssets ?? []).map((code): Message => ({
        type: 'PutAssetIntoPlay',
        investigator: setup.id,
        code,
      })),
      ...permanents(setup).map((code): Message => ({
        type: 'PutAssetIntoPlay',
        investigator: setup.id,
        code,
      })),
      ...(weaknessChoices[setup.id]
        ? [
            {
              type: 'BoonMorrigan',
              investigator: setup.id,
              candidates: weaknessChoices[setup.id]!,
            } as Message,
          ]
        : []),
      ...(boons.includes('destiny')
        ? [{ type: 'BoonDestiny', investigator: setup.id } as Message]
        : []),
      ...(setup.carried?.asset
        ? [
            {
              type: 'PutAssetIntoPlay',
              investigator: setup.id,
              code: setup.carried.asset,
            } as Message,
          ]
        : []),
      // Tras un preludio no se reciben recursos ni mano inicial nuevos (pasos 1-8 omitidos).
      ...(setup.carried
        ? [
            {
              type: 'GainResources',
              investigator: setup.id,
              amount: setup.carried.resources,
            } as Message,
          ]
        : ([
            {
              type: 'GainResources',
              investigator: setup.id,
              amount:
                (scenario.startingResources ?? 5) +
                Math.max(
                  0,
                  Number(campaignLog?.values['treasureResources:' + setup.id] ?? 0) || 0,
                ) +
                bonus(setup, 'resources') +
                (boons.includes('hades') ? 2 : 0),
            },
            { type: 'Forced', trigger: { type: 'beforeOpeningHand', investigator: setup.id } },
            {
              type: 'DrawOpeningHand',
              opening: true,
              investigator: setup.id,
              amount:
                5 +
                bonus(setup, 'openingHand') +
                (boons.includes('thoth') ? 1 : 0) -
                (boons.includes('destiny') ? 1 : 0),
            },
          ] as Message[])),
    ]),
    ...(investigators.some((setup) => setup.carried)
      ? []
      : [{ type: 'InvestigatorsMulligan' } as Message]),
    ...story(scenario.setupInstructions),
    ...(startingLocation === null
      ? []
      : scenario.leadStartingLocation
        ? [
            {
              type: 'PlaceAtStart',
              lead: scenario.leadStartingLocation,
              others: startingLocation,
            } as Message,
          ]
        : scenario.startingLocationChoices
          ? players.map((p): Message => ({
              type: 'Ask',
              investigator: p.id,
              question: {
                kind: 'chooseOne',
                prompt: 'prompt.chooseStartingLocation',
                choices: scenario.startingLocationChoices!.map((id) => {
                  const card = scenario.locations.find((l) => l.id === id)
                  return {
                    label: 'choice.location',
                    params: { location: card?.name ?? id },
                    target: { type: 'location' as const, id },
                    then: [{ type: 'MoveTo', investigator: p.id, location: id } as Message],
                  }
                }),
              },
            }))
          : players.map((p): Message => ({
              type: 'MoveTo',
              investigator: p.id,
              location: scenario.investigatorStartingLocations?.[p.id] ?? startingLocation,
            }))),
    ...(scenario.setup ?? []),
    ...(players.some((i) => i.deck.some((code) => !!playerCardBehavior(code)?.revelation))
      ? [{ type: 'ResolveOpeningRevelations' } as Message]
      : []),
    { type: 'GameBegins' },
    { type: 'Round' },
  ]

  const rulesVersion = scenarioBehavior(scenario.id)?.rulesVersion
  return recomputeConnections({
    ...(boons.length ? { boons: [...new Set(boons)] } : {}),
    engineVersion: ENGINE_VERSION,
    leadElectionVersion: 1,
    scenarioId: scenario.id,
    ...(rulesVersion !== undefined ? { scenarioRulesVersion: rulesVersion } : {}),
    difficulty,
    interactive,
    rng,
    nextId: 1,
    round: 0,
    phase: 'setup',
    investigators: players,
    startingInvestigatorCount: players.length,
    locations,
    enemies: {},
    agendas: scenario.agendas.map((a) => ({ ...a })),
    agendaIndex: 0,
    doom: 0,
    ...(scenario.secondAgendas?.length
      ? {
          secondAgenda: {
            agendas: scenario.secondAgendas.map((a) => ({ ...a })),
            index: 0,
            doom: 0,
          },
        }
      : {}),
    acts: scenario.acts.map((a) => ({ ...a })),
    actIndex: 0,
    chaosBag: [...scenario.chaosBag],
    ...(scenario.noEncounterDeck ? { noEncounterDeck: true as const } : {}),
    ...(scenario.grid ? { grid: true as const } : {}),
    tokenValues: { ...scenario.tokenValues },
    encounterDeck,
    setAside: [...(scenario.setAside ?? [])],
    treacheries: {},
    surgePending: false,
    encounterDiscard: [],
    victoryDisplay: [],
    victoryPoints: 0,
    campaignLog: campaignLog
      ? {
          ...campaignLog,
          values: {
            ...campaignLog.values,
            ...Object.fromEntries(
              investigators
                .filter((i) => campaignLog.values['treasureResources:' + i.id] !== undefined)
                .map((i) => ['treasureResources:' + i.id, '0']),
            ),
          },
        }
      : emptyCampaignLog(investigators.map((i) => i.id)),
    setAsideLocations: Object.fromEntries((scenario.setAsideLocations ?? []).map((l) => [l.id, l])),
    abilityUses: [],
    assets: {},
    log: [],
    skillTest: null,
    queue: setupMessages,
    pending: null,
    outcome: null,
  })
}
