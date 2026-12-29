<script setup lang="ts">
import { expeditionChoiceCard, type GameState } from '@lcg/engine'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLabels } from '../game/labels'
import { useModalFocus } from '../game/modal'
import { useTableGame } from '../game/tableController'
import CardDetails from './CardDetails.vue'

/**
 * Elecciones que no se hacen sobre la mesa (efectos de traiciones, elegir
 * habilidad, reacciones, repartir daño…): ventana en el centro con la carta que
 * se está resolviendo y las opciones. Se puede minimizar para mirar la mesa.
 */
const props = defineProps<{ state: GameState }>()
const game = useTableGame()
const { t } = useI18n()
const label = useLabels()
const minimized = ref(false)
const preview = ref<number | null>(null)

const question = computed(() => props.state.pending?.question ?? null)
const show = computed(
  () =>
    !!question.value &&
    question.value.choices.length > 0 &&
    !question.value.story &&
    question.value.prompt !== 'prompt.chooseAction' &&
    !props.state.skillTest &&
    game.choicesByTarget.size === 0,
)
const decider = computed(
  () =>
    props.state.investigators.find((i) => i.id === props.state.pending?.investigator)?.name ?? '',
)
/** Cartas de encuentro que se están resolviendo ahora mismo. */
const resolving = computed(() =>
  Object.values(props.state.treacheries).filter((tr) => tr.placement.type === 'limbo'),
)

const options = computed(
  () =>
    question.value?.choices.map((choice) => ({
      title: label(choice.label, choice.params ?? {}),
      code: choice.previewCard ?? expeditionChoiceCard(choice, props.state.campaignLog),
    })) ?? [],
)

// Cada pregunta nueva vuelve a abrirse.
watch(question, () => {
  minimized.value = false
  preview.value = null
})

const title = useId()
const panel = ref<HTMLElement | null>(null)
const restore = ref<HTMLButtonElement | null>(null)
async function minimize() {
  minimized.value = true
  await nextTick()
  restore.value?.focus({ preventScroll: true })
}
// La pregunta no se puede descartar: Escape deja ver la mesa. Se compara su contenido
// porque en línea cada actualización trae otro objeto con la misma pregunta.
useModalFocus(panel, {
  content: () =>
    show.value
      ? JSON.stringify([
          question.value?.prompt,
          question.value?.promptParams,
          options.value.map((o) => [o.title, o.code]),
        ])
      : null,
  escape: () => void minimize(),
})
</script>

<template>
  <template v-if="show && question">
    <div v-if="!minimized" class="overlay">
      <section
        ref="panel"
        class="choice"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title"
        tabindex="-1"
      >
        <header>
          <div>
            <h2 :id="title">{{ label(question.prompt, question.promptParams ?? {}) }}</h2>
            <small>{{ t('game.waitingFor', { name: decider }) }}</small>
          </div>
          <button
            type="button"
            class="min"
            :title="t('table.viewTable')"
            :aria-label="t('table.viewTable')"
            @click="minimize"
          >
            —
          </button>
        </header>
        <div v-if="resolving.length" class="cards">
          <div v-for="tr in resolving" :key="tr.id" class="card-details">
            <CardDetails :code="tr.code" :name="tr.name" :width="170" no-zoom />
          </div>
        </div>
        <div class="options">
          <div v-for="(option, i) in options" :key="i" class="option">
            <div class="option-actions">
              <button class="answer" type="button" :data-choice-index="i" @click="game.answer(i)">
                <kbd v-if="i < 9">{{ i + 1 }}</kbd>
                {{ option.title }}
              </button>
              <button
                v-if="option.code"
                type="button"
                :aria-label="t('table.viewCardFrontNamed', { name: option.title })"
                :aria-expanded="preview === i"
                @click="preview = preview === i ? null : i"
              >
                {{ t('table.viewCardFront') }}
              </button>
            </div>
            <div v-if="option.code && preview === i" class="card-details option-preview">
              <CardDetails
                :code="option.code"
                :name="option.title"
                :width="170"
                no-zoom
                no-narration
                show-rules
              />
            </div>
          </div>
        </div>
      </section>
    </div>
    <button v-else ref="restore" type="button" class="restore" @click="minimized = false">
      {{ t('table.choose') }}: {{ label(question.prompt, question.promptParams ?? {}) }}
    </button>
  </template>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 800;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgb(0 0 0 / 45%);
}
.choice {
  width: min(520px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  padding: 16px 18px 18px;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: rgb(17 13 20 / 92%);
  box-shadow: 0 12px 40px rgb(0 0 0 / 60%);
}
header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
h2 {
  margin: 0;
  font-size: 1.1rem;
}
small {
  opacity: 0.7;
}
.min {
  padding: 0 10px;
}
.cards {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-bottom: 14px;
}
.options {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.card-details {
  width: 100%;
  min-width: 0;
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.card-details :deep(.translation) {
  min-width: 0;
}
@media (max-width: 650px) {
  .card-details {
    flex-direction: column;
    align-items: center;
  }
}
.option-actions {
  display: flex;
  gap: 6px;
}
.answer {
  flex: 1;
}
.option-preview {
  margin: 8px 0;
}
.options button {
  text-align: left;
  padding: 9px 12px;
}
kbd {
  display: inline-block;
  min-width: 1.3em;
  margin-right: 6px;
  padding: 0 4px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  border-radius: 4px;
  font-size: 0.75em;
  text-align: center;
  opacity: 0.8;
}
.restore {
  position: fixed;
  z-index: 800;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  border: 1px solid var(--accent);
  box-shadow: 0 4px 16px rgb(0 0 0 / 50%);
}
</style>
