<script setup lang="ts">
import { computed, ref } from 'vue'
import { allPlayerCardDefs, playerCardDef, sheetChoices } from '@lcg/engine'
import CustomizationSheet from './CustomizationSheet.vue'
import { useI18n } from 'vue-i18n'
import { STARTER_DECKS, starterDeck, starterInvestigator, type DeckKey } from '@lcg/cards'
import type { OnlineCampaignView, OnlineDeck, OnlineProgressAction } from '@lcg/shared'
import { cardName } from '../game/cards'
import GameCard from './GameCard.vue'
import ExpeditionCheckpoint from './ExpeditionCheckpoint.vue'
import RestfulNight from './RestfulNight.vue'
import { localName } from '../game/localized'
import { useDecksStore } from '../stores/decks'

const props = defineProps<{ campaign: OnlineCampaignView; disabled: boolean }>()
const trauma = ref<'' | 'physical' | 'mental'>('')
const analysis = ref(false)
const brand = ref('')
const emit = defineEmits<{ action: [action: OnlineProgressAction] }>()
const { t } = useI18n()
function decideCheckpoint(decision: 'search' | 'leave' | 'fight' | 'flee') {
  if (decision === 'fight' || decision === 'flee') emit('action', { action: 'attack', decision })
  else emit('action', { action: 'disappearance', decision })
}
const name = (code: string) => localName(cardName(code))
const selected = ref(''),
  remove = ref(''),
  search = ref('')
const key = (o: { code: string; replaces?: string; exchange?: boolean }) =>
  `${o.code}:${o.replaces ?? (o.exchange ? 'exchange' : '')}`
const options = computed(() =>
  (props.campaign.own?.options ?? [])
    .filter((o) => !sheetChoices(o.code)?.base || props.campaign.own?.deck.includes(o.code))
    .filter(
      (o) =>
        name(o.code).toLocaleLowerCase().includes(search.value.toLocaleLowerCase()) ||
        o.code.includes(search.value),
    ),
)
const heirs = ref<Record<string, string>>({})
/** Sustitutos posibles: mazo inicial o mazo propio de un investigador aún sin usar. */
const replacements = computed(() => {
  const unused = props.campaign.replacement?.investigators ?? []
  // Solo se consultan los mazos propios cuando hay que elegir sustituto.
  if (!unused.length) return []
  const decks = useDecksStore()
  return [
    ...(Object.keys(STARTER_DECKS) as DeckKey[])
      .filter((key) => unused.includes(starterInvestigator(key).id))
      .map((key) => ({
        id: `starter:${key}`,
        label: t('campaign.replace.starter', { name: name(starterInvestigator(key).id) }),
        deck: { investigator: starterInvestigator(key).id, cards: starterDeck(key) },
      })),
    ...decks.decks
      .filter((d) => unused.includes(d.investigator) && !d.cards.includes('08125'))
      .map((d) => ({
        id: d.id,
        label: `${name(d.investigator)} · ${d.name}`,
        deck: {
          investigator: d.investigator,
          cards: [...d.cards],
          ...(d.customizations ? { customizations: d.customizations } : {}),
        },
      })),
  ] satisfies { id: string; label: string; deck: OnlineDeck }[]
})
const replacing = ref('')
const replacement = computed(() => replacements.value.find((o) => o.id === replacing.value))
const option = computed(() => props.campaign.own?.options.find((o) => key(o) === selected.value))
function buy() {
  if (!option.value) return
  emit('action', {
    action: 'purchase',
    ...(option.value.chooseTrauma && trauma.value ? { healTrauma: trauma.value } : {}),
    ...(option.value.analysis && analysis.value ? { analysis: true } : {}),
    ...(option.value.brands ? { brand: brand.value } : {}),
    card: option.value.code,
    upgrade: !!(option.value.replaces || option.value.exchange),
    ...(option.value.replaces ? { replaces: option.value.replaces } : {}),
    ...(option.value.needsRemoval ? { remove: remove.value } : {}),
  })
}
</script>

