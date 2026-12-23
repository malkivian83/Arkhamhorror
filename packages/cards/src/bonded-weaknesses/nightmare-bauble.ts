// RR: Bonded, Forced, Attach To, Cancel (chaos tokens), Weakness (skills), Skill Tests ST.2/ST.7.
import { registerAdvancedCard, cardName, option } from '../advanced-tests/common'
import { take } from './common'
const BAUBLE = '06330'
const PARASITE = '06331'
registerAdvancedCard({
  code: BAUBLE,
  setsAsideStoredOnLeave: true,
  forced: (_s, t, a) =>
    t.type === 'afterAssetEntersPlay' && t.asset === a.id
      ? [take(a.originalOwner ?? a.owner, PARASITE, 3, 'asset', { asset: a.id })]
      : [],
  reactions: (s, t, a) => {
    const held = s.skillTest?.revealing ?? s.tokenReveal
    const index = (a.storedCards ?? []).findIndex((c) => c.code === PARASITE)
    return t.type === 'whenRevealChaosToken' &&
      t.investigator === a.owner &&
      held?.face === 'autoFail' &&
      index >= 0
      ? [
          {
            ...option(a, [
              { type: 'ShuffleStoredIntoDeck', asset: a.id, index },
              { type: 'CancelRevealedToken' },
            ]),
            label: 'ability.baubleCancel',
            params: { card: cardName(BAUBLE), attached: cardName(PARASITE) },
          },
        ]
      : []
  },
})
registerAdvancedCard({
  code: PARASITE,
  mandatoryCommit: true,
  subtractsIcons: true,
  afterCommittedTest: (_s, _t, succeeded, by) =>
    succeeded ? [] : [{ type: 'TakeDamage', investigator: by, damage: 1, horror: 1 }],
})
