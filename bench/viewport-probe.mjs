// Read-only observations used in viewport.mjs. No game-state setup or clock changes.
export function observeMarker() {
  // effects.ts punches out the two silhouettes before drawing their rings.
  // The local sprite is last in that pass. Read the resulting canvas transform,
  // so the measurements include camera easing and real game zoom.
  const ellipse = CanvasRenderingContext2D.prototype.ellipse
  CanvasRenderingContext2D.prototype.ellipse = function (...args) {
    if (
      args[0] === 0 &&
      args[1] === -10 &&
      args[2] === 10 &&
      args[3] === 13 &&
      this.globalCompositeOperation === 'destination-out' &&
      this.canvas.closest('#field')
    ) {
      const t = this.getTransform()
      const d = Math.min(1.5, devicePixelRatio)
      window.fieldMarker = {
        x: t.e / d,
        y: t.f / d,
        scale: t.a / d,
        at: performance.now(),
        zoom: t.a / d / Math.max(innerWidth / 1220, innerHeight / 790),
      }
    }
    return ellipse.apply(this, args)
  }
}

// Runs in Chrome. Return categories separately so reviewers can distinguish a
// broken control from a small target, a scrolling row or a contrast candidate.
export function inspectView({ scene, width, height, zoom, ratio }) {
  const style = (e) => getComputedStyle(e)
  const visible = (e) =>
    e?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    e.getBoundingClientRect().width > 0 &&
    e.getBoundingClientRect().height > 0
  const box = (e) => e.getBoundingClientRect()
  const px = (x) => Math.round(x * 10) / 10
  const rect = (r) => [r.left, r.top, r.width, r.height].map(px)
  const cx = innerWidth / 2,
    cy = innerHeight / 2
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
  const issue = new Set()
  const notes = new Set()
  const identify = (e) => {
    if (!e) return ''
    if (e.id) return '#' + e.id
    if (e.matches('button.supply')) return e.closest('.blue') ? 'blue supply' : 'red supply'
    const key = Object.keys(e.dataset).find((k) =>
      ['office', 'skill', 'order', 'act', 'pick', 'manual', 'mission', 'atlas'].includes(k),
    )
    return key
      ? key + '=' + e.dataset[key] + (e.dataset.n ? '/' + e.dataset.n : '')
      : e.localName + (e.classList.length ? '.' + e.classList[0] : '')
  }
  const clip = (r, s) => ({
    left: Math.max(r.left, s.left),
    right: Math.min(r.right, s.right),
    top: Math.max(r.top, s.top),
    bottom: Math.min(r.bottom, s.bottom),
  })
  const area = (r) => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top)
  const dist = (r, x, y) =>
    Math.hypot(Math.max(0, r.left - x, x - r.right), Math.max(0, r.top - y, y - r.bottom))
  const blocked = (r, s) =>
    r.left < s.left - 1.1 || r.right > s.right + 1.1 || r.top < s.top - 1.1 || r.bottom > s.bottom + 1.1
  const stage = document.querySelector('#app').dataset.stage
  const live = stage === 'game' && document.querySelector('#veil')?.hidden
  const chart = live && visible(document.querySelector('#overview'))
  const raw = window.fieldMarker
  const field = chart && box(document.getElementById('field'))
  const marker = field && raw ? { ...raw, x: raw.x + field.left, y: raw.y + field.top } : raw
  const recent = marker && performance.now() - marker.at < 300
  if (Math.abs(width - innerWidth) > 1 || Math.abs(height - innerHeight) > 1) issue.add('wrong viewport')
  if (Math.abs(ratio - devicePixelRatio) > 0.002 || visualViewport.scale !== 1)
    issue.add('wrong browser zoom')
  if (zoom && !live) issue.add('field not live')
  if (zoom && !recent) issue.add('no fresh field marker')
  if (zoom && recent && Math.abs(marker.zoom - zoom) > 0.003) issue.add('game zoom not reached')
  if (scene.startsWith('map') && !chart) issue.add('map not live')
  if (chart) {
    const inset = box(document.querySelector('.chart-peek'))
    if (!recent) issue.add('no map marker')
    else if (
      Math.abs(marker.x - inset.x - inset.width / 2) > 5 ||
      Math.abs(marker.y - inset.y - inset.height / 2) > 8
    )
      issue.add('inset lost fighter')
    for (const e of document.querySelectorAll(
      '#overview :is(button,.chart-nav,.chart-key,.chart-squads,.chart-plan,.chart-route,.chart-commit,.chart-order,.chart-head)',
    )) {
      if (!visible(e)) continue
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
        issue.add('overflow ' + identify(e))
    }
  }
  const selectors = chart
    ? ['.chart-head', '.chart-board', '.chart-fighter', '.chart-detail', '.chart-order']
    : [
        '.era-panel',
        '#build-launch',
        '#office',
        '.world-time',
        '.scoreboard',
        '.global',
        '#advance',
        '#warning',
        '#news',
        '.fighter',
        '.orders',
        '.mini',
        '#tactical',
        '#choices',
        '.context',
        '.lesson',
        '#groups',
        '#survey',
        '#threatened',
        '#opponent',
        '#find-card',
        '#supply-info',
        '#skill-info',
        '#local-updates',
        '#field-book',
        '#project',
        '.slow-link',
        '.mission',
        '.hudtools',
      ]
  const anchors = live ? selectors.map((s) => document.querySelector(s)).filter(visible) : []
  const boxes = {}
  let margin = innerWidth,
    heroMargin = innerWidth
  for (const [i, e] of anchors.entries()) {
    const r = box(e),
      name = identify(e)
    boxes[name] = rect(r)
    if (blocked(r, viewport)) issue.add('panel clipped ' + name)
    for (const t of anchors.slice(i + 1)) {
      if (e.contains(t) || t.contains(e)) continue
      const shared = clip(r, box(t))
      if (shared.right - shared.left > 2 && shared.bottom - shared.top > 2)
        issue.add('overlap ' + name + ' / ' + identify(t))
    }
    margin = Math.min(margin, dist(r, cx, cy))
    if (recent) {
      const d = dist(r, marker.x, marker.y - marker.scale * 13)
      heroMargin = Math.min(heroMargin, d)
      if (d < 14 * marker.scale) issue.add('covers hero ' + name)
      else if (d < Math.min(80, innerHeight * 0.1)) notes.add('crowds hero ' + name)
    }
  }
  if (live && !chart && margin < Math.min(80, innerHeight * 0.1)) notes.add('narrow central clearance')
  const targets = [],
    scroll = [],
    active = []
  const controls = [
    ...document.querySelectorAll('button,select,input,a[href],[role=button],.mini canvas,#overview canvas'),
  ].filter(visible)
  const ancestorClip = (e, start, includeSelf = false) => {
    let current = start
    let scrollable = false,
      hard = ''
    for (let p = includeSelf ? e : e.parentElement; p; p = p.parentElement) {
      const css = style(p)
      if (css.overflowX === 'visible' && css.overflowY === 'visible') continue
      const b = box(p)
      const r = clip(current, {
        left: css.overflowX === 'visible' ? -Infinity : b.left,
        right: css.overflowX === 'visible' ? Infinity : b.right,
        top: css.overflowY === 'visible' ? -Infinity : b.top,
        bottom: css.overflowY === 'visible' ? Infinity : b.bottom,
      })
      if (blocked(current, r)) {
        const sx = r.left > current.left + 1.1 || r.right < current.right - 1.1
        const sy = r.top > current.top + 1.1 || r.bottom < current.bottom - 1.1
        if ((!sx || /auto|scroll/.test(css.overflowX)) && (!sy || /auto|scroll/.test(css.overflowY)))
          scrollable = true
        else if (!scrollable) hard = identify(p)
      }
      current = r
    }
    return { area: clip(current, viewport), scrollable, hard }
  }
  for (const e of controls) {
    const name = identify(e),
      r = box(e)
    const { area: shown, scrollable, hard } = ancestorClip(e, r)
    const fraction = area(shown) / area(r)
    const enabled = !e.matches(':disabled,[aria-disabled=true]')
    const main = e.matches(
      '[data-act=start],[data-act=ready],.btn.gold,[data-office=submit],[data-atlas=send]',
    )
    const minimum = main ? 44 : 40
    const tooSmall = Math.min(r.width, r.height) < minimum - 0.25
    const row = { name, rect: rect(r), enabled, main, tooSmall, visiblePercent: px(100 * fraction) }
    if (scrollable) scroll.push(name)
    if (hard || (blocked(r, viewport) && !scrollable))
      issue.add('control clipped ' + name + (hard ? ' by ' + hard : ''))
    if (fraction < 0.98 && e.matches('.work-rows [aria-pressed=true],.selected-aux'))
      issue.add('selected row clipped ' + name)
    if (fraction < 0.98 && (e.matches(':focus-visible') || main))
      issue.add('selected or primary clipped ' + name)
    if (e.matches(':focus-visible')) active.push(name)
    if (enabled && fraction > 0.97) {
      const hits = [0.5, 0.2, 0.8].flatMap((u) =>
        [0.5, 0.2, 0.8].map((v) => {
          const h = document.elementFromPoint(r.left + r.width * u, r.top + r.height * v)
          return e.contains(h) ? '' : identify(h) || 'offscreen'
        }),
      )
      if (hits[0]) {
        const miss = hits.filter(Boolean)
        if (miss.length === 9) issue.add('unclickable ' + name + ' under ' + miss[0])
        else notes.add('center blocked ' + name + ' under ' + miss[0])
      }
    }
    targets.push(row)
  }
  // Use direct text ranges to catch a translated label inside a fitting box.
  // Contrast is evaluated only with an unambiguous opaque CSS background.
  const parse = (value) => {
    if (!/^rgb\(/.test(value)) return null
    return value
      .match(/[\d.]+/g)
      ?.slice(0, 3)
      .map(Number)
  }
  const light = (rgb) =>
    rgb.reduce(
      (n, x, i) =>
        n + [0.2126, 0.7152, 0.0722][i] * (x <= 10.31475 ? x / 3294.6 : ((x / 255 + 0.055) / 1.055) ** 2.4),
      0,
    )
  const contrast = (e) => {
    const ink = parse(style(e).color)
    if (!ink || e.closest('button:disabled,[aria-disabled=true],.btn,.utility,.segments,.meter')) return
    for (let p = e; p && p.id !== 'app'; p = p.parentElement) {
      const css = style(p)
      if (css.backgroundImage !== 'none' || Number(css.opacity) < 1 || css.filter !== 'none') return
      if (css.backgroundColor === 'rgba(0, 0, 0, 0)') continue
      const paper = parse(css.backgroundColor)
      if (!paper) return
      const a = light(ink) + 0.05,
        b = light(paper) + 0.05
      return px(Math.max(a, b) / Math.min(a, b))
    }
  }
  let tested = 0,
    unresolved = 0,
    minimumContrast = Infinity
  const contrastChecks = [],
    small = [],
    textWarnings = []
  const walker = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    const n = walker.currentNode,
      e = n.parentElement
    if (
      !(e instanceof HTMLElement) ||
      !n.textContent.trim() ||
      e.matches('script,style,option') ||
      !visible(e)
    )
      continue
    range.selectNodeContents(n)
    const r = range.getBoundingClientRect()
    if (!area(r) || !area(clip(r, viewport))) continue
    const { area: shown, hard, scrollable } = ancestorClip(e, r, true)
    if (!area(shown) && scrollable) continue
    const title = n.textContent.trim().slice(0, 48),
      key = identify(e)
    const css = style(e)
    const size = px(parseFloat(css.fontSize))
    if (size < 13.95) small.push([key, size, title])
    if (hard && area(shown) / area(r) < 0.92 && !scrollable) textWarnings.push([key, hard, title])
    const ratio = contrast(e)
    if (ratio === undefined) {
      unresolved++
      continue
    }
    tested++
    minimumContrast = Math.min(minimumContrast, ratio)
    const threshold = size >= 24 || (size >= 18.66 && Number(css.fontWeight) >= 700) ? 3 : 4.5
    if (ratio < threshold) contrastChecks.push([key, title, ratio, threshold])
  }
  const data = {
    stage,
    scene,
    css: [innerWidth, innerHeight],
    ratio: Number(devicePixelRatio.toFixed(3)),
    zoom: recent ? Number(marker.zoom.toFixed(3)) : null,
    hero: recent ? [px(marker.x), px(marker.y)] : null,
    clearance: live && !chart ? px(margin) : null,
    heroClearance: live && recent ? px(heroMargin) : null,
    reduced: document.querySelector('#app').classList.contains('reduced'),
    locale: document.documentElement.lang,
    focus: active,
    selected: [
      ...document.querySelectorAll('#office [aria-pressed=true],.inspect,.selected-aux,[aria-current=true]'),
    ]
      .filter(visible)
      .map(identify),
    boxes,
    targets,
    scroll,
    small,
    textWarnings,
    issues: [...issue],
    review: [...notes],
    contrast: { tested, unresolved, minimum: tested ? minimumContrast : null, check: contrastChecks },
  }
  return data
}
