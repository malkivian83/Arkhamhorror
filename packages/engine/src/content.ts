/**
 * Registro del comportamiento del contenido (escenarios, localizaciones, plan,
 * acto, traiciones, enemigos…).
 *
 * El estado de la partida solo guarda datos (códigos de carta, id de escenario);
 * el comportamiento vive en código registrado aquí, de modo que el estado sigue
 * siendo JSON y una partida se reconstruye con el mismo contenido cargado.
 */
import { assetTraits } from './asset-upgrades'
import type {
  AgendaDeck,
  AbilityOption,
  Act,
  Action,
  Agenda,
  Asset,
  CardCode,
  Choice,
  ChaosSymbol,
  ChaosToken,
  DamageSource,
  DeckOption,
  EncounterCard,
  Enemy,
  EnemyCard,
  EnemyKeyword,
  GameState,
  Investigator,
  InvestigatorId,
  Location,
  LocationId,
  Message,
  PlacedAsset,
  LocationAttachment,
  PlayerCardDef,
  Prey,
  StoryCardInPlay,
  ReactionOption,
  ScenarioOutcome,
  SkillTest,
  SkillType,
  TokenEffect,
  Treachery,
  TreacheryId,
  Trigger,
  SlotType,
} from './types'

/** Tipo de acción: las básicas y `activate` (habilidades [action] de cartas). */
export type ActionKind = Action['kind'] | 'activate'

export type ScenarioSymbol = Exclude<
  ChaosSymbol,
  'elderSign' | 'autoFail' | 'frost' | 'blood' | 'bless' | 'curse'
>

/** Habilidades que `investigator` puede activar en esta carta ahora mismo. */
export type AbilitiesFn<Self> = (
  state: GameState,
  self: Self,
  investigator: InvestigatorId,
) => AbilityOption[]

export interface ScenarioBehavior {
  /** Locations that can be attacked as enemies, but are not enemies for other effects. */
  attackableLocations?: (state: GameState) => Enemy[]
  /** Recognizes these targets even after they collapse or leave play. They cannot be defeated. */
  isAttackableLocation?: (state: GameState, id: string) => boolean
  damageAttackableLocation?: (
    state: GameState,
    damage: Extract<Message, { type: 'DamageEnemy' }>,
  ) => GameState
  /** Replacement of doom entering play, irrespective of its destination. */
  replaceDoom?: (state: GameState, message: Message) => Message[] | null
  beforeDamage?: (
    state: GameState,
    message: Extract<Message, { type: 'TakeDamage' }>,
  ) => Message[] | null
  /** A ready guard may prevent enemies from leaving its location. */
  cannotMoveEnemy?: (state: GameState, enemy: Enemy) => boolean
  /**
   * Movimiento por palabra clave (Cazador o Errante) a un Lugar, con `sequentialEnemyMovement`:
   * si devuelve mensajes, sustituyen al movimiento (barreras de La noche más larga).
   */
  keywordMove?: (state: GameState, enemy: Enemy, to: LocationId) => Message[] | null
  /**
   * Una carta de Encuentro va a la pila de descartes: el escenario puede llevarla a otra
   * zona (mazo de Enemigos, El abismo). `null`: descarte normal.
   */
  discardEncounterCard?: (state: GameState, card: EncounterCard) => GameState | null
  /** Reglas nuevas de asignación conjunta; opt-in para conservar grabaciones anteriores. */
  simultaneousAssetAssignment?: boolean
  /** Sustituye el robo superior antes de tocar el mazo (acto ¡Remad!). */
  insteadOfEncounterDraw?: (state: GameState, investigator: InvestigatorId) => Message[] | null
  beforeRemoveLocation?: (
    state: GameState,
    message: Extract<Message, { type: 'RemoveLocation' }>,
  ) => Message[] | null
  cannotPlaceClues?: (state: GameState, location: LocationId) => boolean
  cannotInvestigate?: (
    state: GameState,
    investigator: InvestigatorId,
    location: LocationId,
  ) => boolean
  cannotDrawCards?: (state: GameState, investigator: InvestigatorId) => boolean
  cannotGainResources?: (state: GameState, investigator: InvestigatorId) => boolean
  handSizeModifier?: (state: GameState, investigator: InvestigatorId) => number
  id: string
  /** Incompatible deterministic rule changes are versioned per scenario. */
  rulesVersion?: number
  /** Efecto de las fichas de escenario (tarjeta de referencia). */
  tokenEffect?: (
    state: GameState,
    token: ScenarioSymbol,
    investigator: InvestigatorId,
  ) => TokenEffect
  /**
   * Textos y decisiones de la resolución (solo en la mesa). Deben terminar con
   * `EndScenario` marcado como `told`, que puede cambiar la resolución final.
   */
  resolution?: (state: GameState, outcome: ScenarioOutcome) => Message[]
  /** Mensajes propios del escenario (`ScenarioSpecific`): devuelve el estado nuevo. */
  specific?: (
    state: GameState,
    key: string,
    data: Record<string, string | number | boolean>,
  ) => GameState
  /**
   * Un apoyo controlado va a abandonar el juego (descartado o derrotado). Si devuelve
   * mensajes, se resuelven en su lugar (Invitados que quedan hechizados).
   */
  assetLeavesPlay?: (
    state: GameState,
    asset: Asset,
    /** Por qué: descartado, o su dueño ha sido derrotado o se ha retirado. */
    reason: 'discard' | 'defeated' | 'resigned',
  ) => Message[] | null
  /** Habilidades del escenario para cualquier investigador (tarjeta de escenario). */
  abilities?: AbilitiesFn<null>
  /** Modificador a la prueba en curso por efectos del escenario (traiciones, enemigos, lugares). */
  skillModifier?: (state: GameState, test: SkillTest) => number
  /** A scenario test may use a current numeric quantity instead of an investigator skill. */
  skillBase?: (state: GameState, test: SkillTest) => number | undefined
  /** Keep scenario-placed clues when adding the revealed face's printed clues. */
  preserveCluesOnReveal?: boolean
  /** El enemigo no puede recibir daño. */
  enemyImmune?: (state: GameState, enemy: Enemy) => boolean
  /**
   * Al ir a ser derrotado un enemigo: mensajes que se resuelven en su lugar (si devuelve
   * una lista, aunque esté vacía, no se derrota). Penumbrosa Carcosa: Hastur.
   */
  enemyWouldBeDefeated?: (state: GameState, enemy: Enemy) => Message[] | null
  /** Los investigadores no son derrotados por el horror (Penumbrosa Carcosa). */
  noHorrorDefeat?: boolean
  /** No puede jugar esta carta (Llanuras inhóspitas, Profundidades de Demhe). */
  cannotPlay?: (state: GameState, investigator: InvestigatorId, code: CardCode) => boolean
  /** Sustituye el efecto de cualquier ficha revelada (Hastur: fallo automático). */
  tokenOverride?: (
    state: GameState,
    token: ChaosToken,
    investigator: InvestigatorId,
  ) => TokenEffect | null
  /** Modificador al horror que inflige el ataque de un enemigo (Pasillos del manicomio). */
  enemyHorrorModifier?: (state: GameState, enemy: Enemy) => number
  /** Salud adicional de cada enemigo (Cantos fúnebres: +1 por perdición sobre él). */
  enemyHealthModifier?: (state: GameState, enemy: Enemy) => number
  /** Modificador al daño que inflige el ataque de un enemigo (Daga de la fortuna). */
  enemyDamageModifier?: (state: GameState, enemy: Enemy) => number
  /**
   * El investigador puede realizar ahora este tipo de acción (lesiones de Fortuna e
   * insensatez). `activate`: habilidades [action] de cartas.
   */
  actionAllowed?: (state: GameState, investigator: InvestigatorId, kind: ActionKind) => boolean
  /** Tras completar una acción (Vagabundo dimensional: la misma acción dos veces seguidas). */
  afterAction?: (state: GameState, investigator: InvestigatorId, kind: ActionKind) => Message[]
  /** Modificador al combate/evasión de un enemigo (Savage Shantak). */
  enemyStat?: (
    state: GameState,
    enemy: Enemy,
    stat: 'fight' | 'evade',
    source?: string,
    /** La dificultad se calcula antes de que exista state.skillTest. */
    investigator?: InvestigatorId,
  ) => number
  /** Modificador al velo de una localización (Parlor). */
  shroudModifier?: (state: GameState, location: Location) => number
  /** El acto solo se puede avanzar pagando pistas si se cumple (Meet and Greet). */
  actAdvanceAllowed?: (state: GameState) => boolean
  /** El investigador no puede comprometer cartas (William Bain rival). */
  cannotCommit?: (state: GameState, investigator: InvestigatorId, code?: CardCode) => boolean
  /** Al jugar un evento: si devuelve mensajes, sus efectos se cancelan y se resuelven estos. */
  eventPlayed?: (state: GameState, investigator: InvestigatorId, code: CardCode) => Message[] | null
  /** Acciones de cada investigador en su turno (Declan Pearce: 1 menos). */
  actionsModifier?: (state: GameState, investigator: InvestigatorId) => number
  /** Its locations react after an event resolves (Rallied Arkham Advertiser). */
  observesEventPlay?: boolean
  /** Its locations change one committed copy (Rallied River Docks). */
  observesCommitCopies?: boolean
  /** Cambio del coste en recursos de las cartas de la mano del investigador (Cabina de luces). */
  cardCostModifier?: (state: GameState, investigator: InvestigatorId, code: CardCode) => number
  /** Cuántas cartas cuenta cada carta Oculta de su mano para el tamaño de mano (Bastidores). */
  hiddenHandWeight?: (state: GameState, investigator: InvestigatorId) => number
  /** Conexiones que el escenario añade a una localización (Pasadizos, Sr. Peabody). */
  connections?: (state: GameState, location: Location) => LocationId[]
  /**
   * En una cuadrícula, si dos Lugares adyacentes están conectados (por defecto, sí).
   * Escrito en la roca, acto 2: solo con los iconos de raíl alineados.
   */
  gridAdjacent?: (state: GameState, a: Location, b: Location) => boolean
  /** Acciones adicionales para salir de un Lugar (Túnel cubierto de vegetación). */
  leaveCost?: (state: GameState, location: LocationId) => number
  /** Conexiones adicionales solo cuando se mueve un enemigo (Biblioteca oculta). */
  enemyConnections?: (state: GameState, location: LocationId, enemy?: Enemy) => LocationId[]
  /**
   * Palabras clave que un enemigo gana (true) o pierde (false) por el escenario; null si no
   * cambia (Fortuna e insensatez: los Casino pierden Indiferente con alarma 6 o más).
   */
  enemyKeyword?: (state: GameState, enemy: Enemy, keyword: EnemyKeyword) => boolean | null
  /** Dynamic prey replaces printed prey; ordinary prey still only breaks ties. */
  enemyPrey?: (state: GameState, enemy: Enemy) => Prey | undefined
  /** Per-investigator engagement restrictions, without granting aloof. */
  canEnemyEngage?: (state: GameState, enemy: Enemy, investigator: InvestigatorId) => boolean
  onAllInvestigatorsEliminated?: (state: GameState) => Message[]
  blanksTreachery?: (state: GameState, treachery: Treachery) => boolean
  /**
   * Cartas que sustituyen barajar ¡Tekeli-li! por robarlas (Bruma afín). Se les pone una
   * ficha para indicar que su Obligado se ha resuelto.
   */
  drawTekeliliInstead?: (state: GameState, investigator: InvestigatorId) => TreacheryId[]
  assetCannotReady?: (state: GameState, asset: Asset) => boolean
  /** Sequential movement windows and lead-chosen ordering for this scenario's rules. */
  sequentialEnemyMovement?: boolean
  /** Habilidad con la que se investiga ese Lugar (Cripta de la lámpara sepulcral). */
  investigateSkill?: (state: GameState, location: LocationId) => SkillType | null
  beforeInvestigation?: (
    state: GameState,
    test: Extract<Message, { type: 'BeginSkillTest' }>,
  ) => Message[] | null
  /**
   * Ranuras de más o de menos para un investigador (Caverna llena de huesos: 1 de mano
   * menos mientras la investigas). Se comprueban al empezar cada prueba de habilidad.
   */
  slotModifier?: (state: GameState, investigator: InvestigatorId, slot: SlotType) => number
  /** El investigador no puede descubrir pistas en ese Lugar (Capilla de san Auberto). */
  cannotSpendClues?: (state: GameState, investigator: InvestigatorId) => boolean
  cannotDiscoverClues?: (
    state: GameState,
    investigator: InvestigatorId,
    location: LocationId,
    investigating?: boolean,
  ) => boolean
  /** El investigador no puede salir de su Lugar (Cementerio Père Lachaise, Le Marais). */
  cannotLeave?: (state: GameState, investigator: InvestigatorId) => boolean
  /** Duplica el valor base o los iconos comprometidos de la prueba (Opéra Garnier). */
  skillDoubling?: (state: GameState, test: SkillTest) => { base?: boolean; icons?: boolean }
  /** La habilidad de la prueba no puede modificarse (defensas de la guerra). */
  skillUnmodified?: (state: GameState, test: SkillTest) => boolean
  /** La habilidad de la prueba no puede aumentarse; las reducciones cuentan (Museo histórico). */
  skillNotIncreased?: (state: GameState, test: SkillTest) => boolean
  /** El investigador no roba carta en la fase de Mantenimiento (Ashleigh Clarke). */
  skipsUpkeepDraw?: (state: GameState, investigator: InvestigatorId) => boolean
  forced?: (state: GameState, trigger: Trigger) => Message[]
  /** Capacidades rápidas del acto o el plan durante la prueba de un investigador. */
  testOptions?: (state: GameState, test: SkillTest) => ReactionOption[]
  /** Reacciones de las cartas del escenario (localizaciones, plan, acto) para los investigadores. */
  reactions?: (state: GameState, trigger: Trigger) => ReactionOption[]
  /** RR Keys: the investigator cannot take control of or spend keys (Terror of the Stars). */
  keysBlocked?: (state: GameState, investigator: InvestigatorId) => boolean
  /** El investigador puede entrar en `to` desde `from` (Habitación 212 cerrada con llave). */
  canEnter?: (
    state: GameState,
    investigator: InvestigatorId,
    from: LocationId | null,
    to: LocationId,
  ) => boolean
  /**
   * Al intentar moverse: si devuelve mensajes, se resuelven en su lugar (el escenario
   * vuelve a mandar el movimiento con `checked` si sigue adelante). Vestíbulo.
   */
  beforeMove?: (state: GameState, move: Extract<Message, { type: 'MoveTo' }>) => Message[] | null
}

