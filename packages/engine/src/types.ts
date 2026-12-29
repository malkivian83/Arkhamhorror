import type { RngState } from './rng'
import type { ExpeditionPartner } from './expedition'

export const BOONS = [
  'ancients',
  'athena',
  'destiny',
  'hades',
  'hermes',
  'thoth',
  'osiris',
  'morrigan',
  'persephone',
] as const
export type Boon = (typeof BOONS)[number]
export type InvestigatorId = string
export type LocationId = string
export type EnemyId = string
export type TreacheryId = string
export type CardCode = string

export type Difficulty = 'easy' | 'standard' | 'hard' | 'expert'

export type SkillType = 'willpower' | 'intellect' | 'combat' | 'agility'

export type Phase = 'setup' | 'mythos' | 'investigation' | 'enemy' | 'upkeep'

// ---------------------------------------------------------------------------
// Bolsa del caos
// ---------------------------------------------------------------------------

export type ChaosSymbol =
  | 'skull'
  | 'cultist'
  | 'tablet'
  | 'elderThing'
  | 'elderSign'
  | 'autoFail'
  /** Los confines de la Tierra: −1 y revela otra; la segunda en la misma prueba, fracaso automático. */
  | 'frost'
  | 'blood'
  /** RR Bless/Curse: +2 / -2 and reveal another; returned to the token pool after the test. */
  | 'bless'
  | 'curse'

/** Un número (+1, 0, -1…) o un símbolo. */
export type ChaosToken = number | ChaosSymbol

/** Modificador de los símbolos de escenario (skull, cultist, tablet, elderThing). */
export type ScenarioTokenValues = Partial<
  Record<
    Exclude<ChaosSymbol, 'elderSign' | 'autoFail' | 'frost' | 'blood' | 'bless' | 'curse'>,
    number
  >
>

// ---------------------------------------------------------------------------
// Entidades
// ---------------------------------------------------------------------------

export interface Investigator {
  /** Last round in which they parleyed. */
  parleyRound?: number
  /** Turn (turnStartedAt) in which they last committed a card to another investigator's test. */
  helpedAtTurn?: number
  /** Round and turn (turnStartedAt) in which clues were last discovered. */
  lastDiscovery?: { round: number; turn?: number }
  taboo?: '1.2'
  /** Opt-in history, including canceled attacks, cleared after this investigator's turn. */
  enemiesAttackedSinceTurnEnd?: EnemyId[]
  attackInterception?: { phase: Phase; round: number; code: CardCode }
  abilityState?: Record<string, string | number | boolean>
  /** Cards beneath this investigator, out of play and not part of the hand. */
  beneath?: CardCode[]
  /** Resource tokens placed here as leylines (Archive of Conduits). */
  leylines?: number
  engagementSuppression?: number
  etherealRound?: number
  nextFightTokenConversion?: { turn: number; code: CardCode }
  /** RR Keys (City of the Elder Things): chaos tokens kept as keys on this investigator. */
  keys?: ChaosToken[]
  nextTurnBenefits?: { actions: number; code: CardCode; skillBonus?: number; round?: number }[]
  untilPhaseSkills?: {
    skill: SkillType
    amount: number
    code: CardCode
    phase: Phase
    round: number
  }[]
  drewTreacheryRound?: number
  nextAssetFast?: boolean
  fightActionsThisTurn?: number
  roundSkillAdditions?: { from: SkillType; skills: SkillType[]; code: CardCode; round: number }[]
  /** Purchased checkboxes, shared by this investigator's copies of each customizable card. */
  refinedCard?: CardCode
  /** Other cards whose sheet gained a checkbox during the game (The Raven Quill). */
  markedSheets?: CardCode[]
  /** The next card played costs this much less (Research Grant). */
  nextCardDiscount?: number
  /** Cards in hand with an additional wild icon until the end of the phase (Bolstering). */
  phaseWildCards?: { cards: CardCode[]; phase: Phase; round: number }
  customizations?: Record<CardCode, Record<string, number>>
  /** Lola Hayes: papel elegido (una clase o `neutral`). */
  role?: string
  /** Improvisación: la siguiente carta de su papel que juegue en este turno cuesta menos. */
  nextRoleDiscount?: { amount: number; round: number }
  /** Completed actions, separately from action costs and actions in progress. */
  completedActions?: { phase: Phase; round: number; count: number }
  /** Successful attacks completed by this investigator in the tagged round. */
  successfulAttacks?: { round: number; count: number }
  /** Sum of reductions reserved for this investigator's next test this phase. */
  nextTestDifficulty?: { amount: number; phase: Phase; round: number }
  /** Optional skill substitutions available before committing cards this round. */
  roundSkillReplacements?: { from: SkillType; to: SkillType; code: CardCode; round: number }[]
  /** Round-lasting bonuses; horror is evaluated when calculating the test. */
  roundSkillBonuses?: {
    skill: SkillType
    amount: number | 'horror'
    code: CardCode
    round: number
  }[]
  /** Bonuses with a phase boundary; printed skills remain unchanged. */
  phaseSkillBonuses?: {
    skill: SkillType
    amount: number
    code: CardCode
    phase: Phase
    round: number
  }[]
  /** Tipos de carta que no puede jugar ni comprometer en esta ronda (Languor). */
  blockedTypes?: { cardType: string; round: number }[]
  /** Acciones básicas realizadas en la ronda indicada, por tipo (Frozen in Fear). */
  roundActions?: { round: number; kinds: Action['kind'][] }
  id: InvestigatorId
  /** Investigator card whose front replaces the printed one (Transfiguration). */
  front?: CardCode
  name: string
  skills: Record<SkillType, number>
  health: number
  sanity: number
  /** Modificador del símbolo de signo arcano (el efecto completo vendrá con las cartas). */
  elderSignModifier: number
  damage: number
  horror: number
  resources: number
  clues: number
  location: LocationId | null
  actionsRemaining: number
  lastInvestigateTurn?: number
  drewEnemyRound?: number
  roundPlays?: { round: number; codes: CardCode[] }
  /** Delayed action loss during the next turn (At a Crossroads). */
  nextTurnActionLoss?: number
  turnTaken: boolean
  eliminated: boolean
  /** Se retiró del escenario (también cuenta como eliminado). */
  resigned: boolean
  /** Campaign restriction persists after elimination removes the Permanent asset. */
  cannotEarnExperience?: boolean
  /** Recursos que tenía al quedar eliminado (Fortuna e insensatez: «dejar limpio el casino»). */
  resourcesWhenEliminated?: number
  deck: CardCode[]
  hand: CardCode[]
  discard: CardCode[]
  writtenInStars?: { code: CardCode; occurrence: number }[]
  /** Perdición sobre la carta de investigador (cuenta para el plan). */
  doom?: number
  /** Le queda la acción adicional que solo sirve para evitar (Trish Scarborough). */
  extraEvade?: boolean
  /** Restricted continuous engage actions spent (or lost) in the actual turn. */
  engageActionsUsed?: number
  /** The trait-restricted additional action was used this turn (Marie Lambeau). */
  traitActionUsed?: boolean
  handPlayActionsUsed?: number
  /** Actions spent in the tagged round, including additional actions (Center Stage). */
  spentActions?: { round: number; count: number }
  /** Skill value bonus for their next skill test (The Red Clock: +4). */
  nextTestBonus?: number
  nextRoundTestBonus?: { amount: number; round: number }
  nextPhaseTestBonus?: { amount: number; phase: Phase; round: number }
  nextTurnTestBonus?: { amount: number; turn: number }
  /** Additional actions for their turn later in this round (Stella Clark). */
  roundTurnActions?: { round: number; amount: number }
  /** No chaos tokens for their next skill test during the turn started at this log index. */
  noTokensNextTest?: number
  noTokensNextRoundTest?: number
  attackProtection?: { phase: Phase; round: number; nonElite: boolean; untilRoundEnd?: boolean }
  /** Serialized effects lasting through the investigator's current actual turn. */
  turnSkillEffect?: {
    turn: number
    noTokens?: boolean
    bases?: Partial<Record<SkillType, number>>
    bonuses?: { amount: number; code: CardCode; kinds?: SkillTestKind['type'][]; tags?: string[] }[]
  }
  extraMove?: boolean
  osirisUsed?: boolean
  osirisProtected?: boolean
  /** Ya se ha movido este turno. */
  movedThisTurn?: boolean
  /** Turno (inicio en el registro) de su último movimiento, en el turno de quien sea. */
  lastMoveTurn?: number
  /** Acciones realizadas en este turno. */
  actionsTaken?: number
  actionTypesThisTurn?: { turn: number; types: string[] }
  /** Kinds of skill test (investigate, fight, evade) succeeded at this round. */
  roundSuccesses?: { round: number; kinds: string[] }
  /** Its printed text box is treated as blank (Stubborn Detective). */
  textBlank?: boolean
  /** Types of each of the last three actions completed this turn (Captivating Performance). */
  actionRun?: { turn: number; kinds: string[][] }
  /** Titles that cannot be played this round (Shining Trapezohedron). */
  blockedCopies?: { round: number; names: string[] }
  /**
   * Cartas apartadas durante la mano inicial: debilidades robadas y las que se
   * cambian en el mulligan. Vuelven al mazo al terminar el mulligan.
   */
  setAsideOpening?: CardCode[]
  /** RR Bonded / Set aside: player cards out of play (bonded cards and those set aside by player effects). */
  outOfPlay?: CardCode[]
}

export interface Location {
  leylines?: number
  /** Keys on this location: chaos tokens that never enter the chaos bag. */
  keys?: ChaosToken[]
  /** Recursos colocados en el Lugar (Góndola). */
  resources?: number
  /** Physical single-sided encounter card currently represented by this location. */
  encounterCard?: EncounterLocationCard
  /** Cara boca arriba con código propio (Lugar-Enemigo de La Casa Cicuta). */
  shownCode?: CardCode
  id: LocationId
  name: string
  shroud: number
  turnShroudModifiers?: { turn: number; owner: InvestigatorId; amount: number }[]
  victory?: number
  position?: [number, number]
  symbol?: string
  connectsTo?: string[]
  unrevealed?: { symbol: string; connectsTo: string[] }
  enterCost?: number
  /** Only investigators at the moving investigator's origin can pay this clue cost. */
  enterCostAtOrigin?: boolean
  /** Coste adicional de entrar sin revelar: recibir este horror (Lantern Chamber). */
  enterHorror?: number
  /** Conexiones que no salen de los símbolos (colocadas por un efecto), en ambos sentidos. */
  extraConnections?: LocationId[]
  investigateExtraActions?: number
  /** Cartas de encuentro boca abajo debajo de la localización. */
  beneath?: EncounterCard[]
  /** Nombre de la cara sin revelar, si es distinto (Puerta del vestíbulo). */
  unrevealedName?: string
  /** Fichas de horror y perdición sobre la localización (la perdición cuenta para el plan). */
  horror?: number
  doom?: number
  /** Modificador del velo hasta el final de la ronda (Hand-Crank Flashlight: −1). */
  shroudModifier?: number
  clueValue: number
  cluesPerInvestigator: boolean
  connections: LocationId[]
  revealed: boolean
  clues: number
}

export type EnemyKeyword =
  | 'predator'
  | 'hunter'
  | 'aloof'
  | 'retaliate'
  | 'alert'
  | 'doomed'
  | 'elusive'
  | 'massive'
  | 'surge'

/** Prey (presa): a quién prefiere enfrentarse el enemigo. */
export type Prey =
  | { type: 'onlyInvestigators'; investigators: InvestigatorId[] }
  | { type: 'mostTreacheries'; trait: string }
  | { type: 'mostAssets'; code: CardCode }
  /** "Investigator with a … only": nobody else is a legal prey. */
  | { type: 'onlyWithAsset'; code: CardCode }
  /** Bearer of a weakness, resolved to its owner when it spawns. */
  | { type: 'bearer'; only?: boolean }
  | { type: 'fewestCards' }
  | { type: 'lowestSkill'; skill: SkillType }
  | { type: 'highestSkill'; skill: SkillType }
  /** "Presa (solo X)": solo se enfrenta a ese investigador. */
  | { type: 'only'; investigator: InvestigatorId }
  /** A preferred investigator breaks ties, without the restriction "only". */
  | { type: 'investigator'; investigator: InvestigatorId }
  | { type: 'mostResources' }
  | { type: 'mostClues' }
  | { type: 'mostHorror' }
  | { type: 'mostRemainingSanity' }
  | { type: 'lowestRemainingSanity' }
  | { type: 'lowestRemainingHealth' }

export interface EnemyCard {
  /** False for enemies without a regular encounter card back; they cannot enter that deck. */
  encounterBack?: boolean
  /** En juego sin ocupar un Lugar; location es la cadena vacía, nunca un Lugar ficticio. */
  global?: boolean
  /** Printed fight, health and evade are dashes, not zero-valued statistics. */
  hasNoStats?: boolean
  /** Original code of a player card represented by a face-down enemy. */
  originalCardCode?: CardCode
  /** Entra en juego con esta perdición (Zealot). */
  startingDoom?: number
  /** No hace ataques de oportunidad. */
  noOpportunityAttacks?: boolean
  cannotBeEvaded?: boolean
  kind: 'enemy'
  code: CardCode
  name: string
  traits?: string[]
  prey?: Prey
  fight: number
  health: number
  healthPerInvestigator?: boolean
  evade: number
  /** Daño y horror que inflige su ataque. */
  damage: number
  horror: number
  keywords: EnemyKeyword[]
  victory?: number
  /** Instrucciones de aparición: localización concreta. Sin ellas aparece enfrentado a quien lo robó. */
  spawnAt?: LocationId
  spawnFarthestEmpty?: boolean
}

export interface Enemy extends EnemyCard {
  /** Bounties placed on it (Tony Morgan). */
  bounties?: number
  /** Resources placed on it as evidence (Darrell's Kodak). */
  evidence?: number
  leylines?: number
  /** Keys placed on this enemy (Reawakened Elder Thing). */
  keys?: ChaosToken[]
  /** Investigadores a los que no atacará esta ronda. */
  spares?: { investigator: InvestigatorId; round: number }[]
  /** Keywords gained until the end of the tagged round (Pay Your Dues: aloof). */
  roundKeywords?: { keyword: EnemyKeyword; round: number }[]
  /** Perdición sobre el enemigo (cuenta para el plan). */
  doom?: number
  /** Recursos puestos como "pistas" del códex (Smoke and Mirrors). */
  leads?: number
  /** Pistas sobre el enemigo (Agente de Arkham, Espectro vengativo). */
  clues?: number
  id: EnemyId
  maxHealth: number
  damageTaken: number
  location: LocationId
  engagedWith: InvestigatorId | null
  exhausted: boolean
  /** Debilidad de un jugador: al salir del juego va a su pila de descartes. */
  owner?: InvestigatorId
  /** Printed text removed until the phase ends, kept here to give it back (Mind Wipe). */
  /** Only in previews of abilities that ignore this keyword. */
  ignoresAloof?: boolean
  blankedText?: {
    keywords: EnemyKeyword[]
    prey?: Prey
    victory?: number
    cannotBeEvaded?: boolean
    noOpportunityAttacks?: boolean
    damage: number
    horror: number
  }
  /** It does not ready with the effect being resolved (Bind Monster). */
  staysBound?: boolean
  /** No se prepara en la próxima fase de mantenimiento. */
  stayExhausted?: boolean
  /** Ronda en la que se movió por Cazador o Errante (Glotón del manicomio, El organista). */
  huntedRound?: number
  /** Ronda en cuya fase de enemigos no ataca (El organista, Byakhee veloz). */
  noAttackRound?: number
  noAttackAnyPhaseRound?: number
  /** Temporary modifiers from player cards (lot 136), each with its duration. */
  modifiers?: EnemyModifier[]
}

/**
 * RR Lasting effects on an enemy (Anatomical Diagrams, Expose Weakness, Wither, Ofuda). The
 * duration is stamped when it is created: until the end of the round, the phase, the active
 * investigator's turn, or the next attack performed against the enemy this phase.
 */
export interface EnemyModifier {
  /** Skill value of anyone fighting, evading or parleying with it (Eyes of Valusia). */
  skillBonus?: number
  cannotTakeDamage?: boolean
  cannotDamageBy?: InvestigatorId
  cannotEngage?: InvestigatorId
  nextDamage?: number
  source: CardCode
  until: 'round' | 'phase' | 'turn' | 'nextAttack'
  round: number
  phase?: Phase
  /** Turn number (turnStartedAt) and investigator, for `turn`. */
  turn?: number
  investigator?: InvestigatorId
  fight?: number
  evade?: number
  health?: number
  /** Treat the fight value as this (Expose Weakness 3). */
  fightSetTo?: number
  /** These reductions cannot lower the value below this (Wither: 1). */
  minimum?: number
  loses?: EnemyKeyword[]
}

/** `hidden`: Oculto (El camino a Carcosa), se añade en secreto a la mano. */
export type TreacheryKeyword = 'peril' | 'surge' | 'hidden'

export interface TreacheryCard {
  /** Player event carried in the encounter deck. Resolves its own revelation instead of entering play. */
  bondedOwner?: InvestigatorId
  kind: 'treachery'
  code: CardCode
  name: string
  traits?: string[]
  keywords: TreacheryKeyword[]
}

export interface EncounterLocationCard extends Omit<LocationCard, 'id'> {
  kind: 'location'
  code: CardCode
  traits?: string[]
  keywords: 'surge'[]
}
export type EncounterCard = EnemyCard | TreacheryCard | EncounterLocationCard

export type TreacheryPlacement =
  /** Recién robada, resolviendo su revelación. */
  | { type: 'limbo' }
  | { type: 'threatArea'; investigator: InvestigatorId }
  | { type: 'location'; location: LocationId }
  /** Vinculada a un enemigo: se descarta cuando el enemigo abandona el juego. */
  | { type: 'enemy'; enemy: EnemyId }
  /** En juego junto al mazo de Plan o de Acto (Un público difícil, Cieno e impurezas). */
  | { type: 'agenda'; code?: CardCode }
  | { type: 'act'; code: CardCode }

export interface Treachery extends TreacheryCard {
  /** Resources placed on it as evidence (Darrell's Kodak). */
  evidence?: number
  /** Printed text is blank through this round, retaining traits and physical placement. */
  blankedUntilRound?: number
  physicalCopy?: { id: string; code: CardCode }
  abilityState?: Record<string, string | number | boolean>
  id: TreacheryId
  placement: TreacheryPlacement
  /** Debilidad de un jugador: al descartarse va a su pila de descartes. */
  owner?: InvestigatorId
  /** Su efecto de revelación se ha cancelado. */
  canceled?: boolean
  tekeliliToDeckBottom?: boolean
  /** Fichas (de daño u otras) colocadas sobre la carta. */
  tokens?: number
  /** Pistas y horror sobre la carta (Cerebro extraído). */
  clues?: number
  horror?: number
  /**
   * Oculto (El camino a Carcosa): está en secreto en la mano de su investigador. Se
   * trata como si estuviera en su zona de amenaza y cuenta para el tamaño de mano.
   */
  hidden?: boolean
}

export interface Agenda {
  /** Código de carta, para buscar su comportamiento (efecto al avanzar, habilidades). */
  code?: CardCode
  name: string
  /** null: this agenda has no printed doom threshold. */
  doomThreshold: number | null
}

/** Mazo de Plan: el principal (`agendas`) o el segundo (`secondAgenda`). */
export type AgendaDeck = 'first' | 'second'

export interface SecondAgendaDeck {
  agendas: Agenda[]
  index: number
  doom: number
}

export interface Act {
  code?: CardCode
  name: string
  clueThreshold: number
  cluesPerInvestigator: boolean
  /**
   * `anytime`: los investigadores pueden gastar las pistas durante cualquier turno.
   * `endOfRound`: "Objetivo – Al final de la ronda, los investigadores pueden gastar…".
   * `objective`: avanza al cumplirse la condición de su comportamiento (`objectiveMet`).
   */
  advanceTiming: 'anytime' | 'endOfRound' | 'objective'
  /** Solo pueden gastar pistas los investigadores en esta localización. */
  cluesAtLocation?: LocationId
}

/** Datos de una localización (en juego o apartada). */
export interface LocationCard {
  /** Posición en la mesa (columna, fila). */
  position?: [number, number]
  /** Símbolo y conexiones por símbolo (si se dan, las conexiones se calculan con ellos). */
  symbol?: string
  connectsTo?: string[]
  /** Símbolo y conexiones de la cara sin revelar, si son distintos. */
  unrevealed?: { symbol: string; connectsTo: string[] }
  /** Mientras no está revelada, entrar cuesta estas pistas por investigador, en grupo. */
  enterCost?: number
  enterCostAtOrigin?: boolean
  /** Acciones adicionales que cuesta investigar aquí (Waterfront District). */
  investigateExtraActions?: number
  /** Coste adicional de entrar sin revelar: recibir este horror (Lantern Chamber). */
  enterHorror?: number
  /** Cartas de encuentro boca abajo debajo de la localización (Smoke and Mirrors). */
  beneath?: EncounterCard[]
  /** Nombre de la cara sin revelar, si es distinto (Puerta del vestíbulo). */
  unrevealedName?: string
  id: LocationId
  name: string
  shroud: number
  clueValue: number
  cluesPerInvestigator: boolean
  connections: LocationId[]
  victory?: number
}

// ---------------------------------------------------------------------------
// Habilidades activadas
// ---------------------------------------------------------------------------

export interface AbilityLimit {
  per: 'turn' | 'round' | 'game' | 'phase'
  /** Maximum uses in the period; defaults to one. */
  max?: number
  /** Límite de grupo (compartido por todos los investigadores). */
  group?: boolean
}

/**
 * Una habilidad que un investigador puede activar ahora mismo. La generan los
 * comportamientos de las cartas (ver content.ts) cada vez que se abre su menú.
 */
