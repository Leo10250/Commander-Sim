import { setTimeout as wait } from 'node:timers/promises'
import { installLink } from './link-probe.mjs'

// Playwright normally emulates focus, so Page.setWebLifecycleState alone
// can leave a page visible, sending input and rendering. Create a separate
// temporary Chrome context by CDP for this test and demand actual browser
// freeze/resume events as well as a gap in animation frames.
async function nativeTab(browser, host, locale, seed, origin) {
  const cdp = await browser.newBrowserCDPSession()
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true })
  const newTab = () => cdp.send('Target.createTarget', { browserContextId, url: 'about:blank' })
  const { targetId } = await newTab()
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: false })
  const pending = new Map()
  let id = 0
  cdp.on('Target.receivedMessageFromTarget', (e) => {
    if (e.sessionId !== sessionId) return
    const r = JSON.parse(e.message)
    pending.get(r.id)?.(r)
  })
  const page = (method, params = {}) =>
    new Promise((ok, no) => {
      const msg = { id: ++id, method, params }
      const timeout = setTimeout(() => no(Error('CDP timed out: ' + method)), 10000)
      pending.set(id, (r) => {
        clearTimeout(timeout)
        pending.delete(r.id)
        if (r.error) no(Error(r.error.message))
        else ok(r.result)
      })
      cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify(msg) }).catch(no)
    })
  await page('Page.enable')
  await page('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    mobile: false,
    deviceScaleFactor: 1,
  })
  const run = async (expression) => {
    const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text)
    return result.value
  }
  const until = async (expression) => {
    const end = Date.now() + 16000
    while (Date.now() < end) {
      const val = await run(expression)
      if (val) return val
      await wait(60)
    }
    throw Error('Unmet tab condition: ' + expression)
  }
  const click = async (action) => {
    const button = 'document.querySelector(\'[data-act="' + action + '"]:enabled\')'
    await until('!!' + button)
    await run(button + '.click()')
  }
  const key = (k, down) =>
    page('Input.dispatchKeyEvent', {
      type: down ? 'keyDown' : 'keyUp',
      code: 'Key' + k.toUpperCase(),
      key: k,
    })
  await page('Page.addScriptToEvaluateOnNewDocument', {
    source:
      '(' +
      installLink +
      ')(' +
      JSON.stringify({ seed, host }) +
      '); localStorage.setItem("commander-language",' +
      JSON.stringify(locale === 'zh-CN' ? 'zh-CN' : 'en') +
      ')',
  })
  await page('Page.navigate', { url: origin })
  await until('document.querySelector("#app")?.dataset.stage==="home"')
  return {
    run,
    until,
    click,
    key,
    async freeze() {
      const { targetId: blank } = await newTab()
      await until('document.hidden')
      await page('Page.setWebLifecycleState', { state: 'frozen' })
      await wait(1650)
      await page('Page.setWebLifecycleState', { state: 'active' })
      await cdp.send('Target.activateTarget', { targetId })
      await cdp.send('Target.closeTarget', { targetId: blank })
      await until('!document.hidden')
    },
    close: () => cdp.detach(),
  }
}

export async function suspension({ browsers, locales, seed, origin, check }) {
  const pages = await Promise.all(
    browsers.map((browser, i) => nativeTab(browser, !i, locales[i], seed, origin)),
  )
  const [h, g] = pages
  const result = []
  try {
    await h.click('create')
    const code = await h.until('document.querySelector("#room-code")?.textContent')
    await g.click('join')
    await g.until('!!document.querySelector("#code")')
    await g.run(
      'document.querySelector("#code").value=' +
        JSON.stringify(code) +
        '; document.querySelector("#codeform button").click()',
    )
    await g.click('ready')
    await h.click('start')
    for (const p of pages) await p.until('window.linkProbe.last?.tick>0')
    for (const i of [1, 0]) {
      const p = pages[i],
        move = i ? 'a' : 'd'
      await p.key(move, true)
      await p.key('k', true)
      await h.until('window.linkProbe.last.heroes[' + i + '].act==="block"')
      const before = await h.run('window.linkProbe.last.tick')
      await p.freeze()
      await wait(820)
      const after = await h.run('window.linkProbe.last')
      await p.key(move, false)
      await p.key('k', false)
      const { lifecycle, rendered } = await p.run(
        '({lifecycle:window.linkProbe.lifecycle,rendered:window.linkProbe.rendered})',
      )
      const frozen = lifecycle.find((e) => e[1] === 'freeze')?.[0]
      const resumed = lifecycle.find((e) => e[1] === 'resume')?.[0]
      const raf = rendered.filter(([t]) => t > frozen && t < resumed).length
      const hero = after.heroes[i]
      result.push({ seat: i, before, after: after.tick, raf, lifecycle, hero })
      check(!raf && resumed - frozen >= 1550, 'missing confirmed tab suspension on seat ' + i)
      check(!hero.moving && hero.act !== 'block', 'stuck movement or guard after resume on seat ' + i)
      await p.key('k', true)
      await h.until('window.linkProbe.last.heroes[' + i + '].act==="block"')
      await p.key('k', false)
    }
    return result
  } finally {
    await Promise.all(pages.map((p) => p.close()))
  }
}