/** Carta de Historia en juego: habilidades para cualquier investigador y forzados. */
export interface StoryBehavior {
  code: CardCode
  abilities?: AbilitiesFn<StoryCardInPlay>
  forced?: (state: GameState, trigger: Trigger, self: StoryCardInPlay) => Message[]
  /** Texto de "Preparación" al entrar en juego. */
  onEnter?: (state: GameState, self: StoryCardInPlay) => Message[]
}

export interface TreacheryBehavior {
  /** Only player movement is forbidden; scenario card effects can still move the investigator. */
  blocksPlayerMovement?: (
    state: GameState,
    self: Treachery,
    investigator: InvestigatorId,
  ) => boolean
  /** In a threat area: modifies its investigator's maximum hand size (Drawing the Sign). */
  handSize?: number
  /** Tests that fail on a tie (The 13th Vision). */
  failsTies?: (state: GameState, self: Treachery, test: SkillTest) => boolean
  /** In a threat area: kinds of action its investigator cannot take now (Arm Injury). */
  bansActions?: (state: GameState, self: Treachery) => string[]
  /** Receives `afterCompletedAction`. */
  observesCompletedActions?: boolean
  /** Its investigator cannot take actions, trigger abilities or play cards (Narcolepsy). */
  paralyzes?: boolean
  /**
   * Its investigator cannot commit cards to other investigators' tests, nor affect them with
   * player card effects, except by causing damage or horror (Self-Centered).
   */
  isolates?: boolean
  /** In a threat area: its investigator pays this many resources per matching committed icon. */
  commitCostPerIcon?: number
  /** Printed [reaction] abilities of a treachery in play (Unbroken Web). */
  reactions?: (state: GameState, trigger: Trigger, self: Treachery) => ReactionOption[]
  /** What the generic `tokens` on this treachery represent, for display (Unbroken Web: horror). */
  tokenKind?: 'resource' | 'clue' | 'damage' | 'horror' | 'doom'
  blanksAssetTrait?: string
  /** Deja en blanco el texto de un apoyo concreto (Confianza rota, vinculada a un Aliado). */
  blanksAsset?: (state: GameState, self: Treachery, asset: Asset) => boolean
  /** Additional costs for an investigator to play that card ("I'll do it myself"). */
  playCosts?: (
    state: GameState,
    self: Treachery,
    investigator: InvestigatorId,
    code: CardCode,
  ) => Message[]
  /** Sets the base skill value of that test (Hasty Repairs). */
  skillBase?: (state: GameState, self: Treachery, test: SkillTest) => number | undefined
  /** Additional cost to trigger an ability on the asset it is attached to (Whispers of Power). */
  attachedAbilityCost?: (
    state: GameState,
    self: Treachery,
    asset: Asset,
    by: InvestigatorId,
  ) => Message[]
  blocksPlayTrait?: string
  beforeDamage?: (
    state: GameState,
    self: Treachery,
    damage: Extract<Message, { type: 'TakeDamage' }>,
  ) => Message[] | null
  skillModifier?: (state: GameState, self: Treachery, test: SkillTest) => number
  allDamageDirect?: boolean
  /** Resolves on drawing the card, even if its revelation is subsequently canceled. */
  onDraw?: (state: GameState, investigator: InvestigatorId, self: Treachery) => Message[]
  /** Additional movement cost; the supplied move already marks this treachery as checked. */
  beforeMove?: (
    state: GameState,
    self: Treachery,
    move: Extract<Message, { type: 'MoveTo' }>,
  ) => Message[] | null
  /** Acciones adicionales para entrar o salir de la localización a la que está unida (Arcane Lock). */
  moveCost?: number
  /** Modificador al velo de la localización a la que está unida (Flash Flood). */
  shroudModifier?: number
  /** Efecto de campaña si sigue en juego cuando termina la partida (o su dueño es eliminado). */
  whenGameEnds?: (state: GameState, self: Treachery) => Message[]
  code: CardCode
  /** Mensajes de su revelación. Si no la coloca en juego, se descarta al terminar. */
  revelation: (state: GameState, investigator: InvestigatorId, self: Treachery) => Message[]
  /**
   * En la zona de amenaza: coste adicional para que su investigador negocie (¿Qué has
   * hecho?). `null` si no puede pagarlo.
   */
  parleyCost?: (state: GameState, investigator: InvestigatorId) => Message[] | null
  /** In play next to the agenda: additional actions each investigator spends to parley. */
  parleyActions?: number
  /** Habilidades forzadas mientras está en juego. */
  forced?: (state: GameState, trigger: Trigger, self: Treachery) => Message[]
  abilities?: AbilitiesFn<Treachery>
  /** Attached to an enemy elsewhere: its abilities can still be used from here (Bonded). */
  abilitiesFrom?: (state: GameState, self: Treachery, location: LocationId) => boolean
  /** Fast abilities usable in any player window. */
  fastOptions?: (state: GameState, self: Treachery) => ReactionOption[]
  /** En la zona de amenaza: su dueño no puede jugar apoyos ni usar los de sus apoyos (The Necronomicon). */
  blocksAssets?: boolean
  /** Healed as if it were a single point of damage or horror on you, then discarded (Frostbitten). */
  healsAs?: 'damage' | 'horror'
  blocksAssetReady?: boolean
  healthModifier?: number
  sanityModifier?: number
  cannotDiscard?: boolean
  /** Opciones durante la ventana de comprometer (Posesión (Traidora), desde la mano). */
  testOptions?: (state: GameState, test: SkillTest, self: Treachery) => ReactionOption[]
  /** Unida a una localización: los investigadores no pueden salir de ella (Secret Door). */
  blocksLeaving?: boolean
  /** El Lugar al que está unida no puede investigarse (Puerta cerrada con llave). */
  blocksInvestigation?: boolean
  /** En la zona de amenaza, como un apoyo: ranuras de su investigador que ocupa (Camisa de fuerza). */
  occupiesSlots?: Partial<Record<SlotType, number>>
  /**
   * En la zona de amenaza (o Oculta en la mano): lo que su investigador no puede hacer.
   * Tipos de carta que no puede jugar o comprometer, habilidades [fast] y moverse
   * más de una vez por turno (Whispers in Your Head, Dissonant Voices).
   */
  restricts?: {
    play?: PlayerCardDef['type'][]
    commit?: PlayerCardDef['type'][]
    fastAbilities?: boolean
    moveOncePerTurn?: boolean
    /** No puede atacar a enemigos con este rasgo (Regalo de la locura: Piedad). */
    attackTrait?: string
    /** No puede activar habilidades [action] de Lugares (Regalo de la locura: Miseria). */
    locationActionAbilities?: boolean
    /** Its investigator cannot heal damage (Called to Guinée). */
    damageHealing?: boolean
  }
  /** Se descarta en cuanto deja de cumplirse (Spires of Carcosa: su Lugar sin perdición). */
  persistsWhile?: (state: GameState, self: Treachery) => boolean
  /** En la zona de amenaza: acciones adicionales que cuesta una acción básica (Frozen in Fear). */
  actionCost?: (state: GameState, self: Treachery, action: Action) => number
  /** Vinculada a un enemigo: cambia sus valores y le quita palabras clave (Llevado a la locura). */
  attachedEnemy?: {
    fight?: number
    evade?: number
    health?: number
    loses?: EnemyKeyword[]
    gains?: EnemyKeyword[]
  }
  /** Attached to an enemy: tests or choices resolved when that enemy would ready (Bind Monster). */
  attachedWouldReady?: (state: GameState, self: Treachery) => Message[]
  /** Attached to an enemy: that enemy cannot attack (Abyssal Rot). */
  attachedEnemyCannotAttack?: boolean
  /** Attached to an enemy: that enemy cannot move (Virescent Rot). */
  attachedEnemyCannotMove?: boolean
  /** A bonded attachment returns to its owner when its host leaves play. */
  setAsideWhenEnemyLeaves?: boolean
  whenAttachedEnemyDefeated?: (state: GameState, self: Treachery, enemy: Enemy) => Message[]
  /** Attached to an enemy: that enemy cannot ready (Restrained). */
  attachedEnemyCannotReady?: boolean
  /** Attached to an enemy: when it would ready, this card is discarded instead (Snare Trap). */
  attachedDiscardInsteadOfReady?: boolean
  /** Attached to an enemy: doom cannot be placed on it (Handcuffs). */
  attachedEnemyNoDoom?: boolean
  /** Attached to an enemy: skill value bonus while fighting it (Hunter's Mark). */
  attachedFightSkillBonus?: number
  /** Only while the attached enemy is non-[[Elite]] (Handcuffs). */
  attachedNonEliteOnly?: boolean
}