export interface AbilityOption {
  /** Printed action designator, when the ability performs a named action. */
  actionKind?: ActionName
  /** Identificador único de la habilidad (para los límites de uso). */
  key: string
  /** Clave i18n y parámetros de la etiqueta. */
  label: string
  params?: LabelParams
  /** Acciones que cuesta (0 = rápida). */
  actions: number
  /** Parlamento y retirarse no provocan ataques de oportunidad. */
  provokes: boolean
  /** Es una habilidad de negociar (costes adicionales como ¿Qué has hecho?). */
  parley?: boolean
  limit?: AbilityLimit
  /** Non-action costs are paid before attacks of opportunity and effects. */
  costs?: Message[]
  playFromDiscard?: { code: CardCode; discount: number }
  then: Message[]
  /** Elemento de la mesa al que se refiere (para elegirlo con un clic). */
  target?: ChoiceTarget
}

/** Una reacción (o habilidad rápida) que un investigador puede usar ahora. */
export interface ReactionOption {
  key: string
  investigator: InvestigatorId
  label: string
  params?: LabelParams
  limit?: AbilityLimit
  target?: ChoiceTarget
  then: Message[]
}

/** Entrada del registro de partida: clave i18n y parámetros. */
export interface LogEntry {
  key: string
  params?: LabelParams
  round: number
}

export interface AbilityUse {
  phase?: Phase
  key: string
  investigator: InvestigatorId
  round: number
  /** Position of the latest turn-begins event, for per-turn limits. */
  turn?: number
}

// ---------------------------------------------------------------------------
// Cartas de jugador
// ---------------------------------------------------------------------------

export type AssetId = string
export type SlotType = 'hand' | 'arcane' | 'accessory' | 'body' | 'ally' | 'head' | 'tarot'
export type SkillIcon = SkillType | 'wild'

/** Datos de una carta de jugador (sin texto). */
/** Opción de construcción de mazo del reverso de un investigador. */
export interface DeckOption {
  minLevel?: number
  /** Optional printed card type restriction, e.g. Innate skills. */
  type?: PlayerCardDef['type']
  /** Cards with this printed use type (Akachi: charges). */
  uses?: string
  /** These cards also qualify, by their printed text (Michael McGlen: names Firearm). */
  codes?: string[]
  /** Printed card types, when more than one qualifies (secondary class: event, skill). */
  types?: PlayerCardDef['type'][]
  /** At most this many cards may rely on this option (Bob Jenkins: 5 level 0 Rogue). */
  limit?: number
  /** Every card relying on this option belongs to one chosen class of `classes`. */
  oneClass?: boolean
  /** Every card relying on this option belongs to one of this many chosen `classes` (Charlie Kane). */
  chosenClasses?: number
  /** The option only covers one trait of `traits`, chosen for the deck (Marion Tavares). */
  oneTrait?: boolean
  /** Empty: any class, when the option is defined by traits. */
  classes: string[]
  maxLevel: number
  /** The card must also have one of these traits (Father Mateo: Blessed cards level 0–3). */
  traits?: string[]
}

/** Opción de construcción que añade una carta (Collector: "un apoyo Relic o Charm…"). */
export interface ExtraDeckOption {
  type?: PlayerCardDef['type']
  /** Debe tener alguno de estos rasgos. */
  traits: string[]
  maxLevel: number
  /** Cuántas cartas permite. */
  count: number
}

/** Printed characteristics changed by a completed customization option. */
export interface CustomizationEffect {
  cost?: number
  health?: number
  sanity?: number
  uses?: number
  deckLimit?: number
  traits?: string[]
  /** Slots it takes up instead of the printed ones. */
  slots?: SlotType[]
  /** The slot recorded on the sheet is no longer taken up. */
  freesChosenSlot?: boolean
  fast?: boolean
  anyFastWindow?: boolean
  /** Playing it does not provoke attacks of opportunity. */
  quietPlay?: boolean
}

export interface PlayerCardDef {
  victory?: number
  /** Printed subtitle distinguishes mechanically different researched upgrades sharing a title. */
  subname?: string
  /** Upgrade sheet: stable option id -> number of experience checkboxes required. */
  customizable?: Record<string, number>
  /** What each completed option of the sheet changes on the card itself. */
  customizationEffects?: Record<string, CustomizationEffect>
  code: CardCode
  name: string
  /** Investigadores: tamaño del mazo, opciones de construcción y cartas exclusivas. */
  deckSize?: number
  skills?: Record<SkillType, number>
  elderSignModifier?: number
  deckOptions?: DeckOption[]
  excludedDeckTraits?: string[]
  offClassLevelZeroLimit?: number
  /** Classes those other level 0 cards may belong to (Marie Lambeau: Seeker and/or Survivor). */
  offClassLevelZeroClasses?: string[]
  /** Experience added when a campaign begins (Father Mateo: 5). */
  bonusExperience?: number
  /** "Al menos `min` cartas de cada una de `count` clases distintas" (Lola Hayes). */
  classMinimum?: { classes: string[]; count: number; min: number }
  /** Cartas exclusivas; un código repetido exige esas copias (Lola Hayes: 2 y 2). */
  signatures?: CardCode[]
  type: 'investigator' | 'asset' | 'event' | 'skill' | 'treachery' | 'enemy'
  class: string
  /** Printed factions for multiclass cards; class remains the primary faction. */
  classes?: string[]
  traits: string[]
  cost?: number
  /** Printed X with a value defined by the card rather than chosen by its controller. */
  printedCostX?: boolean
  xp?: number
  icons?: Partial<Record<SkillIcon, number>>
  slots?: SlotType[]
  health?: number
  sanity?: number
  /** Palabra clave "Rápido": se juega sin gastar acción. */
  fast?: boolean
  /** `unprinted`: gets them by its effects, without "Uses (type)" (Eyes of Valusia). */
  uses?: { count: number; type: string; unprinted?: boolean }
  /** "Máximo 1 comprometida por prueba de habilidad". */
  commitLimit?: number
  weakness?: string
  /** Basic weaknesses: "Campaign Mode only", "Multiplayer only", "[class] investigator only". */
  weaknessOnly?: { campaign?: boolean; multiplayer?: boolean; class?: string }
  /** Becoming the bearer of this weakness gives this much experience (Offer You Cannot Refuse). */
  bearerExperience?: number
  unique?: boolean
  /** Recompensa: solo si se ha ganado y solo al crear el mazo. */
  reward?: boolean
  /** Story status is independent of printed traits. */
  story?: boolean
  /** Máximo de copias en un mazo (2 si no se indica). */
  deckLimit?: number
  /** Exceptional: costs twice its level in experience; one copy per deck (by title). */
  exceptional?: boolean
  /** Myriad: three copies by title, with additional purchases at the same level free. */
  myriad?: boolean
  /** Cartas de mazo adicionales (Collector: +5). */
  deckSizeBonus?: number
  extraDeckOption?: ExtraDeckOption
  /** RR Bonded: product copies set aside out of play when the deck includes this card. */
  bonded?: { code: CardCode; count: number }[]
  /** Bonded card: never part of a deck; it starts the game set aside, out of play. */
  bondedCard?: boolean
}

/** Dónde está un apoyo sin dueño. */
export type AssetPlacement =
  { type: 'location'; location: LocationId } | { type: 'enemy'; enemy: EnemyId }

export type PlacedAssetId = string

/** Apoyo sin dueño en juego: en una localización o vinculado a un enemigo. */
export interface PlacedAsset {
  id: PlacedAssetId
  code: CardCode
  name: string
  placement: AssetPlacement
  /** Boca abajo (Invitado hechizado). */
  faceDown?: boolean
  exhausted: boolean
  damage: number
  horror: number
  doom?: number
  /** Uses survive control changes and spellbinding, including zero. */
  uses?: number
  /** Pistas sobre el apoyo (Transeúntes de El Último Rey). */
  clues?: number
  /** Card of an investigator's deck: it returns to its owner when it leaves play. */
  originalOwner?: InvestigatorId
  upgrades?: NonNullable<Asset['upgrades']>
}

/** Player event attached to a location (Traps); its owner keeps control (RR Attach To). */
export interface LocationAttachment {
  physicalCopy?: { id: string; code: CardCode }
  id: string
  code: CardCode
  owner: InvestigatorId
  location: LocationId
  exhausted: boolean
  /** Resources on it, as leads (Breach the Door). */
  resources?: number
}

/** Carta de Historia en juego junto al acto (facción aliada, rival…). */
export interface StoryCardInPlay {
  code: CardCode
  name: string
  clues: number
  horror?: number
  /** Daño y estado de un enemigo representado como carta junto al acto (Hastur). */
  damage?: number
  health?: number
  exhausted?: boolean
}

export interface Asset {
  physicalCopy?: { id: string; code: CardCode }
  flexibleSlot?: SlotType
  /** Physical face-down cards, out of play; their owners survive host/control changes. */
  storedCards?: { code: CardCode; owner: InvestigatorId }[]
  /** Treachery attached to this card ("Fool me once..."); it leaves play with it. */
  attachedTreachery?: Treachery
  /** Its departure is being resolved: the reaction to it does not open again. */
  leaving?: boolean
  /** Card it is treated as while an ability resolves (True Magick). */
  actsAs?: CardCode
  /** Not in play: it only lends its ability while that ability resolves. */
  virtual?: boolean
  /** Location this asset is attached to, still under its controller's control (Skeleton Key). */
  atLocation?: LocationId
  /** Enemies facedown beneath this asset, out of play (Binder's Jar). */
  enemiesBeneath?: (EnemyCard & { owner?: InvestigatorId })[]
  /** Card protected by this one, without any other relation between them (Spectral Shield). */
  shieldOf?: { type: 'investigator' | 'asset'; id: string }
  /** Face-up attachment: this asset remains in play and under its controller's control. */
  attachedTo?: AssetId
  /** Serializable choices that belong to this physical player card instance. */
  abilityState?: Record<string, string | number | boolean>
  /** Identity in the expedition log, independent of the card's printed version. */
  expeditionPartner?: ExpeditionPartner
  enteredAtTurn?: number
  /** Current form of a transforming asset, reset when it leaves play. */
  form?: string
  /** Printed upgrades retain their owner's sheet when control changes. */
  customization?: Record<string, number>
  /** Player events attached to this instance; owner is retained on control changes. */
  upgrades?: {
    physicalCopy?: { id: string; code: CardCode }
    code: CardCode
    owner: InvestigatorId
    exhausted?: boolean
    uses?: number
    /** Purchased checkboxes of its owner's copy. */
    customization?: Record<string, number>
  }[]
  /** Skill bonus for the next fight using this asset this turn (Iron Sights). */
  nextFightBonus?: number
  originalOwner?: InvestigatorId
  /** Perdición sobre el apoyo (cuenta para el plan). */
  doom?: number
  /** No ocupa ranura (Dr. Henry Armitage en Smoke and Mirrors). */
  noSlot?: boolean
  id: AssetId
  code: CardCode
  owner: InvestigatorId
  exhausted: boolean
  damage: number
  horror: number
  /** Usos restantes (munición, cargas, suministros…). */
  uses: number
  /** Pistas sobre el apoyo (Apoyos Indicio de Asesinato en el hotel Excelsior). */
  clues?: number
}

// ---------------------------------------------------------------------------
// Pruebas de habilidad
// ---------------------------------------------------------------------------

export type SkillTestKind =
  | {
      type: 'investigate'
      additionalLocations?: LocationId[]
      selectedShroud?: number
      location: LocationId
      extraClues?: number
      /** Replace only the basic clue, retaining additional clues from committed cards. */
      baseClues?: number
      replaceClue?: boolean
      onSuccess?: Message[]
      /** Si se supera por al menos `atLeast`. */
      onSuccessBy?: { atLeast: number; then: Message[] }
      onFail?: Message[]
    }
  | {
      type: 'fight'
      enemy: EnemyId
      /** Keywords granted or ignored only for this attack. */
      ignoreRetaliate?: boolean
      forceRetaliate?: boolean
      onFail?: Message[]
      extraDamage?: number
      /** Si tiene éxito no inflige daño, solo `onSuccess` (Tomo de rituales, v. IV). */
      noDamage?: boolean
      onSuccess?: Message[]
      /** Si este ataque derrota al enemigo. */
      onDefeat?: Message[]
      /** +1 daño por cada punto por el que se supera, hasta este máximo (Winchester). */
      bonusPerSuccess?: number
      /** Al fallar contra un enemigo enfrentado con otro: 1 daño por punto fallado, hasta este máximo. */
      failDamagePerPoint?: number
      damageIfNoResources?: number
      /** Extra damage against an enemy not engaged with the attacker (Marksmanship). */
      damageUnlessEngaged?: number
      damageFromClues?: number
      /** Extra damage only when the successful attack reaches this margin. */
      damageIfSuccessBy?: { atLeast: number; amount: number }
      /** Instead of the standard damage, 1 per point succeeded by (minimum 1). */
      damagePerSuccess?: { max: number }
      /** Extra damage if any of these tokens was revealed during the attack. */
      damageIfTokens?: { tokens: ChaosToken[]; amount: number }
    }
  | {
      type: 'evade'
      enemy: EnemyId
      /** Part of the evasion itself, before the reactions to it (Transmogrify). */
      onEvaded?: Message[]
      onSuccess?: Message[]
      onFail?: Message[]
      doNotExhaust?: boolean
      doNotDisengage?: boolean
    }
  | {
      /** Prueba exigida por un efecto (traición, plan…). */
      type: 'effect'
      /** Nombre de la carta que la provoca, para mostrarlo. */
      source: string
      onSuccess: Message[]
      onFail: Message[]
      /** Se repite una vez por cada punto por el que se falla. */
      onFailEach: Message[]
      /** Se repite una vez por cada punto por el que se supera (antes de `onSuccess`). */
      onSuccessEach?: Message[]
    }

/**
 * "Reveal N chaos tokens instead of 1. Choose 1 of those tokens to resolve, and ignore the
 * rest" (Grotesque Statue), optionally preferring some faces (Dark Prophecy), or "reveal
 * tokens until a symbol is revealed" (Katarina Sojka).
 */
export interface TokenRevealReplacement {
  /** Logical reveals to keep; a nested child may itself resolve several tokens. */
  resolve?: number
  investigator: InvestigatorId
  reveal: number
  prefer?: ChaosToken[]
  untilSymbol?: boolean
  /** Search the bag for this token and resolve it instead (Book of Living Myths). */
  search?: ChaosToken
  /** Card whose effect made the choice (Breath of the Sleeper checks its own choice). */
  source?: string
  nested?: Record<number, TokenRevealReplacement>
}

/** A predeclared tree of reveal-one replacements; choices are made after all leaves are drawn. */
export type TokenRevealTree =
  | { token: ChaosToken }
  | {
      children: TokenRevealTree[]
      prefer?: ChaosToken[]
      selected?: number
      selectedMany?: number[]
      resolve?: number
      ignored: ChaosToken[]
    }

/** Card a chaos token is sealed on; a committed skill card holds it until the test ends. */
export type SealHolder =
  | { type: 'investigator'; id: InvestigatorId }
  | { type: 'asset'; id: AssetId }
  | { type: 'enemy'; id: EnemyId }
  | { type: 'treachery'; id: TreacheryId }
  | { type: 'committed'; code: CardCode; by: InvestigatorId }
  | { type: 'event'; code: CardCode; by: InvestigatorId }

/** Lo que aporta una ficha del caos revelada. */
export interface TokenEffect {
  modifier: number
  /** La ficha cuenta como fallo automático (Queen of Ash, difícil, en el lugar del ritual). */
  autoFail?: boolean
  /** "Revela otra ficha." */
  revealAnother?: boolean
  /** No se revelan más fichas en esta prueba (segunda Helada). */
  stopRevealing?: boolean
  /** Mensajes adicionales si la prueba falla. */
  onFail?: Message[]
  /** Mensajes adicionales si la prueba falla por al menos `atLeast`. */
  onFailBy?: { atLeast: number; then: Message[] }
  /** Mensajes adicionales si la prueba tiene éxito (signo arcano). */
  onSuccess?: Message[]
  /** RR Automatic Success: the test succeeds with a total difficulty of 0 (Wendy Adams). */
  autoSucceed?: boolean
  /** Mensajes si la prueba falla o se supera por menos de `margin`. */
  onSuccessBelow?: { margin: number; then: Message[] }
  /** Se resuelven en cuanto se revela la ficha. */
  immediate?: Message[]
  /** Se resuelven cuando la prueba termina. */
  after?: Message[]
}

export interface SkillTest {
  investigatorCommitResolved?: boolean
  /** ST.2 has closed; cards drawn in the following player window cannot be committed normally. */
  commitWindowClosed?: boolean
  /** Per-test limits belong to this test, even if the granting asset becomes blank. */
  usedAbilities?: string[]
  symbolsAsZero?: boolean
  virtualToken?: ChaosToken
  earlyReveal?: boolean
  earlyRevealDone?: boolean
  revealingEarly?: boolean
  earlyTokens?: NonNullable<SkillTest['revealing']>[]
  revelation?: TreacheryId
  onTreachery?: TreacheryId
  tokenRetries?: number
  afterHeldReveals?: { reverse?: boolean; failOn?: ChaosToken }[]
  tokenConditions?: { key: string; token: ChaosToken; then: Message[] }[]
  successMarginModifier?: number
  nextCommitId?: number
  /** Replaces the normal outcome without changing the kind or success windows. */
  replacementResults?: Message[]
  /** The message that initiated it, to attempt the same test again (Live and Learn). */
  origin?: Extract<Message, { type: 'BeginSkillTest' }>
  /** Granny Orne: the test fails by this much more (or less, if negative). */
  failByModifier?: number
  /** No chaos tokens are revealed: steps 3 and 4 are skipped (Will to Survive, Shed a Light). */
  noTokens?: boolean
  /** A reveal was canceled. A test can finish without a resolved token. */
  canceledReveal?: boolean
  /** A second Frost token stopped further reveals during this test. */
  stopRevealing?: boolean
  /** Complete deferred windows/effects, in order, after this test ends. */
  afterEnd?: Message[]
  /** Restore temporary investigation locations before skillTestEnded reactions. */
  asIfCleanup?: InvestigatorId[]
  /** Replacement base value before modifiers and committed icons. */
  baseSkill?: number
  baseFromShroud?: boolean
  /** True only for the standard fight, evade or investigate action. */
  basicAction?: boolean
  /** Preserve the unmodified difficulty so factors precede committed additive modifiers. */
  transferCombat?: boolean
  baseDifficulty?: number
  difficultyFactor?: number
  ignoredEnemyKeywords?: EnemyKeyword[]
  addedEnemyKeywords?: EnemyKeyword[]
  resultRepetitions?: number
  abilityCounts?: Record<string, number>
  investigator: InvestigatorId
  skill: SkillType | 'resource'
  resourcePoolOf?: InvestigatorId
  difficulty: number
  kind: SkillTestKind
  difficultyReduction?: number
  /** Fichas reveladas (fuera de la bolsa hasta que termina la prueba). */
  /** Modificador del efecto que inició la prueba (p. ej. "+1 [combat] para este ataque"). */
  baseModifier: number
  /** Cartas comprometidas (desde la mano o, con Isabelle, desde la pila de descartes). */
  committed: {
    id?: number
    iconBonus?: Partial<Record<SkillIcon, number>>
    code: CardCode
    by: InvestigatorId
    writtenInStars?: boolean
    fromDiscard?: boolean
    /** Tras la prueba va al fondo del mazo de su dueño (Habitación 245). */
    toDeckBottom?: boolean
    returnToHand?: boolean
    putIntoPlay?: boolean
    /** This physical copy returns at ST.8, retaining its skill effects until then. */
    returnAfterTest?: boolean
    /** Practice Makes Perfect: this exact commitment returns after a successful test. */
    returnAfterSuccess?: boolean
    /** Surprising Find: its Research ability supplied this exact copy. */
    research?: boolean
    /** Copycat: owner of a card committed by another investigator. */
    owner?: InvestigatorId
    wildIcons?: boolean
    /** Exact copy beneath its owner; only ordinary ST.8 disposal is replaced. */
    fromBeneath?: number
    iconMultiplier?: number
  }[]
  /** Apoyo cuya habilidad inició la prueba. */
  source?: AssetId
  sourceSnapshot?: Asset
  /** Event whose resolving effect initiated this test; independent of asset sources. */
  effectSource?: CardCode
  /** Etiquetas de la prueba: "parley", "spell", "scenario"… */
  tags?: string[]
  tokenOnSuccess?: Message[]
  tokenOnSuccessBelow?: { margin: number; then: Message[] }[]
  tokenAfter?: Message[]
  tokens: ChaosToken[]
  /** Sin iconos ni efectos de las cartas de habilidad comprometidas ([tablet] de El Fantasma). */
  skillCardsCanceled?: boolean
  tokenModifier: number
  autoFail: boolean
  tokenOnFail: Message[]
  tokenOnFailBy: { atLeast: number; then: Message[] }[]
  modifiedSkill: number | null
  succeeded: boolean | null
  /** Al revelar, se sacan 2 fichas y este investigador elige cuál resolver (Mask of Silenus). */
  chooseToken?: InvestigatorId
  /** The last "reveal several, resolve one" choice of this test (Eyes of the Dreamer). */
  tokenChoice?: {
    chosen: ChaosToken
    chosenTokens?: ChaosToken[]
    ignored: ChaosToken[]
    source?: string
  }
  /** Revealed by another ability during this test; returned by that ability, outside ST.8. */
  supplementalTokens?: ChaosToken[]
  supplementalFaces?: ChaosToken[]
  supplementalResolvedTokens?: { token: ChaosToken; face: ChaosToken }[]
  /** Fichas sacadas pero ignoradas: vuelven a la bolsa al terminar la prueba. */
  ignoredTokens?: ChaosToken[]
  /** Physical tokens held for another selected reveal, and ones transferred to a seal. */
  pendingTokens?: ChaosToken[]
  sealedTokens?: ChaosToken[]
  /** Physical identity and applied modifier of each resolved token, in reveal order. */
  resolvedTokens?: {
    virtual?: boolean
    token: ChaosToken
    face: ChaosToken
    modifier: number
    modifierIgnored?: boolean
  }[]
  tokenPredictions?: Record<AssetId, ChaosToken>
  /** Only recorded for cards that count canceled/ignored reveals (Confidence). */
  revealCount?: number
  ignoredTokenEffects?: ChaosToken[]
  /** La prueba tiene éxito por 0 pase lo que pase (Scrape By). */
  forcedSuccess?: boolean
  /** RR Automatic Success from a resolved token; automatic failure still prevails. */
  autoSucceed?: boolean
  /** Token held during its "when revealed" window, and what it is treated as. */
  revealing?: {
    virtual?: boolean
    token: ChaosToken
    face: ChaosToken
    reverseModifierOf?: ChaosToken
    /** Taken from the chaos bag, not a sealed or named token (Frost). */
    fromBag?: boolean
    /** Replacement effects, modifier or no further reveal (ReplaceRevealedTokenEffect). */
    effect?: TokenEffect
    modifier?: number
    noRevealAnother?: boolean
  }
  /** Revealed bless/curse tokens that return to the chaos bag instead of the token pool. */
  keepInBag?: ChaosToken[]
  /** Resolved tokens whose modifiers were ignored afterwards (Dawn Star). */
  ignoredModifiers?: ChaosToken[]
  /** Frost tokens revealed from the chaos bag and resolved during this test. */
  frostFromBag?: number
  /** Revealed tokens treated as another symbol; the physical token returns to the bag. */
  treatedAs?: { token: ChaosToken; face: ChaosToken }[]
  /** Solo se puede comprometer la carta superior de la pila de descartes (Habitación 245). */
  commitRule?: 'discardTop'
  /** Resources paid as additional costs to commit cards, by card code ("Watch this!"). */
  commitPayments?: Record<CardCode, number>
}

