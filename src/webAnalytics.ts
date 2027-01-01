import { analyticsMode, campaignSite } from './hosting'

type PageEvent = {type:string; url:string}
type AnalyticsHost = Window & {
  va?: (command:'beforeSend', fn:(event:PageEvent)=>PageEvent|null)=>void
  vaq?: IArguments[]
}

function countPagesLaunch() {
  // GitHub Pages has no /_vercel/insights endpoint. The separate, public
  // measurement document accepts only this one message from the game origin.
  // No code from the dashboard executes in the game's browsing context.
  if (document.querySelector('iframe[data-commander-analytics]')) return
  const counter = new URL(campaignSite.pagesCounter)
  const frame = document.createElement('iframe')
  frame.hidden=true
  frame.title='Commander Sim · Aggregate page views'
  frame.dataset.commanderAnalytics='pages'
  frame.referrerPolicy='no-referrer'
  frame.setAttribute('credentialless','')
  frame.setAttribute('sandbox','allow-scripts allow-same-origin')
  frame.addEventListener('load',()=>{
    frame.contentWindow?.postMessage('commander-sim:pages-view:v1',counter.origin)
  },{once:true})
  frame.src=counter.href
  document.body.append(frame)
}

export function startWebAnalytics() {
  if (!import.meta.env.PROD || !navigator.onLine || document.querySelector('meta[name=commander-lan]') ||
    navigator.doNotTrack==='1' || (navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl) return
  const mode=analyticsMode(new URL(location.href),import.meta.env.VITE_WEB_ANALYTICS)
  if (!mode) return
  if (mode==='pages') return countPagesLaunch()
  const w = window as AnalyticsHost
  if (w.va || document.querySelector('script[data-commander-analytics]')) return
  w.va = function () { (w.vaq ??= []).push(arguments) }
  const page = new URL('./', location.href).href
  // Drop query parameters, invitation fragments and custom event payloads.
  w.va('beforeSend', event=>event.type==='pageview' ? {type:'pageview',url:page} : null)
  const script = document.createElement('script')
  script.src='/_vercel/insights/script.js'
  script.defer=true
  script.referrerPolicy='no-referrer'
  script.dataset.commanderAnalytics='vercel'
  document.head.append(script)
}