export interface EnemyBehavior {
  /** This investigator cannot parley with it (Zamacona). */
  cannotParley?: (state: GameState, self: Enemy, investigator: InvestigatorId) => boolean
  attacksDealDirect?: boolean
  /** Al evitarlo no se agota: se resuelven estos mensajes en su lugar (Emisario cósmico). */
  insteadOfExhausting?: (state: GameState, self: Enemy) => Message[] | null
  /** An engaged investigator can only discover clues through investigation results. */
  cluesOnlyByInvestigating?: boolean
  /** RR Cannot: cards cannot leave the discard of an investigator engaged with this enemy. */
  locksEngagedDiscard?: boolean
  /** Permiso de combate remoto; no lo coloca allí ni permite enfrentarlo/evadirlo. */
  fightFromAnywhere?: boolean
  /**
   * RR Immune: "immune to player card effects" (Feline Hybrid). Player card effects can neither
   * choose it as a target (attacks from player cards) nor damage it.
   */
  immuneToPlayerCards?: boolean
  /** An investigator defeated by this attack is killed instead. */
  attackKills?: boolean
  /** This investigator can neither attack, damage nor defeat it (Your Worst Nightmare). */
  cannotBeHarmedBy?: (state: GameState, self: Enemy, investigator: InvestigatorId) => boolean
  /** The printed text box of this investigator is treated as blank (Stubborn Detective). */
  blanksInvestigator?: (state: GameState, self: Enemy, investigator: Investigator) => boolean
  canBeAttacked?: (
    state: GameState,
    self: Enemy,
    investigator: InvestigatorId,
    source?: CardCode,
  ) => boolean
  tokenModifier?: (state: GameState, self: Enemy, test: SkillTest, modifier: number) => number
  entersExhausted?: boolean
  /** This weakness is set aside, out of play, while no copy of this asset is in play. */
  setAsideWithoutAsset?: CardCode
  /** This weakness is shuffled into its owner's deck whenever it leaves play. */
  shufflesWhenLeaving?: boolean
  insteadOfRemove?: (state: GameState, self: Enemy) => Message[] | null
  healthModifier?: (state: GameState, self: Enemy) => number
  attackModifier?: (
    state: GameState,
    self: Enemy,
    investigator: InvestigatorId,
  ) => { damage: number; horror: number }
  code: CardCode
  /** Assign this kind of attack damage to assets with the trait before other targets. */
  assignFirst?: Partial<Record<'damage' | 'horror', string>>
  forced?: (state: GameState, trigger: Trigger, self: Enemy) => Message[]
  /** Habilidades del enemigo para los investigadores de su localización (parlamento…). */
  abilities?: AbilitiesFn<Enemy>
  /** Reacciones que el enemigo ofrece a los investigadores (códex). */
  reactions?: (state: GameState, trigger: Trigger, self: Enemy) => ReactionOption[]
  /** Al atacar, antes de resolver el ataque (Daga de la fortuna: comprueba iconos). */
  onAttack?: (state: GameState, self: Enemy, investigator: InvestigatorId) => Message[]
  /** Modificador a las habilidades de los investigadores de su localización (Whippoorwill). */
  skillModifier?: (state: GameState, self: Enemy, test: SkillTest) => number
  /** Sets the base skill value of a test against it (Agent Fletcher). */
  skillBase?: (state: GameState, self: Enemy, test: SkillTest) => number | undefined
  /**
   * Errante: localizaciones hacia las que se mueve en el paso 3.2 (vacío si ninguna).
   * `null`: ahora no tiene Errante (y, si lo tiene, resuelve Cazador).
   */
  patrol?: (state: GameState, self: Enemy) => LocationId[] | null
  /** Ahora no tiene Cazador aunque esté impreso (Seguridad del hotel con Clientes en juego). */
  losesHunter?: (state: GameState, self: Enemy) => boolean
  /**
   * Al ir a descartarse (también tras ser derrotado): si devuelve mensajes, se resuelven
   * en su lugar y sigue en juego. La derrota cuenta igualmente (El Extranjero, acto 2).
   */
  insteadOfDiscard?: (state: GameState, self: Enemy) => Message[] | null
  /** Al ir a ser derrotado: si devuelve mensajes, se resuelven en su lugar (no se derrota). */
  wouldBeDefeated?: (state: GameState, self: Enemy) => Message[] | null
  /**
   * Instrucción de aparición variable ("Lugar más cercano con…"): localizaciones
   * posibles para el investigador que lo roba. Vacío: no puede aparecer y se descarta.
   */
  spawn?: (state: GameState, investigator: InvestigatorId) => LocationId[] | null
  /** Gana Oleada (Clientas del hotel con el Director en juego). */
  surge?: (state: GameState) => boolean
  /** Cuando fuese a recibir daño: el daño que recibe en realidad y efectos añadidos. */
  damageTaken?: (
    state: GameState,
    self: Enemy,
    amount: number,
    source: DamageSource,
    /** Investigator who deals the damage, if any. */
    by?: InvestigatorId,
  ) => { amount: number; then?: Message[] }
  /** Los investigadores de su Lugar no pueden descubrir ni tomar el control de pistas. */
  blocksCluesHere?: boolean
  /** Additional actions to enter or leave its location (Giant Albino Penguin). */
  moveCost?: number
  /** Sus ataques no pueden cancelarse (Sebastien Moreau). */
  attacksCannotBeCanceled?: boolean
  /** No ataca en la misma fase en la que se movió por Cazador (Glotón del manicomio). */
  noAttackAfterHunting?: boolean
  /** Su daño y horror se asignan a una sola carta hasta llenarla (Bestia de Aldebarán). */
  concentratedAssignment?: boolean
}

export interface LocationBehavior {
  /** Revelation of a single-sided location just put into play from an encounter zone. */
  revelation?: (state: GameState, self: Location, investigator: InvestigatorId) => Message[]
  code: CardCode
  /** Solo se ofrecen a investigadores en la localización (ya revelada). */
  abilities?: AbilitiesFn<Location>
  forced?: (state: GameState, trigger: Trigger, self: Location) => Message[]
  /** Forzado al revelarse, ya revelada (Vestíbulo: pone en juego dos Puertas). */
  onReveal?: (state: GameState, self: Location, investigator?: InvestigatorId) => Message[]
}

export interface AgendaBehavior {
  /** After its reverse resolves, return this agenda to its front instead of replacing it. */
  repeats?: boolean
  code: CardCode
  /** Enemigos que no pueden recibir daño mientras este plan está en juego. */
  enemyImmune?: (state: GameState, enemy: Enemy) => boolean
  abilities?: AbilitiesFn<Agenda>
  forced?: (state: GameState, trigger: Trigger, self: Agenda) => Message[]
  /**
   * Al ir a avanzar por llegar a su umbral de perdición: si devuelve mensajes, se
   * resuelven en su lugar (La aterradora verdad).
   */
  insteadOfAdvance?: (state: GameState) => Message[] | null
  /** Se omite el paso "Coloca 1 perdición en el plan" de la fase de Mitos. */
  skipsMythosDoom?: boolean
  /** Las pistas colocadas sobre un enemigo pasan a ser perdición. */
  enemyCluesBecomeDoom?: boolean
  /** Instrucciones del reverso al avanzar. */
  onAdvance?: (state: GameState) => Message[]
  /** Instrucciones del reverso que se resuelven con el plan siguiente ya en juego. */
  afterAdvance?: (state: GameState) => Message[]
  /** Perdición que cuenta para su umbral, si no es la total en juego (La primera noche). */
  thresholdDoom?: (state: GameState) => number
}

export interface ActBehavior {
  /** Mandatory objective that still spends its printed clue threshold. */
  objectiveRequiresClues?: boolean
  code: CardCode
  abilities?: AbilitiesFn<Act>
  forced?: (state: GameState, trigger: Trigger, self: Act) => Message[]
  /** Para actos con objetivo de condición (`advanceTiming: 'objective'`). */
  objectiveMet?: (state: GameState) => boolean
  /** Las pistas de un investigador eliminado van al acto en vez de a su Lugar. */
  eliminatedCluesToAct?: boolean
  /** Instrucciones del reverso al avanzar. */
  onAdvance?: (state: GameState) => Message[]
}

/**
 * RR: a skill test initiated by an ability or effect of a scenario card (the scenario
 * reference card, locations, agendas, acts, story cards and encounter cards) is a skill test
 * on a scenario card: the tests in what those behaviors return are tagged `scenario`.
 */
export function onScenarioCard<T>(value: T, tag = 'scenario'): T {
  if (!value || typeof value !== 'object') return value
  let changed = false
  const walk = (v: unknown) => {
    const tagged = onScenarioCard(v, tag)
    if (tagged !== v) changed = true
    return tagged
  }
  const out = Array.isArray(value)
    ? value.map(walk)
    : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]))
  const result = (changed ? out : value) as Record<string, unknown>
  const tags = result.tags as string[] | undefined
  if (
    tag === 'scenario' &&
    !Array.isArray(value) &&
    ['MoveTo', 'ChooseMove'].includes(String(result.type))
  )
    return { ...result, encounterEffect: true } as T
  return (
    !Array.isArray(value) && result.type === 'BeginSkillTest' && !tags?.includes(tag)
      ? { ...result, tags: [...(tags ?? []), tag] }
      : result
  ) as T
}

/** Tags the tests started by a scenario card's behavior (`specific` returns a whole state). */
function scenarioCardBehavior<B extends object>(
  behavior: B,
  applies: () => boolean = () => true,
  tag = 'scenario',
): B {
  return Object.fromEntries(
    Object.entries(behavior).map(([key, value]) => [
      key,
      typeof value === 'function' && key !== 'specific'
        ? (...args: unknown[]) => {
            const result = (value as (...a: unknown[]) => unknown)(...args)
            return applies() ? onScenarioCard(result, tag) : result
          }
        : value,
    ]),
  ) as B
}

const scenarios = new Map<string, ScenarioBehavior>()
const stories = new Map<CardCode, StoryBehavior>()

export function registerStory(behavior: StoryBehavior): void {
  stories.set(behavior.code, scenarioCardBehavior(behavior))
}

export function storyBehavior(code: CardCode): StoryBehavior | undefined {
  return stories.get(code)
}
const treacheries = new Map<CardCode, TreacheryBehavior>()
const enemies = new Map<CardCode, EnemyBehavior>()
const locations = new Map<CardCode, LocationBehavior>()
const agendas = new Map<CardCode, AgendaBehavior>()
const acts = new Map<CardCode, ActBehavior>()