// ---------------------------------------------------------------------------
// Acciones, mensajes y preguntas
// ---------------------------------------------------------------------------

/** Restrictions on an action explicitly granted by a card, not on ordinary turn actions. */
export type GamePhase = 'mythos' | 'investigation' | 'enemy' | 'upkeep'
export interface AttackSupport {
  investigator: InvestigatorId
  asset: AssetId
  ignoreRetaliate?: boolean
  /** Extra damage if the attacked enemy is not engaged with the attacker. */
  damageUnlessEngaged?: number
}
export interface ImmediateActionRule {
  types?: string[]
  /** The action must not be of any of these types. */
  excludes?: string[]
  basic?: boolean
  /** The action does not provoke attacks of opportunity (Grappling Hook). */
  quiet?: boolean
  asset?: AssetId
  traits?: string[]
  skillBonus?: number
  willpower?: boolean
  /** The action must be performed against this enemy. */
  enemy?: EnemyId
  ignoreAloof?: boolean
  /** Its test uses this skill instead of the one indicated (False Surrender). */
  skill?: SkillType
  /** If its attack succeeds, this is resolved instead of dealing damage (Hold Up). */
  insteadOfDamage?: Message[]
}

export type Action =
  | { kind: 'play'; card: CardCode; as?: CardCode }
  | { kind: 'draw' }
  | { kind: 'resource' }
  | { kind: 'move'; to: LocationId }
  | { kind: 'investigate' }
  | { kind: 'fight'; enemy: EnemyId }
  | { kind: 'evade'; enemy: EnemyId }
  | { kind: 'engage'; enemy: EnemyId }

/**
 * Pasos de las fases (reglamento, "Round Structure"): 1.x mitos, 2.x investigación,
 * 3.x enemigos y 4.x mantenimiento.
 */
export type PhaseStep =
  | 'mythosBegins'
  | 'placeDoom'
  | 'checkDoom'
  | 'drawEncounter'
  | 'mythosEnds'
  | 'investigationBegins'
  | 'turnBegins'
  | 'takeActions'
  | 'turnEnds'
  | 'investigationEnds'
  | 'enemyBegins'
  | 'huntersMove'
  | 'resolveAttacks'
  | 'enemyEnds'
  | 'upkeepBegins'
  | 'resetActions'
  | 'readyExhausted'
  | 'drawAndGainResource'
  | 'checkHandSize'
  | 'upkeepEnds'

