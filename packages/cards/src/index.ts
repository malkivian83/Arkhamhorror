import { SPIRITUAL_HEALING_RENDERED_CODES } from './spiritual-healing'
import { TAROT_READING_RENDERED_CODES } from './tarot-reading'
import { CUSTOM_SHEETS_RENDERED_CODES } from './custom-sheets'
import { CAMPAIGN_IDENTITY_RENDERED_CODES } from './campaign-identity'
import { PHASE_CONTROL_RENDERED_CODES } from './phase-control'
import { ATTACK_SUPPORT_RENDERED_CODES } from './attack-support'
import { BORROWED_PLAYS_RENDERED_CODES } from './borrowed-plays'
import { ENEMY_CONTROL_RENDERED_CODES } from './enemy-control'
import { PROTECTIVE_EFFECTS_RENDERED_CODES } from './protective-effects'
import { BONDED_WEAKNESSES_RENDERED_CODES } from './bonded-weaknesses'
import { EVENT_REPLAYS_RENDERED_CODES } from './event-replays'
import { REVEAL_EFFECTS_RENDERED_CODES } from './reveal-effects'
import { ENCOUNTER_TRAITS_RENDERED_CODES } from './encounter-traits'
import { TEST_OUTCOMES_RENDERED_CODES } from './test-outcomes'
import { MONEY_TALKS_RENDERED_CODES } from './money-talks'
import { OATHS_ATTACHMENTS_RENDERED_CODES } from './oaths-attachments'
import { ASTRAL_MIRROR_RENDERED_CODES } from './astral-mirror'
import { VICTORY_TURN_RENDERED_CODES } from './victory-turn'
import { DREAM_DILEMMAS_RENDERED_CODES } from './dream-dilemmas'
import { YS_BLOOD_RENDERED_CODES } from './ys-blood'
import { WATCH_STARS_RENDERED_CODES } from './watch-stars'
import { BOOK_OF_WAR_RENDERED_CODES } from './book-of-war'
import { POCKET_REFINE_RENDERED_CODES } from './pocket-refine'
import { SIGNS_INFLUENCE_RENDERED_CODES } from './signs-influence'
import { SPRINT_LIFELINE_RENDERED_CODES } from './sprint-lifeline'
import { MEMORY_FORTUNE_RENDERED_CODES } from './memory-fortune'
import { BUTTERFLY_EFFECT_RENDERED_CODES } from './butterfly-effect'
import { LAST_RESORT_RENDERED_CODES } from './last-resort'
import { FIELD_RESEARCH_RENDERED_CODES } from './field-research'
import { ASSET_RESCUE_RENDERED_CODES } from './asset-rescue'
import { TOMMY_ORIGINAL_RENDERED_CODES } from './tommy-original'
import { AMANDA_SHARPE_RENDERED_CODES } from './amanda-sharpe'
import { DANIELA_MONTEREY_RENDERED_CODES } from './daniela-monterey'
import { SILAS_WINIFRED_RENDERED_CODES } from './silas-winifred'
import { TRISH_DEXTER_RENDERED_CODES } from './trish-dexter'
import { BASIC_WEAKNESSES_RENDERED_CODES } from './basic-weaknesses'
import { AMINA_CHARLIE_GEORGE_PATRICE_RENDERED_CODES } from './amina-charlie-george-patrice'
import { WILSON_MARION_KOHAKU_KYMANI_RENDERED_CODES } from './wilson-marion-kohaku-kymani'
import { TONY_ALESSANDRA_BOB_CARSON_RENDERED_CODES } from './tony-alessandra-bob-carson'
import { MARY_LUCIUS_MCGLEN_DARRELL_RENDERED_CODES } from './mary-lucius-mcglen-darrell'
import { FINN_CALVIN_RENDERED_CODES } from './finn-calvin'
import { YORICK_RENDERED_CODES } from './william-yorick'
import { RITA_RENDERED_CODES } from './rita-young'
import { SEFINA_RENDERED_CODES } from './sefina-rousseau'
import { MINH_RENDERED_CODES } from './minh-thi-phan'
import { FORGOTTEN_AGE_INVESTIGATORS_RENDERED_CODES } from './forgotten-age-investigators'
import { CARCOSA_INVESTIGATORS_RENDERED_CODES } from './carcosa-investigators'
import { DUNWICH_INVESTIGATORS_RENDERED_CODES } from './dunwich-investigators'
import { ORIGINAL_CORE_INVESTIGATORS_RENDERED_CODES } from './original-core-investigators'
import { CHAOS_SELECTION_RENDERED_CODES } from './chaos-selection'
import { LEYLINE_SUPPORT_RENDERED_CODES } from './leyline-support'
import { FIELD_SUPPORT_RENDERED_CODES } from './field-support'
import { OPENING_ARCHIVES_RENDERED_CODES } from './opening-archives'
export { planningCustomizationCost } from './campaign-planning/economy'
import { CAMPAIGN_PLANNING_RENDERED_CODES } from './campaign-planning'
/**
 * Definiciones de cartas: datos estáticos (coste, iconos, rasgos, texto EN/ES).
 * El comportamiento de cada carta se añadirá junto a sus datos a medida que se
 * implementen. Los textos los introducimos nosotros; no se copian de terceros.
 */

