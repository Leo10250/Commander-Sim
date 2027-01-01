// Public deployment defaults. No dashboard credentials or payment secrets
// belong in a static build. Set VITE_SUPPORT_URL to "off" to remove the link.
export const supportLink = 'https://buy.stripe.com/4gM3cwekGgA8cdj72K8IU00'
export const campaignSite = {
  pagesOrigin: 'https://leo10250.github.io',
  pagesRoot: '/Commander-Sim/',
  pagesCounter: 'https://tongze-analytics.vercel.app/commander-sim.html',
  betaOrigin: 'https://commander-sim-beta.vercel.app',
} as const

export type AnalyticsMode = 'pages'|'vercel'|undefined
export function analyticsMode(url:URL, setting?:string):AnalyticsMode {
  if (url.protocol !== 'https:' || setting==='0' || setting==='off') return
  if (url.origin===campaignSite.pagesOrigin) {
    return url.pathname.startsWith(campaignSite.pagesRoot) ? 'pages' : undefined
  }
  if (url.origin===campaignSite.betaOrigin || setting==='1') return 'vercel'
}