/** Todo lo que puede ocurrir en la partida. */
/** `effectController`: investigator controlling the effect that produced it ("you"). */
export type Message = MessageBody & {
  /** Resolving physical event copy; inherited by its effects, not by new card plays. */
  eventCopy?: string
  effectSource?: string
  effectController?: InvestigatorId
  effectAsset?: AssetId
  /** Its replacement window (losses, healing, draws, treachery discards) was already offered. */
  interrupted?: boolean
  /** Paid as a cost: not something an effect causes. */
  asPayment?: boolean
  /** Internal continuation collecting a held reveal replaced by several tokens. */
  outsideBatch?: {
    outside: Extract<Message, { type: 'RevealTokenOutsideTest' }>
    remaining: ChaosToken[]
    faces: (ChaosToken | null)[]
    physical: ChaosToken[]
    ignored: ChaosToken[]
  }
}
type MessageBody =
  | {
      type: 'ResolveChosenTokens'
      drawn?: boolean
      investigator: InvestigatorId
      tokens: ChaosToken[]
      ignored: ChaosToken[]
      source?: string
      outside?: Extract<Message, { type: 'RevealTokenOutsideTest' }>
    }
  | { type: 'SealTestToken'; asset: AssetId; token: ChaosToken }
  | {
      type: 'PutAgendaEvent'
      investigator: InvestigatorId
      code: CardCode
      skill: SkillType
      bonus: number
      from: 'discard' | 'deck'
    }
  | {
      type: 'AdjustLeylines'
      target: { type: 'location' | 'enemy' | 'investigator'; id: string }
      amount: number
    }
  | { type: 'StartTokenGroup'; then: Extract<Message, { type: 'PlayerCardEffect' }> }
  | { type: 'StoreHeldChaosTokens'; group: string; tokens: ChaosToken[] }
  | { type: 'ReturnHeldChaosTokens'; group: string }
  | { type: 'RandomChoice'; choices: Message[][] }
  | { type: 'CycleBondedCat'; investigator: InvestigatorId; shuffled: CardCode; played: CardCode }
  | { type: 'ReplaceEncounterDrawWithPlayerCard'; investigator: InvestigatorId }
  | { type: 'ReplaceTopEncounterDraw'; investigator: InvestigatorId; then: Message[] }
  | {
      type: 'SearchEncounterForSpawn'
      investigator: InvestigatorId
      top: number
      includeDiscard?: boolean
      nonElite?: boolean
      exhausted?: boolean
      then?: Extract<Message, { type: 'PlayerCardEffect' }>
      ifNone?: Message[]
      choice?: { zone: 'deck' | 'discard'; index: number }
    }
  | { type: 'SuppressEngagement'; investigator: InvestigatorId; active: boolean }
  | { type: 'BecomeEthereal'; investigator: InvestigatorId }
  | {
      type: 'AsIfAt'
      investigator: InvestigatorId
      location: LocationId
      then: Message[]
      untilTestEnds?: boolean
    }
  | { type: 'EndAsIfAt'; investigator: InvestigatorId }
  | { type: 'ResumeAsIfAt'; investigator: InvestigatorId }
  | { type: 'RedirectPendingAttack'; enemy: EnemyId; investigator: InvestigatorId; then: Message[] }
  | { type: 'MoveResourcesToUses'; investigator: InvestigatorId; asset: AssetId; amount: number }
  | { type: 'PrimeFightTokenConversion'; investigator: InvestigatorId; code: CardCode }
  | { type: 'EndEventResolution'; code: CardCode }
  /** Play an event that just resolved again, as if it were in hand (Double, Double). */
  | { type: 'ReplayEvent'; investigator: InvestigatorId; code: CardCode; from: 'discard' | 'deck' }
  | {
      type: 'BeginEventCopy'
      discardOwner?: InvestigatorId
      investigator: InvestigatorId
      physical: CardCode
      as: CardCode
      then: Message[]
    }
  | { type: 'CancelScenarioDoom'; code: CardCode }
  | { type: 'EndEventCopy'; id: string }
  | { type: 'ChooseOpeningBeneath'; investigator: InvestigatorId; keep: number; maximum: number }
  | { type: 'DiscardOpeningExcess'; investigator: InvestigatorId; keep: number }
  | { type: 'StoreOpeningBeneath'; investigator: InvestigatorId; code: CardCode }
  | { type: 'ChooseInvestigatorBeneath'; investigator: InvestigatorId; required?: CardCode }
  | { type: 'PlaceInvestigatorBeneath'; investigator: InvestigatorId; code: CardCode }
  | { type: 'DiscardInvestigatorBeneath'; investigator: InvestigatorId }
  /** Place a card facedown beneath its owner, up to `maximum`; `then` only if it was placed. */
  | {
      type: 'StoreBeneath'
      investigator: InvestigatorId
      code: CardCode
      from: 'hand' | 'discard'
      maximum: number
      then?: Message[]
    }
  | { type: 'SwapBeneath'; investigator: InvestigatorId; beneath: CardCode; hand: CardCode }
  /** Result of fighting or evading an enemy hidden in hand (Watcher from Another Dimension). */
  | { type: 'ResolveHandEnemy'; enemy: EnemyId; succeeded: boolean }
  | { type: 'SwapEventBeneath'; investigator: InvestigatorId; code: CardCode }
  | { type: 'DoubleBeneathIcons'; investigator: InvestigatorId }
  | { type: 'DrawInvestigatorBeneath'; investigator: InvestigatorId; index: number }
  | { type: 'RemoveRandomBeneath'; investigator: InvestigatorId; otherwise: Message[] }
  | { type: 'AddCommittedIcon'; commitId: number; icon: SkillIcon }
  /** For the remainder of the round, their events cost less and gain "Draw N cards". */
  | { type: 'GrantEventPerk'; investigator: InvestigatorId; discount: number; draw: number }
  | { type: 'GameBegins' }
  | { type: 'AdjustPendingEnemyDamage'; enemy: EnemyId; amount: number }
  | { type: 'ReducePendingDamage'; investigator: InvestigatorId; damage: number; horror: number }
  | { type: 'GainFightActionsThisTurn'; investigator: InvestigatorId; amount: number }
  | {
      type: 'RoundSkillAddition'
      investigator: InvestigatorId
      from: SkillType
      skills: SkillType[]
      code: CardCode
    }
  | {
      type: 'RoundSkillReplacement'
      investigator: InvestigatorId
      from: SkillType
      to: SkillType
      code: CardCode
    }
  | {
      type: 'RoundSkillBonus'
      investigator: InvestigatorId
      skill: SkillType
      amount: number | 'horror'
      code: CardCode
    }
  | {
      type: 'PhaseSkillBonus'
      investigator: InvestigatorId
      skill: SkillType
      amount: number
      code: CardCode
    }
  | {
      type: 'UntilPhaseSkillBonus'
      investigator: InvestigatorId
      skill: SkillType
      amount: number
      code: CardCode
      phase: Phase
      round: number
    }
  | { type: 'PutCommittedIntoPlay'; investigator: InvestigatorId; index: number; code: CardCode }
  | {
      type: 'PlayerCardEffect'
      code: CardCode
      investigator: InvestigatorId
      step: string
      data?: Record<string, string | number | boolean>
    }
  | { type: 'ApplySkillTestResults'; prepared?: boolean }
  | { type: 'AttachSkillToVictory'; treachery: TreacheryId; commitId: number }
  /** Obligados simultáneos por resolver; el jefe de la investigación elige el orden. */
  | { type: 'OrderForced'; groups: { source: string; then: Message[] }[] }
  | {
      type: 'ResolveCancelableTestResults'
      /** Order successful effects without offering cancellation. */
      ordered?: true
      remaining: { label: string; params?: Record<string, string>; then: Message[] }[]
      cancel?: boolean
    }
  | {
      type: 'ModifySkillTest'
      doNotDisengage?: boolean
      doNotExhaust?: boolean
      onDefeat?: Message[]
      baseSkill?: number
      baseFromShroud?: boolean
      preserveModifier?: boolean
      noTokens?: boolean
      virtualToken?: ChaosToken
      earlyReveal?: boolean
      tokenRetries?: number
      skill?: SkillTest['skill']
      resourcePoolOf?: InvestigatorId
      ignoredEnemyKeywords?: EnemyKeyword[]
      addedEnemyKeywords?: EnemyKeyword[]
      difficultyFactor?: number
      resultRepetitions?: number
      extraDamage?: number
      use?: string
      after?: Message[]
      /** Resolved with the results if the test succeeds (High Roller). */
      onSuccess?: Message[]
      /** Delayed consequences resolved in ST.7 if this test fails (Grisly Totem). */
      onFail?: Message[]
      baseClues?: number
      /** Investigar con éxito no descubre pistas (Pruebas incriminatorias). */
      replaceClue?: boolean
      /** Investigate this location instead (Sixth Sense). */
      investigateLocation?: LocationId
      additionalLocation?: LocationId
      selectedShroud?: number
      transferCombat?: boolean
      useEvade?: boolean
      /** Change the test's base difficulty by this much (Sixth Sense, Wither). */
      difficultyDelta?: number
    }
  | { type: 'SpendAdditionalAction'; investigator: InvestigatorId; then: Message[] }
  | { type: 'EndCurrentTurn'; investigator: InvestigatorId }
  | {
      type: 'TransferResources'
      from: InvestigatorId
      to: InvestigatorId
      amount: number
      connecting?: boolean
    }
  /** Move uses into a resource pool; this is not gaining resources. */
  | { type: 'MoveUsesToResources'; asset: AssetId; investigator: InvestigatorId; amount: number }
  | { type: 'TransferAssets'; transfers: { asset: AssetId; to: InvestigatorId }[] }
  | { type: 'EventToVictory'; investigator: InvestigatorId; code: CardCode; points: number }
  | { type: 'BoonMorrigan'; investigator: InvestigatorId; candidates: CardCode[] }
  | { type: 'BoonWeakness'; investigator: InvestigatorId; candidates: CardCode[] }
  | { type: 'BoonAcceptAutofail' }
  | { type: 'BoonDestiny'; investigator: InvestigatorId }
  | { type: 'BoonKeepCard'; investigator: InvestigatorId; card: CardCode }
  | { type: 'BoonOsiris'; investigator: InvestigatorId }
  | { type: 'Round' }
  /** `opened`: the reactions to its beginning are resolved. */
  | { type: 'MythosPhase'; opened?: boolean }
  | { type: 'BeginMythosEncounterStep' }
  | { type: 'MythosEncounterStep' }
  | { type: 'SkipMythosEncounterStep' }
  | {
      type: 'DealEncounterCards'
      investigator: InvestigatorId
      remaining?: EncounterCard[]
      dealt?: { investigator: InvestigatorId; card: EncounterCard }[]
    }
  | {
      type: 'ShuffleBondedEncounter'
      investigator: InvestigatorId
      code: CardCode
      top: number
      max: number
    }
  /** Empieza un paso de fase: la mesa lo resalta y queda en el registro. */
  | { type: 'Step'; step: PhaseStep; investigator?: InvestigatorId }
  | { type: 'InvestigationPhase'; opened?: boolean }
  | { type: 'EnemyPhase'; opened?: boolean }
  | { type: 'UpkeepPhase' }
  | { type: 'EndOfRound' }
  | { type: 'ChooseNextTurn' }
  | { type: 'BeginTurn'; investigator: InvestigatorId }
  | { type: 'PlayerWindow'; investigator: InvestigatorId }
  | { type: 'InvestigatorFastWindow' }
  | { type: 'EndTurn'; investigator: InvestigatorId; windowResolved?: boolean }
  | { type: 'ExtendTurn'; investigator: InvestigatorId; amount: number; code: CardCode }
  | {
      type: 'TakeAction'
      investigator: InvestigatorId
      action: Action
      /** Paying the card with a test was considered; `paid`: the test succeeded (Trapezohedron). */
      payment?: 'normal' | 'paid'
    }
  /** Until the end of the game, the front of the investigator card is that other one. */
  | { type: 'ReplaceFront'; investigator: InvestigatorId; code: CardCode }
  /** A failed payment: no copies of that card can be played this round. */
  | { type: 'BlockCopies'; investigator: InvestigatorId; code: CardCode }
  /** The current phase does not happen (The Gold Pocket Watch). */
  | { type: 'SkipPhase'; phase: GamePhase }
  | { type: 'RepeatPhase'; phase: GamePhase }
  | { type: 'PhaseEnds'; phase: GamePhase }
  /** Returns the game to the moment before the last action, except for the card and its cost. */
  | { type: 'UndoAction'; investigator: InvestigatorId; code: CardCode; cost: number }
  | { type: 'ClearActionSnapshot' }
  /** Until its ability ends, the asset is treated as that other card (True Magick). */
  | { type: 'ActAs'; asset: AssetId; code?: CardCode }
  /** Tokens of this test that would go to the pool are sealed on the asset (Nephthys). */
  | { type: 'SealRevealedTokens'; asset: AssetId; token: ChaosToken; count: number }
  /** Deliverance: that investigator draws every card of this step, and the next one is skipped. */
  | { type: 'TakeEncounterStep'; investigator: InvestigatorId }
  | {
      type: 'CompleteAction'
      investigator: InvestigatorId
      phase: Phase
      round: number
      /** Tipo de acción completada (para `afterAction` del escenario). */
      kind?: Action['kind'] | 'activate'
      kinds?: string[]
      previous?: string[]
    }
  | { type: 'PerformAction'; investigator: InvestigatorId; action: Action; entryPaid?: boolean }
  /** `basic`: la acción de recurso o el mantenimiento (no es el efecto de una carta). */
  | {
      type: 'GainResources'
      investigator: InvestigatorId
      amount: number
      basic?: boolean
      /** The upkeep phase resources (Dark Horse may decline them). */
      upkeep?: boolean
    }
  | { type: 'ChooseRevealedPile'; index: number; count: number }
  | {
      type: 'DrawCards'
      /** Draw this set-aside card instead of taking the top of the deck. */
      fromPile?: CardCode
      /** The effects for an empty deck were already offered during this draw. */
      emptyDeckOffered?: boolean
      drawnCount?: number
      drawnCards?: CardCode[]
      investigator: InvestigatorId
      amount: number
      revelations?: CardCode[]
      /** All In: count weaknesses in the draw, then shuffle them back unresolved. */
      shuffleWeaknesses?: boolean
      discardTekelili?: boolean
      drawnWeaknesses?: CardCode[]
      named?: string[]
    }
  | { type: 'ShuffleDrawnWeaknesses'; investigator: InvestigatorId; codes: CardCode[] }
  | { type: 'ResolveDrawnRevelations'; investigator: InvestigatorId; cards: CardCode[] }
  | { type: 'ResolvePlayerRevelation'; investigator: InvestigatorId; code: CardCode }
  | { type: 'DiscardResolvedRevelation'; investigator: InvestigatorId; code: CardCode }
  | { type: 'ResolveOpeningRevelations' }
  | { type: 'AfterCurrentSkillTest'; then: Message[] }
  | { type: 'TakeImmediateAction'; investigator: InvestigatorId; rule?: ImmediateActionRule }
  | { type: 'GrantBonusAction'; investigator: InvestigatorId; bonus: number; code: CardCode }
  | { type: 'UseBonusAction'; investigator: InvestigatorId; id: string }
  | { type: 'ImmediateActionWindow'; investigator: InvestigatorId }
  | { type: 'RestoreImmediateAction' }
  | {
      type: 'SetAssetAbilityState'
      asset: AssetId
      values: Record<string, string | number | boolean>
    }
  | {
      type: 'SetInvestigatorAbilityState'
      investigator: InvestigatorId
      values: Record<string, string | number | boolean>
    }
  | { type: 'FlipPlayerAsset'; asset: AssetId; code: CardCode }
  | {
      type: 'SetTreacheryAbilityState'
      treachery: TreacheryId
      values: Record<string, string | number | boolean>
    }
  | { type: 'LoseNextTurnActions'; investigator: InvestigatorId; amount: number }
  // ----- Inicio de la partida (reglamento, "Setup", pasos de los investigadores) -----
  /** El grupo elige al investigador jefe. */
  | { type: 'ChooseLead'; replacement?: boolean }
  | { type: 'SetLead'; investigator: InvestigatorId; replacement?: boolean }
  /** Mano inicial: las debilidades se apartan y se roba otra en su lugar. */
  | {
      type: 'DrawOpeningHand'
      investigator: InvestigatorId
      amount: number
      /** The first draw of the opening hand, not a mulligan. */
      opening?: boolean
      replacementDone?: boolean
    }
  /** Lola Hayes: su papel (una clase o `neutral`). */
  | { type: 'SetRole'; investigator: InvestigatorId; role: string }
  /** Improvisación: hasta el final del turno, la siguiente carta del papel cuesta menos. */
  | { type: 'SetNextRoleDiscount'; investigator: InvestigatorId; amount: number }
  /** Cada investigador hace su mulligan, en orden de jugadores (empezando por el jefe). */
  | { type: 'InvestigatorsMulligan' }
  /** Mulligan: el investigador aparta las cartas que quiera de su mano inicial (una vez). */
  /** `taken`: mulligans already taken, when a card allows more than one. */
  | { type: 'Mulligan'; investigator: InvestigatorId; count?: number; taken?: number }
  | {
      type: 'MulliganCard'
      investigator: InvestigatorId
      card: CardCode
      count: number
      taken?: number
    }
  /** Roba tantas cartas como apartó y baraja las apartadas en el mazo. */
  /** `startingDone`: the Starting card search was offered. */
  | {
      type: 'FinishMulligan'
      investigator: InvestigatorId
      count: number
      startingDone?: boolean
      taken?: number
    }
  | {
      type: 'DiscardFromHand'
      onDiscard?: Message[]
      investigator: InvestigatorId
      card: CardCode
      deferHandReaction?: boolean
    }
  | { type: 'CheckHandSize'; investigator: InvestigatorId; discarded?: CardCode[] }
  /** `checked`: el escenario ya resolvió lo que ocurre al intentar moverse (Vestíbulo). */
  | {
      type: 'MoveTo'
      physicalChecked?: boolean
      afterMove?: Message[]
      /** Swap with this enemy atomically after checking movement restrictions and costs. */
      swapEnemy?: EnemyId
      /** Forced relocation that cannot be cancelled (Another Dimension). */
      unpreventable?: boolean
      encounterEffect?: boolean
      investigator: InvestigatorId
      location: LocationId
      entryPaid?: boolean
      checked?: boolean
      /** Additional movement costs already resolved for individual treacheries. */
      checkedTreacheries?: TreacheryId[]
      /** Lo produce la acción básica de movimiento (Palcos), no el efecto de una carta. */
      moveAction?: boolean
    }
  | { type: 'RevealLocation'; location: LocationId; investigator?: InvestigatorId }
  /** En su localización o en `location`. */
  | {
      type: 'DiscoverClues'
      emptyClueChecked?: AssetId[]
      /** The "when would discover clues" replacement window has already been offered. */
      replacementChecked?: boolean
      investigator: InvestigatorId
      amount: number
      location?: LocationId
      investigating?: boolean
    }
  | {
      type: 'BeginSkillTest'
      afterEnd?: Message[]
      ignoredEnemyKeywords?: EnemyKeyword[]
      sourceSnapshot?: Asset
      trackReveals?: boolean
      autoSuccess?: boolean
      /** The investigator already chose whether to replace the tested skill. */
      skillSelected?: boolean
      baseSkill?: number
      baseFromShroud?: boolean
      basicAction?: boolean
      investigationCostsPaid?: boolean
      investigator: InvestigatorId
      skill: SkillType
      difficulty: number
      kind: SkillTestKind
      modifier?: number
      source?: AssetId
      effectSource?: CardCode
      tags?: string[]
      /** Solo se puede comprometer la carta superior de la pila de descartes (Habitación 245). */
      commitRule?: 'discardTop'
    }
  | {
      type: 'ReduceNextTestDifficulty'
      investigator: InvestigatorId
      amount: number
      phase: Phase
      round: number
    }
  | { type: 'CommitWindow' }
  | { type: 'FinishCommitWindow' }
  | { type: 'ChooseCommitGroup'; investigator: InvestigatorId; cards?: CardCode[] }
  | { type: 'CommitCardGroup'; investigator: InvestigatorId; cards: CardCode[] }
  | { type: 'ReturnCommittedAfterTest'; commitId: number }
  | { type: 'MarkTestAbility'; key: string }
  | {
      type: 'CommitCard'
      markedOccurrence?: number
      /** Internal atomic group size; CommitCardGroup validates the complete selection. */
      groupSize?: number
      /** Isabelle: shuffle the committed card into its owner's deck after the test. */
      shuffleAfter?: boolean
      investigator: InvestigatorId
      code: CardCode
      from?: 'discard' | 'deck'
      fromBeneath?: number
      mandatory?: boolean
      /** Explicit card-effect permission may exceed the ordinary helper allowance. */
      byEffect?: boolean
      toDeckBottom?: boolean
      returnAfterSuccess?: boolean
      returnAfterTest?: boolean
      fromAsset?: AssetId
      fromStored?: { asset: AssetId; index: number }
      research?: boolean
      fromInvestigator?: InvestigatorId
      wildIcons?: boolean
      allowConnecting?: boolean
    }
  | { type: 'DiscardTopAndCommit'; investigator: InvestigatorId }
  | { type: 'MarkTopForTests'; investigator: InvestigatorId }
  | {
      type: 'RevealUntilCommittableSkill'
      investigator: InvestigatorId
      faction: string
      discardOthers?: boolean
    }
  | {
      type: 'ShuffleCardsIntoDeck'
      investigator: InvestigatorId
      cards: CardCode[]
      fromHand?: boolean
      fromDiscard?: boolean
    }
  /**
   * Juega una carta de la mano pagando su coste (menos `discount`). `effect`
   * sustituye al efecto del evento (cuando depende del momento en que se juega).
   */
  | {
      type: 'PlayCard'
      /** Card in another zone, played as if it were in hand and still its owner's. */
      borrowed?: {
        owner: InvestigatorId
        zone: 'hand' | 'market' | 'deck' | 'discard' | 'collection'
        /** Resolved after the play, only if the card was played. */
        then?: Message[]
      }
      borrowId?: string
      inspireToken?: ChaosToken
      copyAs?: CardCode
      copyId?: string
      fastWindow?: boolean
      anyFastWindow?: boolean
      storedPlaySource?: AssetId
      /** Asset whose permission and extra cost allow this play from the discard pile. */
      viaAsset?: AssetId
      /** The player declined that permission and plays another copy. */
      withoutPermission?: boolean
      afterPlay?: AfterPlay
      fromStored?: { asset: AssetId; index: number }
      modifiersResolved?: boolean
      paymentConsidered?: boolean
      consideredModifiers?: AssetId[]
      asFast?: boolean
      skillBonus?: number
      noOpportunity?: boolean
      variant?: number
      discardedCost?: CardCode[]
      discardCostPaid?: boolean
      additionalActionsPaid?: boolean
      investigator: InvestigatorId
      code: CardCode
      /** The asset enters play under this investigator's control (Bob Jenkins). */
      controller?: InvestigatorId
      /** Play the revealed top card of this investigator's deck (Montmartre). */
      fromDeck?: InvestigatorId
      originalOwner?: InvestigatorId
      discount?: number
      effect?: Message[]
      /** Messages between paying the card cost and resolving it (attacks of opportunity). */
      before?: Message[]
      /** Chosen value of a printed X cost (Jenny's Twin .45s). */
      x?: number
      /** Uses spent as resources toward the cost, by asset (Schoffner's Catalogue). */
      usesPayment?: Record<AssetId, number>
      /** Chosen zone when a copy is in hand and another playable from the discard pile. */
      from?: 'hand' | 'discard'
      /** A resolving card effect grants permission to play from this zone. */
      byEffect?: boolean
      /** Play without paying the resource cost (including cost modifiers). */
      noCost?: boolean
      /** An asset played this way enters play with these additional uses (Tommy Muldoon). */
      entryUses?: number
      /** Doom the played asset enters play with (Amina Zidane). */
      entryDoom?: number
    }
  | {
      type: 'ResolvePlayedCard'
      skillBonus?: number
      variant?: number
      discardedCost?: number
      investigator: InvestigatorId
      code: CardCode
      originalOwner?: InvestigatorId
      controller?: InvestigatorId
      /** Its player already chose who controls it (Shrewd Dealings). */
      controllerChosen?: boolean
      effect?: Message[]
      x?: number
      /** It was played from the discard pile (Winging It). */
      fromDiscard?: boolean
      entryUses?: number
      /** Doom the played asset enters play with (Amina Zidane). */
      entryDoom?: number
      /** Resolved as if its player were at this location (Miguel's Knapsack). */
      at?: LocationId
    }
  | {
      type: 'PutAssetIntoPlay'
      /** Playing and controlling an asset may belong to different investigators. */
      playedBy?: InvestigatorId
      attachedTo?: AssetId
      investigator: InvestigatorId
      code: CardCode
      originalOwner?: InvestigatorId
      noSlot?: boolean
      /** Played normally: open the after-play window for this exact instance. */
      played?: boolean
      /** Take the card from its controller's hand first ("put into play from your hand"). */
      fromHand?: boolean
      /** Take this exact code from the named investigator's discard after validating entry. */
      fromDiscard?: InvestigatorId
      /** Fichas con las que entra (al tomar el control de un apoyo colocado). */
      tokens?: Partial<
        Pick<Asset, 'damage' | 'horror' | 'doom' | 'uses' | 'exhausted' | 'upgrades'>
      >
      expeditionPartner?: ExpeditionPartner
      /** Continue with the exact instance id under data.asset, even after entry reactions. */
      onEntered?: Extract<Message, { type: 'PlayerCardEffect' }>
      /** Additional uses it enters play with, on top of its printed uses (Tommy Muldoon). */
      entryUses?: number
      /** Doom the played asset enters play with (Amina Zidane). */
      entryDoom?: number
    }
  /**
   * Move the latest copy of a resolving event from its owner's discard pile and attach it
   * to an enemy, as an owned treachery-like attachment (Restrained). It returns to its
   * owner's discard pile when discarded or when the enemy leaves play.
   */
  | {
      type: 'AttachPlayerCardToEnemy'
      fromCommit?: number
      investigator: InvestigatorId
      code: CardCode
      enemy: EnemyId
      /** Attach this asset from its controller's play area instead (Handcuffs). */
      fromAsset?: AssetId
      /** Move this location attachment onto the enemy instead (Snare Trap). */
      fromLocationAttachment?: string
      /** Attach a bonded copy directly from its owner's set-aside cards. */
      fromSetAside?: boolean
    }
  /** A lasting modifier on an enemy (lot 136); the handler stamps round, phase and turn. */
  | {
      type: 'AddEnemyModifier'
      enemy: EnemyId
      modifier: Omit<EnemyModifier, 'round' | 'phase' | 'turn'>
    }
  // ----- Cartas de Historia en juego y apoyos colocados -----
  | { type: 'PutStoryIntoPlay'; code: CardCode; name: string }
  | { type: 'RemoveStory'; code: CardCode }
  | { type: 'PlaceCluesOnStory'; code: CardCode; investigator: InvestigatorId; amount: number }
  /** Apoyo sin dueño en una localización o vinculado a un enemigo (Invitados, Joya…). */
  | {
      type: 'PlaceAsset'
      code: CardCode
      name: string
      placement: AssetPlacement
      faceDown?: boolean
      exhausted?: boolean
      damage?: number
      horror?: number
      doom?: number
      uses?: number
      clues?: number
    }
  | { type: 'MovePlacedAsset'; placed: PlacedAssetId; placement: AssetPlacement }
  | {
      type: 'TakeControlOfPlaced'
      placed: PlacedAssetId
      investigator: InvestigatorId
      noSlot?: boolean
    }
  /** Un apoyo controlado deja de tener dueño y queda colocado (boca abajo si `faceDown`). */
  | {
      type: 'ReleaseAsset'
      asset: AssetId
      placement: AssetPlacement
      faceDown?: boolean
      /** A player card: its owner and attachments are remembered (Pitchfork). */
      owned?: boolean
    }
  | { type: 'FlipPlacedAsset'; placed: PlacedAssetId }
  | { type: 'RemovePlacedAsset'; placed: PlacedAssetId }
  | {
      type: 'DamagePlacedAsset'
      placed: PlacedAssetId
      damage: number
      horror: number
      deferDefeat?: boolean
    }
  /** Finaliza una asignación conjunta después de colocar ambos tipos de fichas. */
  | { type: 'FinalizeAssignedAssets'; dealt: DamageDealt[] }
  /** Pasa una carta del mazo de escenario a otra zona (lo resuelve el escenario). */
  | { type: 'ScenarioSpecific'; key: string; data?: Record<string, string | number | boolean> }
  | { type: 'SetScenarioMeta'; key: string; value: string | number }
  | { type: 'ConnectLocations'; a: LocationId; b: LocationId }
  /** `defeated`: it leaves play because it was defeated (Cherished Keepsake is exiled). */
  | {
      type: 'DiscardAsset'
      byGameRule?: boolean
      asCost?: boolean
      windowResolved?: boolean
      asset: AssetId
      defeated?: boolean
      onDiscard?: Message[]
      /** An explicit exception printed on this asset to its cannot-leave restriction. */
      byOwnAbility?: boolean
    }
  /** Cambia el velo de una localización hasta el final de la ronda. */
  | { type: 'ModifyShroud'; location: LocationId; amount: number }
  | {
      type: 'TurnShroudModifier'
      investigator: InvestigatorId
      location?: LocationId
      amount: number
    }
  | { type: 'ExhaustAsset'; asset: AssetId }
  | { type: 'ReadyAsset'; asset: AssetId }
  /** `own`: the source of the uses is settled (no uses lent by other assets, Typewriter). */
  | { type: 'SpendUses'; asset: AssetId; amount: number; own?: boolean; forAsset?: AssetId }
  | { type: 'BoostTestFromAsset'; asset: AssetId; amount: number }
  | { type: 'RemoveUses'; asset: AssetId; amount: number }
  | {
      type: 'RefineCard'
      /** Entries recorded because of the new checkbox (traits, card names, skills, a slot). */
      choices?: string[]
      /** Not counted as the only upgrade of the game made by Refine. */
      additional?: true
      investigator: InvestigatorId
      code: CardCode
      option: string
    }
  | { type: 'DiscountNextCard'; investigator: InvestigatorId; amount: number }
  | { type: 'GrantPhaseWildIcon'; investigator: InvestigatorId; card: CardCode }
  | { type: 'SetAssetForm'; asset: AssetId; form: string }
  | { type: 'ReplaceSkillTestResults'; then: Message[] }
  | { type: 'NextAssetFast'; investigator: InvestigatorId }
  | { type: 'RemoveCardFromDiscard'; investigator: InvestigatorId; code: CardCode }
  | { type: 'PlaceCluesOnAsset'; asset: AssetId; amount: number }
  | { type: 'MoveAssetCluesToEnemy'; asset: AssetId; enemy: EnemyId; amount: number }
  | {
      type: 'AssignDamage'
      shieldsDone?: AssetId[]
      deferInvestigator?: boolean
      /** Only assets explicitly accepting direct damage/horror may receive it. */
      direct?: boolean
      killInstead?: boolean
      investigator: InvestigatorId
      damage: number
      horror: number
      assignFirst?: Partial<Record<'damage' | 'horror', string>>
      /** Enemigo cuyo ataque inflige el daño (Vagabundo dimensional). */
      enemy?: EnemyId
      /** Origen que se muestra: nombre de carta o `token:<ficha>`. */
      source?: string
      /** Lo ya asignado a apoyos, para la ventana de "tras infligirle daño u horror". */
      dealt?: DamageDealt[]
      assignmentAssets?: Asset[]
      /** Carta elegida que debe llenarse antes que otra (Bestia de Aldebarán). */
      focus?: AssetId | 'investigator'
    }
  | {
      type: 'ResolveAssetDamageAssignment'
      asset: AssetId
      then: Message
      ifCanceled: Message
      deferDefeat: boolean
      windowResolved?: true
      canceled?: true
    }
  | {
      type: 'ReduceAssignedInvestigatorDamage'
      investigator: InvestigatorId
      damage: number
      horror: number
    }
  | { type: 'CancelAssignedAssetDamage'; asset: AssetId }
  | {
      type: 'DamageAsset'
      asset: AssetId
      damage: number
      horror: number
      deferDefeat?: boolean
      shieldsDone?: AssetId[]
    }
  /** The played event enters play as a card under `controller`'s control. */
  | {
      type: 'PutEventIntoPlay'
      investigator: InvestigatorId
      code: CardCode
      controller?: InvestigatorId
      treachery?: TreacheryId
      shieldOf?: NonNullable<Asset['shieldOf']>
    }
  | { type: 'PayShield'; asset: AssetId }
  /** Ignore the pending loss of cards, resources or actions of this investigator. */
  | { type: 'CancelPendingLoss'; investigator: InvestigatorId }
  | { type: 'AdjustPendingHeal'; damage: number }
  | { type: 'StudyCard'; target: HealTarget; heal: number; damage: number }
  /** Name the card this investigator is about to draw (Foresight). */
  | { type: 'NameCard'; investigator: InvestigatorId; deck: 'player' | 'encounter'; name: string }
  | { type: 'DiscardNamedEncounter'; card: EncounterCard }
  | { type: 'ForeseenCard'; investigator: InvestigatorId; code: CardCode }
  | {
      type: 'AssignHorrorEvenly'
      investigator: InvestigatorId
      remaining: number
      assigned: Record<string, number>
      source?: string
    }
  /**
   * Revela una ficha; con `token`, resuelve esa ficha ya sacada (e ignora `ignored`).
   * `pending`: resolve the token held during its "when revealed" window. `fromBag`: the
   * investigator declined to resolve a sealed token instead (The Codex of Ages).
   */
  | {
      type: 'RevealChaosToken'
      virtual?: boolean
      reverse?: boolean
      failOn?: ChaosToken
      /** Already counted when first revealed (Athena). */
      counted?: boolean
      token?: ChaosToken
      ignored?: ChaosToken
      pending?: boolean
      /** The held token's "after revealing" window was offered (Contingency). */
      afterWindow?: boolean
      fromBag?: boolean
      /** `token` was already taken from the bag (Mask of Silenus, Athena). */
      drawn?: boolean
      /** Search the chaos bag for `token` and reveal it (Nkosi Mabati). */
      search?: boolean
    }
  /**
   * RR: a chaos token revealed outside a skill test by `investigator` (scenario effects,
   * Premonition). Premonition and The Codex of Ages may replace it, "when revealed" reactions
   * may cancel it or treat it as another symbol, and `then` resolves with `data.token` (what
   * it is treated as) and `data.physical`; the token stays in, or returns to, the bag.
   */
  | {
      type: 'RevealTokenOutsideTest'
      /** Keep this token out until the effect returns the whole revealed group. */
      hold?: boolean
      investigator: InvestigatorId
      then: Extract<Message, { type: 'ScenarioSpecific' | 'PlayerCardEffect' }>
      token?: ChaosToken
      pending?: boolean
      fromBag?: boolean
      /** Once-per-ability reactions already used on this reveal (Wendy Adams). */
      used?: string[]
      /** The "when you would reveal" window was already offered for this reveal. */
      offered?: boolean
      /** Other investigators there who were already offered to replace it. */
      askedOthers?: InvestigatorId[]
      /** Tokens revealed with the chosen one and ignored (Grotesque Statue). */
      ignored?: ChaosToken[]
    }
  /** Cancel the held token and return it to the bag (Wendy Adams), and reveal a new one. */
  /** With `toPool`, a canceled bless/curse token returns to the token pool (False Covenant). */
  | { type: 'CancelRevealedToken'; redraw?: boolean; use?: string; toPool?: boolean }
  /**
   * Change how the held token resolves: `effect` replaces its effects (The Black Cat,
   * Beloved), `modifier` replaces only its modifier (Blasphemous Covenant) and
   * `noRevealAnother` stops its "reveal another token" (Ancient Covenant).
   */
  | {
      type: 'ReplaceRevealedTokenEffect'
      effect?: TokenEffect
      modifier?: number
      noRevealAnother?: boolean
    }
  /** These bless/curse tokens revealed in this test return to the chaos bag at ST.8. */
  | { type: 'ReturnTokensToBagAfterTest'; tokens: ChaosToken[] }
  /**
   * Ignore the modifiers of up to `count` resolved tokens of this face (Dawn Star); with
   * `returnToBag`, they also leave the test and return to the chaos bag (Sacred Covenant).
   */
  | {
      type: 'IgnoreRevealedTokenModifiers'
      token: ChaosToken
      count?: number
      returnToBag?: boolean
    }
  /** A card committed to the current test leaves it: removed from the game or exiled. */
  | { type: 'RemoveCommittedCard'; investigator: InvestigatorId; code: CardCode; exile?: boolean }
  /** Flip a coin (Lucky Penny): heads or tails, at random. */
  | { type: 'FlipCoin'; investigator: InvestigatorId; heads: Message[]; tails: Message[] }
  /**
   * Cancel the held token, then reveal tokens until a symbol token: it resolves and the
   * others are ignored (Sacrificial Doll). All of them return to the bag when the test ends.
   */
  | { type: 'RevealUntilSymbolToken'; additional?: number; source?: string }
  | { type: 'IgnoreSkillTestTokens'; tokens: ChaosToken[] }
  | { type: 'TrackSkillTestReveals' }
  | { type: 'NameSkillTestToken'; asset: AssetId; token: ChaosToken }
  /** Return resolved tokens and reveal afresh, retaining commitments and per-test usage. */
  | { type: 'RedrawSkillTestTokens'; use: string }
  /** Cancel the held token and treat it as another symbol (Father Mateo). */
  | { type: 'TreatRevealedTokenAs'; token: ChaosToken; cancel?: boolean }
  /** Discard the asset and resolve its sealed token as if revealed (The Codex of Ages). */
  | {
      type: 'ResolveSealedToken'
      asset: AssetId
      /** Outside a skill test, the reveal it replaces. */
      outside?: Extract<Message, { type: 'RevealTokenOutsideTest' }>
    }
  /** La próxima ficha se revela de dos en dos y se elige una (Mask of Silenus). */
  | { type: 'RevealExtraToken'; investigator: InvestigatorId }
  /** Replaces the next chaos token reveal of the declaring investigator. */
  | { type: 'ReplaceNextTokenReveal'; replacement: TokenRevealReplacement }
  | { type: 'AttachTokenRevealReplacement'; replacement: TokenRevealReplacement; path: number[] }
  | {
      type: 'ChooseTokenRevealTree'
      tree: TokenRevealTree
      investigator: InvestigatorId
      source?: string
      outside?: Extract<Message, { type: 'RevealTokenOutsideTest' }>
    }
  /** Tokens drawn by a replacement: the chooser resolves one and the others are ignored. */
  | {
      type: 'ChooseRevealedToken'
      investigator: InvestigatorId
      tokens: ChaosToken[]
      prefer?: ChaosToken[]
      source?: string
      /** Outside a skill test, the reveal it replaces. */
      outside?: Extract<Message, { type: 'RevealTokenOutsideTest' }>
    }
  | {
      type: 'ResolveChosenToken'
      token: ChaosToken
      ignored: ChaosToken[]
      source?: string
      outside?: Extract<Message, { type: 'RevealTokenOutsideTest' }>
    }
  | { type: 'FinishEarlyReveal' }
  | { type: 'ResolveEarlyTestToken'; held: NonNullable<SkillTest['revealing']> }
  | { type: 'RevelationContext'; treachery: TreacheryId; end?: boolean }
  | { type: 'SkipNextRoundTestTokens'; investigator: InvestigatorId }
  | {
      type: 'IgnoreHeldToken'
      penalty?: { asset: AssetId; tokens: ChaosToken[]; returnToHand?: boolean }
    }
  | { type: 'AddExtraTestToken'; reverse?: boolean; failOn?: ChaosToken }
  | { type: 'WatchTestToken'; key: string; token: ChaosToken; then: Message[] }
  /** La prueba en curso tiene éxito por 0 (Scrape By). */
  | { type: 'ForceSkillTestSuccess'; replaceFailure?: boolean }
  /** La prueba en curso fracasa automáticamente (El juramento inconfesable, [elder_thing]). */
  | { type: 'ForceSkillTestFailure' }
  /** El ataque en curso inflige `amount` daño más (o menos), o ninguno con `none`. */
  | { type: 'AdjustAttackDamage'; amount?: number; none?: boolean }
  /** Cancela los efectos y los iconos de las cartas de habilidad comprometidas. */
  | { type: 'CancelCommittedSkills' }
  /** El enemigo no ataca en la fase de enemigos de esta ronda. */
  | { type: 'EnemySkipsAttacks'; enemy: EnemyId; allPhases?: boolean }
  /** Las demás cartas comprometidas vuelven a la mano de sus dueños (On the Brink). */
  | { type: 'ReturnCommittedToHand'; except: CardCode }
  /** Si en la prueba en curso se ha revelado alguna ficha con símbolo. */
  | { type: 'IfSymbolRevealed'; then: Message[] }
  /**
   * Condition on the current test: margin (negative when failed) and revealed tokens.
   * Every given condition must hold.
   */
  | {
      type: 'IfTestResult'
      atLeast?: number
      below?: number
      exactly?: number
      tokens?: ChaosToken[]
      then: Message[]
    }
  /** Durante la prueba en curso: `then` una vez por cada punto por el que se falla. */
  | { type: 'ForEachPointFailed'; then: Message[] }
  /** Si el enemigo ya no está en juego (lo ha derrotado el ataque). */
  | { type: 'IfEnemyDefeated'; enemy: EnemyId; then: Message[] }
  // ----- Smoke and Mirrors -----
  /**
   * RR "Mythos phase" 1.3: the agenda only advances at the doom check unless the card says
   * it can. `checkAgenda: true` is for those cards; the same applies to assets and investigators.
   */
  | {
      type: 'PlaceDoomOnEnemy'
      doomWindowResolved?: boolean
      enemy: EnemyId
      amount: number
      checkAgenda?: boolean
    }
  /** Pistas (pruebas) sobre un enemigo: recursos de la reserva como "pistas" del códex. */
  | { type: 'AddLead'; enemy: EnemyId }
  /** El enemigo sale del juego y queda debajo del acto. */
  | { type: 'PlaceUnderAct'; enemy: EnemyId }
  /** Roba la carta boca abajo de debajo de una localización. */
  | { type: 'DrawBeneath'; investigator: InvestigatorId; location: LocationId }
  /** Esquivo: tras atacar o ser atacado estando preparado, se aleja y se agota. */
  | { type: 'ElusiveRetreat'; enemy: EnemyId; exhaust?: boolean }
  /** Si el enemigo tiene al menos `atLeast` pistas del códex. */
  | {
      type: 'IfEnemyLeads'
      enemy: EnemyId
      atLeast: number
      then: Message[]
      otherwise?: Message[]
    }
  | { type: 'DiscardTopEncounter'; investigator?: InvestigatorId }
  /** Pistas de la reserva (no de una localización). */
  | { type: 'GainClues'; investigator: InvestigatorId; amount: number }
  /** Una carta de la zona de victoria pasa a estar debajo del acto. */
  | { type: 'VictoryToUnderAct'; code: CardCode; victory: number }
  /** El enemigo se mueve una vez hacia la localización; si se enfrenta, ataca. */
  | { type: 'HuntOnce'; enemy: EnemyId; toward: LocationId; attack?: boolean }
  | { type: 'AddUses'; asset: AssetId; amount: number }
  /** Place this many bounties on an enemy (Tony Morgan). */
  | { type: 'PlaceBounties'; enemy: EnemyId; amount: number }
  | { type: 'AfterParley'; investigator: InvestigatorId; location: LocationId | null }
  /** Place 1 evidence on an enemy or treachery, or move 1 from it to `to`. */
  | { type: 'PlaceEvidence'; on: { type: 'enemy' | 'treachery'; id: string } }
  | { type: 'MoveEvidence'; from: { type: 'enemy' | 'treachery'; id: string }; to: AssetId }
  | { type: 'AttackIfEngaged'; enemy: EnemyId }
  // ----- Queen of Ash -----
  | { type: 'HealEnemy'; enemy: EnemyId; amount: number }
  | { type: 'ExhaustEnemy'; enemy: EnemyId }
  | { type: 'PlaceDoomOnAsset'; asset: AssetId; amount: number; checkAgenda?: boolean }
  | { type: 'SetDoomBecomesDamage' }
  /** El enemigo no atacará a este investigador durante el resto de la ronda. */
  | { type: 'SpareInvestigator'; enemy: EnemyId; investigator: InvestigatorId }
  /** No puede jugar ni comprometer cartas de este tipo durante el resto de la ronda. */
  | { type: 'BlockCardType'; investigator: InvestigatorId; cardType: string }
  /** Descarta de la mano las cartas (no debilidades) de un tipo: todas o una a elegir. */
  | {
      type: 'DiscardCardsOfType'
      trait?: string
      onDiscard?: Message[]
      investigator: InvestigatorId
      cardType: string
      all: boolean
      includeWeaknesses?: boolean
    }
  /** Muertos para la campaña (los que no se retiraron, con `exceptResigned`). */
  /** Con `investigator`, solo ese (Posesión: eliminado y muerto). */
  | { type: 'KillInvestigators'; exceptResigned?: boolean; investigator?: InvestigatorId }
  /** Los investigadores derrotados (no retirados) quedan enloquecidos para la campaña. */
  /** Los derrotados (no retirados) enloquecen; con `all`, todos (Surgen estrellas negras, R3). */
  | { type: 'DriveDefeatedInsane'; all?: boolean }
  | { type: 'DriveInvestigatorInsane'; investigator: InvestigatorId }
  | {
      type: 'ReduceEnemyAttackHorror'
      enemy: EnemyId
      investigator: InvestigatorId
      amount: number
    }
  /** Cambia la carta de un enemigo (otra cara), conservando daño y posición. */
  | { type: 'FlipEnemy'; enemy: EnemyId; card: EnemyCard }
  | { type: 'SetAct'; index: number }
  /** Spawn the specified discarded enemy without drawing or resolving its revelation. */
  | {
      type: 'SpawnEncounterDiscardEnemy'
      code: CardCode
      location: LocationId
      onSpawn?: Extract<Message, { type: 'PlayerCardEffect' }>
    }
  /** Descarta del mazo de encuentros hasta descartar un enemigo, y lo roba. */
  | { type: 'DiscardUntilEnemy'; investigator: InvestigatorId }
  /** Busca en el mazo y el descarte de encuentros un enemigo con el rasgo y lo roba. */
  | {
      type: 'SearchEncounterForTrait'
      investigator: InvestigatorId
      trait: string
      selected?: { zone: 'deck' | 'discard'; index: number }
    }
  | { type: 'LoseActions'; investigator: InvestigatorId; amount: number }
  /** +X skill value for the investigator's next skill test (The Red Clock). */
  | {
      type: 'NextTestBonus'
      investigator: InvestigatorId
      amount: number
      thisTurn?: boolean
      thisPhase?: boolean
      thisRound?: boolean
    }
  | { type: 'TransferUses'; from: AssetId; to: AssetId; amount: number }
  | { type: 'MoveResourcesFromAsset'; asset: AssetId; investigator: InvestigatorId; amount: number }
  | { type: 'ReturnCommittedCard'; index: number }
  | { type: 'MoveResourcesToPool'; investigator: InvestigatorId; amount: number }
  | { type: 'ReverseRevealedTokenModifier' }
  /** One restricted additional action is lost (after the standard ones). */
  | {
      type: 'LoseAdditionalAction'
      investigator: InvestigatorId
      action: 'evade' | 'move' | 'trait' | 'engage'
    }
  /** Additional actions this turn, only during that investigator's turn (André Patel). */
  | { type: 'GainActions'; investigator: InvestigatorId; amount: number }
  /** Additional actions during that investigator's turn this round, now or when it begins. */
  | { type: 'GainTurnActionsThisRound'; investigator: InvestigatorId; amount: number }
  | {
      type: 'NextTurnBenefits'
      investigator: InvestigatorId
      actions: number
      code: CardCode
      skillBonus?: number
      round?: number
    }
  /** Exile from play (`asset`), hand (`from`), or the owner's discard pile by default. */
  | {
      type: 'ExileCard'
      byOwnAbility?: boolean
      from?: 'hand' | 'discard'
      investigator: InvestigatorId
      code: CardCode
      asset?: AssetId
      playedEvent?: boolean
    }
  /** The current investigation discovers more clues, or adds success effects (Shed a Light). */
  | { type: 'AddInvestigationResults'; extraClues?: number; onSuccess?: Message[] }
  /** Granny Orne: the current test fails by this much more (or less, if negative). */
  | { type: 'ModifyFailBy'; amount: number }
  /** RR Automatic Success; before any token is revealed, steps 3 and 4 are skipped. */
  | { type: 'AutoSucceedSkillTest' }
  /** Will to Survive: no chaos tokens for their next skill test this turn. */
  | { type: 'SkipNextTestTokens'; investigator: InvestigatorId }
  | {
      type: 'TurnSkillEffect'
      investigator: InvestigatorId
      noTokens?: boolean
      bases?: Partial<Record<SkillType, number>>
      bonus?: { amount: number; code: CardCode; kinds?: SkillTestKind['type'][]; tags?: string[] }
    }
  /** Place an enemy in play on top (or at the bottom) of the encounter deck (Dumb Luck). */
  | { type: 'PutEnemyOnEncounterDeck'; enemy: EnemyId; bottom?: boolean; shuffle?: boolean }
  /** Attempt the last ended skill test again, without paying its costs (Live and Learn). */
  | { type: 'RepeatSkillTest'; investigator: InvestigatorId; modifier: number }
  /** Elige un enemigo de tu localización al resolverse y le hace daño. */
  | { type: 'ChooseEnemyToDamage'; investigator: InvestigatorId; amount: number }
  /** Cancela el ataque de este enemigo que se está resolviendo (Counterattack). */
  | { type: 'CancelEnemyAttack'; enemy: EnemyId }
  | { type: 'SettleBorrowedPlay'; id: string }
  /** The next attack of that ability is changed by another card (Marksmanship). */
  | ({ type: 'SupportAttack' } & AttackSupport)
  /** The departure of an asset is over: another one opens its reaction again. */
  | { type: 'EndDeparture'; asset: AssetId }
  /** A player's card without controller goes to the discard pile of its owner. */
  | { type: 'DiscardPlacedAsset'; placed: PlacedAssetId }
  | { type: 'RevealToMarket'; investigator: InvestigatorId }
  | {
      type: 'DiscountNextAsset'
      investigator: InvestigatorId
      trait: string
      amount: number
    }
  /** An asset outside of play whose ability is resolved (Pushed to the Limit). */
  | { type: 'BeginVirtualAsset'; asset: Asset }
  | { type: 'EndVirtualAsset'; asset: AssetId }
  | { type: 'BlankEnemyText'; enemy: EnemyId; reduction?: number; effectSource?: CardCode }
  | { type: 'KeepEnemyBound'; enemy: EnemyId }
  | { type: 'SetAsideEnemies'; location: LocationId }
  | { type: 'ReturnSetAsideEnemies' }
  | { type: 'AttachAssetToLocation'; asset: AssetId; location: LocationId | null }
  | { type: 'PlaceEnemyBeneath'; asset: AssetId; enemy: Enemy }
  | { type: 'DiscardEnemyBeneath'; asset: AssetId; index: number }
  | { type: 'InterceptAttacksThisPhase'; investigator: InvestigatorId; code: CardCode }
  | { type: 'ClearAttackHistory'; investigator: InvestigatorId }
  | {
      type: 'ProtectFromAttacks'
      investigator: InvestigatorId
      nonElite: boolean
      untilRoundEnd?: boolean
    }
  | { type: 'AttackFromEncounterDiscard'; index: number; investigator: InvestigatorId }
  | { type: 'AttackWithoutLocation'; card: EnemyCard; investigator: InvestigatorId }
  | { type: 'EndAttackWithoutLocation'; enemy: EnemyId }
  | {
      type: 'ResolveEnemyAttack'
      opportunityProvoker?: InvestigatorId
      interceptedBy?: InvestigatorId
      modifier?: { damage: number; horror: number }
      enemy: EnemyId
      investigator: InvestigatorId
      exhaustAfter: boolean
      /** Another investigator takes all damage and horror from this attack (Retribution). */
      damageTo?: InvestigatorId
      assignFirst?: Partial<Record<'damage' | 'horror', string>>
      redirectDamage?: { target: EnemyId; investigator: InvestigatorId; card: CardCode }
    }
  | {
      type: 'RedirectAttackDamageToEnemy'
      attacker: EnemyId
      target: EnemyId
      investigator: InvestigatorId
      card: CardCode
    }
  /**
   * The pending attack of this enemy deals its damage and horror to `investigator`
   * instead; `then` resolves right after that attack (Retribution).
   */
  | {
      type: 'RedirectEnemyAttackDamage'
      enemy: EnemyId
      investigator: InvestigatorId
      then?: Message[]
    }
  /** Mira las `top` primeras de tu mazo, roba `picks` y el resto va al fondo (Unbridled Knowledge). */
  | {
      type: 'ChooseFromTop'
      investigator: InvestigatorId
      top: number
      picks: number
      arrange?: boolean
    }
  /** `windowResolved`: the "when you would succeed" reactions were offered (Extravagant Ring). */
  | { type: 'ResolveSkillTest'; windowResolved?: boolean; failWindowResolved?: boolean }
  /** The enemy disengages from each investigator (Pay Your Dues). */
  | { type: 'DisengageEnemy'; enemy: EnemyId }
  /** The enemy gains a keyword until the end of the round (Pay Your Dues: aloof). */
  | { type: 'EnemyGainsKeyword'; enemy: EnemyId; keyword: EnemyKeyword }
  /** Adds to (or, negative, takes from) the resources paid to commit a card ("Watch this!"). */
  | { type: 'CommitPayment'; code: CardCode; amount: number }
  | { type: 'EndSkillTest'; prepared?: boolean }
  | { type: 'EngageEnemy'; enemy: EnemyId; investigator: InvestigatorId; windowResolved?: boolean }
  | { type: 'CheckEngagement'; location: LocationId; enemies?: EnemyId[] }
  | {
      type: 'EnemyAttack'
      opportunityProvoker?: InvestigatorId
      interceptedBy?: InvestigatorId
      opportunity?: boolean
      enemy: EnemyId
      investigator: InvestigatorId
      exhaustAfter: boolean
      evenIfExhausted?: boolean
      /** Daño y horror de este ataque que van primero a esos apoyos (Carnevale, plan 3b). */
      assignFirst?: Partial<Record<'damage' | 'horror', string>>
    }
  /** Fase de enemigos: el investigador elige en qué orden le atacan los que quedan. */
  /** `attacked`: enemies that already attacked this investigator in this step. */
  | { type: 'AttacksAgainst'; investigator: InvestigatorId; attacked?: EnemyId[] }
  /** El jefe elige quién gasta la siguiente pista hasta reunir `amount` (acto, grupo). */
  | { type: 'PayGroupClues'; amount: number; from: InvestigatorId[]; recordPayment?: string }
  | {
      type: 'DamageEnemy'
      checked?: boolean
      enemy: EnemyId
      amount: number
      by?: InvestigatorId
      /** Origen del daño, para las cartas que lo reducen (Espectro vengativo). */
      source?: DamageSource
      /** Simultaneous damage: defeat is checked later with CheckEnemyDefeat. */
      deferDefeat?: boolean
    }
  | { type: 'DefeatEnemy'; enemy: EnemyId; by?: InvestigatorId; withoutWindows?: boolean }
  | { type: 'DefeatAllEnemiesWithoutWindows'; by: InvestigatorId }
  | {
      type: 'EvadeEnemy'
      replacementResolved?: boolean
      damageInstead?: { amount: number; code: CardCode }
      onEvaded?: Message[]
      enemy: EnemyId
      by?: InvestigatorId
      doNotExhaust?: boolean
      doNotDisengage?: boolean
    }
  | { type: 'ReadyEnemy'; enemy: EnemyId; boundResolved?: boolean }
  /** Con `enemies`, solo esos enemigos resuelven Cazador y Errante (Sr. Trombly). */
  | { type: 'Predators'; remaining?: EnemyId[] }
  | { type: 'HuntersMove'; enemies?: EnemyId[] }
  | { type: 'MoveHuntingEnemy'; enemy: EnemyId; windowResolved?: boolean }
  | { type: 'EnemiesAttack' }
  /** Enemy phase attacks of a massive enemy against everyone engaged with it. */
  | { type: 'MassiveAttacks'; enemy: EnemyId; attacked?: InvestigatorId[] }
  | { type: 'ReadyAll'; boundResolved?: boolean }
  /** `direct`: solo puede asignarse a la carta de investigador. */
  | {
      type: 'TakeDamage'
      shieldsDone?: AssetId[]
      ownerHorrorMoved?: boolean
      deferInvestigator?: boolean
      assignmentWindowResolved?: boolean
      scenarioChecked?: boolean
      damageWindowResolved?: boolean
      killInstead?: boolean
      investigator: InvestigatorId
      damage: number
      horror: number
      direct?: boolean
      /** Divide this horror effect as evenly as possible among eligible cards. */
      evenly?: boolean
      assignFirst?: Partial<Record<'damage' | 'horror', string>>
      /** Enemigo cuyo ataque inflige el daño. */
      enemy?: EnemyId
      /** Origen que se muestra: nombre de carta o `token:<ficha>`; si falta, se deduce. */
      source?: string
      dealt?: DamageDealt[]
      /** Internal point of an allocation; notify only once for the whole effect. */
      assignmentPart?: boolean
      assignmentAssets?: Asset[]
    }
  | {
      type: 'CheckDefeat'
      investigator: InvestigatorId
      killInstead?: boolean
      windowResolved?: true
    }
  | {
      type: 'EliminateInvestigator'
      investigator: InvestigatorId
      weaknessesDone?: boolean
      assetsDone?: boolean
    }
  /**
   * Perdición en "el plan en curso". Con dos mazos de Plan (Surgen estrellas negras) el
   * jefe elige en cuál, salvo que se indique.
   */
  | { type: 'PlaceDoom'; doomWindowResolved?: boolean; amount: number; agenda?: AgendaDeck }
  /** `windowResolved`: the "agenda would advance" reactions were offered (Mystifying Song). */
  /** `only`: solo ese plan puede avanzar (Surgen estrellas negras). */
  | { type: 'CheckAgenda'; windowResolved?: boolean; only?: AgendaDeck }
  /** Avanza el plan en curso del segundo mazo de Plan. */
  | { type: 'AdvanceSecondAgenda' }
  | { type: 'SecondAgendaAdvanced'; from?: CardCode }
  | { type: 'AdvanceAgenda' }
  | { type: 'OfferActAdvance' }
  /** `paid`: las pistas ya se han pagado. */
  | { type: 'AdvanceAct'; paid?: boolean }
  | { type: 'SpendClues'; investigator: InvestigatorId; amount: number; notified?: boolean }
  | { type: 'MoveControlledClues'; investigator: InvestigatorId; to: ClueHolder; amount: number }
  /** `ifEnemy`: resolved first when the card actually drawn is an enemy (Unaware). */
  | {
      type: 'DrawEncounterCard'
      chooseWith?: string
      investigator: InvestigatorId
      ifEnemy?: Message[]
      gainsSurge?: boolean
      windowResolved?: boolean
      named?: string[]
    }
  | {
      type: 'ResolveEncounterCard'
      chooseWith?: string
      investigator: InvestigatorId
      card: EncounterCard
      exhaustAfterDraw?: boolean
      gainsSurge?: boolean
      fromEncounterDeck?: boolean
      /** Set when only the encounter resolution rules apply, without a draw. */
      withoutDraw?: boolean
      /** It was named before being drawn (Foresight). */
      foreseen?: boolean
      draw?: { id: string; stage: 'after' | 'resolve'; skillBonus?: number }
    }
  | {
      type: 'CancelEncounterDraw'
      draw: string
      destination: 'discard' | 'shuffle'
      /** Maleson cancels the draw itself. Ward and Nine of Rods cancel its effects. */
      replacesDraw?: true
    }
  | {
      type: 'RedirectEncounterDraw'
      draw: string
      investigator: InvestigatorId
      skillBonus?: number
    }
  | { type: 'DrawFromEncounterDiscard'; investigator: InvestigatorId; code: CardCode }
  | {
      type: 'SpawnEnemy'
      engageExhausted?: boolean
      onSpawn?: Extract<Message, { type: 'PlayerCardEffect' }>
      /** Enters exhausted, before engagement and spawn reaction windows. */
      entersExhausted?: boolean
      initialDamage?: number
      card: EnemyCard
      location: LocationId
      engageWith: InvestigatorId | null
      owner?: InvestigatorId
      exhaustAfterSpawn?: boolean
      windowResolved?: boolean
      after?: Message[]
    }
  | {
      type: 'RevealTreachery'
      treachery: TreacheryId
      investigator: InvestigatorId
      skillBonus?: number
    }
  /** `surge`: name of a surging card that already left the revelation. */
  | {
      type: 'AfterRevelation'
      treachery: TreacheryId
      investigator: InvestigatorId
      surge?: string
    }
  | { type: 'GainSurge' }
  | {
      type: 'PlaceTreachery'
      treachery: TreacheryId
      placement: TreacheryPlacement
      /** Oculto: va en secreto a la mano del investigador de la zona de amenaza. */
      hidden?: boolean
    }
  | { type: 'BlankTreacheryForRound'; treachery: TreacheryId }
  /** `own`: lo hace la propia carta (lo único que descarta una carta Oculta). */
  | { type: 'DiscardTreachery'; treachery: TreacheryId; own?: boolean }
  | {
      type: 'DiscardRandomFromHand'
      investigator: InvestigatorId
      amount: number
      nonWeaknessOnly?: boolean
      discarded?: CardCode[]
    }
  | { type: 'LoseResources'; investigator: InvestigatorId; amount: number }
  /** El investigador deja pistas suyas en su localización. */
  | { type: 'PlaceCluesOnLocation'; investigator: InvestigatorId; amount: number }
  | { type: 'Forced'; trigger: Trigger }
  | {
      type: 'UseAbility'
      /** Performed by an effect instead of activated: it opens no activation reactions. */
      performed?: boolean
      baseSkill?: number
      baseFromShroud?: boolean
      /** Original action symbols when a card resolves the ability without taking an action. */
      printedActions?: number
      actionKind?: ActionName
      investigator: InvestigatorId
      key: string
      actions: number
      provokes: boolean
      limit?: AbilityLimit
      costs?: Message[]
      playFromDiscard?: { code: CardCode; discount: number }
      /** A Parley action: parley costs apply and `afterParley` reactions follow. */
      parley?: boolean
      then: Message[]
    }
  | { type: 'CheckActObjective' }
  | { type: 'Log'; key: string; params?: LabelParams }
  /** `from`: plan que avanzó; si su reverso cambió el mazo, no se pasa a la siguiente. */
  | { type: 'AgendaAdvanced'; from?: CardCode }
  | { type: 'ActAdvanced' }
  | { type: 'DiscardEnemy'; enemy: EnemyId }
  | { type: 'MoveEnemy'; enemy: EnemyId; location: LocationId }
  | {
      type: 'PutLocationIntoPlay'
      location: LocationId
      investigator?: InvestigatorId
      /** Espacio de la cuadrícula donde se coloca. */
      position?: [number, number]
    }
  /** Desliza un Lugar (con todo lo que hay en él) a un espacio vacío adyacente. */
  | { type: 'SlideLocation'; location: LocationId; position: [number, number] }
  /** Intercambia el espacio de dos Lugares, con todo lo que hay en ellos. */
  | { type: 'SwapLocations'; a: LocationId; b: LocationId }
  | {
      type: 'PutEncounterLocation'
      card: EncounterLocationCard
      investigator: InvestigatorId
      drawn?: boolean
      moveAfter?: boolean
      resolveRevelation?: boolean
    }
  | {
      type: 'RemoveLocation'
      discardContents?: boolean
      location: LocationId
      checked?: boolean
      shuffleIntoEncounter?: boolean
    }
  | { type: 'PlaceCluesOnLocationFromPool'; location: LocationId; amount: number }
  | { type: 'SpawnSetAsideEnemy'; code: CardCode; location: LocationId; entersExhausted?: boolean }
  /**
   * Saca un enemigo del juego (curado) y lo vuelve a apartar. Con `card` también lo
   * recupera de la zona de victoria, donde solo queda su código.
   */
  | { type: 'SetAsideEnemy'; code: CardCode; card?: EnemyCard }
  | { type: 'PlaceSetAsideTreachery'; code: CardCode; placement: TreacheryPlacement }
  /** Mueve copias apartadas al descarte de encuentros (todas, o `count`). */
  | { type: 'MoveSetAsideToEncounterDiscard'; code: CardCode; count?: number }
  /** Baraja en el mazo de encuentros las cartas apartadas con estos códigos. */
  | { type: 'ShuffleSetAsideIntoEncounter'; codes: CardCode[] }
  /** Every card in the investigator's discard pile is removed from the game (Abandoned and Alone). */
  | { type: 'RemoveDiscardFromGame'; investigator: InvestigatorId }
  /** The card is removed from the game from its owner's discard pile (Mystifying Song). */
  | {
      type: 'RemoveFromDiscard'
      investigator: InvestigatorId
      code: CardCode
      playedEvent?: boolean
    }
  /** Until the end of the phase, the agenda cannot advance by its doom threshold (Mystifying Song). */
  | { type: 'HoldAgenda' }
  /** Descarta las primeras cartas del mazo de un investigador. */
  | {
      type: 'MillDeck'
      investigator: InvestigatorId
      amount: number
      ifDiscarded?: { code: CardCode; then: Message[] }
    }
  /** Return a controlled asset to its original owner's deck and shuffle. */
  | { type: 'ShuffleAssetIntoDeck'; asset: AssetId }
  /** Gastar pistas "como grupo" (de cualquier investigador). */
  | { type: 'SpendGroupClues'; amount: number }
  /** El investigador elige y descarta cartas de su mano. */
  | {
      type: 'ChooseDiscardFromHand'
      investigator: InvestigatorId
      amount: number
      discarded?: CardCode[]
    }
  /** Busca en el mazo y el descarte de encuentros y roba hasta `amount` copias. */
  /** `fromDiscard`: busca solo en la pila de descartes de encuentros. */
  | {
      type: 'SearchAndDrawEncounter'
      investigator: InvestigatorId
      code: CardCode
      amount: number
      fromDiscard?: boolean
    }
  | {
      type: 'Heal'
      investigator: InvestigatorId
      damage: number
      horror: number
      healer?: InvestigatorId
      /** Treacheries healed as points of damage or horror were already discarded. */
      treacheriesHealed?: boolean
    }
  | { type: 'Resign'; investigator: InvestigatorId }
  | { type: 'DefeatInvestigator'; investigator: InvestigatorId }
  /** Fin del escenario. `told`: los textos de resolución ya se mostraron. */
  | {
      type: 'EndScenario'
      outcome: ScenarioOutcome
      told?: boolean
      /** Ya se aplicaron los efectos de "cuando termine la partida" de las debilidades. */
      weaknessesDone?: boolean
    }
  /** Texto de historia para leer; el investigador jefe lo cierra o elige una opción. */
  | { type: 'Story'; entry: StoryEntry; choices?: Choice[] }
  // ----- Registro de campaña -----
  /** `hidden`: only the value is kept, without a line in the list of notes. */
  | { type: 'RecordNote'; note: string; value?: string; hidden?: boolean }
  | { type: 'SetFlexibleSlot'; asset: AssetId; slot: SlotType }
  | { type: 'EndPlaySkillBonus'; id: string }
  | { type: 'AdjustSuccessMargin'; amount: number }
  | { type: 'CrossOutNote'; note: string }
  /** Cada investigador (o solo uno) gana experiencia; con `victory`, más la zona de victoria. */
  | { type: 'EarnExperience'; amount: number; victory?: boolean; investigator?: InvestigatorId }
  /** Trauma para cada investigador (o solo uno). */
  | {
      type: 'SufferTrauma'
      physical?: number
      mental?: number
      investigator?: InvestigatorId
    }
  | { type: 'AddStoryAsset'; investigator: InvestigatorId; code: CardCode }
  /**
   * A weakness leaves its bearer's deck for the rest of the campaign and another one takes its
   * place, also in the campaign deck (Dark Pact, Doomed, Offer You Cannot Refuse).
   */
  | {
      type: 'ReplaceWeakness'
      investigator: InvestigatorId
      from: CardCode
      to: CardCode
      /** Where the new one goes during this game; nowhere once the game is ending. */
      zone?: 'discard' | 'deckBottom'
      /** The old one, if it is resolving as a treachery. */
      treachery?: TreacheryId
    }
  /** Remove from the game every copy (same title) of that card its owner has anywhere. */
  | { type: 'RemoveCopiesFromGame'; investigator: InvestigatorId; code: CardCode }
  /** A weakness enemy is shuffled into its bearer's deck. */
  | { type: 'ShuffleEnemyIntoDeck'; enemy: EnemyId }
  | { type: 'InitializeExpedition' }
  | { type: 'InitializeValley' }
  | { type: 'SetValleyTime'; day: ValleyDay; time: ValleyTime }
  | { type: 'AdvanceValleyTime' }
  /** Sube (positivo) o baja (negativo) casillas; `reset` lo fija en 0. */
  | { type: 'ChangeRelationship'; resident: ValleyResident; amount?: number; reset?: boolean }
  | { type: 'RecordResidentNote'; resident: ValleyResident; note: string; marks?: number }
  | { type: 'CrossOutResident'; resident: ValleyResident }
  | { type: 'SurveyArea'; area: ValleyArea }
  | { type: 'ChooseCodexEntry'; entry: string }
  /** Fatiga de la larga noche: dos fichas numéricas pasan a valer una unidad menos. */
  | { type: 'ValleyFatigue' }
  /** Elección del escenario siguiente al final de un preludio. */
  | { type: 'ChooseValleyRoute'; scenario: string }
  /** Anota lo que conserva el investigador (antes de que termine el preludio). */
  | { type: 'RecordPreludeCarry'; investigator: InvestigatorId; asset?: AssetId; resources: number }
  | { type: 'RecordPreludeDoom'; investigator: InvestigatorId }
  /** Descarta de la mano hasta quedarse con `size` cartas, a su elección. */
  | { type: 'DiscardDownTo'; investigator: InvestigatorId; size: number }
  | {
      type: 'ChooseExpeditionPartners'
      required?: ExpeditionPartner[]
      extraUses?: ExpeditionPartner[]
    }
  | {
      type: 'ChooseExpeditionPartner'
      investigator: InvestigatorId
      required?: ExpeditionPartner[]
      extraUses?: ExpeditionPartner[]
      remaining?: number
    }
  | {
      type: 'SelectExpeditionPartner'
      investigator: InvestigatorId
      partner: ExpeditionPartner
      extraUses?: number
    }
  | {
      type: 'SetExpeditionPartnerStatus'
      partner: ExpeditionPartner
      status: ExpeditionPartnerStatus
    }
  | { type: 'RecordExpeditionCamp'; location: CardCode; shelter: number }
  | { type: 'RecoverExpeditionSupply'; supply: ExpeditionSupply }
  /** Move one key to `on`, from `from` (or from the token pool when omitted). */
  | { type: 'PlaceKey'; key: ChaosToken; on: KeyHolder; from?: KeyHolder }
  /** Spend keys an investigator controls: they leave play and count for experience. */
  | { type: 'SpendKeys'; investigator: InvestigatorId; keys: ChaosToken[] }
  | { type: 'InitializeTekeliliDeck' }
  | {
      type: 'ShuffleTekeliliIntoDeck'
      investigator: InvestigatorId
      amount: number
      includeEliminated?: boolean
      drawInstead?: boolean
      returnToDeck?: boolean
    }
  | { type: 'ReturnTekelili'; treachery: TreacheryId; shuffleIntoDeck?: boolean }
  | { type: 'ReturnTekeliliFromDeck'; investigator: InvestigatorId; code: CardCode; top: number }
  /** `scenarioOnly`: solo para este escenario, sin anotarlas en el registro de campaña. */
  | { type: 'AddChaosTokens'; tokens: ChaosToken[]; scenarioOnly?: boolean }
  /** Return these tokens from the chaos bag to the token pool (those present). */
  | { type: 'RemoveChaosTokens'; tokens: ChaosToken[] }
  /** Coloca (o retira, con valores negativos) horror y perdición en una localización. */
  | {
      type: 'PlaceLocationTokens'
      doomWindowResolved?: boolean
      location: LocationId
      horror?: number
      doom?: number
    }
  | { type: 'EarnReward'; code: CardCode }
  | { type: 'Ask'; investigator: InvestigatorId; question: Question }
  // ----- Cartas de jugador -----
  /** Ventana de reacciones a `trigger` (una por investigador, hasta que pasen). */
  | { type: 'Reactions'; trigger: Trigger; used?: string[]; passed?: InvestigatorId[] }
  | { type: 'SpendResources'; investigator: InvestigatorId; amount: number }
  /** +N al valor de la prueba en curso. */
  | { type: 'BoostSkillTest'; amount: number }
  /** Additive difficulty reduction of the current test, before factors (Flashlight 3). */
  | { type: 'ReduceSkillTestDifficulty'; amount: number }
  | { type: 'CommitFromDiscard'; investigator: InvestigatorId; code: CardCode }
  /** Ventana tras revelar fichas para comprometer cartas que lo permiten. */
  /** `reacted`: the "after the reveal chaos token step" reactions were offered. */
  | { type: 'AfterRevealWindow'; reacted?: boolean }
  | { type: 'CancelRevelation'; treachery: TreacheryId }
  | {
      type: 'PlaceDoomOnInvestigator'
      investigator: InvestigatorId
      amount: number
      checkAgenda?: boolean
    }
  | { type: 'BeginAssetAbility'; asset: AssetId; actions?: number; baseSkill?: number }
  | { type: 'EndAssetAbility'; asset: AssetId }
  | {
      type: 'AttachEventToAsset'
      /** Actual zone holding this resolving event (Wendy's Amulet). */
      from?: 'discard' | 'deck'
      asset: AssetId
      investigator: InvestigatorId
      code: CardCode
      trait: string
      /** Host controlled by any investigator at the player's location. */
      atLocation?: boolean
      /** Limit 1 copy of this title per asset. */
      limitPerAsset?: boolean
    }
  /**
   * Attach the played event (already in its owner's discard pile) to a location. With
   * `limitTrait`, it fails if a card with that trait is already attached there; with
   * `limitTitle`, if a copy of this title is (RR Attach To: then it stays discarded).
   */
  | {
      type: 'AttachEventToLocation'
      investigator: InvestigatorId
      code: CardCode
      location: LocationId
      limitTrait?: string
      limitTitle?: boolean
      /** Resources placed on it as it attaches, as leads (Breach the Door). */
      resources?: number
    }
  | { type: 'ExhaustLocationAttachment'; attachment: string }
  | { type: 'SpendLocationAttachment'; attachment: string; amount: number }
  /** The attached event goes to its owner's discard pile. */
  | { type: 'DiscardLocationAttachment'; attachment: string }
  | { type: 'ReturnLocationAttachment'; attachment: string }
  | { type: 'ShuffleEncounterDeck' }
  | { type: 'MoveResourcesToAsset'; asset: AssetId; amount: number }
  | { type: 'AddNextScenarioResources'; investigator: InvestigatorId; amount: number }
  /** The queued resolution of this played event happens as if its player were at `location`. */
  | { type: 'PlayEventAt'; investigator: InvestigatorId; code: CardCode; location: LocationId }
  /** Ends an "as if you were at" resolution; `location` is where the investigator really is. */
  | { type: 'EndPlayAt'; investigator: InvestigatorId; location: LocationId; at: LocationId }
  /** The asset leaves play without going to a discard pile. */
  | { type: 'RemoveAssetFromGame'; asset: AssetId; leavingResolved?: boolean }
  /** RR Bonded: take set-aside copies (`bonded`: only bonded cards) to hand, deck (shuffled) or play. */
  | {
      type: 'TakeSetAside'
      investigator: InvestigatorId
      code: CardCode
      count: number
      to: 'hand' | 'deck' | 'play' | 'asset'
      bonded?: boolean
      /** `asset`: attach the copies to this asset. */
      asset?: AssetId
      /** `play`: uses it enters play with. */
      uses?: number
    }
  /** Attach a treachery being resolved to an asset, as a stored card. */
  | { type: 'StoreTreachery'; treachery: TreacheryId; asset: AssetId }
  /** Shuffle a card attached to an asset into its owner's deck. */
  | { type: 'ShuffleStoredIntoDeck'; asset: AssetId; index: number }
  /** A drawn or in-play weakness of `investigator` is set aside, out of play. */
  | { type: 'SetAsideWeakness'; investigator: InvestigatorId; code: CardCode; enemy?: EnemyId }
  /** Spawn a set-aside bonded enemy at its owner's location or engaged with an investigator. */
  | { type: 'SpawnBondedEnemy'; investigator: InvestigatorId; code: CardCode; location: LocationId }
  /** Resolve the elder sign effect of the investigator performing the test, revealing nothing. */
  | { type: 'ResolveElderSignEffect' }
  /** "Remember …": a value kept until the end of the game. */
  | { type: 'Remember'; key: string; value: number }
  /** Set aside, out of play, every copy of `codes` in hand, deck and discard, plus `assets`. */
  | {
      type: 'SetAsidePlayerCards'
      investigator: InvestigatorId
      codes: CardCode[]
      assets?: AssetId[]
    }
  /** RR Bonded "swap": a set-aside bonded asset replaces this asset, which is set aside. */
  | { type: 'SwapSetAsideAsset'; asset: AssetId; code: CardCode; moveUses: boolean }
  | { type: 'ExhaustUpgrade'; asset: AssetId; index: number }
  /** The attached event goes to its owner's discard pile. */
  | { type: 'DiscardUpgrade'; asset: AssetId; index: number }
  | { type: 'PrimeNextFight'; asset: AssetId; amount: number }
  | { type: 'ClearNextFight'; asset: AssetId }
  | { type: 'HealAsset'; asset: AssetId; damage: number; horror: number; healer?: InvestigatorId }
  | { type: 'ReturnAssetToHand'; asset: AssetId; onReturn?: Message[] }
  | { type: 'ReturnAssetToDeck'; asset: AssetId }
  /** De la pila de descartes a la mano. */
  | {
      type: 'DiscardToHand'
      investigator: InvestigatorId
      code: CardCode
      playedEvent?: boolean
      drawFound?: boolean
    }
  /**
   * Busca en el mazo (o en las `top` primeras) un apoyo con alguno de los rasgos
   * y lo lleva a la mano o lo juega con descuento; luego baraja.
   */
  | {
      type: 'SearchDeck'
      /** Fixed cards seen by this search, after its Research window. */
      searched?: CardCode[]
      investigator: InvestigatorId
      title?: string
      /** Restrict a trait search to a printed card type (Establish Motive). */
      cardType?: PlayerCardDef['type']
      top?: number
      traits: string[]
      to: 'hand' | 'play' | 'put' | 'tekelili'
      /** Who searches that deck and controls the asset it puts into play (Flare). */
      controller?: InvestigatorId
      /** Resolved only if a card is taken. */
      onFound?: Message[]
      discount?: number
      /** Cualquier carta, no solo apoyos con esos rasgos (Mysterious Grimoire). */
      anyCard?: boolean
      /** Allow weaknesses as choices in an unrestricted card search. */
      includeWeaknesses?: boolean
      /** Match the traits across card types, rather than assets only. */
      anyType?: boolean
      /** A search may fail to find a card even when a match exists. */
      optional?: boolean
      /** The chosen card is drawn, rather than merely added to the hand. */
      drawFound?: boolean
      /** Las debilidades buscadas también se roban. */
      drawWeaknesses?: boolean
      /** Si no se encuentra nada, roba estas cartas (Ye Olde Magick Shoppe). */
      orDraw?: number
    }
  | {
      type: 'TakeFromDeck'
      attachedTo?: AssetId
      fromBottom?: boolean
      investigator: InvestigatorId
      code: CardCode
      to: 'hand' | 'play' | 'put'
      controller?: InvestigatorId
      drawFound?: boolean
      discount?: number
    }
  /** Open one shared Research window, preserving the original searched group. */
  | {
      type: 'BeginDeckSearch'
      investigator: InvestigatorId
      top?: number
      cards?: CardCode[]
      then: Extract<Message, { type: 'SearchDeck' | 'PlayerCardEffect' }>
    }
  | { type: 'DiscardFromDeck'; investigator: InvestigatorId; code: CardCode }
  | {
      type: 'StorePlayerCard'
      asset: AssetId
      investigator: InvestigatorId
      code: CardCode
      from: 'hand' | 'deck' | 'discard'
    }
  | {
      type: 'TakeStoredCard'
      asset: AssetId
      index: number
      investigator: InvestigatorId
      draw?: boolean
    }
  | { type: 'StoreRandomSkills'; asset: AssetId; count: number }
  | { type: 'ShuffleStoredCards'; asset: AssetId }
  | { type: 'MoveStoredToBottom'; asset: AssetId; index: number }
  | { type: 'CheckStoredAsset'; asset: AssetId }
  | { type: 'DrawStoredCards'; asset: AssetId }
  | { type: 'AttachControlledAsset'; asset: AssetId; host: AssetId; swap?: AssetId }
  | { type: 'DetachControlledAsset'; asset: AssetId }
  | { type: 'SpendUpgradeUses'; asset: AssetId; index: number; amount: number }
  /** Draw a chosen group atomically; resolve revelations after returning the searched deck. */
  | { type: 'DrawSearchedCards'; investigator: InvestigatorId; cards: CardCode[] }
  | { type: 'ShuffleDeck'; investigator: InvestigatorId }
  /** Shuffle the resolving event only if its provisional copy is still present. */
  | {
      type: 'ShufflePlayedEvent'
      investigator: InvestigatorId
      code: CardCode
      fromBottom: boolean
    }
  /** Hold looked-at cards in the continuation's serializable data, without drawing/searching. */
  | {
      type: 'InspectDeck'
      investigator?: InvestigatorId
      count: number
      fromBottom?: boolean
      then: Extract<Message, { type: 'PlayerCardEffect' }>
    }
  | {
      type: 'MoveInspectedCard'
      drawer?: InvestigatorId
      /** Draw the selected revealed card rather than merely adding it to hand. */
      drawFound?: boolean
      investigator?: InvestigatorId
      card: CardCode | EncounterCard
      to: 'discard' | 'hand'
    }
  | {
      type: 'ReturnInspectedCards'
      investigator?: InvestigatorId
      top: (CardCode | EncounterCard)[]
      bottom: (CardCode | EncounterCard)[]
    }
  /** Reorder the inspected top cards by physical position; never searches or draws them. */
  | {
      type: 'ReorderDeck'
      investigator?: InvestigatorId
      count: number
      order: number[]
      to?: 'top' | 'bottom' | 'shuffle'
    }
  /** Busca en las primeras cartas del mazo de encuentros un enemigo no Élite y lo roba. */
  | { type: 'SearchEncounterForEnemy'; investigator: InvestigatorId; top: number }
  /**
   * Search the top `top` cards of the encounter deck for an enemy of the investigator's choice,
   * draw it and shuffle the encounter deck (Stalk Prey). `index`: the chosen card.
   */
  | {
      type: 'SearchTopEncounterForEnemy'
      investigator: InvestigatorId
      top: number
      index?: number
    }
  | { type: 'DisengageAll'; investigator: InvestigatorId }
  /** El investigador elige una localización conectada a la que moverse. */
  /** `then`: resolved after moving, not when skipping (The Red Clock: move up to 3 times). */
  | {
      type: 'ChooseMove'
      encounterEffect?: boolean
      investigator: InvestigatorId
      /** Omit the skip option when the card requires movement. */
      mandatory?: boolean
      revealedOnly?: boolean
      range?: number
      then?: Message[]
    }
  | { type: 'AtEndOfTurn'; investigator: InvestigatorId; then: Message[] }
  | { type: 'AtEndOfRound'; then: Message[] }
  | { type: 'RemoveResolvingRevelation'; investigator: InvestigatorId; code: CardCode }
  /**
   * Premonition: sella una ficha al azar de la bolsa. With `token` and `holder`, search the bag
   * for that token and seal it on a card in play (The Codex of Ages, Serpents of Yig).
   */
  | {
      type: 'SealToken'
      investigator: InvestigatorId
      code: CardCode
      token?: ChaosToken
      /** Preferred bag position of `token` (the one just revealed). */
      index?: number
      holder?: SealHolder
    }
  /**
   * RR Seal: release tokens sealed on `holder` (all, or up to `count`, optionally only those
   * matching `token`) to the chaos bag; with `toPool`, bless/curse tokens return to the token
   * pool instead (Shield of Faith, Hallow).
   */
  | {
      type: 'ReleaseSealedTokens'
      holder: SealHolder
      token?: ChaosToken
      count?: number
      toPool?: boolean
    }
  | { type: 'AddTreacheryTokens'; treachery: TreacheryId; amount: number; discardAt?: number }
  /** Saca una debilidad del juego y la baraja en el mazo de su dueño (o de `investigator`). */
  | { type: 'ShuffleTreacheryIntoDeck'; treachery: TreacheryId; investigator?: InvestigatorId }
  /** Una debilidad robada del mazo se resuelve. */
  | {
      type: 'ResolveWeakness'
      investigator: InvestigatorId
      code: CardCode
      tekeliliToDeckBottom?: boolean
    }
  /** El investigador coloca una a una las cartas miradas arriba o abajo de su mazo. */
  | { type: 'ArrangeCards'; investigator: InvestigatorId; cards: CardCode[] }
  | { type: 'PlaceOnDeck'; investigator: InvestigatorId; code: CardCode; where: 'top' | 'bottom' }
  | {
      type: 'MoveDamage'
      from: DamageHolder
      to: DamageHolder
      kind: 'damage' | 'horror'
      by?: InvestigatorId
      /** Part of a larger simultaneous move: the last message checks defeat. */
      deferDefeat?: boolean
    }
  /** A simultaneous allocation; check defeat only after all tokens have moved. */
  | {
      type: 'MoveDamageToAssets'
      investigator: InvestigatorId
      allocation: { asset: AssetId; damage: number; horror: number }[]
      forEachDefeated?: Message[]
    }
  /** El investigador elige uno de sus apoyos con ese rasgo y vuelve a su mano. */
  | { type: 'ReturnAssetWithTrait'; investigator: InvestigatorId; trait: string }
  /** Slippery: el enemigo no se prepara en la próxima fase de mantenimiento. */
  | { type: 'EnemyStaysExhausted'; enemy: EnemyId }
  // ----- Asesinato en el hotel Excelsior -----
  /** Mueve pistas entre cartas (o desde/hacia la reserva de fichas). */
  | { type: 'MoveClues'; from: ClueHolder; to: ClueHolder; amount: number }
  /** Retira perdición del plan, de un enemigo, de un apoyo o de un investigador. */
  | {
      type: 'RemoveDoom'
      target:
        | { type: 'agenda'; deck?: AgendaDeck }
        | { type: 'enemy'; id: EnemyId }
        | { type: 'asset'; id: AssetId }
        | { type: 'investigator'; id: InvestigatorId }
      amount: number
    }
  /** "Retira toda la perdición del juego." */
  | { type: 'RemoveAllDoom' }
  /** Derrota al enemigo si ya tiene tanto daño como salud (al perder una vinculada). */
  | { type: 'CheckEnemyDefeat'; enemy: EnemyId; by?: InvestigatorId }
  /** RR "Equipment Slots": discard assets until the remaining ones fit their slots. */
  | { type: 'CheckSlots'; investigator: InvestigatorId }
  /** Colocación inicial: el jefe en `lead` y los demás en `others`. */
  | { type: 'PlaceAtStart'; lead: LocationId; others: LocationId }
  /** El enemigo abandona el juego y va a la zona de victoria (sin ser derrotado). */
  | {
      type: 'EnemyToVictory'
      enemy: EnemyId
      defeated?: Enemy
      /** By the enemy's own ability, exempt from its "leaves play" replacement. */
      byOwnAbility?: boolean
    }
  /** El enemigo se retira de la partida (no va a ninguna pila). */
  /** Shuffles the encounter discard pile back into an empty encounter deck. */
  | { type: 'RefillEncounterDeck' }
  | { type: 'RemoveEnemyFromGame'; enemy: EnemyId; leavingResolved?: boolean }

