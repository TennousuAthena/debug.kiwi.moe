<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { Xmark } from 'reicon-vue'
import UiIcon from './UiIcon.vue'

const props = defineProps<{
  open: boolean
  title: string
  wide?: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
}

function bindEsc(active: boolean) {
  if (active) {
    window.addEventListener('keydown', onKeydown)
  } else {
    window.removeEventListener('keydown', onKeydown)
  }
}

watch(
  () => props.open,
  (open) => bindEsc(open),
  { immediate: true },
)

onBeforeUnmount(() => bindEsc(false))
</script>

<template>
  <div
    v-if="open"
    class="modal-backdrop no-capture"
    role="presentation"
    @click.self="emit('close')"
  >
    <div
      class="modal"
      :class="{ 'modal--wide': wide }"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
    >
      <div class="modal__top">
        <h3>{{ title }}</h3>
        <button class="btn btn--icon" type="button" aria-label="关闭" @click="emit('close')">
          <UiIcon :icon="Xmark" />
        </button>
      </div>
      <div class="modal__content">
        <slot />
      </div>
    </div>
  </div>
</template>
