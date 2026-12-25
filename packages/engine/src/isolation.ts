import { activeTreacheryBehavior, allPlayerCardDefs } from './content'
import type { GameState, InvestigatorId, Message } from './types'

/** Self-Centered: cannot affect other investigators with player card effects. */
export const isolated = (state: GameState, id: InvestigatorId): boolean =>
  Object.values(state.treacheries).some(
    (t) =>
      t.placement.type === 'threatArea' &&
      t.placement.investigator === id &&
      activeTreacheryBehavior(state, t)?.isolates,
  )

let names = new Set<string>()
let counted = 0
function isPlayerCard(source: string | undefined): boolean {
  const defs = allPlayerCardDefs()
  if (defs.length !== counted) {
    names = new Set(defs.map((d) => d.name))
    counted = defs.length
  }
  return !!source && names.has(source)
}

/** Effects on an investigator; damage and horror are the exception printed on the card. */
const AFFECTING = new Set<Message['type']>([
  'Ask',
  'DiscoverClues',
  'DrawCards',
  'ExtendTurn',
  'GainActions',
  'GainClues',
  'GainResources',
  'GainTurnActionsThisRound',
  'GrantBonusAction',
  'Heal',
  'LoseResources',
  'MoveTo',
  'NextTestBonus',
  'NextTurnBenefits',
  'PhaseSkillBonus',
  'PlayCard',
  'PutAssetIntoPlay',
  'RoundSkillBonus',
  'SearchDeck',
  'SpendResources',
  'TakeImmediateAction',
  'UntilPhaseSkillBonus',
])
/** Effects on an asset of another investigator. */
const ON_ASSET = new Set<Message['type']>(['AddUses', 'HealAsset', 'ReadyAsset'])
/** Effects on the skill test in progress. */
const ON_TEST = new Set<Message['type']>(['BoostSkillTest', 'ReduceSkillTestDifficulty'])

/** This message comes from a player card of an isolated investigator and affects another one. */
export function influenceBarred(state: GameState, message: Message): boolean {
  const by = message.effectController
  if (!by || !isolated(state, by) || !isPlayerCard(message.effectSource)) return false
  const m = message as Message & {
    investigator?: string
    asset?: string
    from?: string
    to?: string
    transfers?: { asset: string; to: string }[]
  }
  if (AFFECTING.has(m.type)) return !!m.investigator && m.investigator !== by
  if (ON_ASSET.has(m.type)) return !!m.asset && (state.assets[m.asset]?.owner ?? by) !== by
  if (ON_TEST.has(m.type)) return !!state.skillTest && state.skillTest.investigator !== by
  if (m.type === 'TransferResources') return true
  if (m.type === 'TransferAssets')
    return !!m.transfers?.some((t) => t.to !== by || state.assets[t.asset]?.owner !== by)
  return false
}
