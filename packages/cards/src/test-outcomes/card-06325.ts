// RR ST.7, Victory Display. Move only the committed instance that resolved this effect.
import { registerPlayerCard } from '@lcg/engine'
registerPlayerCard({
  code: '06325',
  observesCommitCopies: true,
  chooseResultOrder: true,
  afterCommittedTest: (s, t, success, _by, copy) =>
    success && t.onTreachery && s.treacheries[t.onTreachery] && copy?.id !== undefined
      ? [{ type: 'AttachSkillToVictory', treachery: t.onTreachery, commitId: copy.id }]
      : [],
})
