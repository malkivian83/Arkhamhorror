<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import {
  customizationPurchaseCost,
  planningCustomizationCost,
  type CampaignInvestigator,
} from '@lcg/cards'
import {
  customizationCost,
  encounterTraits,
  recordedTraits,
  requiredTraits,
  playerCardDef,
} from '@lcg/engine'
import { useI18n } from 'vue-i18n'
import { localName } from '../game/localized'
import UpgradeCardInfo from './UpgradeCardInfo.vue'
const props = defineProps<{
  code: string
  deck?: string[]
  planning?: CampaignInvestigator['planning']
  sheet?: Record<string, number> | undefined
  draft?: boolean
  disabled?: boolean
  copies: number
  removable?: string[]
  basePrice?: number | undefined
  xp?: number
  /** Mazo completo: cada copia nueva exige quitar otra carta. */
  full?: boolean
}>()
const emit = defineEmits<{
  save: [sheet: Record<string, number>, options: { copies: number; remove: string[] }]
}>()
const { t } = useI18n()
const uid = useId()
const selectedSheet = ref<Record<string, number>>({})
const chosen = ref<string[]>([])
const count = computed(() => (props.code === '09101' ? requiredTraits(selectedSheet.value) : 0))
const savedSheet = computed(() =>
  Object.fromEntries([
    ...Object.entries(selectedSheet.value).filter(([, n]) => n > 0),
    ...chosen.value.slice(0, count.value).map((x) => ['trait:' + x, 0] as const),
  ]),
)
const addedCopies = ref(0)
const removal = ref<string[]>([])
watch(
  () => [props.code, props.sheet, props.copies],
  () => {
    chosen.value = recordedTraits(props.sheet)
    selectedSheet.value = {
      ...Object.fromEntries(
        Object.keys(playerCardDef(props.code)?.customizable ?? {}).map((k) => [k, 0]),
      ),
      ...props.sheet,
    }
    addedCopies.value = props.copies ? 0 : 1
    removal.value = []
  },
  { immediate: true },
)
const def = computed(() => playerCardDef(props.code))
const total = computed(() => customizationCost(selectedSheet.value))
/** Casillas nuevas marcadas. */
const boxes = computed(() => total.value - customizationCost(props.sheet))
/** Las casillas y, a partir de la segunda copia nueva, el coste de la carta (FAQ). */
const basePurchase = computed(
  () => count.value > 0 && !props.draft && !props.copies && boxes.value === 0,
)
const cost = computed(() =>
  basePurchase.value
    ? (props.basePrice ?? 1)
    : (props.draft || !props.deck
        ? (base: number) => base
        : (base: number) =>
            planningCustomizationCost(
              base,
              { deck: props.deck!, planning: props.planning },
              props.code,
              addedCopies.value,
              Math.ceil(total.value / 2),
            ))(
        customizationPurchaseCost(
          props.sheet ?? {},
          savedSheet.value,
          props.draft ? 0 : addedCopies.value,
        ),
      ),
)
const chosenRemovals = computed(() => removal.value.slice(0, addedCopies.value).filter(Boolean))
/** Primer motivo que impide pagar, explicado junto al botón. */
const blocker = computed(() => {
  if (total.value > 10) return t('customization.invalid')
  if (
    count.value &&
    new Set(chosen.value.slice(0, count.value).filter((x) => encounterTraits.includes(x))).size !==
      count.value
  )
    return t('customization.chooseTraits')
  if (props.draft) return ''
  if (basePurchase.value && addedCopies.value !== 1) return t('customization.markBox')
  if (boxes.value <= 0 && !(count.value && !props.copies && addedCopies.value))
    return t('customization.markBox')
  if (cost.value > (props.xp ?? 0)) return t('customization.experience')
  if (props.full && chosenRemovals.value.length < addedCopies.value)
    return t('customization.needRemoval')
  return ''
})
</script>

<template>
  <fieldset class="customization-sheet" :disabled="disabled">
    <legend>{{ localName(def?.name ?? code) }} · {{ t('customization.title') }}</legend>
    <p>{{ t('customization.total', { xp: total, level: Math.ceil(total / 2) }) }}</p>
    <p v-if="!draft" class="owned">
      {{ copies ? t('customization.owned', { n: copies }) : t('customization.notOwned') }}
    </p>
    <label v-for="n in count" :key="n">
      {{ t('customization.trait') }} {{ n }}
      <select v-model="chosen[n - 1]" :disabled="!draft && n <= recordedTraits(sheet).length">
        <option
          v-for="trait in encounterTraits"
          :key="trait"
          :value="trait"
          :disabled="chosen.slice(0, count).includes(trait) && chosen[n - 1] !== trait"
        >
          {{ t('recordedTrait.' + trait) }}
        </option>
      </select></label
    >
    <label v-for="(max, option) in def?.customizable" :key="option">
      <span
        >{{ t(`customization.${option}`)
        }}<small>{{ t(`customization.description.${option}`) }}</small></span
      >
      <select v-model.number="selectedSheet[option]" :aria-label="t(`customization.${option}`)">
        <option
          v-for="n in max + 1"
          :key="n"
          :value="n - 1"
          :disabled="!draft && n - 1 < (props.sheet?.[option] ?? 0)"
        >
          {{ n - 1 }} / {{ max }}
        </option>
      </select>
    </label>
    <template v-if="!draft && props.copies < 2">
      <label
        >{{ t('customization.addCopies') }}
        <select v-model.number="addedCopies">
          <option
            v-for="n in 3 - props.copies"
            :key="n"
            :value="n - 1"
            :disabled="props.copies === 0 && n === 1"
          >
            {{ n - 1 }}
          </option>
        </select>
      </label>
      <div v-for="n in addedCopies" :key="n" class="removal">
        <label
          >{{ t('campaign.remove') }}
          <select v-model="removal[n - 1]" :required="full">
            <option value="" :disabled="full">
              {{ full ? t('customization.chooseRemoval') : t('customization.noRemoval') }}
            </option>
            <option v-for="removableCode in removable" :key="removableCode" :value="removableCode">
              {{ localName(playerCardDef(removableCode)?.name ?? removableCode) }}
            </option>
          </select>
        </label>
        <UpgradeCardInfo v-if="removal[n - 1]" :code="removal[n - 1]!" compact />
      </div>
    </template>
    <p v-if="blocker" :id="`${uid}-blocker`" class="blocker">{{ blocker }}</p>
    <button
      type="button"
      :aria-disabled="!!blocker"
      :aria-describedby="blocker ? `${uid}-blocker` : undefined"
      @click="
        !blocker &&
        emit('save', savedSheet, {
          copies: draft ? 0 : addedCopies,
          remove: chosenRemovals,
        })
      "
    >
      {{
        draft
          ? t('customization.save')
          : addedCopies
            ? t('campaign.buy', { xp: cost })
            : t('customization.pay', { xp: cost })
      }}
    </button>
  </fieldset>
</template>

<style scoped>
.customization-sheet {
  margin-block: 1rem;
  padding: 1rem;
  border: 1px solid var(--border, #777);
  border-radius: 0.5rem;
}
label {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  align-items: center;
  margin-block: 0.7rem;
}
small {
  display: block;
  max-width: 38rem;
  opacity: 0.8;
}
select {
  min-width: 5rem;
  min-height: 44px;
}
.owned {
  margin-block: 0.4rem 0.8rem;
  font-weight: 700;
}
.removal :deep(.card-info) {
  margin-bottom: 0.7rem;
}
.blocker {
  color: var(--site-accent, #e5aa8d);
}
button {
  min-height: 44px;
}
button[aria-disabled='true'] {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