<template>
  <section class="campaign">
    <h3>{{ t('online.campaignPlay.title') }}</h3>
    <section v-for="p in campaign.transfers" :key="p.card" class="transfer">
      <h4>{{ t('campaign.transfer.title') }}</h4>
      <p>{{ t('campaign.transfer.prompt', { card: name(p.card), from: name(p.from) }) }}</p>
      <fieldset v-if="campaign.canManage" :disabled="disabled">
        <select v-model="heirs[p.card]" :aria-label="t('campaign.transfer.choose')">
          <option :value="undefined" disabled>{{ t('campaign.transfer.choose') }}</option>
          <option v-for="id in p.candidates" :key="id" :value="id">{{ name(id) }}</option>
        </select>
        <button
          :disabled="!heirs[p.card]"
          @click="emit('action', { action: 'heir', card: p.card, heir: heirs[p.card]! })"
        >
          {{ t('online.campaignPlay.heir') }}
        </button>
      </fieldset>
    </section>
    <section v-if="campaign.replacement" class="transfer">
      <h4>{{ t('campaign.replace.title') }}</h4>
      <p>{{ t('campaign.replace.prompt', { name: name(campaign.replacement.leaving) }) }}</p>
      <fieldset :disabled="disabled">
        <select v-model="replacing" :aria-label="t('campaign.replace.choose')">
          <option value="" disabled>{{ t('campaign.replace.choose') }}</option>
          <option v-for="o in replacements" :key="o.id" :value="o.id">{{ o.label }}</option>
        </select>
        <button
          :disabled="!replacement"
          @click="emit('action', { action: 'replace', deck: replacement!.deck })"
        >
          {{ t('campaign.replace.confirm') }}
        </button>
      </fieldset>
    </section>
    <ExpeditionCheckpoint
      v-if="campaign.disappearance"
      :story="campaign.disappearance.story"
      :missing="campaign.disappearance.missing"
      :choices="campaign.canManage ? campaign.disappearance.choices : undefined"
      :disabled="disabled"
      @decide="decideCheckpoint"
    />
    <ExpeditionCheckpoint
      v-if="campaign.attack"
      :story="campaign.attack.story"
      :choices="campaign.canManage ? campaign.attack.choices : undefined"
      :disabled="disabled"
      @decide="decideCheckpoint"
    />
    <RestfulNight
      v-if="campaign.restfulNight"
      :interlude="campaign.restfulNight"
      :owned-weaknesses="campaign.restfulNight.ownedWeaknesses"
      :read-only="!campaign.canManage"
      :disabled="disabled"
      @visit="emit('action', { action: 'nightVisit', choice: $event })"
      @finish="emit('action', { action: 'nightFinish', route: $event })"
    />
    <p v-if="campaign.lost">{{ t('campaign.lost') }}</p>
    <p v-else-if="campaign.transfers.length">{{ t('campaign.transfer.blocked') }}</p>
    <p v-else-if="campaign.canContinue">
      {{
        t('online.campaignPlay.next', { scenario: t(`campaign.scenario.${campaign.nextScenario}`) })
      }}
    </p>
    <p v-else-if="campaign.awaitingReplacement">{{ t('campaign.replace.blocked') }}</p>
    <p
      v-else-if="
        campaign.nextScenario &&
        !campaign.disappearance &&
        !campaign.attack &&
        !campaign.restfulNight
      "
    >
      {{ t(`campaign.scenario.${campaign.nextScenario}`) }} · {{ t('campaign.comingSoon') }}
    </p>
    <p v-else-if="!campaign.disappearance && !campaign.attack && !campaign.restfulNight">
      {{ t('online.campaignPlay.ended') }}
    </p>
    <ul v-if="campaign.deckIssues?.length" class="deck-issues" role="status">
      <li v-for="(issue, n) in campaign.deckIssues" :key="n">
        {{ name(issue.investigator) }}: {{ t(issue.key, issue.params ?? {}) }}
      </li>
    </ul>
    <ul>
      <li v-for="member in campaign.members" :key="member.investigator">
        {{
          t('online.campaignPlay.member', { ...member, investigator: name(member.investigator) })
        }}
        —
        {{
          !member.active
            ? t('online.campaignPlay.inactive')
            : member.ready
              ? t('online.ready')
              : t('online.waiting')
        }}
      </li>
    </ul>
    <template v-if="campaign.own && campaign.canContinue">
      <CustomizationSheet
        v-for="card in allPlayerCardDefs().filter((c) => c.customizable)"
        :key="card.code"
        :code="card.code"
        :sheet="campaign.own.customizations?.[card.code]"
        :base-price="campaign.own.options?.find((o) => o.code === card.code && !o.replaces)?.cost"
        :deck="campaign.own.deck"
        :planning="campaign.own.planning"
        :copies="campaign.own.deck.filter((c) => c === card.code).length"
        :xp="campaign.own.xp ?? 0"
        :removable="campaign.own.removable"
        :full="
          !!campaign.own.options.find((o) => o.code === card.code && !o.replaces)?.needsRemoval
        "
        :disabled="disabled"
        @save="
          (sheet, options) =>
            emit('action', {
              action: 'customize',
              card: card.code,
              sheet,
              copies: options.copies,
              removals: options.remove,
            })
        "
      />
      <details>
        <summary>{{ t('online.deck') }}</summary>
        <ul>
          <li v-for="(code, index) in campaign.own.deck" :key="index">{{ name(code) }}</li>
        </ul>
      </details>
      <fieldset :disabled="disabled">
        <legend>{{ t('online.campaignPlay.upgrade') }}</legend>
        <label>{{ t('online.campaignPlay.search') }}<input v-model="search" type="search" /></label>
        <label
          >{{ t('online.campaignPlay.card') }}
          <select v-model="selected">
            <option value="">{{ t('online.campaignPlay.chooseCard') }}</option>
            <option v-for="o in options" :key="key(o)" :value="key(o)">
              {{ name(o.code) }} · {{ o.cost }} XP
              {{ o.exchange ? t('campaign.shop.adaptableExchange') : '' }}
              {{ o.replaces ? t('online.campaignPlay.replaces', { card: name(o.replaces) }) : '' }}
            </option>
          </select>
        </label>
        <GameCard v-if="option" :code="option.code" :name="name(option.code)" :width="240" />
        <label v-if="option?.chooseTrauma"
          >{{ t('campaign.healTrauma.choose') }}
          <select v-model="trauma">
            <option disabled value="">{{ t('campaign.healTrauma.choose') }}</option>
            <option value="physical">{{ t('campaign.healTrauma.physical') }}</option>
            <option value="mental">{{ t('campaign.healTrauma.mental') }}</option>
          </select></label
        >
        <label v-if="option?.analysis">
          <input v-model="analysis" type="checkbox" /> {{ t('campaign.analysis.choose') }}
        </label>
        <label v-if="option?.brands"
          >{{ t('campaign.brand.choose') }}
          <select v-model="brand">
            <option disabled value="">{{ t('campaign.brand.choose') }}</option>
            <option v-for="code in option?.brands" :key="code" :value="code">
              {{ name(code) }}
            </option>
          </select></label
        >
        <label v-if="option?.needsRemoval"
          >{{ t('online.campaignPlay.remove') }}
          <select v-model="remove">
            <option value="">{{ t('online.campaignPlay.chooseCard') }}</option>
            <option
              v-for="code in campaign.own.removable.filter(
                (c) => !option?.exchange || (playerCardDef(c)?.xp ?? 0) === 0,
              )"
              :key="code"
              :value="code"
            >
              {{ name(code) }}
            </option>
          </select>
        </label>
        <button
          :disabled="
            !option ||
            (option.chooseTrauma && !trauma) ||
            (option.brands && !option.brands.includes(brand)) ||
            (option.needsRemoval && !campaign.own.removable.includes(remove))
          "
          @click="buy"
        >
          {{ t('online.campaignPlay.buy') }}
        </button>
        <button @click="emit('action', { action: 'ready', ready: !campaign.ready })">
          {{ campaign.ready ? t('online.unready') : t('online.ready') }}
        </button>
      </fieldset>
    </template>
    <button
      v-if="campaign.canManage && campaign.canContinue"
      :disabled="disabled || !campaign.allReady || !!campaign.deckIssues?.length"
      @click="emit('action', { action: 'next' })"
    >
      {{ t('online.campaignPlay.start') }}
    </button>
  </section>
</template>

<style scoped>
.campaign {
  border: 1px solid currentColor;
  padding: 1rem;
  margin-block: 1rem;
}
fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}
label {
  display: flex;
  flex-direction: column;
  max-width: 100%;
}
input,
select,
button {
  padding: 0.5rem;
  font: inherit;
  max-width: 100%;
}
</style>