/** Una carta que puede tener daño u horror. */
/** What happens to a played event, instead of its usual destination, once it resolves. */
export type AfterPlay = { type: 'remove' } | { type: 'store'; asset: AssetId }

export type DamageHolder =
  | { type: 'investigator'; id: InvestigatorId }
  | { type: 'asset'; id: AssetId }
  | { type: 'enemy'; id: EnemyId }

/** Daño u horror asignado a un apoyo durante una misma asignación. */
export interface HealTarget {
  type: 'investigator' | 'asset' | 'enemy'
  id: string
}
export interface DamageDealt {
  investigator?: InvestigatorId
  asset?: AssetId
  placed?: PlacedAssetId
  damage: number
  horror: number
}

/** De dónde viene el daño a un enemigo. */
export interface DamageSource {
  code?: CardCode
  /** Daño de un ataque (prueba de combate). */
  attack?: boolean
  /** Rasgos de la carta que lo inflige ("Spell", "Relic"…). */
  traits?: string[]
  /** Lo inflige una carta de Encuentro. */
  encounter?: boolean
}

/** Cartas que pueden tener pistas (`pool` es la reserva de fichas). */
export type ClueHolder =
  | { type: 'investigator'; id: InvestigatorId }
  | { type: 'asset'; id: AssetId }
  | { type: 'location'; id: LocationId }
  | { type: 'enemy'; id: EnemyId }
  | { type: 'treachery'; id: TreacheryId }
  | { type: 'placed'; id: PlacedAssetId }
  /** Pistas sobre el mazo de Acto (Descubriendo la verdad). */
  | { type: 'act' }
  | { type: 'pool' }

