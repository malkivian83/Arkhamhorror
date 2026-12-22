import {
  discardLocked,
  getInvestigator,
  recordedTraits,
  registerPlayerCard,
  testEnemy,
  type GameState,
  type SkillTest,
  type Message,
} from '@lcg/engine'
import { ask } from '../dunwich-pilot/effects'
const code = '09101'
function matches(s: GameState, by: string, traits?: string[]) {
  return recordedTraits(getInvestigator(s, by).customizations?.[code]).filter((x) =>
    traits?.includes(x),
  ).length
}
function target(s: GameState, t: SkillTest) {
  const card = t.onTreachery ? s.treacheries[t.onTreachery] : testEnemy(s, t)
  return card?.owner ? undefined : card
}
registerPlayerCard({
  code,
  observesCommitCopies: true,
  additionalIcons: (s, t, by) => ({ wild: 2 * matches(s, by, target(s, t)?.traits) }),
  afterCommittedTest: (s, t, success, by, copy) => {
    const card = target(s, t)
    if (!success || copy?.id === undefined || !card || !matches(s, by, card.traits)) return []
    const sheet = getInvestigator(s, by).customizations?.[code]
    const skip = { label: 'choice.skip', then: [] }
    if (card.kind === 'enemy' && sheet?.nemesis === 3)
      return ask(by, [
        {
          label: 'choice.grizzledAttach',
          then: [
            {
              type: 'AttachPlayerCardToEnemy',
              enemy: card.id,
              code,
              investigator: copy.owner ?? by,
              fromCommit: copy.id,
            },
          ],
        },
        skip,
      ])
    if (card.kind === 'treachery' && sheet?.mythosHardened === 4)
      return ask(by, [
        {
          label: 'choice.grizzledVictory',
          then: [{ type: 'AttachSkillToVictory', treachery: card.id, commitId: copy.id }],
        },
        skip,
      ])
    return []
  },
  discardReactions: (s, t, by) => {
    if (
      t.type !== 'afterEncounterDrawn' ||
      getInvestigator(s, by).customizations?.[code]?.alwaysPrepared !== 5 ||
      discardLocked(s, by)
    )
      return []
    const pending = s.queue.find(
      (m): m is Extract<Message, { type: 'ResolveEncounterCard' }> =>
        m.type === 'ResolveEncounterCard' && m.draw?.id === t.draw,
    )
    if (pending?.investigator !== by || !matches(s, by, pending.card.traits)) return []
    return [
      {
        key: 'discard:' + code,
        investigator: by,
        label: 'choice.grizzledPrepare',
        limit: { per: 'round' },
        then: [{ type: 'DiscardToHand', investigator: by, code }],
      },
    ]
  },
})
