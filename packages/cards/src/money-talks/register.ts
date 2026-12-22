import { event, registerAdvancedCard } from '../advanced-tests/common'

// ST.1: replace the tested skill, not the investigator or the consequences of the test.
export function registerMoneyTalks(code: '05029' | '08054') {
  const upgraded = code === '08054'
  registerAdvancedCard({
    code,
    canPlay: () => false,
    handReactions: (state, trigger, by) => {
      const test = state.skillTest
      if (
        trigger.type !== 'afterSkillTestInitiated' ||
        !test ||
        test.skill === 'resource' ||
        (!upgraded && test.investigator !== by)
      )
        return []
      return event(code, by, [
        { type: 'ModifySkillTest', skill: 'resource', resourcePoolOf: by },
        ...(upgraded ? [{ type: 'DrawCards' as const, investigator: by, amount: 1 }] : []),
      ])
    },
  })
}
