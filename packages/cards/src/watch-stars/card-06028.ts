// RR Revelation, Immediate action. The bonded owner need not be the investigator drawing it.
import { activeInvestigators, registerPlayerCard } from '@lcg/engine'
import { ask } from '../dunwich-pilot/effects'
registerPlayerCard({
  code: '06028',
  cannotPlayFromHand: true,
  canPlay: () => false,
  revelation: (s, by) =>
    ask(
      by,
      activeInvestigators(s).map((i) => ({
        label: 'choice.investigator',
        params: { name: i.name },
        target: { type: 'investigator', id: i.id },
        then: [
          { type: 'DrawCards', investigator: i.id, amount: 1 },
          { type: 'GainResources', investigator: i.id, amount: 1 },
          {
            type: 'Ask',
            investigator: i.id,
            question: {
              kind: 'chooseOne',
              prompt: 'prompt.immediateAction',
              choices: [
                {
                  label: 'choice.takeStarAction',
                  then: [{ type: 'TakeImmediateAction', investigator: i.id }],
                },
                { label: 'choice.skip', then: [] },
              ],
            },
          },
        ],
      })),
    ),
})