export type CardType =
  | 'investigator'
  | 'asset'
  | 'event'
  | 'skill'
  | 'treachery'
  | 'enemy'
  | 'location'
  | 'act'
  | 'agenda'
  | 'scenario'

export type CardClass = 'guardian' | 'seeker' | 'rogue' | 'mystic' | 'survivor' | 'neutral'

export type SkillIcon = 'willpower' | 'intellect' | 'combat' | 'agility' | 'wild'

export interface LocalizedText {
  en: string
  es: string
}

export interface CardDefinition {
  /** Código de carta (número de set + posición), p. ej. "01020". */
  code: string
  type: CardType
  class?: CardClass
  cost?: number | null
  icons?: Partial<Record<SkillIcon, number>>
  traits?: string[]
  unique?: boolean
  name: LocalizedText
  text?: LocalizedText
}

const registry = new Map<string, CardDefinition>()

export function registerCard(card: CardDefinition): void {
  if (registry.has(card.code)) throw new Error(`Carta duplicada: ${card.code}`)
  registry.set(card.code, card)
}

export function getCard(code: string): CardDefinition | undefined {
  return registry.get(code)
}

export function allCards(): CardDefinition[] {
  return [...registry.values()]
}

export { NIGHT_OF_THE_ZEALOT, ZEALOT_CHAOS_BAGS } from './night-of-the-zealot/campaign'
export {
  theGathering,
  THE_GATHERING,
  CODES as THE_GATHERING_CODES,
} from './night-of-the-zealot/the-gathering'
export { LITA_CHANTLER } from './night-of-the-zealot/lita'
export { demoInvestigators, demoScenario } from './demo'
export { midwinterGala } from './midwinter-gala/gala'
export { murderAtTheExcelsiorHotel } from './excelsior/excelsior'
export { carnevaleOfHorrors } from './carnevale/scenario'
export { lateRisers } from './call-of-the-plaguebearer/scenario'
export { nightOnTheTown } from './call-of-the-plaguebearer/night-on-the-town'
export { LOCATIONS as CARNEVALE_LOCATIONS } from './carnevale/setup'
export { SERVITORS as CARNEVALE_SERVITORS } from './carnevale/servitors'
export {
  CODES as EXCELSIOR_CODES,
  EXCELSIOR,
  LEADS as EXCELSIOR_LEADS,
  TRUE_CULPRIT as EXCELSIOR_TRUE_CULPRIT,
} from './excelsior/cards'
export {
  bloodlessMan as GALA_BLOODLESS_MAN,
  bloodlessManUnleashed as GALA_BLOODLESS_MAN_UNLEASHED,
  CODES as MIDWINTER_GALA_CODES,
  FACTION_CARDS as GALA_FACTION_CARDS,
} from './midwinter-gala/cards'
export { BRETHREN_OF_ASH, CHAOS_BAGS, type Difficulty } from './brethren-of-ash/campaign'
export { CARCOSA_CHAOS_BAGS, THE_PATH_TO_CARCOSA } from './the-path-to-carcosa/campaign'
export { DUNWICH_CHAOS_BAGS, THE_DUNWICH_LEGACY } from './the-dunwich-legacy/campaign'
export { DUNWICH_ENCOUNTER_SETS, DUNWICH_SETS } from './the-dunwich-legacy/encounter-sets'
export {
  extracurricularActivity,
  EXTRACURRICULAR_ACTIVITY,
  EA as EXTRACURRICULAR_CODES,
  locationCards as DUNWICH_LOCATION_CARDS,
} from './the-dunwich-legacy/extracurricular-activity'
export {
  CODES as CURTAIN_CALL_CODES,
  CURTAIN_CALL,
  curtainCall,
  STRANGERS as CURTAIN_CALL_STRANGERS,
} from './the-path-to-carcosa/curtain-call'
export {
  CODES as ECHOES_OF_THE_PAST_CODES,
  ECHOES_OF_THE_PAST,
  echoesOfThePast,
} from './the-path-to-carcosa/echoes-of-the-past'
export {
  CODES as THE_PALLID_MASK_CODES,
  THE_PALLID_MASK,
  thePallidMask,
} from './the-path-to-carcosa/the-pallid-mask'
export {
  BLACK_STARS_RISE,
  blackStarsRise,
  CODES as BLACK_STARS_RISE_CODES,
} from './the-path-to-carcosa/black-stars-rise'
export {
  CODES as DIM_CARCOSA_CODES,
  DIM_CARCOSA,
  dimCarcosa,
  STORY_OF as DIM_CARCOSA_STORIES,
} from './the-path-to-carcosa/dim-carcosa'
export {
  A_PHANTOM_OF_TRUTH,
  aPhantomOfTruth,
  CODES as A_PHANTOM_OF_TRUTH_CODES,
} from './the-path-to-carcosa/a-phantom-of-truth'
export {
  CODES as THE_UNSPEAKABLE_OATH_CODES,
  THE_UNSPEAKABLE_OATH,
  theUnspeakableOath,
} from './the-path-to-carcosa/the-unspeakable-oath'
export {
  CODES as THE_LAST_KING_CODES,
  THE_LAST_KING,
  theLastKing,
  VIPS as THE_LAST_KING_VIPS,
} from './the-path-to-carcosa/the-last-king'
export {
  CODES as QUEEN_OF_ASH_CODES,
  QUEEN_OF_ASH,
  queenOfAsh,
} from './brethren-of-ash/queen-of-ash'
export {
  CODES as SMOKE_AND_MIRRORS_CODES,
  eliteCount,
  SMOKE_AND_MIRRORS,
  smokeAndMirrors,
} from './brethren-of-ash/smoke-and-mirrors'
export {
  CODES as SPREADING_FLAMES_CODES,
  DR_ARMITAGE,
  SPREADING_FLAMES,
  spreadingFlames,
} from './brethren-of-ash/spreading-flames'
export {
  allCampaigns,
  campaignDefinition,
  compareStories,
  scenarioKeywords,
  registerCampaign,
  storyGroup,
  type CampaignDefinition,
  type StoryGroup,
  type CampaignScenario,
  type ScenarioContext,
} from './campaign-definition'
export * from './scenario-helpers'
export * from './decks'
export { STELLA_SIDEBOARD_CODES } from './stella-sideboard'
export { onePrintingEach, printingsOf, reprintSource } from './reprints'
export {
  activeMembers,
  campaignLost,
  campaignScenarios,
  canAddCarnevale,
  addCarnevale,
  campaignCanContinue,
  canPlayNext,
  chooseTransferHeir,
  currentScenario,
  brandedSpell,
  currentInvestigator,
  customizationPurchaseCost,
  DECK_SIZE,
  deckIssues,
  DeckProblemError,
  deckSize,
  deckSizeOf,
  finishScenario,
  isImplemented,
  newCampaign,
  pendingTransfers,
  purchase,
  customize,
  purchaseOptions,
  removableCards,
  replaceableMembers,
  replaceInvestigator,
  investigatorTitle,
  sameInvestigatorTitle,
  replacementOptions,
  startScenario,
  type Campaign,
  type CampaignInvestigator,
  type CampaignMember,
  type DeckKey,
  type PurchaseOption,
  type ScenarioResult,
} from './campaign'
export {
  STARTER_DECKS,
  code as coreCode,
  investigatorSetup,
  playerCards,
  starterDeck,
  starterInvestigator,
} from './core-2026/player-cards'
// Comportamiento de investigadores, cartas y debilidades (se registran al importarlos).
import './core-2026/investigators'
import './core-2026/cards'
import './core-2026/weaknesses'
import './core-2026/upgrades'
import './core-2026/meat-cleaver'
import './dunwich-pilot'
import { RENDERED_PLAYER_CARD_CODES as pilotCodes } from './dunwich-pilot'
import { FOLLOWUP_RENDERED_CODES } from './dunwich-followup'
import { SUPPORT_RENDERED_CODES } from './dunwich-support'
import { REPRINT_RENDERED_CODES } from './reprints-wave-1'
import { SECOND_REPRINT_RENDERED_CODES } from './reprints-wave-2'
import { THIRD_REPRINT_RENDERED_CODES } from './reprints-wave-3'
import { CLASSIC_RENDERED_CODES } from './classic-foundations'
import { EQUIPMENT_RENDERED_CODES } from './classic-equipment'
import { REACTIVE_RENDERED_CODES } from './reactive-support'
import { COMBAT_RENDERED_CODES } from './combat-tools'
import { CONDITIONAL_RENDERED_CODES } from './conditional-commit'
import { VARIABLE_RENDERED_CODES } from './variable-icons'
import { CONTEXT_RENDERED_CODES } from './context-skills'
import { RESULT_RENDERED_CODES } from './result-skills'
import { TEST_MODIFIER_RENDERED_CODES } from './test-modifiers'
import { DISTRIBUTED_RESULT_RENDERED_CODES } from './distributed-results'
import { BASIC_ACTION_SKILL_RENDERED_CODES } from './basic-action-skills'
import { MOVEMENT_SKILL_RENDERED_CODES } from './movement-skills'
import { REACTIVE_EVENT_RENDERED_CODES } from './reactive-events'
import { DIRECT_EVENT_RENDERED_CODES } from './direct-events'
import { SEARCH_ASSET_RENDERED_CODES } from './search-assets'
import { ATTACHED_UPGRADE_RENDERED_CODES } from './attached-upgrades'
import { PETE_RENDERED_CODES } from './ashcan-pete'
import { JENNY_RENDERED_CODES } from './jenny-barnes'
import { LOLA_RENDERED_CODES } from './lola-hayes'
import { ANDRE_RENDERED_CODES } from './andre-patel'
import { STELLA_RENDERED_CODES } from './stella-clark'
import { STELLA_SIDEBOARD_CODES } from './stella-sideboard'
import { NATHANIEL_RENDERED_CODES } from './nathaniel-cho'
import { HARVEY_RENDERED_CODES } from './harvey-walters'
import { TOMMY_RENDERED_CODES } from './tommy-muldoon'
import { CAROLYN_RENDERED_CODES } from './carolyn-fern'
import { MIGUEL_RENDERED_CODES } from './miguel-de-la-cruz'
import { WENDY_RENDERED_CODES } from './wendy-adams'
import { MATEO_RENDERED_CODES } from './father-mateo'
import { MARIE_RENDERED_CODES } from './marie-lambeau'
import { MARIE_2025_RENDERED_CODES } from './marie-lambeau-2025'
import { SURVIVOR_DECK_RENDERED_CODES } from './survivor-deck'
import { BASIC_ABILITY_RENDERED_CODES } from './basic-abilities'
import { BASIC_EVENT_RENDERED_CODES } from './basic-events'
import { ASSET_UTILITY_RENDERED_CODES } from './asset-utilities'
import { PHASE_BONUS_RENDERED_CODES } from './phase-bonuses'
import { PERMANENT_TALENT_RENDERED_CODES } from './permanent-talents'
import { SEQUENCED_EVENT_RENDERED_CODES } from './sequenced-events'
import { RESTRICTED_SLOT_RENDERED_CODES } from './restricted-slots'
import { STARTER_ACTION_RENDERED_CODES } from './starter-actions'
import { SIMPLE_ASSET_RENDERED_CODES } from './simple-assets'
import { SUPPORT_ALLY_RENDERED_CODES } from './support-allies'
import { SKILL_TRICK_RENDERED_CODES } from './skill-tricks'
import { DIRECT_EFFECT_RENDERED_CODES } from './direct-effects'
import { ROUND_EFFECT_RENDERED_CODES } from './round-effects'
import { SKILL_REPLACEMENT_RENDERED_CODES } from './skill-replacement'
import { NEXT_TEST_RENDERED_CODES } from './next-test-effects'
import { ATTACK_HISTORY_RENDERED_CODES } from './attack-history'
import { PROTECTED_DRAW_RENDERED_CODES } from './protected-draw'
import { ACTION_HISTORY_RENDERED_CODES } from './action-history'
import { REUSED_RENDERED_CODES } from './reused-mechanics'
import { UPGRADED_RENDERED_CODES } from './upgraded-variants'
import { BACKUP_RENDERED_CODES } from './backup-events'
import { SUPPORT_SKILL_RENDERED_CODES } from './support-skills'
import { DAMAGE_TURN_RENDERED_CODES } from './damage-turn'
import { TOOLS_PARLEY_RENDERED_CODES } from './tools-parley'
import { CHARGED_ASSET_RENDERED_CODES } from './charged-assets'
import { RESOURCE_REACTION_RENDERED_CODES } from './resource-reactions'
import { PROTECTION_TOOL_RENDERED_CODES } from './protection-tools'
import { TEST_RECOVERY_RENDERED_CODES } from './test-recovery'
import { SERVICE_RENDERED_CODES } from './services-parley'
import { TOKEN_SKILL_RENDERED_CODES } from './token-skills'
import { CONDITIONAL_ASSET_RENDERED_CODES } from './conditional-assets'
import { DIVINATION_RENDERED_CODES } from './deck-divination'
import { SCROLL_RENDERED_CODES } from './secret-scrolls'
import { THERAPY_RENDERED_CODES } from './therapeutic-recovery'
import { IMPROVISED_RENDERED_CODES } from './improvised-survival'
import { SLOT_SEARCH_RENDERED_CODES } from './slot-search'
import { ENEMY_RELOCATION_RENDERED_CODES } from './enemy-relocation'
import { WARNING_SHOT_RENDERED_CODES } from './warning-shot'
import { CHANCE_ENCOUNTER_RENDERED_CODES } from './chance-encounter'
import { TEMPORARY_SKILLS_RENDERED_CODES } from './temporary-skills'
import { NEXT_TURN_BENEFITS_RENDERED_CODES } from './next-turn-benefits'
import { DISCARD_REACTIONS_RENDERED_CODES } from './discard-reactions'
import { FORTUNE_DILEMMAS_RENDERED_CODES } from './fortune-dilemmas'
import { QUICK_SHOT_RENDERED_CODES } from './quick-shot'
import { SPELL_FIELD_TOOLS_RENDERED_CODES } from './spell-field-tools'
import { PLAY_ECONOMY_RENDERED_CODES } from './play-economy'
import { EVENT_ECONOMY_RENDERED_CODES } from './event-economy'
import { COMBAT_SUPPORT_RENDERED_CODES } from './combat-support'
import { TOKEN_REVEALS_RENDERED_CODES } from './token-reveals'
import { BLESS_CURSE_RENDERED_CODES } from './bless-curse'
import { SEALED_TOKENS_RENDERED_CODES } from './sealed-tokens'
import { TOKEN_TRIGGERS_RENDERED_CODES } from './token-triggers'
import { LASTING_ATTACHMENTS_RENDERED_CODES } from './lasting-attachments'
import { DAMAGE_REACTIONS_RENDERED_CODES } from './damage-reactions'
import { ENCOUNTER_DRAWS_RENDERED_CODES } from './encounter-draws'
import { MYTHOS_GUARD_RENDERED_CODES } from './mythos-guard'
import { NARROW_ESCAPE_RENDERED_CODES } from './narrow-escape'
import { ADVANCED_TESTS_RENDERED_CODES } from './advanced-tests'
import { ACTION_SUPPORT_RENDERED_CODES } from './action-support'
import { MOVEMENT_SUPPORT_RENDERED_CODES } from './movement-support'
import { CHAOS_ALLIES_RENDERED_CODES } from './chaos-allies'
import { CARNAMAGOS_RENDERED_CODES } from './carnamagos'
import { EXTRA_ACTIONS_RENDERED_CODES } from './extra-actions'
import { DISCARD_RITUALS_RENDERED_CODES } from './discard-rituals'
import { ENCOUNTER_SEARCH_RENDERED_CODES } from './encounter-search'
import { RESEARCH_COMMITMENTS_RENDERED_CODES } from './research-commitments'
import { ASSET_CONTAINERS_RENDERED_CODES } from './asset-containers'
import { BONDED_RENDERED_CODES } from './bonded-cards'
import { REUSED_CAPABILITIES_RENDERED_CODES } from './reused-capabilities'
import { REX_RENDERED_CODES } from './rex-murphy'
import { GROUPED_RENDERED_CODES } from './grouped-import'
import { IMMEDIATE_EVENT_RENDERED_CODES } from './immediate-action-events'
import { IMMEDIATE_SKILL_RENDERED_CODES } from './immediate-action-skills'
import { SYNERGY_ATTACK_RENDERED_CODES } from './synergy-attacks'
import { SYNERGY_RENDERED_CODES } from './synergy'
import { TARGETED_EVENT_RENDERED_CODES } from './targeted-events'
import { EXCLUSIVE_SKILL_RENDERED_CODES } from './exclusive-skills'
import { SKILL_UTILITY_RENDERED_CODES } from './skill-utilities'
import './fast-windows'
export const RENDERED_PLAYER_CARD_CODES = [
  ...CONDITIONAL_ASSET_RENDERED_CODES,
  ...DIVINATION_RENDERED_CODES,
  ...SCROLL_RENDERED_CODES,
  ...THERAPY_RENDERED_CODES,
  ...IMPROVISED_RENDERED_CODES,
  ...SLOT_SEARCH_RENDERED_CODES,
  ...ENEMY_RELOCATION_RENDERED_CODES,
  ...WARNING_SHOT_RENDERED_CODES,
  ...CHANCE_ENCOUNTER_RENDERED_CODES,
  ...TEMPORARY_SKILLS_RENDERED_CODES,
  ...NEXT_TURN_BENEFITS_RENDERED_CODES,
  ...DISCARD_REACTIONS_RENDERED_CODES,
  ...FORTUNE_DILEMMAS_RENDERED_CODES,
  ...QUICK_SHOT_RENDERED_CODES,
  ...SPELL_FIELD_TOOLS_RENDERED_CODES,
  ...PLAY_ECONOMY_RENDERED_CODES,
  ...EVENT_ECONOMY_RENDERED_CODES,
  ...COMBAT_SUPPORT_RENDERED_CODES,
  ...TOKEN_REVEALS_RENDERED_CODES,
  ...BLESS_CURSE_RENDERED_CODES,
  ...SEALED_TOKENS_RENDERED_CODES,
  ...TOKEN_TRIGGERS_RENDERED_CODES,
  ...LASTING_ATTACHMENTS_RENDERED_CODES,
  ...DAMAGE_REACTIONS_RENDERED_CODES,
  ...ENCOUNTER_DRAWS_RENDERED_CODES,
  ...MYTHOS_GUARD_RENDERED_CODES,
  ...NARROW_ESCAPE_RENDERED_CODES,
  ...ADVANCED_TESTS_RENDERED_CODES,
  ...ACTION_SUPPORT_RENDERED_CODES,
  ...MOVEMENT_SUPPORT_RENDERED_CODES,
  ...CHAOS_ALLIES_RENDERED_CODES,
  ...CARNAMAGOS_RENDERED_CODES,
  ...EXTRA_ACTIONS_RENDERED_CODES,
  ...DISCARD_RITUALS_RENDERED_CODES,
  ...ENCOUNTER_SEARCH_RENDERED_CODES,
  ...RESEARCH_COMMITMENTS_RENDERED_CODES,
  ...ASSET_CONTAINERS_RENDERED_CODES,
  ...CAMPAIGN_PLANNING_RENDERED_CODES,
  ...OPENING_ARCHIVES_RENDERED_CODES,
  ...FIELD_SUPPORT_RENDERED_CODES,
  ...LEYLINE_SUPPORT_RENDERED_CODES,
  ...CHAOS_SELECTION_RENDERED_CODES,
  ...ORIGINAL_CORE_INVESTIGATORS_RENDERED_CODES,
  ...DUNWICH_INVESTIGATORS_RENDERED_CODES,
  ...CARCOSA_INVESTIGATORS_RENDERED_CODES,
  ...YORICK_RENDERED_CODES,
  ...RITA_RENDERED_CODES,
  ...FINN_CALVIN_RENDERED_CODES,
  ...SPIRITUAL_HEALING_RENDERED_CODES,
  ...TAROT_READING_RENDERED_CODES,
  ...CUSTOM_SHEETS_RENDERED_CODES,
  ...CAMPAIGN_IDENTITY_RENDERED_CODES,
  ...PHASE_CONTROL_RENDERED_CODES,
  ...ATTACK_SUPPORT_RENDERED_CODES,
  ...BORROWED_PLAYS_RENDERED_CODES,
  ...ENEMY_CONTROL_RENDERED_CODES,
  ...PROTECTIVE_EFFECTS_RENDERED_CODES,
  ...BONDED_WEAKNESSES_RENDERED_CODES,
  ...EVENT_REPLAYS_RENDERED_CODES,
  ...REVEAL_EFFECTS_RENDERED_CODES,
  ...ENCOUNTER_TRAITS_RENDERED_CODES,
  ...TEST_OUTCOMES_RENDERED_CODES,
  ...MONEY_TALKS_RENDERED_CODES,
  ...OATHS_ATTACHMENTS_RENDERED_CODES,
  ...ASTRAL_MIRROR_RENDERED_CODES,
  ...VICTORY_TURN_RENDERED_CODES,
  ...DREAM_DILEMMAS_RENDERED_CODES,
  ...YS_BLOOD_RENDERED_CODES,
  ...WATCH_STARS_RENDERED_CODES,
  ...BOOK_OF_WAR_RENDERED_CODES,
  ...POCKET_REFINE_RENDERED_CODES,
  ...SIGNS_INFLUENCE_RENDERED_CODES,
  ...SPRINT_LIFELINE_RENDERED_CODES,
  ...MEMORY_FORTUNE_RENDERED_CODES,
  ...BUTTERFLY_EFFECT_RENDERED_CODES,
  ...LAST_RESORT_RENDERED_CODES,
  ...FIELD_RESEARCH_RENDERED_CODES,
  ...ASSET_RESCUE_RENDERED_CODES,
  ...TOMMY_ORIGINAL_RENDERED_CODES,
  ...AMANDA_SHARPE_RENDERED_CODES,
  ...DANIELA_MONTEREY_RENDERED_CODES,
  ...SILAS_WINIFRED_RENDERED_CODES,
  ...TRISH_DEXTER_RENDERED_CODES,
  ...BASIC_WEAKNESSES_RENDERED_CODES,
  ...AMINA_CHARLIE_GEORGE_PATRICE_RENDERED_CODES,
  ...WILSON_MARION_KOHAKU_KYMANI_RENDERED_CODES,
  ...TONY_ALESSANDRA_BOB_CARSON_RENDERED_CODES,
  ...MARY_LUCIUS_MCGLEN_DARRELL_RENDERED_CODES,
  ...SEFINA_RENDERED_CODES,
  ...MINH_RENDERED_CODES,
  ...FORGOTTEN_AGE_INVESTIGATORS_RENDERED_CODES,
  ...BONDED_RENDERED_CODES,
  ...REUSED_CAPABILITIES_RENDERED_CODES,
  ...TOKEN_SKILL_RENDERED_CODES,
  ...SERVICE_RENDERED_CODES,
  ...TEST_RECOVERY_RENDERED_CODES,
  ...PROTECTION_TOOL_RENDERED_CODES,
  ...RESOURCE_REACTION_RENDERED_CODES,
  ...CHARGED_ASSET_RENDERED_CODES,
  ...TOOLS_PARLEY_RENDERED_CODES,
  ...DAMAGE_TURN_RENDERED_CODES,
  ...SUPPORT_SKILL_RENDERED_CODES,
  ...REX_RENDERED_CODES,
  ...GROUPED_RENDERED_CODES,
  ...REUSED_RENDERED_CODES,
  ...UPGRADED_RENDERED_CODES,
  ...BACKUP_RENDERED_CODES,
  ...IMMEDIATE_EVENT_RENDERED_CODES,
  ...IMMEDIATE_SKILL_RENDERED_CODES,
  ...ACTION_HISTORY_RENDERED_CODES,
  ...PROTECTED_DRAW_RENDERED_CODES,
  ...ATTACK_HISTORY_RENDERED_CODES,
  ...NEXT_TEST_RENDERED_CODES,
  ...SYNERGY_ATTACK_RENDERED_CODES,
  ...SYNERGY_RENDERED_CODES,
  ...TARGETED_EVENT_RENDERED_CODES,
  ...EXCLUSIVE_SKILL_RENDERED_CODES,
  ...SKILL_UTILITY_RENDERED_CODES,
  ...SKILL_REPLACEMENT_RENDERED_CODES,
  ...ROUND_EFFECT_RENDERED_CODES,
  ...DIRECT_EFFECT_RENDERED_CODES,
  ...SKILL_TRICK_RENDERED_CODES,
  ...SUPPORT_ALLY_RENDERED_CODES,
  ...SIMPLE_ASSET_RENDERED_CODES,
  ...STARTER_ACTION_RENDERED_CODES,
  ...RESTRICTED_SLOT_RENDERED_CODES,
  ...SEQUENCED_EVENT_RENDERED_CODES,
  ...PERMANENT_TALENT_RENDERED_CODES,
  ...PHASE_BONUS_RENDERED_CODES,
  ...pilotCodes,
  ...FOLLOWUP_RENDERED_CODES,
  ...SUPPORT_RENDERED_CODES,
  ...REPRINT_RENDERED_CODES,
  ...SECOND_REPRINT_RENDERED_CODES,
  ...THIRD_REPRINT_RENDERED_CODES,
  ...CLASSIC_RENDERED_CODES,
  ...EQUIPMENT_RENDERED_CODES,
  ...REACTIVE_RENDERED_CODES,
  ...COMBAT_RENDERED_CODES,
  ...CONDITIONAL_RENDERED_CODES,
  ...VARIABLE_RENDERED_CODES,
  ...CONTEXT_RENDERED_CODES,
  ...RESULT_RENDERED_CODES,
  ...TEST_MODIFIER_RENDERED_CODES,
  ...DISTRIBUTED_RESULT_RENDERED_CODES,
  ...BASIC_ACTION_SKILL_RENDERED_CODES,
  ...PETE_RENDERED_CODES,
  ...JENNY_RENDERED_CODES,
  ...LOLA_RENDERED_CODES,
  ...ANDRE_RENDERED_CODES,
  ...STELLA_RENDERED_CODES,
  ...STELLA_SIDEBOARD_CODES,
  ...NATHANIEL_RENDERED_CODES,
  ...HARVEY_RENDERED_CODES,
  ...TOMMY_RENDERED_CODES,
  ...CAROLYN_RENDERED_CODES,
  ...MIGUEL_RENDERED_CODES,
  ...WENDY_RENDERED_CODES,
  ...MATEO_RENDERED_CODES,
  ...MARIE_RENDERED_CODES,
  ...MARIE_2025_RENDERED_CODES,
  ...SURVIVOR_DECK_RENDERED_CODES,
  ...MOVEMENT_SKILL_RENDERED_CODES,
  ...REACTIVE_EVENT_RENDERED_CODES,
  ...DIRECT_EVENT_RENDERED_CODES,
  ...SEARCH_ASSET_RENDERED_CODES,
  ...ATTACHED_UPGRADE_RENDERED_CODES,
  ...BASIC_ABILITY_RENDERED_CODES,
  ...BASIC_EVENT_RENDERED_CODES,
  ...ASSET_UTILITY_RENDERED_CODES,
]
export { fortuneAndFollyPartOne } from './fortune-and-folly/part-one'
export { fortuneAndFollyPartTwo } from './fortune-and-folly/part-two'
export {
  CODES as FORTUNE_CODES,
  FORTUNE_SETUP_ENEMIES,
  FORTUNE_AND_FOLLY,
  PART_ONE as FORTUNE_PART_ONE,
  PART_TWO as FORTUNE_PART_TWO,
  PART_TWO_CODES as FORTUNE_PART_TWO_CODES,
  abarranUnleashed as FORTUNE_ABARRAN_UNLEASHED,
} from './fortune-and-folly/cards'