/** Momentos en los que se comprueban las habilidades forzadas. */
export type Trigger =
  | { type: 'afterDoomOnControlledCard'; investigator: InvestigatorId }
  | {
      type: 'afterTokenManipulated'
      investigator: InvestigatorId
      operation: 'seal' | 'cancel' | 'ignore'
      token?: ChaosToken
    }
  | { type: 'gameBegins'; openingHands: Record<InvestigatorId, CardCode[]> }
  | {
      type: 'beforeEnemyDamage'
      enemy: EnemyId
      investigator?: InvestigatorId
      amount: number
      source?: DamageSource
    }
  | {
      type: 'whenDealtDamage'
      investigator: InvestigatorId
      damage: number
      horror: number
      enemy?: EnemyId
      /** Caused by an encounter card or an enemy attack. */
      encounter?: boolean
    }
  | {
      type: 'whenWouldLose'
      investigator: InvestigatorId
      aspect: 'cards' | 'resources' | 'actions'
      amount: number
    }
  | { type: 'whenHealsDamage'; healer: InvestigatorId; investigator: InvestigatorId }
  | { type: 'whenTreacheryDiscarded'; investigator: InvestigatorId; treachery: TreacheryId }
  | { type: 'wouldDrawPlayerCard'; investigator: InvestigatorId }
  | { type: 'afterCardsDrawn'; investigator: InvestigatorId; amount: number }
  | { type: 'whenCardsDrawn'; investigator: InvestigatorId; amount: number }
  | {
      type: 'afterRevealLocation' | 'afterPutLocation'
      investigator?: InvestigatorId
      location: LocationId
    }
  | { type: 'roundBegins' }
  | { type: 'whenPhaseBegins' | 'afterPhaseEnds'; phase: GamePhase }
  | { type: 'mythosPhaseBegins' }
  | { type: 'investigationPhaseBegins' }
  | { type: 'whenMythosEncounterStepBegins' }
  | { type: 'afterHunterMove'; enemy: EnemyId }
  | { type: 'agendaAdvances'; code?: CardCode }
  | { type: 'actAdvances'; code?: CardCode }
  | {
      type: 'treacheryEntersThreatArea'
      treachery: TreacheryId
      investigator: InvestigatorId
    }
  | { type: 'handEmptied'; investigator: InvestigatorId }
  /** An investigator discarded an encounter card from play. */
  | { type: 'discardedFromPlay'; investigator: InvestigatorId }
  | { type: 'afterGainClues'; investigator: InvestigatorId; amount: number }
  | { type: 'encounterCardDiscarded'; card: EncounterCard; investigator?: InvestigatorId }
  | { type: 'beforeEnemySpawns'; location: LocationId; card: EnemyCard }
  | { type: 'afterRevealChaosToken'; investigator: InvestigatorId; token: ChaosToken }
  /** Before the revealed token resolves; `state.skillTest.revealing` holds it. */
  | { type: 'whenRevealChaosToken'; investigator: InvestigatorId; token: ChaosToken }
  /** ST.3 ends: "after revealing chaos tokens", the token still held (Contingency). */
  | { type: 'afterRevealingChaosToken'; investigator: InvestigatorId; token: ChaosToken }
  /** After the whole "reveal chaos token" step (ST.3) of a test (Covenants, Dawn Star). */
  | { type: 'afterRevealStep'; investigator: InvestigatorId }
  | {
      type: 'afterDiscoverClues'
      investigator: InvestigatorId
      location: LocationId
      amount?: number
      /** No quedan pistas en la localización. */
      last?: boolean
      /** First time this investigator discovers clues this round / during this turn of theirs. */
      firstThisRound?: boolean
      firstThisTurn?: boolean
    }
  | {
      type: 'afterTakeControlOfClues'
      investigator: InvestigatorId
      location: LocationId
      amount: number
    }
  /** Tras comprometer cartas a una prueba (`by` las compromete, `tester` hace la prueba). */
  | {
      type: 'afterCommit'
      by: InvestigatorId
      tester: InvestigatorId
      commitId?: number
      groupSize?: number
    }
  /** Tras ganar recursos por el efecto de una carta. */
  | {
      type: 'afterGainResources'
      investigator: InvestigatorId
      amount: number
      playerCard?: boolean
      sourceAsset?: AssetId
    }
  | { type: 'whenPlayerCardDrawn'; investigator: InvestigatorId; card: CardCode; fromDeck: boolean }
  | { type: 'afterHorrorPlaced'; investigator: InvestigatorId; amount: number }
  | { type: 'afterDamageHealed'; investigator: InvestigatorId; amount: number }
  /** After `healer` heals horror from an investigator or an asset (from every healing source). */
  | {
      type: 'afterHorrorHealed'
      healer: InvestigatorId
      amount: number
      target:
        | { type: 'investigator'; id: InvestigatorId }
        | { type: 'asset'; id: AssetId; code: CardCode }
    }
  /**
   * An investigator would discover clues. Reactions to it replace the discovery ("instead",
   * Unbroken Web); skipping the window discovers them normally.
   */
  | {
      type: 'whenWouldDiscoverClues'
      investigator: InvestigatorId
      location: LocationId
      amount: number
    }
  | { type: 'enemyExhausted'; enemy: EnemyId }
  | { type: 'afterAssetExhausted'; asset: AssetId; investigator: InvestigatorId }
  | {
      type: 'afterCluesSpentOrPlaced'
      investigator: InvestigatorId
      amount: number
      playerCardPlacement?: LocationId
    }
  | { type: 'investigationPhaseEnds' }
  /** Al final de la fase de Mitos (Buscador de Carcosa, Mago de la Orden). */
  | { type: 'mythosPhaseEnds' }
  /** At the end of the upkeep phase, after checking hand size (Priest of Two Faiths). */
  | { type: 'upkeepPhaseEnds' }
  | { type: 'enemyDefeated'; enemy: Enemy; by?: InvestigatorId; attachments?: Treachery[] }
  | { type: 'afterEnemyPhaseAttack'; enemy: EnemyId; investigator: InvestigatorId }
  | { type: 'whenTurnWouldEnd'; investigator: InvestigatorId }
  | { type: 'whenScenarioDoom' }
  | { type: 'afterDoomPlaced'; agenda?: AgendaDeck }
  | { type: 'afterDoomOnEmptyCard' }
  | { type: 'wouldDrawTopEncounter'; investigator: InvestigatorId }
  /** ST.6: the investigator would succeed at the current skill test (Extravagant Ring). */
  | { type: 'whenWouldSucceed'; investigator: InvestigatorId }
  /** ST.1: after an investigator initiates a skill test (Called by the Mists). */
  | { type: 'afterSkillTestInitiated'; investigator: InvestigatorId }
  /** ST.6: the test would fail (Granny Orne, Lucky!); its value may still change. */
  | { type: 'whenWouldFail'; investigator: InvestigatorId }
  /** The current agenda would advance by reaching its doom threshold. */
  | { type: 'agendaWouldAdvance' }
  | {
      type: 'afterEnemyAttack' | 'afterCanceledEnemyAttack'
      /** Actual points taken by the attacked investigator, absent if any went to Allies. */
      takenWithoutAlly?: number
      opportunityProvoker?: InvestigatorId
      enemy: EnemyId
      investigator: InvestigatorId
      location?: LocationId
    }
  /** Un enemigo va a atacar (antes de resolver el ataque). */
  | {
      type: 'whenEnemyAttacks'
      enemy: EnemyId
      investigator: InvestigatorId
      opportunity?: boolean
    }
  /**
   * `afterSkillTest`: ya se sabe si la prueba tiene éxito, antes de aplicar sus
   * resultados (paso 6: "después de tener éxito / fallar"). `skillTestEnded`: la
   * prueba ha terminado (paso 8: "después de esta prueba").
   */
  | {
      type: 'afterSkillTest' | 'skillTestEnded'
      investigator: InvestigatorId
      kind: SkillTestKind['type']
      succeeded: boolean
      /** Valor final menos dificultad (negativo si falla). */
      margin: number
      /** Faces of the chaos tokens resolved during the test. */
      tokens?: ChaosToken[]
      /** Physical tokens revealed, including those ignored or canceled afterwards. */
      revealedTokens?: ChaosToken[]
      enemy?: EnemyId
      location?: LocationId
      source?: AssetId
      /** Card of the source asset, kept even if it was discarded as a cost. */
      sourceCode?: CardCode
    }
  | { type: 'afterPlayAsset'; investigator: InvestigatorId; code: CardCode; asset?: AssetId }
  /** Se ha jugado una carta (pagado su coste), de cualquier tipo (Acordes tortuosos). */
  | { type: 'afterPlayCard'; investigator: InvestigatorId; code: CardCode }
  | {
      type: 'afterEventPlayed'
      investigator: InvestigatorId
      code: CardCode
      /** Where the investigator was when playing it. */
      location?: LocationId | null
      /** Zone holding the resolved physical card, only while a replaying asset observes it. */
      resting?: 'discard' | 'deck'
    }
  | {
      type: 'afterActionAbility'
      investigator: InvestigatorId
      code: CardCode
      asset?: AssetId
      effects?: Message[]
    }
  | {
      type: 'afterCompletedAction'
      investigator: InvestigatorId
      kinds: string[]
      previous: string[]
    }
  /** An attack or effect that spent the last use of the asset has ended. */
  | { type: 'assetEmptied'; asset: AssetId; investigator: InvestigatorId }
  | { type: 'afterAssetEntersPlay'; investigator: InvestigatorId; asset: AssetId }
  | {
      type: 'afterAssetDiscarded'
      asset: Asset
      byCardEffect?: boolean
      discardedCopiesBefore?: number
    }
  | { type: 'afterDrawCard'; investigator: InvestigatorId; card: CardCode }
  | { type: 'afterHandDiscard'; investigator: InvestigatorId; cards: CardCode[] }
  /** The last card left the investigator's deck, before any later reshuffle. */
  | { type: 'deckEmptied'; investigator: InvestigatorId }
  | { type: 'enemyEntersLocation'; enemy: EnemyId; location: LocationId }
  | { type: 'enemyLeavesLocation'; enemy: EnemyId; name: string; location: LocationId }
  | { type: 'upkeepPhaseBegins' }
  | {
      type: 'afterAssetAbility'
      investigator: InvestigatorId
      asset: AssetId
      code: CardCode
      key: string
      actions: number
    }
  | { type: 'whenEncounterDrawn' | 'afterEncounterDrawn'; draw: string }
  | {
      type: 'whenTreacheryDrawn'
      investigator: InvestigatorId
      treachery: TreacheryId
      fromEncounterDeck?: boolean
    }
  | { type: 'afterCancelRevelation'; card: CardCode; weakness: boolean }
  | { type: 'afterEvade'; investigator: InvestigatorId; enemy: EnemyId }
  /** Any treachery entering play, only emitted for `observesTreacheryEntry`. */
  | { type: 'treacheryEntersPlay'; treachery: TreacheryId }
  | {
      type: 'afterTakeDamage'
      investigator: InvestigatorId
      damage: number
      horror: number
      /** Enemigo cuyo ataque lo ha infligido. */
      enemy?: EnemyId
    }
  | { type: 'whenDamageAssignedToAsset'; asset: AssetId }
  | {
      type: 'whenAssignedLethalDamage'
      investigator: InvestigatorId
      damage: number
      horror: number
    }
  | {
      type: 'whenWouldBeDefeated'
      investigator: InvestigatorId
      byDamage: boolean
      byHorror: boolean
    }
  | {
      type: 'afterAssetDamaged'
      asset: AssetId
      damage: number
      horror: number
      owner?: InvestigatorId
    }
  | {
      type: 'afterDamageMoved'
      from: DamageHolder
      to: DamageHolder
      kind: 'damage' | 'horror'
      owner?: InvestigatorId
    }
  /** Al terminar de asignar daño y horror: lo que ha recibido cada apoyo (con o sin dueño). */
  | {
      type: 'afterDamageAssigned'
      source?: string
      investigator: InvestigatorId
      dealt: DamageDealt[]
      assignmentAssets?: Asset[]
      /** Attacking enemy, when the damage comes from an enemy attack (Guard Dog). */
      enemy?: EnemyId
    }
  /** Un investigador ha sido derrotado (no cuenta retirarse). */
  | { type: 'investigatorDefeated'; investigator: InvestigatorId; location?: LocationId }
  | { type: 'afterUsesAdded'; asset: AssetId; amount: number }
  | { type: 'afterUsesSpent'; asset: Asset; amount: number; forAsset?: AssetId }
  | { type: 'enemyPhaseBegins' }
  | { type: 'huntersMoveEnds' }
  /** Un enemigo acaba de entrar en juego (tras enfrentarse, si le toca). */
  | { type: 'enemySpawned'; enemy: EnemyId; location: LocationId }
  | { type: 'afterTakeControlOfPlaced'; investigator: InvestigatorId; code: CardCode }
  | { type: 'assetDefeated'; asset: Asset; discardedCopiesBefore?: number }
  | { type: 'whenAssetDefeated'; asset: Asset }
  | { type: 'afterTekeliliResolved'; investigator: InvestigatorId }
  | {
      type: 'treacheryAttached'
      treachery: TreacheryId
      location: LocationId
      fromRevelation?: boolean
    }
  | { type: 'locationCluesRemoved'; location: LocationId }
  | { type: 'afterEngage'; investigator: InvestigatorId; enemy: EnemyId }
  | { type: 'beforeEngage'; investigator: InvestigatorId; enemy: EnemyId }
  | { type: 'enemyWouldPatrol'; enemy: EnemyId }
  | { type: 'enemyWouldEnterLocation'; enemy: EnemyId; location: LocationId }
  | { type: 'enemyDisengaged'; enemy: EnemyId; investigator: InvestigatorId }
  | { type: 'beforeOpeningHand'; investigator: InvestigatorId }
  | { type: 'turnBegins'; investigator: InvestigatorId }
  | { type: 'turnEnds'; investigator: InvestigatorId }
  | { type: 'roundEnds' }
  /** An investigator took control of a key at their location. */
  | { type: 'afterTakeKey'; investigator: InvestigatorId; key: ChaosToken }
  | { type: 'enemyPhaseEnds' }
  | { type: 'afterSpendResources'; investigator: InvestigatorId; amount: number }
  | {
      type: 'afterMove'
      investigator: InvestigatorId
      first: boolean
      from?: LocationId | null
      fromHadEnemy?: boolean
      /** Enemigos enfrentados que se movieron con el investigador. */
      following?: EnemyId[]
      /** El movimiento fue una acción de movimiento. */
      moveAction?: boolean
      encounterEffect?: boolean
    }
  | { type: 'whenEnterLocation'; investigator: InvestigatorId; location: LocationId }
  | { type: 'beforeMoveEngagement'; investigator: InvestigatorId }
  | {
      type: 'afterDealDamage'
      investigator: InvestigatorId
      enemy: EnemyId
      /** El daño procede de un ataque (prueba de combate). */
      attack?: boolean
    }
  /** Un enemigo ha recibido daño (de cualquier origen). */
  | {
      type: 'afterEnemyDamaged'
      enemy: EnemyId
      amount: number
      by?: InvestigatorId
      excess?: number
    }
  /** Después de realizar una acción de negociar (Salón de baile, Sala de estar). */
  | {
      type: 'afterParley'
      investigator: InvestigatorId
      location: LocationId | null
      firstThisRound?: boolean
    }

