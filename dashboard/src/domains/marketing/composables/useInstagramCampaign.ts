import { ref } from 'vue'
import { campaign } from '@/domains/marketing/composables/useInstagramReport'

export const instagramUrl =
  'https://epolia-dev.vercel.app/?' +
  new URLSearchParams({
    utm_source: 'instagram',
    utm_medium: 'social',
    utm_campaign: campaign,
  }).toString()

export function useInstagramCampaign() {
  const notice = ref('')
  const input = ref<HTMLTextAreaElement>()
  async function copy() {
    try {
      await navigator.clipboard.writeText(instagramUrl)
      notice.value = 'Lien de test copié.'
    } catch {
      input.value?.focus()
      input.value?.select()
      notice.value = 'Copie automatique indisponible. Copiez le lien sélectionné.'
    }
  }
  return { notice, input, copy }
}