export {
  theHouseAlwaysWins,
  HOUSE_LOCATIONS,
  H,
  HN,
  HOUSE_SETS,
  THE_HOUSE_ALWAYS_WINS,
} from './the-dunwich-legacy/the-house-always-wins'

export { pitBoss as HOUSE_PIT_BOSS } from './the-dunwich-legacy/the-house-always-wins'

export {
  theMiskatonicMuseum,
  MUSEUM_LOCATIONS,
  MUSEUM_ENCOUNTERS,
  M,
  MN,
  THE_MISKATONIC_MUSEUM,
} from './the-dunwich-legacy/the-miskatonic-museum'

export {
  theEssexCountyExpress,
  ESSEX_LOCATIONS,
  ESSEX_ENCOUNTERS,
  T as ESSEX_CODES,
  THE_ESSEX_COUNTY_EXPRESS,
} from './the-dunwich-legacy/the-essex-county-express'
export {
  bloodOnTheAltar,
  ALTAR_LOCATIONS,
  ALTAR_ENCOUNTERS,
  DUNWICH_COUNTRY,
  NIGHTGAUNTS,
  B as ALTAR_CODES,
  BLOOD_ON_THE_ALTAR,
} from './the-dunwich-legacy/blood-on-the-altar'
export {
  undimensionedAndUnseen,
  UNSEEN_LOCATIONS,
  UNSEEN_ENCOUNTERS,
  U as UNSEEN_CODES,
  UNDIMENSIONED_AND_UNSEEN,
} from './the-dunwich-legacy/undimensioned-and-unseen'

