<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'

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
        <button class="btn btn--icon btn--ghost-icon" type="button" aria-label="关闭" @click="emit('close')">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M18.3 5.71 12 12.01l-6.3-6.3-1.4 1.42L10.59 13.4l-6.3 6.3 1.42 1.41L12 14.83l6.29 6.29 1.42-1.41-6.3-6.3 6.3-6.29z"
            />
          </svg>
        </button>
      </div>
      <div class="modal__content">
        <slot />
      </div>
      <div class="modal__actions">
        <button class="btn" type="button" @click="emit('close')">关闭</button>
      </div>
    </div>
  </div>
</template>
