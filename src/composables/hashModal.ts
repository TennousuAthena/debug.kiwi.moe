import { onMounted, onUnmounted, ref } from 'vue'

/** Stable English fragment ids for detail modals (`#ip`, `#dns`, `#browser`). */
export const MODAL_HASH = {
  ip: 'ip',
  dns: 'dns',
  browser: 'browser',
} as const

export type ModalHash = (typeof MODAL_HASH)[keyof typeof MODAL_HASH]

function readHash(): string {
  return decodeURIComponent(location.hash.replace(/^#/, ''))
}

function clearHash() {
  const { pathname, search } = location
  history.replaceState(null, '', pathname + search)
}

/**
 * Two-way bind a modal's open state to `location.hash`.
 * - Open → sets `#fragment` (pushes history so Back closes)
 * - Close / Esc → `replaceState` clears the fragment
 * - Refresh / deep-link / hashchange → sync open state
 * - Only one modal: a single hash; last write wins
 */
export function useHashModal(fragment: ModalHash) {
  const open = ref(readHash() === fragment)

  function syncFromHash() {
    open.value = readHash() === fragment
  }

  function openModal() {
    open.value = true
    if (readHash() !== fragment) {
      location.hash = fragment
    }
  }

  function closeModal() {
    open.value = false
    if (readHash() === fragment) {
      clearHash()
    }
  }

  onMounted(() => {
    syncFromHash()
    window.addEventListener('hashchange', syncFromHash)
  })

  onUnmounted(() => {
    window.removeEventListener('hashchange', syncFromHash)
  })

  return { open, openModal, closeModal }
}