export function registerScenario(behavior: ScenarioBehavior): void {
  scenarios.set(behavior.id, scenarioCardBehavior(behavior))
}

export function registerTreachery(behavior: TreacheryBehavior): void {
  // Player weaknesses (The Necronomicon, Weight of the World…) are player cards.
  treacheries.set(
    behavior.code,
    scenarioCardBehavior(
      scenarioCardBehavior(behavior, () => true, 'treachery'),
      () => !playerCards.has(behavior.code),
    ),
  )
}

export function registerEnemy(behavior: EnemyBehavior): void {
  // Tests of abilities printed on an enemy target that enemy (Contingency).
  const abilities = behavior.abilities
  const targeting = abilities
    ? {
        ...behavior,
        abilities: (...args: Parameters<typeof abilities>) =>
          onScenarioCard(abilities(...args), 'enemy'),
      }
    : behavior
  enemies.set(
    behavior.code,
    scenarioCardBehavior(targeting, () => !playerCards.has(behavior.code)),
  )
}

export function registerLocation(behavior: LocationBehavior): void {
  locations.set(behavior.code, scenarioCardBehavior(behavior))
}

export function registerAgenda(behavior: AgendaBehavior): void {
  agendas.set(behavior.code, scenarioCardBehavior(behavior))
}

export function registerAct(behavior: ActBehavior): void {
  acts.set(behavior.code, scenarioCardBehavior(behavior))
}

export function scenarioBehavior(id: string): ScenarioBehavior | undefined {
  return scenarios.get(id)
}

export function activeTreacheryBehavior(
  state: GameState,
  card: Treachery,
): TreacheryBehavior | undefined {
  return card.blankedUntilRound === state.round ||
    scenarioBehavior(state.scenarioId)?.blanksTreachery?.(state, card)
    ? undefined
    : treacheryBehavior(card.code)
}

export function treacheryBehavior(code: CardCode): TreacheryBehavior | undefined {
  return treacheries.get(code)
}

export function enemyBehavior(code: CardCode): EnemyBehavior | undefined {
  return enemies.get(code)
}

/** RR Blank: the abilities of an enemy in play, unless its printed text box is blank. */
export function activeEnemyBehavior(
  enemy: { code: CardCode; blankedText?: unknown } | undefined,
): EnemyBehavior | undefined {
  return !enemy || enemy.blankedText ? undefined : enemies.get(enemy.code)
}

/**
 * Código impreso de una localización: las copias de una misma carta en juego llevan un
 * sufijo `~n` en su id (Arcadas de piedra en La máscara pálida).
 */
export const printedCode = (id: string): CardCode => id.replace(/~\d+$/, '')

export function locationBehavior(code: CardCode): LocationBehavior | undefined {
  return locations.get(printedCode(code))
}

export function agendaBehavior(code: CardCode | undefined): AgendaBehavior | undefined {
  return code === undefined ? undefined : agendas.get(code)
}

export function actBehavior(code: CardCode | undefined): ActBehavior | undefined {
  return code === undefined ? undefined : acts.get(code)
}

// ---------------------------------------------------------------------------
// Cartas de jugador
// ---------------------------------------------------------------------------

export type AssetUpgrade = NonNullable<Asset['upgrades']>[number]

export interface PlayerCardBehavior {
  /** Replace normal played-asset entry, e.g. entry under another investigator's control. */
  playAsset?: (
    state: GameState,
    by: InvestigatorId,
    entry: Extract<Message, { type: 'PutAssetIntoPlay' }>,
  ) => Message[]
  /** Play this physical event as one of these events; it is removed instead of discarded. */
  copyFromDiscard?: boolean
  /** Optional triggered effects during a test. Static restrictions remain in force. */
  ignoreLocalTriggersDuringInvestigation?:
    boolean | ((state: GameState, test: SkillTest) => boolean)
  ignoreTriggersWhileCommitted?: boolean
  observesTurnEnding?: boolean
  observesScenarioDoom?: boolean
  copyEvents?: (state: GameState, investigator: InvestigatorId) => CardCode[]
  /** Subscribe to doom placed on a previously doom-free card. */
  observesDoomPlacement?: boolean
  /** A replacement reaction before drawing the top encounter card. */
  observesEncounterDraw?: boolean
  observesPlayerDraw?: boolean
  /**
   * Event in hand, or attached to the asset (`index`), that lets attacks of its fight abilities
   * target other enemies: the enemies allowed and what is resolved before the ability.
   */
  supportsAttacks?: (
    state: GameState,
    investigator: InvestigatorId,
    asset: Asset,
    index?: number,
  ) => { enemies: Enemy['id'][]; before: Message[] } | null
  /** Attached: its host cannot attack enemies engaged with its controller (Telescopic Sight). */
  attachedOnlyDistant?: boolean
  /** Reaction to its own departure, resolved while it is still in play (Remington). */
  whenLeavesPlay?: (state: GameState, self: Asset) => Message[]
  /** In hand: may react when an asset runs out of uses (One in the Chamber). */
  observesEmptied?: boolean
  /** Its controller may pay for this card, played by another investigator (Charles Ross). */
  paysForOthers?: (state: GameState, self: Asset, player: InvestigatorId, code: CardCode) => boolean
  /** In hand: may be played as the upkeep phase begins (Mind Wipe). */
  observesUpkeepBegins?: boolean
  /** Location attachment that reacts to its owner's activated asset abilities (Spiritual Echo). */
  observesActivations?: boolean
  /** Location attachment that reacts to enemies leaving its location (Doppelgänger). */
  observesDepartures?: boolean
  /** Shroud value of the location this asset is attached to (The Skeleton Key). */
  setsShroud?: number
  /** Slots granted at the moment, depending on the state of the asset (Binder's Jar). */
  currentExtraSlots?: (state: GameState, self: Asset) => Partial<Record<SlotType, number>>
  /** Subscribe to losses of cards, resources or actions caused by encounter cards. */
  observesLosses?: boolean
  observesTreacheryDiscard?: boolean
  /** Reacts to any treachery entering play (Darrell's Kodak). */
  observesTreacheryEntry?: boolean
  /** Who may control an asset its controller is playing (Shrewd Dealings). */
  choosesController?: (state: GameState, self: Asset, code: CardCode) => InvestigatorId[]
  observesHealing?: boolean
  /** Healing beyond an investigator's damage or horror still counts and is kept on this asset. */
  storesExcessHealing?: boolean
  /** Printed ★ health and sanity: it has no maximum. */
  unlimitedVitals?: boolean
  moveAction?: boolean
  engageAction?: boolean
  /** Choose an event target before resource payment and attacks of opportunity. */
  playEnemyChoices?: (
    state: GameState,
    investigator: InvestigatorId,
  ) => { enemy: string; effect: Message[]; quiet?: boolean }[]
  /** Abilities printed on a location attachment, usable by investigators there. */
  locationAttachmentAbilities?: (
    state: GameState,
    self: LocationAttachment,
    investigator: InvestigatorId,
  ) => AbilityOption[]
  /** Connections used only for investigator movement, never for enemy movement. */
  movementConnections?: (state: GameState, self: LocationAttachment) => LocationId[]
  /** Printed activated abilities usable while this card is in hand. */
  handAbilities?: (state: GameState, investigator: InvestigatorId) => AbilityOption[]
  drawStoredOnLeave?: boolean
  /** Its attached cards are set aside, instead of discarded, when it leaves play. */
  setsAsideStoredOnLeave?: boolean
  /** Its attached cards may be committed as if they were in its controller's hand. */
  commitsStoredCards?: boolean
  /** It is set aside, out of play, once it has no uses. */
  setAsideWhenEmpty?: boolean
  storesForeignDraws?: boolean
  whenGameEndsInPlay?: (
    state: GameState,
    self: Asset,
    reason: 'gameEnds' | 'elimination',
  ) => Message[]
  playsStoredCards?: boolean
  exhaustToPlayStored?: boolean
  /** Uses spent as an additional cost to play a stored card. */
  storedUseCost?: number
  /** The stored card stays attached after it is played. */
  keepsPlayedStored?: boolean
  /** Events playable from the discard pile by spending 1 use, then removed from the game. */
  playsDiscardEvents?: (code: CardCode) => boolean
  /** It can play an event again, or keep it attached, after it resolves. */
  replaysEvents?: boolean
  hiddenStoredCards?: boolean
  storedLimit?: number
  discardWhenStoredEmpty?: boolean
  attachmentLimit?: number
  attachmentSlots?: 'all' | 'hand'
  blanksAttachedAsset?: boolean
  attachedDoomDiscount?: number
  observesLethalAssignments?: boolean
  /** Its reactions to assigned damage happen even if that damage defeats it (Guardian Angel). */
  reactsWhenDefeated?: boolean
  observesAssetDiscards?: boolean
  attachedExtraSlots?: SlotType[]
  attachedTraits?: string[]
  attachedTestOptions?: (
    state: GameState,
    host: Asset,
    index: number,
    test: SkillTest,
  ) => ReactionOption[]
  attachedReactions?: (
    state: GameState,
    trigger: Trigger,
    host: Asset,
    index: number,
  ) => ReactionOption[]
  /** Research card seen in a search of its controller's own deck (once per search). */
  researchEffect?: (state: GameState, investigator: InvestigatorId) => Message[]
  /** Printed permission to commit this card from its owner's discard pile. */
  commitFromDiscard?: boolean
  /** Its printed restriction applies only to readying in upkeep. */
  noUpkeepReady?: boolean
  /**
   * Uses on this asset may be spent as if they were on other assets its controller
   * controls with one of these traits and the same use type (Typewriter: Tome secrets).
   */
  lendsUses?: { traits: string[]; types?: string[]; atLocation?: boolean }
  /** Continuous health/sanity granted to controlled assets with that printed statistic. */
  controlledAssetVitals?: { health?: number; sanity?: number }
  /** This asset allows uses on another controlled asset to pay for a card. */
  usesAsResourcesAura?: (
    state: GameState,
    self: Asset,
    donor: Asset,
    payer: InvestigatorId,
    code: CardCode,
  ) => boolean

  /** Reactions printed on the event whose resolving effect initiated this test. */
  effectReactions?: (
    state: GameState,
    trigger: Trigger,
    investigator: InvestigatorId,
  ) => ReactionOption[]

