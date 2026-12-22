import { registerPlayerCard, playerCardDef, type Choice } from '@lcg/engine'
import { ask, cardName } from '../dunwich-pilot/effects'
const code = '60327'
registerPlayerCard({
  code,
  reactions: (s, t, a) => {
    const test = s.skillTest
    if (
      t.type !== 'afterSkillTestInitiated' ||
      t.investigator !== a.owner ||
      a.exhausted ||
      test?.kind.type !== 'fight' ||
      test.transferCombat
    )
      return []
    const gun = (test.source ? s.assets[test.source] : undefined) ?? test.sourceSnapshot
    if (!gun || !playerCardDef(gun.code)?.traits.includes('Firearm')) return []
    const choices: Choice[] = []
    for (const [label, agility, evade] of [
      ['sharpAgility', true, false],
      ['sharpEvade', false, true],
      ['sharpBoth', true, true],
    ] as const) {
      if (agility && test.skill !== 'combat') continue
      choices.push({
        label: 'choice.' + label,
        then: [
          {
            type: 'ModifySkillTest',
            ...(agility ? { skill: 'agility', preserveModifier: true, transferCombat: true } : {}),
            ...(evade ? { useEvade: true } : {}),
          },
        ],
      })
    }
    return [
      {
        key: a.id + ':sharpshooter',
        investigator: a.owner,
        label: 'choice.sharpshooter',
        params: { card: cardName(code) },
        then: [{ type: 'ExhaustAsset', asset: a.id }, ...ask(a.owner, choices, true)],
      },
    ]
  },
})
