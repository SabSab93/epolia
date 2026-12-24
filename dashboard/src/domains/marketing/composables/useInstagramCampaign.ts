import { ref } from 'vue'
import { campaign } from '@/domains/marketing/composables/useInstagramReport'

export function instagramLink(target: string, productionHome?: string) {
  const test = target === 'dev' || target === 'local'
  const home = test ? 'https://epolia-dev.vercel.app' : productionHome
  if (!home || (!test && target !== 'prod')) return
  let url: URL
  try {
    url = new URL(home)
  } catch {
    return
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(url.hostname)
  )
    return
  if (
    !test &&
    (/^epolia-(?:dev|pp|maquette|admin)(?:[-.]|$)/.test(url.hostname) ||
      url.hostname === 'epolia.vercel.app')
  )
    return
  url.search = new URLSearchParams({
    utm_source: 'instagram',
    utm_medium: 'social',
    utm_campaign: campaign,
  }).toString()
  return { url: url.href, test }
}

export function useInstagramCampaign() {
  const target = import.meta.env.VITE_ADMIN_ENV || (import.meta.env.DEV ? 'local' : '')
  const link = instagramLink(target, import.meta.env.VITE_FRONT_PROD_ORIGIN)
  const notice = ref('')
  const input = ref<HTMLTextAreaElement>()
  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      notice.value = link.test ? 'Lien de test copié.' : 'Lien de campagne copié.'
    } catch {
      input.value?.focus()
      input.value?.select()
      notice.value = 'Copie automatique indisponible. Copiez le lien sélectionné.'
    }
  }
  return { notice, input, copy, link }
}
