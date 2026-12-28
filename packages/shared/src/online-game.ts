import type { OnlineDeck } from './online'
import type {
  ChaosToken,
  Difficulty,
  LabelParams,
  GameState,
  skillTestValue,
  TokenEffect,
  Choice,
  Question,
  ExpeditionPartner,
} from '@lcg/engine'

export type OnlineChoice = Omit<Choice, 'then' | 'requires'>
export type OnlineTable = Omit<GameState, 'pending'> & {
  pending: {
    investigator: string
    question: Omit<Question, 'choices'> & { choices: OnlineChoice[] }
  } | null
}

export interface OnlineTableStats {
  agendaCount: number
  /** Cartas del segundo mazo de Plan (Surgen estrellas negras). */
  secondAgendaCount?: number
  actCount: number
  committing: boolean
  shroud: Record<string, number>
  value: ReturnType<typeof skillTestValue>
  odds: number | null
  bag: { token: ChaosToken; effect: Pick<TokenEffect, 'modifier' | 'autoFail' | 'revealAnother'> }[]
}

/** Transport DTOs deliberately exclude engine messages and hidden piles. */
export interface OnlineCommand {
  commandId: string
  revision: number
  questionId: string
  choice: number
}
type RestfulNightTarget =
  { type: 'investigator'; id: string } | { type: 'partner'; id: ExpeditionPartner }

export interface OnlineRestfulNight {
  /** Interlude I (Restful Night) or Interlude II (Endless Night). */
  night?: 'restful' | 'endless' | 'final'
  /** Endless Night 3: entering the mirage again adds 1 frost token. */
  mirageFrost?: boolean
  remaining: number
  canContinue: boolean
  offersMirage: boolean
  options: {
    partner: ExpeditionPartner
    effect: string
    targets: RestfulNightTarget[]
    card?: string
    stories?: string[]
  }[]
}

export type OnlineProgressAction =
  | { action: 'finish' }
  | { action: 'next' }
  | { action: 'disappearance'; decision: 'search' | 'leave' }
  | { action: 'attack'; decision: 'fight' | 'flee' }
  | {
      action: 'nightVisit'
      choice: {
        partner: ExpeditionPartner
        target?: RestfulNightTarget
        weaknesses?: string[]
        decline?: boolean
      }
    }
  | { action: 'nightFinish'; route: 'mirage' | 'peaks' }
  | { action: 'ready'; ready: boolean }
  | {
      action: 'purchase'
      healTrauma?: 'physical' | 'mental'
      /** Shrewd Analysis: also upgrade a second copy, both at random. */
      analysis?: boolean
      /** Spell asset branded when buying Eldritch Brand. */
      brand?: string
      card: string
      upgrade: boolean
      replaces?: string
      remove?: string
    }
  | {
      action: 'customize'
      card: string
      sheet: Record<string, number>
      copies?: number
      removals?: string[]
    }
  | { action: 'heir'; card: string; heir: string }
  /** El jugador cuyo investigador murió o enloqueció elige otro con un mazo de nivel 0. */
  | { action: 'replace'; deck: OnlineDeck }
export type OnlineProgressCommand = { commandId: string; revision: number } & OnlineProgressAction
export interface OnlineCampaignView {
  restfulNight?: OnlineRestfulNight & { ownedWeaknesses: Record<string, string[]> }
  disappearance?: {
    story: { title: string; body: string }
    missing?: string[]
    choices?: ('search' | 'leave')[]
  }
  attack?: {
    story: { title: string; body: string }
    choices?: ('fight' | 'flee')[]
  }
  canManage: boolean
  nextScenario: string | null
  canContinue: boolean
  /** Mazos que aún no pueden empezar el siguiente escenario (`deck.problem.*`). */
  deckIssues?: { investigator: string; key: string; params?: Record<string, string | number> }[]
  ready: boolean
  allReady: boolean
  /** Cartas cuyo portador dejó la campaña: el anfitrión elige quién las recibe. */
  transfers: { card: string; from: string; candidates: string[] }[]
  /** Nadie puede seguir ni ser sustituido. */
  lost: boolean
  /** Hay jugadores sin investigador activo que aún pueden elegir otro. */
  awaitingReplacement: boolean
  /** Investigadores aún sin usar si el del jugador dejó la campaña; si no, null. */
  replacement: { leaving: string; investigators: string[] } | null
  members: {
    investigator: string
    xp: number
    physicalTrauma: number
    mentalTrauma: number
    active: boolean
    ready: boolean
  }[]
  own: {
    xp?: number
    customizations?: Record<string, Record<string, number>>
    planning?: {
      arcane: number
      rabbit: boolean
      upgrades: number
      arcaneUsed?: boolean
      customized?: string[]
      swaps?: number
      pelt?: number
      peltUsed?: boolean
    }
    deck: string[]
    removable: string[]
    options: {
      code: string
      name: string
      cost: number
      replaces?: string
      exchange?: boolean
      chooseTrauma?: boolean
      analysis?: boolean
      brands?: string[]
      needsRemoval: boolean
    }[]
  } | null
}
/** Answer to a poll whose revision is still current: nothing to redraw (doc 100, D7). */
export interface OnlineGameUnchanged {
  unchanged: true
  revision: number
}

export interface OnlineGame {
  cardEntries?: { revision: number; cards: import('./cardEntries').CardEntry[] }[]
  /** Per-player redacted automatic steps, ordered by authoritative revision. */
  autoSteps?: { revision: number; review: import('./autoSteps').AutoStepsReview }[]
  /** Per-player act/agenda advance review frames (`AdvanceFrame` from @lcg/saves). */
  advanceReviews?: { revision: number; frames: unknown[] }[]
  /**
   * The rules changed after a deploy and the scenario was rebuilt from its decisions
   * (doc 100, S3): `dropped` decisions no longer fit; null when there was no record to replay.
   */
  rulesUpdate?: { revision: number; dropped: number | null }
  /** Redacted presentation only: never apply engine inputs or persist as a local game. */
  table?: OnlineTable
  tableStats?: OnlineTableStats
  ownInvestigator?: string
  /** Who owns the lobby and who sits where, to hand it over or close it (doc 100, S4). */
  room?: {
    owner: boolean
    members: {
      user: string
      investigator: string | null
      self?: boolean
      /** Left the started game: the owner plays this investigator. */
      absent?: boolean
    }[]
  }
  canFinish?: boolean
  campaign?: OnlineCampaignView
  revision: number
  scenarioId: string
  difficulty: Difficulty
  round: number
  phase: string
  doom: number
  finished: boolean
  test: {
    investigator: string
    skill: string
    difficulty: number
    tokens: ChaosToken[]
    value: number | null
    succeeded: boolean | null
  } | null
  investigators: {
    id: string
    name: string
    damage: number
    horror: number
    resources: number
    clues: number
    actionsRemaining: number
    location: string | null
    eliminated: boolean
    handCount: number
    deckCount: number
    hand?: string[]
  }[]
  cards: {
    id: string
    code: string
    name: string
    back?: boolean
    detail: string
    params: LabelParams
  }[]
  pending: {
    id: string
    investigator: string
    prompt?: string
    params?: LabelParams
    story?: { title: string; body: string }
    choices: { label: string; params?: LabelParams }[]
  } | null
}