  /** Opens a reaction window after it is exhausted (Bonnie Walsh). */
  observesExhaust?: boolean
  /** An enemy weakness that stays in hand, where its owner may fight or evade it (Watcher). */
  hiddenInHand?: boolean
  /** Keep the top encounter card revealed while this asset is active. */
  revealsEncounterTop?: boolean
  /** Optional modifiers of the card being played; one choice per source asset. */
  playModifiers?: (
    state: GameState,
    self: Asset,
    code: CardCode,
    fast: boolean,
  ) => {
    discount?: number
    skillBonus?: number
    noOpportunity?: boolean
    costs: Message[]
  }[]
  /** Any investigator at its controller's location may activate its abilities. */
  sharedAbilities?: boolean
  /** Reacts to emptied hands and to encounter cards discarded from play by an effect. */
  observesHandAndDiscards?: boolean
  /** Replaces the usual rule about whose damage it may be assigned (Summoned Servitor). */
  soaksFor?: (state: GameState, self: Asset, investigator: InvestigatorId) => boolean | undefined
  /** Its modifiers also apply to cards played by others at its controller's location. */
  modifiesNearbyPlays?: boolean
  /** Skill tested instead of paying that card's resource cost (Shining Trapezohedron). */
  paysWithTest?: (state: GameState, self: Asset, code: CardCode) => SkillType | null
  /** Reacts when phases begin and end (The Gold Pocket Watch). */
  observesPhases?: boolean
  /** In hand: may undo the action just completed (Time Warp). */
  undoesActions?: boolean
  /** May seal on itself the bless tokens a test would remove (Nephthys). */
  sealsRemovedBless?: boolean
  /** Continuous resource-cost change while controlled (Ceremonial Robes). */
  playedCardCostModifier?: (state: GameState, self: Asset, code: CardCode) => number
  excludesDeckSlots?: SlotType[]
  /** Printed investigator-trait restriction; applies even to off-class permissions. */
  requiredInvestigatorTraits?: string[]
  /** Extra initial uses granted to matching controlled assets (Locked and Loaded). */
  initialUsesBonus?: (code: CardCode) => number
  firstInvestigateSafe?: boolean
  observesEventPlay?: boolean
  /** Only printed per-subtitle deck limits use this grouping. */
  deckLimitBySubtitle?: boolean
  recordsEntryTurn?: boolean
  observesCommitCopies?: boolean
  fightAction?: boolean
  /** In hand: it may be played after an attack that was canceled (Counterpunch). */
  observesCanceledAttacks?: boolean
  additionalPlayDiscard?: { max: number }
  selfCostModifier?: (
    state: GameState,
    investigator: InvestigatorId,
    from?: 'hand' | 'discard',
  ) => number
  requiredResearch?: string
  /** Move one point only from horror about to be placed on the controller. */
  takesOwnerHorror?: boolean
  /** Forced consequences of leaving play, independent of the actual destination. */
  afterLeavingPlay?: (state: GameState, self: Asset) => Message[]
  assignmentTraitLimit?: { trait: string; amount: number }
  /** Replace a controlled asset's departure; terminal removals mark leavingResolved. */
  leavesPlay?: (
    state: GameState,
    self: Asset,
    reason: 'discard' | 'defeated' | 'resigned' | 'other',
  ) => Message[] | null
  /** Printed permission to play this fast event in any player window. */
  playInAnyFastWindow?: boolean
  /** Dynamic modifiers of the test explicitly initiated by this event. */
  effectSkillModifier?: (state: GameState, test: SkillTest) => number
  effectAttackDamage?: (state: GameState, test: SkillTest) => number
  /** Asset fast abilities offered in every supported player window. */
  fastOptions?: (state: GameState, self: Asset) => ReactionOption[]
  /** Fast abilities of unowned assets, including printed access from adjacent locations. */
  placedFastOptions?: (state: GameState, self: PlacedAsset) => ReactionOption[]
  /**
   * Continuous additional actions, consumed before ordinary actions (Leo De Luca); a function
   * when they depend on a condition (The Black Fan: 1 with 15 or more resources).
   */
  additionalTurnActions?: number | ((state: GameState, self: Asset) => number)
  additionalEngageActions?: number
  /** Starting: after the opening hand and mulligan, it may be searched for and added to hand. */
  starting?: boolean
  /** Reactions of this card while committed to the current test (Contingency). */
  committedReactions?: (
    state: GameState,
    trigger: Trigger,
    committedBy: InvestigatorId,
  ) => ReactionOption[]
  /** Printed maximum of one asset with this trait per investigator. */
  limitTrait?: string
  /**
   * The card cannot enter play by any means right now (RR Seal: the token to seal is not in
   * the chaos bag). Checked when it would be put into play, not only when it is played.
   */
  cannotEnterPlay?: (state: GameState, investigator: InvestigatorId) => boolean
  /** Assign non-direct damage/horror here before the controller's investigator. */
  beforeOwnerAssignment?: ('damage' | 'horror')[]
  limitTitle?: boolean
  /** Opens the printed reaction window after moving, before enemy engagement. */
  reactsBeforeEngagement?: boolean
  /** A player-card revelation, resolved from hand after weaknesses in the draw batch. */
  revelation?: (state: GameState, investigator: InvestigatorId) => Message[]
  /** Dilemma cards share their printed maximum across the group each round. */
  dilemma?: boolean
  /** Continuous permission from an asset to help a test at any other location. */
  remoteCommit?: boolean
  /** If committing, this controller must contribute at least this many cards. */
  minimumCommittedCards?: number
  /** Permission printed on a committed card to help from another location. */
  commitFromLocation?: (state: GameState, test: SkillTest, by: InvestigatorId) => boolean
  /** Continuous modifiers while this event is attached to an asset. */
  attachedVitals?: { health?: number; sanity?: number }
  /**
   * En juego: cambia la salud o la cordura de su dueño (El Manto Andrajoso, -1 cordura); una
   * función si depende de una condición (The Black Fan: +1/+1 con 10 o más recursos).
   */
  ownerVitals?:
    | { health?: number; sanity?: number }
    | ((state: GameState, self: Asset) => { health?: number; sanity?: number })
  /** En la mano: cambia el coste de cada otra carta de la mano (Broche de ónice negro). */
  handCostModifier?: number
  /** Constant skill modifier from each physical copy in this investigator's hand. */
  handSkillModifier?: (state: GameState, investigator: InvestigatorId, test: SkillTest) => number
  /** A play action is forbidden, but playing through a card effect remains legal. */
  cannotPlayAction?: boolean
  /** Bonus to each skill while resolving a triggered ability of the host asset. */
  attachedResolvingSkills?: number | ((self: AssetUpgrade) => number)
  /** Skill bonus while attacking with the host asset. */
  attachedAttackSkill?: number | ((self: AssetUpgrade) => number)
  /** Extra damage dealt by successful attacks with the host asset. */
  attachedAttackDamage?: (state: GameState, test: SkillTest, self: AssetUpgrade) => number
  /** Failed attacks with the host deal no damage to another investigator. */
  attachedSparesOthers?: (self: AssetUpgrade) => boolean
  /** The host does not take up any slots. */
  attachedSlotless?: (self: AssetUpgrade) => boolean
  /** Action abilities of the host do not provoke attacks of opportunity. */
  attachedQuiet?: (self: AssetUpgrade) => boolean
  /** Fast abilities printed on this event, usable in any player window. */
  attachedFastOptions?: (state: GameState, host: Asset, index: number) => ReactionOption[]
  /** After its owner attaches another card to the host. */
  afterHostUpgraded?: (host: Asset, index: number, code: CardCode) => Message[]
  /** After an event of its owner spends or places uses of the host. */
  afterHostUsesByEvent?: (host: Asset, index: number, event: CardCode) => Message[]
  /** After its owner resolves an action ability of the host. */
  afterHostAction?: (host: Asset, index: number) => Message[]
  /** Its owner resigned or the game ended while attached. */
  attachedGameEnd?: (
    state: GameState,
    host: Asset,
    index: number,
    reason: 'gameEnds' | 'elimination',
  ) => Message[]
  /** Extra damage dealt to Monster enemies by successful attacks with the host asset. */
  attachedMonsterDamage?: number
  /** Hand/accessory slots the host stops taking up while attached (Tinker). */
  attachedSlotReduction?: number
  /** Optional reaction after the host asset is discarded; the attachment has left play too. */
  afterHostDiscarded?: (
    state: GameState,
    host: Asset,
    self: { code: CardCode; owner: InvestigatorId },
  ) => Choice | null
  /** Optional reaction after the host asset exhausts (index in host.upgrades). */
  afterHostExhausted?: (state: GameState, host: Asset, index: number) => Choice | null
  /** Triggered abilities printed on this event while it is attached (index in host.upgrades). */
  attachedAbilities?: (
    state: GameState,
    host: Asset,
    index: number,
    investigator: InvestigatorId,
  ) => AbilityOption[]
  /** While committed, treat the modifier of these tokens as this value (Skeptic, Accursed). */
  committedTokenModifiers?: Partial<Record<'bless' | 'curse', number>>
  /** Additive difficulty modifier while this card is committed. */
  committedDifficulty?: number
  /** Printed permission to commit without matching icons (e.g. Take Heart). */
  commitWithoutIcons?: boolean
  /** This card must be committed from hand to each eligible test performed by its owner. */
  mandatoryCommit?: boolean
  /** Its matching icons subtract from the skill value, retaining ordinary eligibility. */
  subtractsIcons?: boolean
  /** This card must be the only card committed, including other investigators. */
  exclusiveCommit?: boolean
  /** Damage added by a committed card to the attack itself, before defeat checks. */
  committedAttackDamage?: (state: GameState, test: SkillTest, by: InvestigatorId) => number
  /** Clues added to the successful investigation result, before discovery triggers. */
  committedInvestigationClues?: (state: GameState, test: SkillTest, by: InvestigatorId) => number
  /** Additional icons on this card, evaluated both in hand and while committed. */
  additionalIcons?: (
    state: GameState,
    test: SkillTest,
    by: InvestigatorId,
    zone?: 'hand' | 'discard' | 'committed' | 'beneath',
  ) => PlayerCardDef['icons']
  /** Additional printed restriction, evaluated for the investigator committing this card. */
  canCommit?: (
    state: GameState,
    test: SkillTest,
    by: InvestigatorId,
    zone?: 'hand' | 'discard' | 'beneath',
  ) => boolean
  /** While committed, double the icons of each other committed card. */
  doublesOtherCommittedIcons?: boolean

