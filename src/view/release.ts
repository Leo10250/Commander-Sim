import { say } from '../i18n'
import { supportLink } from '../hosting'
import { version as packageVersion } from '../../package.json'

type Release = { version:string; id:string }
type Status = 'idle'|'checking'|'current'|'offline'|'failed'|'ready'
const stamp = typeof document === 'undefined' ? '' :
  document.querySelector<HTMLMetaElement>('meta[name=commander-release]')?.content ?? ''
const [version, id] = stamp.split('/')
export const gameRelease = {
  version: /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version) ? version : packageVersion,
  build: /^[a-f0-9]{12}$/.test(id) ? id : 'dev',
}
const support = import.meta.env?.VITE_SUPPORT_URL ?? supportLink
const hosted = !!id && location.protocol==='https:' && !document.querySelector('meta[name=commander-lan]')
let status:Status = 'idle'
let safeToReload = () => false
let registration:Promise<ServiceWorkerRegistration|undefined>|undefined
let checking = false
let timer:ReturnType<typeof setTimeout>|undefined

function label() {
  switch (status) {
    case 'checking': return say('Checking…','正在检查…')
    case 'current': return say('Up to date','已是最新')
    case 'offline': return say('Offline · Retry','离线 · 重试')
    case 'failed': return say('Try again','重试更新')
    case 'ready': return say('Update now','立即更新')
    default: return say('Check for updates','检查更新')
  }
}

export function releaseLinks() {
  if (!id) return ''
  const author = support===supportLink
  const supportLabel = author ? say('Support T-Mao','支持 T-Mao') : say('Support mod','支持改版')
  const sponsor = hosted && typeof support === 'string' && /^https:\/\/buy\.stripe\.com\/[a-zA-Z0-9_]+$/.test(support)
    ? '<a href="'+support+'" rel="noopener noreferrer" target="_blank" aria-label="'+
      supportLabel+say(' on Stripe (opens a new tab)','（在新标签页打开 Stripe）')+'">'+supportLabel+' ↗</a>' : ''
  return '<div class="release-links"><span title="'+id+'">v'+version+' · '+id.slice(0,6)+'</span>'+
    '<button type="button" data-act="checkUpdate" aria-live="polite" aria-busy="'+checking+'">'+label()+'</button>'+sponsor+'</div>'
}

function show(next:Status) {
  status = next
  clearTimeout(timer)
  const button = document.querySelector('[data-act=checkUpdate]')
  if (button) {
    button.textContent = label()
    button.setAttribute('aria-busy',String(next==='checking'))
  }
  if (next==='current') timer=setTimeout(()=>show('idle'),3500)
}

function locationOf(path:string) {
  return new URL(path,document.baseURI)
}

function subscribe() {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return
  registration = navigator.serviceWorker.register(locationOf('./sw.js'),{scope:'./',updateViaCache:'none'})
    .catch(()=>undefined)
}

function sameReload(next:string) {
  // A stale intermediary must never send an installed game into a reload loop.
  const key = 'commander-reload/' + locationOf('./').pathname
  try {
    const last = sessionStorage.getItem(key)
    sessionStorage.setItem(key,next)
    return last===next
  } catch {
    // In storage-restricted tabs the title button still works.
    return true
  }
}

export async function checkUpdate(manual = false) {
  if (checking || !id) return
  if (!navigator.onLine) {
    if (manual) show('offline')
    return
  }
  checking = true
  const controller = new AbortController()
  const timeout = setTimeout(()=>controller.abort(),7000)
  if (manual) show('checking')
  try {
    const response = await fetch(locationOf('./release.json'), {
      cache:'no-store', redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal,
    })
    if (!response.ok) throw new Error('Update check failed')
    const release:Release = await response.json()
    if (!/^[a-f0-9]{12}$/.test(release.id) || typeof release.version!=='string') throw new Error('Invalid release')
    if (release.id===id) {
      if (manual) show('current')
      else if (status!=='idle') show('idle')
      if (manual) {
        const active = await registration
        if (active) void active.update().catch(()=>{})
        else subscribe()
      }
      return
    }
    // Fetching can overlap a click on Join, Continue or a save dialog.
    // Re-read the game state at the last possible moment. Never reload a match.
    if (registration) void registration.then(sw=>sw?.update()).catch(()=>{})
    if (safeToReload() && document.visibilityState==='visible' && (manual || !sameReload(release.id))) {
      location.reload()
    } else show('ready')
  } catch {
    if (manual) show(navigator.onLine?'failed':'offline')
  } finally {
    checking = false
    document.querySelector('[data-act=checkUpdate]')?.setAttribute('aria-busy','false')
    clearTimeout(timeout)
  }
}

export function startUpdates(canReload:()=>boolean) {
  if (!id) return
  safeToReload=canReload
  subscribe()
  // Fresh navigations use a network-first shell. This also covers app resumes,
  // back/forward restores and devices returning online after offline play.
  const resume=()=>{
    if (safeToReload() && document.visibilityState==='visible') void checkUpdate()
  }
  addEventListener('pageshow',event=>{if(event.persisted)resume()})
  addEventListener('online',resume)
  document.addEventListener('visibilitychange',resume)
  void checkUpdate()
}
