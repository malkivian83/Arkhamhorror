export interface OnlineDeck {
  customizations?: Record<string, Record<string, number>>
  investigator: string
  cards: string[]
  startingTrauma?: { physical: number; mental: number }
}
/** One of the player's own tables, as listed on the online page. */
export interface OnlineLobbySummary {
  id: string
  owner: boolean
  members: number
  campaignId: string
  /** The open scenario; null while the group is still gathering. */
  scenarioId: string | null
  /** The player left this started game and can come back to it. */
  away: boolean
  updatedAt: number
}

export interface OnlineLobby {
  id: string
  owner: string
  members: string[]
  revision: number
  status: 'lobby' | 'active'
  campaignId: string
  difficulty: 'easy' | 'standard' | 'hard' | 'expert'
  encounterSetVariant?: 'original' | 'chapter-two'
  seats: { user: string; investigator: string | null; ready: boolean }[]
  game?: { scenarioId: string; phase: string; round: number; investigatorCount: number }
}