  /** Optional cost increases selected before paying (Favor events). Costs are additive. */
  playVariants?: (
    state: GameState,
    investigator: InvestigatorId,
    /** The action to play it is already spent. */
    paid?: boolean,
    /** `quiet`: an option with a Fight designator does not provoke attacks of opportunity. */
  ) => { id: number; cost: number; label: string; quiet?: boolean }[]
  /** Pure, serializable continuations for delayed decisions and effects. */
  effect?: (
    state: GameState,
    investigator: InvestigatorId,
    step: string,
    data: Record<string, string | number | boolean>,
  ) => Message[]
  beforeResults?: (state: GameState, test: SkillTest, self: Asset) => Message[]
  /** ST.8, before committed cards leave the test; runs once for the source asset. */
  beforeTestEnds?: (state: GameState, test: SkillTest, self: Asset) => Message[]
  /** ST.7: effects from other controlled assets that modify the pending results. */
  beforeSkillTestResults?: (state: GameState, test: SkillTest, self: Asset) => Message[]
  /** Ranuras adicionales mientras está en juego (Carl Sanford: +1 arcana). */
  extraSlots?: Partial<Record<SlotType, number>>
  /** One shared slot, assignable to any listed type (not one slot per type). */
  attachedFlexibleSlots?: { slots: SlotType[]; count: number; traits?: string[] }[]
  flexibleSlots?: { slots: SlotType[]; count: number; traits?: string[] }[]
  /** Printed permission to use these slot types interchangeably. */
  interchangeableSlots?: SlotType[]
  /** Unused arcane slots provide hand capacity, never the reverse. */
  emptyArcaneHands?: boolean
  handPlayAction?: boolean
  purchaseAtCreation?: boolean
  cannotEarnExperience?: boolean
  upkeepDraw?: { amount: number; discard: number }
  handSizeInHand?: number
  tarotIcons?: number
  /** Additional slots that only assets with one of the traits may use (Bandolier: Weapon hand). */
  restrictedSlots?: {
    slot: SlotType
    count: number
    trait?: string | string[]
    nonUnique?: boolean
  }[]
  /** The first action with any of these designators each turn does not provoke. */
  firstActionTypesSafe?: string[]
  /** While true for its controller, it does not take up its slots (Sacrificial Doll). */
  slotFree?: (state: GameState, investigator: InvestigatorId) => boolean
  /** Damage or horror printed as already on the asset when it enters play (Jessica Hyde). */
  entersPlayWith?: { damage?: number; horror?: number }
  /** Initial uses can depend on the owner's purchased customizations. */
  initialUses?: (state: GameState, investigator: InvestigatorId) => number
  /** Engage actions of its controller do not provoke attacks of opportunity (Trench Knife). */
  engageWithoutOpportunity?: boolean
  /** Printed cost X: chosen when paying; an asset enters play with X uses. */
  costX?: boolean
  /** Sin dueño (colocado en una localización o enemigo): habilidades para quien esté allí. */
  placedAbilities?: AbilitiesFn<PlacedAsset>
  placedForced?: (state: GameState, trigger: Trigger, self: PlacedAsset) => Message[]
  /** Event attached to a location: reactions its owner may trigger from any location. */
  locationAttachmentReactions?: (
    state: GameState,
    trigger: Trigger,
    self: LocationAttachment,
  ) => ReactionOption[]
  /** Event attached to a location: modifier to its shroud (Breach the Door). */
  locationAttachmentShroud?: (state: GameState, self: LocationAttachment) => number
  /** Event attached to a location: modifier to the difficulty of skill tests there (Map the Area). */
  locationAttachmentTestDifficulty?: number
  /** Event attached to a location: keywords each non-[[Elite]] enemy there gains (Hiding Spot). */
  locationAttachmentEnemyKeywords?: EnemyKeyword[]
  /** Event attached to a location: non-[[Elite]] enemies cannot move into it (Barricade). */
  locationAttachmentBarsEnemies?: boolean
  /** Event attached to a location: modifiers of each non-[[Elite]] enemy there. */
  locationAttachmentEnemyStats?: NonNullable<TreacheryBehavior['attachedEnemy']>
  /** Non-[[Elite]] enemies there cannot move or make attacks of opportunity (Net). */
  locationAttachmentHoldsEnemies?: (state: GameState, self: LocationAttachment) => boolean
  /** When it is discarded from its location. */
  locationAttachmentDiscarded?: (state: GameState, self: LocationAttachment) => Message[]
  locationAttachmentRedirectsSpawn?: boolean
  /** Event attached to a location: enemies moving in the enemy phase go toward it (Lure). */
  locationAttachmentLure?: boolean
  /** Event attached to a location: its forced abilities. */
  locationAttachmentForced?: (
    state: GameState,
    trigger: Trigger,
    self: LocationAttachment,
  ) => Message[]
  code: CardCode
  /**
   * Evento: su efecto al jugarlo (`x`: el valor elegido para un coste X; `fromDiscard`: se jugó
   * desde la pila de descartes).
   */
  play?: (
    state: GameState,
    investigator: InvestigatorId,
    x?: number,
    fromDiscard?: boolean,
    discardedCost?: number,
    variant?: number,
  ) => Message[]
  /** It may be played from its owner's discard pile, any copy (Winging It). */
  playableFromDiscard?: boolean
  /** The event leaves play without entering the discard pile or deck. */
  removeAfterPlay?: boolean
  /** Printed restriction: normal play must use a copy in the discard pile. Putting into play is unaffected. */
  onlyFromDiscard?: boolean
  /** Committed: if the test fails, cancel all effects of the failed test (Neither Rain nor Snow). */
  cancelsFailedTestEffects?: boolean
  /** Resolve failure consequences in place of the investigator testing. */
  resolvesFailedEffects?: boolean
  /** In play: difficulty modifier of each skill test its controller initiates (Quick Learner). */
  ownerTestDifficulty?: (state: GameState, self: Asset) => number
  /** In play: its controller may choose not to gain resources during upkeep (Dark Horse). */
  mayDeclineUpkeepResources?: boolean
  /** In play: its uses may be spent as resources to pay for `code` (Schoffner's Catalogue). */
  usesAsResources?: (
    state: GameState,
    self: Asset,
    payer: InvestigatorId,
    code: CardCode,
  ) => boolean
  /** Replaces discarding it when it is defeated (Cherished Keepsake: it is exiled instead). */
  whenDefeated?: (state: GameState, self: Asset) => Message[] | null
  /** Printed cost X: the values X may take (Pay Your Dues: remaining health of a target). */
  xOptions?: (state: GameState, investigator: InvestigatorId, discount?: number) => number[]
  /** Event with the Parley designator: parley costs apply and `afterParley` follows. */
  parley?: boolean
  /** Additional action costs of playing the card, including a play granted by an effect. */
  additionalPlayActions?: number
  /** Additional printed costs, paid before reactions to playing and before its effects. */
  additionalPlayCosts?: (state: GameState, investigator: InvestigatorId) => Message[]
  /** In play: additional resources its controller gains during the upkeep phase. */
  upkeepResources?: number
  /** Weakness drawn in an opening hand: it is not replaced and stays there (The Tower • XVI). */
  staysInOpeningHand?: boolean
  /** In its owner's hand: they cannot commit cards to skill tests (The Tower • XVI). */
  blocksCommitsInHand?: boolean
  /** In its owner's hand: they cannot play any other asset (The Devil • XV). */
  blocksOtherAssetsInHand?: boolean
  /** In its owner's hand: matching icons lost by each card they commit (Underprepared). */
  committedIconLoss?: number
  /** In play: what its owner cannot do now (Damned). */
  bars?: (state: GameState, self: Asset) => ('draw' | 'gainResources' | 'playAssets')[]
  /** Its owner neither takes a mulligan nor replaces the weaknesses of the opening hand. */
  keepsOpeningHand?: (state: GameState, self: Asset) => boolean
  /** The final agenda of a deck has just entered play. */
  onFinalAgenda?: (state: GameState, self: Asset, agenda?: AgendaDeck) => Message[]
  /** Printed prohibition against playing this card from hand (Moonstone). */
  cannotPlayFromHand?: boolean
  /** Reactions of owned cards already in the discard pile (Moonstone). */
  discardReactions?: (state: GameState, trigger: Trigger, by: InvestigatorId) => ReactionOption[]
  /** Additional restriction on playing this card. */
  canPlay?: (state: GameState, investigator: InvestigatorId) => boolean
  /** Habilidades del apoyo en juego, para su controlador. */
  abilities?: AbilitiesFn<Asset>
  /** Modificador constante a las pruebas de su controlador. */
  skillModifier?: (state: GameState, self: Asset, test: SkillTest) => number
  minimumSkillBase?: (state: GameState, self: Asset, test: SkillTest) => number
  sharedSlot?: { key: string; size: number }
  /** Aura de un apoyo controlado: se evalúa para pruebas de cualquier investigador. */
  skillAura?: (state: GameState, self: Asset, test: SkillTest) => number
  /** Carta comprometida: efecto según el resultado de la prueba. */
  afterCommittedTest?: (
    state: GameState,
    test: SkillTest,
    succeeded: boolean,
    committedBy: InvestigatorId,
    copy?: SkillTest['committed'][number],
  ) => Message[]
  /** The committed skill needs ST.7 result ordering (The Home Front). */
  chooseResultOrder?: boolean
  /** Carta comprometida: después del paso 8, con la prueba ya cerrada. */
  afterCommittedTestEnds?: (
    state: GameState,
    test: SkillTest,
    succeeded: boolean,
    committedBy: InvestigatorId,
    copy?: SkillTest['committed'][number],
  ) => Message[]
  /** Reacciones del apoyo en juego (las decide su controlador). */
  reactions?: (state: GameState, trigger: Trigger, self: Asset) => ReactionOption[]
  /** Eventos que se juegan como reacción desde la mano ("Juégala después de…"). */
  handReactions?: (
    state: GameState,
    trigger: Trigger,
    investigator: InvestigatorId,
  ) => ReactionOption[]
  /** Printed opening-hand reactions can put cards into play without playing/paying for them. */
  openingHandReactions?: (
    state: GameState,
    investigator: InvestigatorId,
    openingHand: CardCode[],
  ) => ReactionOption[]
  /** Forced effects printed on a card while it is in its owner's hand. */
  handForced?: (state: GameState, trigger: Trigger, owner: InvestigatorId) => Message[]
  /** Habilidades forzadas del apoyo en juego. */
  forced?: (state: GameState, trigger: Trigger, self: Asset) => Message[]
  /**
   * While this asset is ready, its controller may play events as if at a connecting location
   * (Miguel's Knapsack): an event is playable if it would be legal there.
   */
  playEventsAtConnecting?: boolean
  /** Habilidades rápidas durante una prueba de su controlador, antes de revelar fichas. */
  testOptions?: (state: GameState, test: SkillTest, self: Asset) => ReactionOption[]
  /**
   * "When you would reveal a chaos token" reactions of its controller, in and outside skill
   * tests; they end with ReplaceNextTokenReveal (Grotesque Statue). See wouldRevealFor.
   */
  wouldRevealOptions?: (state: GameState, self: Asset) => ReactionOption[]
  /** Those reactions also apply to reveals of investigators at its controller's location. */
  wouldRevealForOthers?: boolean
  /** Fast event played from hand "when you would reveal a chaos token" (Dark Prophecy). */
  playWhenWouldReveal?: boolean
  /**
   * "When you would reveal a chaos token from the chaos bag", its controller may discard
   * it to resolve the token sealed on it instead (The Codex of Ages). With `exhaust`, it is
   * exhausted instead of discarded and `then` resolves afterwards (Favor of the Sun/Moon).
   */
  resolveSealedInstead?:
    boolean | { exhaust: true; then?: (state: GameState, self: Asset) => Message[] }
  /**
   * Forced: when damage is placed on `investigator`, this much additional damage is placed
   * with it, before checking defeat (Baron Samedi: investigators at his location).
   */
  additionalDamagePlaced?: (state: GameState, self: Asset, investigator: InvestigatorId) => number
  /** It cannot leave play by normal means while this holds (Baron Samedi: under 3 doom). */
  cannotLeavePlay?: (state: GameState, self: Asset) => boolean
  /** Its controller may play the topmost event of their discard pile as if in hand. */
  playsTopDiscardEvent?: boolean
  /** Events its controller plays or discards from play go to the bottom of their deck. */
  eventsToDeckBottom?: boolean
  /** Efecto al revelar una ficha en una prueba iniciada por este apoyo. */
  inspireReveal?: (token: ChaosToken) => boolean
  onTokenRevealed?: (state: GameState, token: ChaosToken, self: Asset) => Message[]
  /** Se puede comprometer después de revelar las fichas (Timely Intervention). */
  commitAfterReveal?: boolean
  /** Evento que se juega cuando vas a fallar una prueba (Scrape By); su efecto es `play`. */
  playWhenFailing?: boolean
  /** Además, tras un fallo automático: su efecto hace algo aunque la prueba no se salve. */
  playWhenAutoFailing?: boolean
  /**
   * Permanente: empieza en juego (fuera del mazo) y da estas ventajas al
   * empezar la partida: cartas extra en la mano inicial, recursos y ranuras.
   */
  permanent?: {
    openingHand?: number
    resources?: number
    slots?: Partial<Record<SlotType, number>>
  }
  /** Effects after committing; additional costs belong in commitCost. */
  onCommit?: (state: GameState, by: InvestigatorId) => Message[]
  /** Additional costs are waived for a mandatory commitment (FAQ 2.23). */
  canPayCommitCost?: (state: GameState, test: SkillTest, by: InvestigatorId) => boolean
  commitCost?: (state: GameState, by: InvestigatorId) => Message[]
  removeAtTestEnd?: boolean
  /** Aumenta el tamaño máximo de mano de su controlador. */
  handSize?: number
  /** Hand size that depends on what this copy recorded (Observed). */
  currentHandSize?: (state: GameState, self: Asset) => number
  /** Additional cards in its owner's opening hand, once recorded (Observed). */
  openingHandCards?: (state: GameState, self: Asset) => number
  /** Additional mulligans its owner may take during setup (Observed). */
  extraMulligans?: (state: GameState, self: Asset) => number
  /** Its owner needs a card from an empty deck: resolved before the discard pile is shuffled. */
  whenDeckEmpty?: (state: GameState, self: Asset) => Message[]
  /** Cancels 1 of the doom about to be placed on the final agenda; resolved if it does. */
  cancelsFinalDoom?: (state: GameState, self: Asset) => Message[]
  /** Only one copy by title counts toward the hand limit (Dream-Enhancing Serum). */
  ignoresDuplicateHandCards?: boolean
  /** Optional additional clue before a local discovery while its controller has none. */
  extraClueWhenEmpty?: boolean
  /** Open the post-resolution play window for events that chain another copy. */
  afterEventPlayWindow?: boolean
  /** Puede recibir el daño de otros investigadores de su localización (Bodyguard). */
  soaksForOthers?: boolean
  /** Its controller may assign direct damage/horror to this asset. */
  soaksDirect?: boolean
  /** Finish assigning the whole damage/horror batch before defeating assigned assets. */
  simultaneousAssignment?: boolean
  /**
   * Puede recibir el daño y el horror de cualquier investigador de su localización,
   * aunque no tenga dueño (Sargento Monroe).
   */
  soaksAtLocation?: boolean
  /** A printed restriction on the source of assigned damage/horror. */
  assignedOnlyFromTreacheries?: boolean
  /** Sin dueño: reacciones para los investigadores (las decide quien las active). */
  placedReactions?: (state: GameState, trigger: Trigger, self: PlacedAsset) => ReactionOption[]
  /** RR Bonded: when it leaves play, its bonded cards are set aside, out of play. */
  setsAsideBondedOnLeave?: boolean
  /** It is set aside, out of play, instead of entering its owner's discard or deck. */
  setAsideInsteadOfDiscard?: boolean
  /** Se descarta al quedarse sin usos. */
  discardWhenEmpty?: boolean
  /** Discard this asset after its last sealed token leaves. */
  discardWhenUnsealed?: boolean
  /** Absolute upper bound on uses, including uses added by other cards. */
  maxUses?: number
  /** Su acción es de evitar (cuenta como tal) o no provoca ataques de oportunidad. */
  evadeAction?: boolean
  noAttacksOfOpportunity?: boolean
  investigateAction?: boolean
  /** The event may investigate other locations; its own `canPlay` checks which ones. */
  investigatesElsewhere?: boolean
  /** Enemy-specific protection while this asset is controlled (Delores Gadling). */
  ignoresOpportunityAttacks?: (state: GameState, self: Asset, enemy: Enemy) => boolean
  /** Test options also usable during another investigator's test at this location. */
  helpsOtherTests?: boolean
  /** Its printed range also includes connecting locations (Bestow Resolve). */
  helpsConnectingTests?: boolean
  /** Subscribe to action-ability completion without changing other games' queued messages. */
  observesActionAbilities?: boolean
  /** Observe the types of consecutive completed actions (Haste). */
  observesCompletedActions?: boolean
  /** Efecto de campaña si está en la mano de su dueño cuando termina la partida o es eliminado. */
  whenGameEndsInHand?: (state: GameState, owner: InvestigatorId) => Message[]
  /** Mientras está en juego, la primera acción de cada turno de su dueño no provoca ataques de oportunidad. */
  firstActionSafe?: boolean
  /** Debilidad que cancela las búsquedas en el mazo (Dead Ends). */
  cancelsSearch?: boolean
  /** Debilidad de tipo enemigo: sus valores, para que aparezca al robarla. */
  enemy?: EnemyCard
}