/** Parámetros que acompañan a una clave i18n (nombres, cantidades…). */
export type LabelParams = Record<string, string | number>

/** Una opción que el jugador puede elegir; al elegirla se encolan sus mensajes. */
export interface Choice {
  /** Clave i18n de la etiqueta que verá el jugador. */
  label: string
  params?: LabelParams
  then: Message[]
  /** La opción solo se ofrece si se cumple (se evalúa al mostrar la pregunta). */
  requires?: Requirement
  /** Elemento de la mesa al que se refiere (para poder elegirlo con un clic). */
  target?: ChoiceTarget
  /** Cómo dibujar la opción como botón de acción sobre la mesa. */
  display?: ChoiceDisplay
  /** Carta visible que se puede consultar antes de elegir. */
  previewCard?: CardCode
}

/** Acciones con nombre corto propio en los botones de la mesa. */
export type ActionName =
  'investigate' | 'move' | 'fight' | 'evade' | 'engage' | 'draw' | 'resource' | 'play'

/**
 * Datos para dibujar una opción como botón de acción: si es una acción básica
 * o la habilidad de una carta, cuántas acciones cuesta y qué habilidad prueba.
 */
export interface ChoiceDisplay {
  kind: 'basic' | 'ability' | 'play'
  /** Nombre corto de la acción (si no, se usa la etiqueta completa). */
  action?: ActionName
  /** Acciones que cuesta (0 = rápida). */
  actions: number
  skill?: SkillType
}

