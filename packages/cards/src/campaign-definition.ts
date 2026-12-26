/**
 * Definición de una campaña: sus escenarios en orden y cómo preparar cada uno a
 * partir del estado de la campaña. Cada campaña se registra aquí; el resto de la
 * aplicación (partida de campaña, pantallas) solo trabaja con definiciones.
 */
import type {
  CampaignLog,
  CardCode,
  ChaosToken,
  Difficulty,
  InvestigatorId,
  ScenarioDefinition,
  StoryEntry,
} from '@lcg/engine'
import type { EncounterSetVariant } from './encounter-variants'

/** Lo que necesita un escenario para prepararse dentro de una campaña. */
export interface ScenarioContext {
  encounterSetVariant?: EncounterSetVariant
  difficulty: Difficulty
  log: CampaignLog
  /** Semilla para las elecciones al azar de la preparación. */
  seed: number
  /** Investigadores que juegan, en orden de jugadores. */
  investigators: InvestigatorId[]
}

export interface CampaignScenario {
  id: string
  /** Narrative campaign step without a scenario result. */
  checkpoint?: true
  /** Checkpoints may prohibit purchases or upgrades before the following scenario. */
  allowDeckChangesAfter?: boolean
  /** Una parte de un escenario no admite intercalar una historia secundaria. */
  allowSideStoryBefore?: false
  /** Prepara el escenario; sin `build`, el escenario aún no está implementado. */
  build?: (context: ScenarioContext) => ScenarioDefinition
  /** Apoyos de historia que el escenario pone en juego en vez de barajarlos en el mazo. */
  storyAssetsInPlay?: CardCode[]
  /** Palabras clave y conceptos que explica la guía (claves i18n `keywords.<clave>`). */
  keywords?: string[]
}

export interface CampaignDefinition {
  id: string
  /** Clave i18n del nombre de la campaña. */
  name: string
  /** Escenario independiente (una sola partida, sin campaña). */
  standalone?: boolean
  /** Contenido de aficionados, no publicado por Fantasy Flight Games. */
  fanmade?: boolean
  /**
   * Orden de publicación dentro de su grupo (campañas oficiales o escenarios
   * independientes), según el catálogo oficial: 1 = La noche de la fanática.
   */
  release?: number
  /** Prólogo que se lee al empezar la campaña (antes del primer escenario). */
  prologue?: StoryEntry
  /** Opening scenarios that may be played in either order. */
  openingScenarios?: string[]
  scenarios: CampaignScenario[]
  /**
   * Orden variable: los escenarios jugados y el siguiente, según el registro (La fiesta
   * del Valle de la Cicuta). Sin él se usa `scenarios` en orden.
   */
  route?: (log: CampaignLog) => CampaignScenario[]
  /** Bolsa del caos inicial por dificultad (guía de campaña). */
  chaosBags: Record<Difficulty, ChaosToken[]>
  /** Bolsa base para historias secundarias cuando la campaña modifica su composición inicial. */
  sideStoryChaosBag?: (context: ScenarioContext) => ChaosToken[]
  /**
   * Cartas de historia que pasan a otro investigador cuando su portador abandona la
   * campaña (muerto o enloquecido): El hombre de la máscara pálida en Carcosa.
   */
  transferOnLeave?: CardCode[]
  /**
   * Experiencia inicial del sustituto de quien muere en estos escenarios: la mitad, hacia
   * arriba, de la que ganó su predecesor («Ha llegado ayuda», guía del Valle, p. 51).
   */
  inheritExperienceAfter?: string[]
}

const campaigns = new Map<string, CampaignDefinition>()

export function registerCampaign(definition: CampaignDefinition): void {
  campaigns.set(definition.id, definition)
}

export function campaignDefinition(id: string): CampaignDefinition {
  const found = campaigns.get(id)
  if (!found) throw new Error(`Campaña desconocida: ${id}`)
  return found
}

/** Grupo de una historia en el selector. */
export type StoryGroup = 'campaign' | 'standalone' | 'fanmade'

export function storyGroup(definition: CampaignDefinition): StoryGroup {
  return definition.fanmade ? 'fanmade' : definition.standalone ? 'standalone' : 'campaign'
}

const GROUP_ORDER: StoryGroup[] = ['campaign', 'standalone', 'fanmade']

/**
 * Orden del selector: campañas oficiales y escenarios independientes por fecha de
 * publicación; después, el contenido de aficionados por nombre (`name` ya traducido).
 */
export function compareStories(
  a: CampaignDefinition,
  b: CampaignDefinition,
  name: (definition: CampaignDefinition) => string,
  locale?: string,
): number {
  const group = GROUP_ORDER.indexOf(storyGroup(a)) - GROUP_ORDER.indexOf(storyGroup(b))
  if (group) return group
  const release = (a.release ?? Infinity) - (b.release ?? Infinity)
  if (release && !Number.isNaN(release)) return release
  return name(a).localeCompare(name(b), locale, { sensitivity: 'base' })
}

export function allCampaigns(): CampaignDefinition[] {
  return [...campaigns.values()]
}

/** Palabras clave y conceptos de un escenario, busque en la campaña que sea. */
export function scenarioKeywords(scenarioId: string): string[] {
  for (const campaign of campaigns.values()) {
    const found = campaign.scenarios.find((s) => s.id === scenarioId)
    if (found) return found.keywords ?? []
  }
  return []
}