/**
 * Comportamiento de una carta de investigador: efecto del signo arcano,
 * reacciones, habilidades durante sus pruebas y acciones adicionales.
 */
export interface InvestigatorBehavior {
  /** Opens a when-defeated reaction window before the physical asset leaves play. */
  observesAssetDefeat?: boolean
  /** Mandatory ST.2 effects, after initiation reactions and before optional commitments. */
  startCommitWindow?: (state: GameState, self: Investigator) => Message[]
  forced?: (state: GameState, trigger: Trigger, self: Investigator) => Message[]
  observesCanceledAttacks?: boolean
  observesAttackHistory?: boolean
  /** Player-window abilities after ST.2 has finished, before any chaos token is revealed. */
  afterCommitOptions?: (state: GameState, self: Investigator) => ReactionOption[]
  /** ST.8, before physical committed copies leave the test. */
  beforeTestEnds?: (state: GameState, test: SkillTest, self: Investigator) => Message[]
  /** Constant modifier, independent of the printed or replaced base skill. */
  skillModifier?: (state: GameState, self: Investigator, test: SkillTest) => number
  /** Optional replacement of exhaustion/disengagement; successful evasion windows still follow. */
  replaceEvade?: (
    state: GameState,
    self: Investigator,
    enemy: Enemy,
    message: Extract<Message, { type: 'EvadeEnemy' }>,
  ) => Message[] | null

  openingReplacement?: {
    draw: number
    keep: number
    maximum: number
    canStore: (code: CardCode) => boolean
  }
  code: CardCode
  /** Receives `afterEventPlayed` for the events they play (Marion Tavares). */
  observesEventPlay?: boolean
  /** Maximum hand size before modifiers, instead of 8 (George Barnaby, Patrice Hathaway). */
  baseHandSize?: (state: GameState, self: Investigator) => number
  /** They may commit the cards beneath them as if they were in hand (George Barnaby). */
  commitsBeneath?: boolean
  /** Instead of drawing 1 card in the upkeep phase (Patrice Hathaway). */
  upkeepDraw?: (state: GameState, self: Investigator) => Message[]
  /** Optional modifiers of the cards they play; see the same field of assets (Amina Zidane). */
  playModifiers?: (
    state: GameState,
    self: Investigator,
    code: CardCode,
  ) => { discount?: number; doom?: number; costs: Message[] }[]
  /** Constant change to the cost of the cards they play (Wilson Richards). */
  playedCardCostModifier?: (state: GameState, self: Investigator, code: CardCode) => number
  /** More or fewer slots than usual (Marion Tavares: 1 fewer hand slot). */
  slotModifier?: Partial<Record<SlotType, number>>
  /** Preserve physical committed copies for investigator reactions and delayed returns. */
  observesCommitCopies?: boolean
  initialUsesBonus?: (code: CardCode) => number
  startingAssets?: CardCode[]
  fastOptions?: (state: GameState, self: Investigator) => ReactionOption[]
  /** Change only the numerical modifier, retaining the symbol and scenario effects (Jim Culver). */
  tokenModifier?: (
    state: GameState,
    self: Investigator,
    token: ChaosToken,
    modifier: number,
  ) => number
  elderSign?: (state: GameState, self: Investigator) => TokenEffect
  reactions?: (state: GameState, trigger: Trigger, self: Investigator) => ReactionOption[]
  testOptions?: (state: GameState, test: SkillTest, self: Investigator) => ReactionOption[]
  /** Una acción adicional cada turno que solo sirve para evitar. */
  extraEvadeAction?: boolean
  /**
   * An additional action each turn, only to play cards with `trait` or activate [action]
   * abilities on them, available while `active` holds (Marie Lambeau: Spell, with doom).
   */
  traitAction?: {
    /** Cards with this trait (and [action] abilities on controlled assets with it). */
    trait?: string
    /** Restricted to action abilities; cannot pay to play a card (Daisy Walker). */
    abilitiesOnly?: boolean
    /** Only to play cards of this type (Miguel de la Cruz: events). */
    cardType?: PlayerCardDef['type']
    active: (state: GameState, self: Investigator) => boolean
    /** Decides by itself what it can pay for, instead of the fields above (Tony Morgan). */
    fits?: {
      action?: (state: GameState, self: Investigator, action: Action) => boolean
      ability?: (
        state: GameState,
        self: Investigator,
        ability: Pick<AbilityOption, 'key' | 'actionKind' | 'parley' | 'then' | 'target'>,
      ) => boolean
    }
  }
  /** Additional resources collected in the upkeep phase (Jenny Barnes). */
  upkeepResources?: number
  /** Después de robar la mano inicial (tras el mulligan): Lola Hayes elige su papel. */
  afterOpeningHand?: (state: GameState, self: Investigator) => Message[]
  /** Puede jugar, comprometer o activar capacidades de esta carta (Lola Hayes). */
  canUseCard?: (state: GameState, self: Investigator, code: CardCode) => boolean
  /** Abilities printed on the investigator card itself (Tommy Muldoon's [action]). */
  abilities?: AbilitiesFn<Investigator>
}

const investigatorBehaviors = new Map<CardCode, InvestigatorBehavior>()

export function registerInvestigator(behavior: InvestigatorBehavior): void {
  investigatorBehaviors.set(behavior.code, behavior)
}

export function investigatorBehavior(code: CardCode): InvestigatorBehavior | undefined {
  return investigatorBehaviors.get(code)
}

/** Rules of the investigator card in front of the player, which may have been replaced. */
export const frontBehavior = (self: Investigator): InvestigatorBehavior | undefined =>
  self.textBlank ? undefined : investigatorBehavior(self.front ?? self.id)

const playerCards = new Map<CardCode, PlayerCardDef>()
const playerBehaviors = new Map<CardCode, PlayerCardBehavior>()

/**
 * Card data names the same uses in singular or plural ("Uses (3 charges)", "Uses (1 charge)").
 * Every registered card has the singular type, so cards compare a single name.
 */
const USE_TYPES: Record<string, string> = {
  charges: 'charge',
  offerings: 'offering',
  resources: 'resource',
  secrets: 'secret',
  supplies: 'supply',
}

