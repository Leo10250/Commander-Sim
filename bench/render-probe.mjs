// Optional instrumentation for separate soak and draw diagnostics only.
// CSS and battle state are untouched. The typed build and regular benchmarks
// have no patched methods. Time bins at 0.1 ms to 100 ms, GPU 1 µs to 20 ms, and exact maxima.
export function counters(scale = 10) {
  // Small GPU medians coexist with spikes of several ms. Keep the
  // sub-ms resolution without hiding those upper quantiles at 1.
  const bins = new Uint32Array(scale === 1000 ? 20001 : 1001)
  let peak = 0,
    n = 0,
    sum = 0,
    over = 0
  return {
    add(ms) {
      n++
      peak = Math.max(peak, ms)
      sum += ms
      if (ms > 1000 / 60) over++
      bins[Math.min(bins.length - 1, Math.round(ms * scale))]++
    },
    read() {
      if (!n) return null
      const q = (p) => {
        let k = Math.ceil(p * n)
        return bins.findIndex((v) => (k -= v) <= 0) / scale
      }
      const row = {
        n,
        mean: +(sum / n).toFixed(3),
        values: [q(0.5), q(0.95), q(0.99), +peak.toFixed(3)],
        over,
      }
      n = peak = sum = over = 0
      bins.fill(0)
      return row
    },
  }
}

function setup(counters) {
  const names = ['world', 'submit', 'hud', 'overview', 'decode', 'gpu', 'draws']
  const times = Object.fromEntries(
    names.map((k) => [k, counters(k === 'gpu' ? 1000 : k === 'draws' ? 1 : 10)]),
  )
  let draws = 0,
    uploads = 0,
    created = 0,
    deleted = 0,
    frame = 0,
    area = 0
  let supported = false,
    disjoint = 0,
    late = 0
  const formats = new WeakMap()
  let screen, ext
  const pending = []
  const p = globalThis.WebGL2RenderingContext?.prototype
  function hook(obj, name, fn) {
    const native = obj[name]
    if (!native) return
    obj[name] = function (...args) {
      const result = native.apply(this, args)
      fn(this, result, args)
      return result
    }
  }
  if (p) {
    for (const name of [
      'drawArrays',
      'drawElements',
      'drawArraysInstanced',
      'drawElementsInstanced',
      'drawRangeElements',
    ])
      hook(p, name, (gl) => {
        if (gl === screen) draws++
      })
    hook(p, 'createTexture', (_gl, result) => {
      if (result) created++
    })
    hook(p, 'deleteTexture', (_gl, _r, [t]) => {
      if (!t) return
      deleted++
      area -= formats.get(t) || 0
      formats.delete(t)
    })
    for (const name of ['texStorage2D', 'texImage2D', 'texSubImage2D'])
      hook(p, name, (gl, _r, args) => {
        if (args[0] !== gl.TEXTURE_2D) return
        if (name !== 'texStorage2D') uploads++
        if (name === 'texSubImage2D' || (name === 'texImage2D' && args[1] !== 0)) return
        const texture = gl.getParameter(gl.TEXTURE_BINDING_2D)
        if (!texture) return
        const pixels = args.length === 6 ? args[5]?.width * args[5]?.height : args[3] * args[4]
        if (!Number.isFinite(pixels)) return
        area += pixels - (formats.get(texture) || 0)
        formats.set(texture, pixels)
      })
  }
  const timed = (key, fn) => {
    const now = performance.now()
    const result = fn()
    times[key].add(performance.now() - now)
    return result
  }
  function gpu(gl) {
    if (!gl || !p) return
    if (gl !== screen) {
      pending.length = 0
      screen = gl
      ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
      supported = !!ext
    }
    if (!ext || ++frame % 15) return
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      disjoint++
      for (const q of pending) gl.deleteQuery(q)
      pending.length = 0
      return
    }
    while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = pending.shift()
      times.gpu.add(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(q)
    }
    if (pending.length >= 4) {
      late++
      return
    }
    const q = gl.createQuery()
    if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
    return q
  }
  window.renderStats = {
    mount(proto, method, key) {
      const f = proto[method]
      proto[method] = function (...args) {
        const result = timed(key, () => f.apply(this, args))
        if (key === 'world') window.renderStats.scale = this.scale
        return result
      }
    },
    timed,
    render(app) {
      const gl = screen || app.canvas.getContext('webgl2')
      const q = gpu(gl)
      draws = 0
      timed('submit', () => app.render())
      if (q) {
        gl.endQuery(ext.TIME_ELAPSED_EXT)
        pending.push(q)
      }
      if (gl) times.draws.add(draws)
    },
    read() {
      const row = {
        ...Object.fromEntries(names.map((k) => [k, times[k].read()])),
        renderer: screen ? 'WebGL2' : 'unmeasured',
        scale: window.renderStats.scale,
        gpuTimer: supported,
        disjoint,
        late,
        uploads,
        created,
        deleted,
        baseLevelPixels: area,
      }
      uploads = 0
      return row
    },
  }
}

// Only insert timers in the extra diagnostic build. Read and record CPU
// time separately from GPU query latency. The latter can be unavailable.
export const metricsPlugin = {
  name: 'frame-timing',
  enforce: 'pre',
  transform(src, id) {
    const path = id.replaceAll('\\', '/')
    const replace = (a, b) => {
      if (!src.includes(a)) throw Error('Missing probe site ' + a)
      src = src.replace(a, b)
    }
    if (path.endsWith('/view/world.ts')) {
      replace('this.app.render()', 'window.renderStats.render(this.app)')
      return src + "\nwindow.renderStats.mount(World.prototype,'paint','world')"
    }
    if (path.endsWith('/view/overview.ts'))
      return src + "\nwindow.renderStats.mount(Overview.prototype,'draw','overview')"
    if (path.endsWith('/view/hud.ts')) return src + "\nwindow.renderStats.mount(Hud.prototype,'render','hud')"
    if (path.endsWith('/src/main.ts')) {
      replace('unpack(data)', "window.renderStats.timed('decode',()=>unpack(data))")
      return src
    }
  },
}
// Module imports execute before main, so install the observer in Playwright
// before evaluating any World/Hud modules.
export const metricsSource = '(' + setup.toString() + ')(' + counters.toString() + ')'
export const workerPlugin = {
  name: 'step-timing',
  enforce: 'pre',
  transform(src, id) {
    if (!id.replaceAll('\\', '/').endsWith('/game/runner.ts')) return
    const replace = (pattern, s) => {
      if (!pattern.test(src)) throw Error('Missing worker probe site ' + pattern)
      src = src.replace(pattern, s)
    }
    replace(
      /battle\.advance\(solo\)/,
      'const stepAt=performance.now();battle.advance(solo);_steps.add(performance.now()-stepAt)',
    )
    replace(
      /const seats\s*=\s*packSeats\(battle!\)/,
      'const t0=performance.now();const seats=packSeats(battle!);_pairs.add(performance.now()-t0)',
    )
    replace(
      /if \(due\) send\(\)/,
      `if (due) {
      send()
      if(battle.outcome!==null||battle.tick>=_next){
        console.debug('WORKER_PHASE '+JSON.stringify({round:battle.round,tick:battle.tick,advance:_steps.read(),encode:_pairs.read()}))
        _next=battle.outcome!==null?600:battle.tick+600
      }
    }`,
    )
    return (
      'const _bin=' + counters.toString() + '; const _steps=_bin(), _pairs=_bin(); let _next=600;\n' + src
    )
  },
}