export type ChoiceTarget =
  | { type: 'location'; id: LocationId }
  | { type: 'enemy'; id: EnemyId }
  | { type: 'treachery'; id: TreacheryId }
  | { type: 'asset'; id: AssetId }
  | { type: 'hand'; code: CardCode }
  | { type: 'investigator'; id: InvestigatorId }
  | { type: 'agenda' }
  | { type: 'act' }
  | { type: 'story'; id: string }
  | { type: 'placed'; id: PlacedAssetId }

export type Requirement =
  | { type: 'hasClues'; investigator: InvestigatorId }
  | { type: 'hasCardsInHand'; investigator: InvestigatorId }
  | { type: 'hasResources'; investigator: InvestigatorId }

/**
 * Texto de historia (introducción, resolución…): claves i18n del título y del
 * cuerpo, y los efectos de juego que lo acompañan.
 */
export interface StoryEntry {
  title: string
  body: string
  effects?: { key: string; params?: LabelParams }[]
  /** Decisions printed in an introduction, resolved before investigator setup. */
  choices?: Choice[]
}

export interface Question {
  kind: 'chooseOne'
  /** La pregunta es un texto de historia (la mesa lo muestra en una ventana). */
  story?: StoryEntry
  /** Preguntar aunque solo haya una opción (pausas para que el jugador vea el estado). */
  alwaysAsk?: boolean
  /** Es el mulligan de la mano inicial (la mesa lo muestra sobre la mano). */
  mulligan?: boolean
  /** Clave i18n del enunciado. */
  prompt: string
  promptParams?: LabelParams
  choices: Choice[]
}

export interface PendingQuestion {
  investigator: InvestigatorId
  question: Question
}

/** Entrada de un jugador: el índice de la opción elegida en la pregunta pendiente. */
export interface PlayerInput {
  investigator: InvestigatorId
  choice: number
}

/** Lo que cada investigador lleva de un escenario a otro (registro de campaña). */
export interface InvestigatorRecord {
  /** Experiencia sin gastar. */
  xp: number
  physicalTrauma: number
  mentalTrauma: number
  /** Muerto o enloquecido: no puede seguir en la campaña. */
  killed?: boolean
  insane?: boolean
  /** Apoyos de historia ganados (se añaden al mazo sin contar para su tamaño). */
  storyAssets: CardCode[]
}

/** Registro de campaña (guía de campaña, página 15). */
export type ExpeditionPartnerStatus =
  'safe' | 'resolute' | 'missing' | 'eliminated' | 'victim' | 'unavailable' | 'entity'

export type KeyHolder =
  | { type: 'location'; id: LocationId }
  | { type: 'investigator'; id: InvestigatorId }
  | { type: 'enemy'; id: EnemyId }

export type ExpeditionSupply = '08614' | '08615' | '08616' | '08617' | '08618' | '08619' | '08620'

export interface ExpeditionState {
  disappearanceSeed?: number
  partners: Partial<
    Record<ExpeditionPartner, { status: ExpeditionPartnerStatus; damage: number; horror: number }>
  >
  camp?: { location: CardCode; shelter: number }
  supplies: ExpeditionSupply[]
}

/** La fiesta del Valle de la Cicuta: habitantes con entrada propia en el registro (p. 71). */
export type ValleyResident =
  | 'motherRachel'
  | 'leahAtwood'
  | 'simeonAtwood'
  | 'williamHemlock'
  | 'riverHawthorne'
  | 'gideonMizrah'
  | 'judithPark'
  | 'theoPeters'

/** Zonas exploradas del registro (p. 70); las claves siguen la guía inglesa. */
export type ValleyArea =
  | 'northPointMine'
  | 'hemlockHarbor'
  | 'pearlRidge'
  | 'akwanShoreline'
  | 'eastwickBog'
  | 'westernWoods'
  | 'southernFields'

export type ValleyDay = 1 | 2 | 3
export type ValleyTime = 'day' | 'night'

export interface ValleyResidentRecord {
  /** Casillas marcadas: el nivel de relación. */
  level: number
  /** Nombre tachado: no entra en juego y sus notas dejan de contar. */
  crossedOut?: boolean
  notes: string[]
  /** Marcas junto a una nota («El plan está en marcha»). */
  marks?: Record<string, number>
}

/** Fatiga: una ficha numérica sustituida por la de valor una unidad menor. */
export interface ValleyFatigue {
  from: number
  to: number
}

export interface ValleyState {
  day: ValleyDay
  time: ValleyTime
  residents: Record<ValleyResident, ValleyResidentRecord>
  areasSurveyed: ValleyArea[]
  /** Entradas del códice elegidas en las tardes. */
  codexChosen: string[]
  /** Sustituciones permanentes de la bolsa, en orden. */
  fatigue: ValleyFatigue[]
  /** Escenarios elegidos tras cada preludio, en orden (sin el preludio de bienvenida). */
  route?: string[]
  /** Lo que cada investigador conserva del preludio para el escenario siguiente (p. 6). */
  carry?: Record<InvestigatorId, ValleyCarry>
  /** Alba del último día sin resolución: 1 perdición en la carta de este investigador (p. 54). */
  leadDoom?: InvestigatorId
}

/** Preludio y escenario son la misma partida: mano, recursos, un apoyo y pistas. */
export interface ValleyCarry {
  hand: CardCode[]
  resources: number
  clues: number
  asset?: CardCode
  /** Daño y horror que ya tenía (solo Alba del último día permite recibirlos). */
  damage?: number
  horror?: number
}

export interface CampaignLog {
  expedition?: ExpeditionState
  /** La fiesta del Valle de la Cicuta; ausente en las demás campañas y guardados antiguos. */
  valley?: ValleyState
  /** Cards permanently removed from every investigator's deck by campaign effects. */
  removedCards?: CardCode[]
  /** Notas de campaña, por clave ("universityBurned"…). */
  notes: string[]
  /** Notas tachadas: se ignoran el resto de la campaña. */
  crossedOut: string[]
  /** Valores con nombre ("harbinger" → nombre del personaje). */
  values: Record<string, string>
  /** Fichas añadidas a la bolsa del caos durante la campaña. */
  chaosTokens: ChaosToken[]
  investigators: Record<InvestigatorId, InvestigatorRecord>
  /** Cartas de recompensa ganadas (se pueden incluir al crear mazos nuevos). */
  rewards?: CardCode[]
}

export type ScenarioOutcome = { type: 'resolution'; resolution: number } | { type: 'noResolution' }

export interface ExperienceGain {
  investigator: InvestigatorId
  bonus: number
  victory: number
  amount: number
}

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------

/**
 * An asset's additional actions this turn. `inactive`: its condition stopped holding (The Black
 * Fan under 15 resources); the remaining actions return if it holds again, but never twice.
 */
export interface TurnActionGrant {
  asset: AssetId
  remaining: number
  inactive?: boolean
}

export interface GameState {
  /** Last asset defeated whose reactions still see the damage it was just assigned. */
  defeatedByAssignment?: Asset
  /** Only while validating pre-Grimoire histories. */
  legacyReplay?: true
  bondedEncounterPlays?: Record<CardCode, number>
  /** Values the players must remember until the end of the game. */
  remembered?: Record<string, number>
  /** Actual removed bonded copies, retrievable by "find ... even if out of play". */
  /** Gray's Anatomy: bonus for the next healing of, or damage to, a card this round. */
  attackSupport?: AttackSupport
  /** Game before the action in progress, only while somebody holds a card that undoes it. */
  actionSnapshot?: { investigator: InvestigatorId; state: GameState }
  /** Encounter cards drawn this mythos phase cannot be canceled (Deliverance). */
  encounterCertain?: boolean
  skipNextEncounterStep?: boolean
  /** Cards played from another investigator's zone, until they return to their owner. */
  borrowedCards?: {
    id: string
    code: CardCode
    owner: InvestigatorId
    holder: InvestigatorId
    zone: 'hand' | 'market' | 'deck' | 'discard' | 'collection'
    played: boolean
    then?: Message[]
  }[]
  /** Cards set aside that any investigator may play as if in hand (Black Market). */
  market?: { code: CardCode; owner: InvestigatorId }[]
  /** The next asset with the trait played where that investigator is costs less (Charles Ross). */
  nextAssetDiscounts?: { investigator: InvestigatorId; trait: string; amount: number }[]
  /** For that round, each event the investigator plays costs less and also draws (Full Coverage). */
  eventPerks?: { investigator: InvestigatorId; round: number; discount: number; draw: number }[]
  /** Enemies out of play until the round ends, with everything attached to them. */
  setAsideEnemies?: {
    location: LocationId
    enemies: Enemy[]
    treacheries: Treachery[]
    placed: PlacedAsset[]
  }[]
  studiedCards?: { target: HealTarget; round: number; heal: number; damage: number }[]
  removedBondedCards?: { code: CardCode; owner: InvestigatorId }[]
  /** Tokens held out of the bag by an unfinished non-test reveal (still in play). */
  heldChaosTokens?: Record<string, ChaosToken[]>
  /** Virtual locations never move the investigator's physical mini-card. */
  asIfLocations?: { investigator: InvestigatorId; at: LocationId; physical: LocationId }[]
  /** Nested player events whose effects are still resolving. */
  eventResolutions?: CardCode[]
  resolvingPlayerEvents?: {
    id: string
    investigator: InvestigatorId
    code: CardCode
    provisional: boolean
    afterPlay?: AfterPlay
    /** Where the event attached itself while resolving. */
    attached?: { zone: 'treachery' | 'location' | 'asset' | 'upgrade'; id: string }
  }[]
  hasEventCopies?: boolean
  scenarioDoomCancellations?: CardCode[]
  eventCopies?: {
    discardOwner?: InvestigatorId
    id: string
    investigator: InvestigatorId
    physical: CardCode
    as: CardCode
    paid: boolean
    destination?: 'play' | 'victory' | 'hand'
  }[]
  enemyDefeats?: { round: number; location: LocationId }[]
  /** Keys spent during this scenario (experience for each pair). */
  keysSpent?: ChaosToken[]
  /** Scenario deck. Copies in investigator decks persist as campaign story cards. */
  tekeliliDeck?: CardCode[]
  playSkillBonuses?: { id: string; investigator: InvestigatorId; amount: number }[]
  failedTestsThisTurn?: number
  turnExtensions?: CardCode[]
  defeatedEnemyHealthThisTurn?: Record<InvestigatorId, number>
  /** Versión del motor que creó la partida, para migraciones futuras. */
  boons?: Boon[]
  athenaUsed?: InvestigatorId[]
  engineVersion: number
  scenarioId: string
  scenarioRulesVersion?: number
  difficulty: Difficulty
  /**
   * Modo interactivo (la mesa): las pruebas de habilidad se detienen antes de
   * revelar la ficha y tras conocer el resultado.
   */
  interactive: boolean
  rng: RngState
  nextId: number
  round: number
  phase: Phase
  /** Paso de la fase en curso (para la mesa). */
  phaseStep?: PhaseStep
  /** Orden de jugadores establecido durante la preparación. */
  investigators: Investigator[]
  /** Jefe elegido tras una eliminación; sin este campo, el primero en orden. */
  leadInvestigatorId?: InvestigatorId
  /** Nuevas partidas eligen jefe tras eliminarlo; las guardadas sin versión conservan su historial. */
  leadElectionVersion?: 1
  /** Investigadores que empezaron el escenario (para valores "por investigador"). */
  startingInvestigatorCount: number
  locations: Record<LocationId, Location>
  enemies: Record<EnemyId, Enemy>
  /** Attack sources represented outside the location map (discard pile or scenario card). */
  attackSourcesWithoutLocation?: Record<EnemyId, Enemy>
  agendas: Agenda[]
  agendaIndex: number
  doom: number
  /** Segundo mazo de Plan en juego a la vez (Surgen estrellas negras). */
  secondAgenda?: SecondAgendaDeck | null
  acts: Act[]
  actIndex: number
  pendingOutsideTokens?: ChaosToken[]
  chaosBag: ChaosToken[]
  /** Preludio sin mazo de Encuentros: no se roba, busca ni mira en él. */
  noEncounterDeck?: true
  /**
   * Lugares en una cuadrícula (`position` = [columna, fila]): cada Lugar está conectado a
   * los adyacentes, además de por sus iconos (La fiesta del Valle de la Cicuta, p. 3).
   */
  grid?: true
  tokenValues: ScenarioTokenValues
  encounterDeck: EncounterCard[]
  encounterDiscard: EncounterCard[]
  /** Cartas apartadas, fuera de juego (para efectos de escenario). */
  setAside: EncounterCard[]
  treacheries: Record<TreacheryId, Treachery>
  /** La carta de encuentros que se está resolviendo ganó oleada. */
  surgePending: boolean
  victoryDisplay: CardCode[]
  /** Occurrence among identical codes, independent of unrelated removals. */
  victorySkills?: {
    treachery: TreacheryId
    code: CardCode
    name: string
    occurrence: number
    skill: CardCode
    owner: InvestigatorId
  }[]
  /** Cartas de enemigo puestas debajo del acto (sospechosos interrogados). */
  underAct?: CardCode[]
  /** Suma de los valores de victoria de las cartas de la zona de victoria. */
  victoryPoints?: number
  /** Registro de campaña: llega del escenario anterior y los efectos de historia lo cambian. */
  campaignLog?: CampaignLog
  /** Breakdown of experience effects, including penalties, for the campaign journal. */
  experience?: ExperienceGain[]
  /** Localizaciones apartadas que los efectos del escenario pueden poner en juego. */
  setAsideLocations: Record<LocationId, LocationCard>
  abilityUses: AbilityUse[]
  /** Investigador cuyo turno está en curso. */
  activeTurn?: InvestigatorId | null
  /** Remaining continuous bonus actions, tracked by physical asset instance. */
  turnActionGrants?: TurnActionGrant[]
  /** Optional actions banked until the end of their investigator's current turn. */
  bonusActionGrants?: {
    id: string
    investigator: InvestigatorId
    turn: number
    bonus: number
    code: CardCode
  }[]
  /** Latest initiated action types; completion messages capture the preceding types. */
  lastActionTypes?: Record<InvestigatorId, string[]>
  /** Saved turn context while taking an action as if it were another investigator's turn. */
  immediateActions?: {
    rule?: ImmediateActionRule
    investigator: InvestigatorId
    activeTurn: InvestigatorId | null
    /** The action is inside this investigator's actual turn, not a temporary context. */
    ownTurn?: boolean
    /** Set on the outermost frame when the actual turn ends during an action. */
    endedTurn?: boolean
    actionsRemaining: number
    actionsTaken?: number
    movedThisTurn?: boolean
    extraMove?: boolean
    extraEvade?: boolean
    turnActionGrants?: TurnActionGrant[]
  }[]
  dilemmasResolved?: { round: number; count: number }
  /** Ataques de enemigos (para "si este enemigo te ha atacado esta ronda"). */
  enemyAttacks?: {
    opportunity?: boolean
    enemy: EnemyId
    investigator: InvestigatorId
    round: number
    location?: LocationId | null
  }[]
  /** La perdición que se colocaría pasa a ser 1 daño directo a cada investigador. */
  doomBecomesDamage?: boolean
  /** Declared replacement for the next chaos token reveal (Grotesque Statue, Dark Prophecy). */
  nextTokenReplacement?: TokenRevealReplacement
  /** Open "when you would reveal a chaos token" window outside a skill test. */
  wouldReveal?: { investigator: InvestigatorId }
  /** A chaos token revealed outside a skill test, held during its "when revealed" window. */
  tokenReveal?: {
    hold?: boolean
    /** Tokens revealed with it and ignored; they leave the bag together (Grotesque Statue). */
    ignored?: ChaosToken[]
    investigator: InvestigatorId
    token: ChaosToken
    face: ChaosToken
    /** Its position in the bag, to put it back where it was. */
    index: number
    then: Extract<Message, { type: 'ScenarioSpecific' | 'PlayerCardEffect' }>
    used: string[]
  }
  /** The last skill test that ended, for effects played after it ends (Live and Learn). */
  lastSkillTest?: {
    origin: Extract<Message, { type: 'BeginSkillTest' }>
    investigator: InvestigatorId
    succeeded: boolean
  }
  /** Exiled player cards: removed from the game and from their owner's campaign deck. */
  exiled?: { investigator: InvestigatorId; code: CardCode }[]
  /** Weaknesses replaced by another one in their bearer's campaign deck. */
  replacedWeaknesses?: { investigator: InvestigatorId; from: CardCode; to: CardCode }[]
  /** Mystifying Song: the agenda cannot advance by its doom threshold during this phase. */
  agendaHeld?: { phase: Phase; round: number }
  /** Ataque cancelado que aún no se ha resuelto. */
  canceledAttack?: EnemyId | null
  /** Totals dealt by the latest enemy attack's assignment, numbered to tell them apart. */
  lastAttackDamage?: {
    seq: number
    investigator: InvestigatorId
    enemy: EnemyId
    damage: number
    horror: number
  }
  /** Efectos pendientes "al final de tu turno". */
  endOfTurn?: { investigator: InvestigatorId; then: Message[] }[]
  endOfRound?: Message[]
  /**
   * Fichas selladas sobre cartas. Without `holder` (Premonition) the next reveal resolves it;
   * with one, it stays on that card and returns to the bag when the card leaves play.
   */
  sealed?: {
    token: ChaosToken
    investigator: InvestigatorId
    code: CardCode
    holder?: SealHolder
  }[]
  assets: Record<AssetId, Asset>
  /** Nested triggered abilities currently resolving, outermost first. */
  resolvingAssets?: AssetId[]
  resolvingAssetActions?: { asset: AssetId; actions: number; baseSkill?: number }[]
  /** Apoyos sin dueño (Invitados en localizaciones, reliquias vinculadas a enemigos). */
  placedAssets?: Record<PlacedAssetId, PlacedAsset>
  /** Player events attached to locations, by attachment id. */
  locationAttachments?: Record<string, LocationAttachment>
  /** Player events beside the agenda, lasting until the next investigation phase. */
  agendaEvents?: Record<CardCode, { owner: InvestigatorId; skill: SkillType; bonus: number }>
  /** Cartas de Historia en juego, por código. */
  stories?: Record<CardCode, StoryCardInPlay>
  /** Mazos propios del escenario (p. ej. el mazo de Invitados), por nombre. */
  scenarioDecks?: Record<string, CardCode[]>
  /** Datos del escenario (facción aliada, puntuación…). */
  scenarioMeta?: Record<string, string | number>
  /** Pistas colocadas sobre el mazo de Acto. */
  actClues?: number
  log: LogEntry[]
  skillTest: SkillTest | null
  revelationContexts?: TreacheryId[]
  nextTokenPenalty?: { asset: AssetId; tokens: ChaosToken[]; returnToHand?: boolean }
  /** Pila de mensajes pendientes: el primero es el siguiente en procesarse. */
  queue: Message[]
  pending: PendingQuestion | null
  outcome: ScenarioOutcome | null
}