export {
  whereDoomAwaits,
  DOOM_LOCATIONS,
  DOOM_ENCOUNTERS,
  DOOM_EXTRA_ENEMIES,
  W as DOOM_CODES,
  WHERE_DOOM_AWAITS,
} from './the-dunwich-legacy/where-doom-awaits'

export {
  lostInTimeAndSpace,
  LOST_LOCATIONS,
  LOST_ENCOUNTERS,
  LOST_ENCOUNTER_LOCATIONS,
  L as LOST_CODES,
  LOST_IN_TIME_AND_SPACE,
} from './the-dunwich-legacy/lost-in-time-and-space'
export { theMidnightMasks } from './night-of-the-zealot/the-midnight-masks'
export { theDevourerBelow } from './night-of-the-zealot/the-devourer-below'
export {
  supportsChapterTwoEncounters,
  assertEncounterSetVariant,
  type EncounterSetVariant,
} from './encounter-variants'

export {
  disappearance,
  disappearanceResult,
  resolveDisappearance,
  expeditionAttack,
  expeditionAttackResult,
  resolveExpeditionAttack,
  type AttackDecision,
  type DisappearanceDecision,
} from './edge-of-the-earth/checkpoint'

export {
  restfulNight,
  applyRestfulNightVisit,
  completeRestfulNight,
  type RestfulNightChoice,
} from './edge-of-the-earth/restful-night'
export {
  seals as heartSeals,
  type SealState as HeartSealState,
} from './edge-of-the-earth/heart-common'