export function registerPlayerCards(defs: PlayerCardDef[]): void {
  for (const def of defs) {
    const type = USE_TYPES[def.uses?.type ?? '']
    playerCards.set(def.code, type ? { ...def, uses: { ...def.uses!, type } } : def)
  }
}

type SpecificHandler = NonNullable<ScenarioBehavior['specific']>
/**
 * Effects of encounter cards printed once and used by many scenarios: they resolve when the
 * scenario has nothing of its own for that key, so no scenario can forget to connect them.
 */
const sharedSpecifics: ((...args: Parameters<SpecificHandler>) => GameState | null)[] = []
export function registerSharedSpecific(handler: (typeof sharedSpecifics)[number]): void {
  sharedSpecifics.push(handler)
}
export const sharedSpecific: SpecificHandler = (state, key, data) => {
  for (const handler of sharedSpecifics) {
    const next = handler(state, key, data)
    if (next) return next
  }
  return state
}

/** Assets whose printed [fast] abilities carry no "during your turn" restriction. */
const fastAnywhere = new Set<CardCode>()
export function offerFastAnywhere(codes: readonly CardCode[]): void {
  for (const code of codes) fastAnywhere.add(code)
}
export const offeredFastAnywhere = (code: CardCode): boolean => fastAnywhere.has(code)

export function registerPlayerCard(behavior: PlayerCardBehavior): void {
  playerBehaviors.set(behavior.code, behavior)
}

/** Preserve provenance through choices and delayed event effects, including damage without a test. */
export function playerSourceMessages(messages: Message[], code: CardCode): Message[] {
  return sourceValue(messages, code) as Message[]
}
function sourceValue(value: unknown, code: CardCode): unknown {
  if (playerCardDef(code)?.type !== 'event') return value
  if (Array.isArray(value)) return value.map((v) => sourceValue(v, code))
  if (value === null || typeof value !== 'object') return value
  const object = value as Record<string, unknown>
  const origin = object.type === 'PlayCard' && typeof object.code === 'string' ? object.code : code
  const result = Object.fromEntries(
    Object.entries(object).map(([key, v]) => [key, sourceValue(v, origin)]),
  )
  if (object.type === 'BeginSkillTest' && !object.effectSource) result.effectSource = origin
  if (object.type === 'DamageEnemy')
    result.source = { ...((object.source as object) ?? {}), code: origin }
  return result
}

/** Story assets come from the scenario: their behavior tags the tests it starts. */
const storyBehaviors = new WeakMap<PlayerCardBehavior, PlayerCardBehavior>()

/** Todas las cartas de jugador registradas (las de la caja y las de campaña). */
export function allPlayerCardDefs(): PlayerCardDef[] {
  return [...playerCards.values()]
}

export function playerCardDef(code: CardCode): PlayerCardDef | undefined {
  return playerCards.get(code)
}

export function playerCardBehavior(code: CardCode): PlayerCardBehavior | undefined {
  const behavior = playerBehaviors.get(code)
  if (!behavior || !playerCards.get(code)?.story) return behavior
  let story = storyBehaviors.get(behavior)
  if (!story) storyBehaviors.set(behavior, (story = scenarioCardBehavior(behavior)))
  return story
}

/** RR "Blank": traits and statistics remain, but printed abilities are suppressed. */
/** Additional actions an asset grants its controller right now (Leo De Luca, The Black Fan). */
export function assetTurnActions(state: GameState, asset: Asset): number {
  const value = assetBehavior(state, asset)?.additionalTurnActions
  return typeof value === 'function' ? value(state, asset) : (value ?? 0)
}

/** Health and sanity an asset adds to its controller right now (The Black Fan). */
export function assetOwnerVitals(
  state: GameState,
  asset: Asset,
): { health?: number; sanity?: number } {
  const value = assetBehavior(state, asset)?.ownerVitals
  return typeof value === 'function' ? value(state, asset) : (value ?? {})
}

/** Adds the additional costs of attached treacheries to every triggered ability of the asset. */
function withAttachedCosts(
  state: GameState,
  asset: Asset,
  behavior: PlayerCardBehavior | undefined,
): PlayerCardBehavior | undefined {
  const sources = Object.values(state.treacheries).filter(
    (t) => activeTreacheryBehavior(state, t)?.attachedAbilityCost,
  )
  if (!behavior || !sources.length) return behavior
  const cost = (by: InvestigatorId) =>
    sources.flatMap(
      (t) => activeTreacheryBehavior(state, t)?.attachedAbilityCost?.(state, t, asset, by) ?? [],
    )
  // After its printed costs, so they are still paid first.
  const charged = (o: ReactionOption): ReactionOption => {
    let paid = 0
    while (o.then[paid]?.type === 'ExhaustAsset' || o.then[paid]?.type === 'SpendUses') paid++
    return {
      ...o,
      then: [...o.then.slice(0, paid), ...cost(o.investigator), ...o.then.slice(paid)],
    }
  }
  const { abilities, fastOptions, reactions } = behavior
  return {
    ...behavior,
    ...(abilities
      ? {
          abilities: (s, a, by) =>
            abilities(s, a, by).map((o) => ({ ...o, costs: [...(o.costs ?? []), ...cost(by)] })),
        }
      : {}),
    ...(fastOptions ? { fastOptions: (s, a) => fastOptions(s, a).map(charged) } : {}),
    ...(reactions ? { reactions: (s, t, a) => reactions(s, t, a).map(charged) } : {}),
  }
}

export function assetBehavior(state: GameState, asset: Asset): PlayerCardBehavior | undefined {
  const traits = assetTraits(asset)
  const blank = Object.values(state.treacheries).some(
    (t) =>
      (t.placement.type === 'threatArea' &&
        t.placement.investigator === asset.owner &&
        traits.includes(activeTreacheryBehavior(state, t)?.blanksAssetTrait ?? '\u0000')) ||
      activeTreacheryBehavior(state, t)?.blanksAsset?.(state, t, asset),
  )
  const parent = asset.attachedTo ? state.assets[asset.attachedTo] : undefined
  const parentBlank = parent && assetBehavior(state, parent)?.blanksAttachedAsset
  const printed = playerCardBehavior(asset.actsAs ?? asset.code)
  // Out of play it has no constant abilities, reactions or test options.
  if (asset.virtual && state.skillTest?.source !== asset.id)
    return (
      printed && {
        code: printed.code,
        ...(printed.abilities ? { abilities: printed.abilities } : {}),
        ...(printed.fastOptions ? { fastOptions: printed.fastOptions } : {}),
      }
    )
  const behavior = withAttachedCosts(state, asset, blank || parentBlank ? undefined : printed)
  if (!behavior || !playerCardDef(asset.code)?.uses) return behavior
  const lent = usesLenders(state, asset).reduce((n, l) => n + l.uses, 0)
  if (!lent) return behavior
  // Its own abilities see the lent uses as available; SpendUses chooses the provider.
  const lending = (a: Asset): Asset => (a.id === asset.id ? { ...a, uses: a.uses + lent } : a)
  const { abilities, fastOptions, reactions, testOptions, wouldRevealOptions } = behavior
  return {
    ...behavior,
    ...(abilities ? { abilities: (s, a, by) => abilities(s, lending(a), by) } : {}),
    ...(fastOptions ? { fastOptions: (s, a) => fastOptions(s, lending(a)) } : {}),
    ...(reactions ? { reactions: (s, t, a) => reactions(s, t, lending(a)) } : {}),
    ...(testOptions ? { testOptions: (s, t, a) => testOptions(s, t, lending(a)) } : {}),
    ...(wouldRevealOptions
      ? { wouldRevealOptions: (s, a) => wouldRevealOptions(s, lending(a)) }
      : {}),
  }
}

/** Other assets of its controller whose uses may be spent as if they were on `asset`. */
export function usesLenders(state: GameState, asset: Asset): Asset[] {
  const def = playerCardDef(asset.code)
  if (!def?.uses) return []
  return Object.values(state.assets).filter((lender) => {
    const lends = playerCardBehavior(lender.code)?.lendsUses
    if (lender.id === asset.id) return false
    if (lends?.atLocation) {
      const here = state.investigators.find((i) => i.id === lender.owner)?.location
      if (!here || here !== state.investigators.find((i) => i.id === asset.owner)?.location)
        return false
    } else if (lender.owner !== asset.owner) return false
    return (
      !!lends &&
      (lends.types
        ? lends.types.includes(def.uses!.type)
        : playerCardDef(lender.code)?.uses?.type === def.uses!.type) &&
      (lends.traits.length === 0 || def.traits.some((t) => lends.traits.includes(t)))
    )
  })
}

/** RR Deckbuilding: the class, trait and level option allows this card. */
export function deckOptionAllows(option: DeckOption, card: PlayerCardDef): boolean {
  return (
    (card.xp ?? 0) >= (option.minLevel ?? 0) &&
    (!option.type || card.type === option.type) &&
    (!option.types || option.types.includes(card.type)) &&
    (card.xp ?? 0) <= option.maxLevel &&
    (option.classes.length === 0 ||
      (card.classes ?? [card.class]).some((f) => option.classes.includes(f))) &&
    (!option.traits ||
      card.traits.some((t) => option.traits!.includes(t)) ||
      !!option.codes?.includes(card.code)) &&
    (!option.uses || (card.uses?.type === option.uses && !card.uses.unprinted))
  )
}

/** "Up to N other level 0 cards", limited to some classes (Marie Lambeau). */
export function offClassAllowed(investigator: PlayerCardDef, card: PlayerCardDef): boolean {
  if (!investigator.offClassLevelZeroLimit || (card.xp ?? 0) !== 0) return false
  const only = investigator.offClassLevelZeroClasses
  return !only || (card.classes ?? [card.class]).some((f) => only.includes(f))
}

/** Permanente: no cuenta para el tamaño del mazo, no se quita de él y no abandona el juego. */
export const isPermanent = (code: CardCode) => !!playerBehaviors.get(code)?.permanent

/** Permanent assets, or assets that cannot leave play right now (Baron Samedi). */
export const stuckInPlay = (state: GameState, asset: Asset) =>
  !!asset.expeditionPartner ||
  isPermanent(asset.code) ||
  !!playerBehaviors.get(asset.code)?.cannotLeavePlay?.(state, asset)

/**
 * Test support: captures every behavior registry and returns a function that puts back the
 * captured entries. Without per-file isolation, a test that overrides a real card must not
 * leak into the next file. New entries stay: shared test helpers register their own codes
 * once, when first imported.
 */
export function snapshotRegistries(): () => void {
  const maps: Map<unknown, unknown>[] = [
    scenarios,
    stories,
    treacheries,
    enemies,
    locations,
    agendas,
    acts,
    investigatorBehaviors,
    playerCards,
    playerBehaviors,
  ]
  const saved = maps.map((map) => new Map(map))
  return () =>
    maps.forEach((map, i) => {
      for (const [key, value] of saved[i]!) if (map.get(key) !== value) map.set(key, value)
    })
}

/** Continuous encounter-deck information from active player cards (Eye of Ghatanothoa). */
export function revealedEncounterTop(state: GameState) {
  return Object.values(state.assets).some((a) => assetBehavior(state, a)?.revealsEncounterTop)
    ? state.encounterDeck[0]
    : undefined
}
