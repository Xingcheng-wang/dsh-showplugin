/**
 * Offline self-test: no DSH, no browser, no network.
 *
 *   node test/selftest.mjs
 *
 * It checks the parts that can be verified without a running Harness:
 * the client module contract, the force layout on a synthetic plane, the mind
 * map geometry, the cycle finder, and the official/community classifier.
 * The fixtures are generated here on purpose — a real snapshot would contain
 * somebody's personal plugin list.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..')
const clientPath = path.join(root, 'client.js')
const hostPath = path.join(root, 'index.js')
const clientSource = fs.readFileSync(clientPath, 'utf8')
const hostSource = fs.readFileSync(hostPath, 'utf8')

let failures = 0
function check(label, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`)
  if (!ok) failures += 1
}

// ---------------------------------------------------------------- fixtures

/** Deterministic plane: no personal data, stable across runs. */
function syntheticPlane(count = 120) {
  const states = ['active', 'active', 'active', 'active', 'pending', 'disabled', 'not started']
  const nodes = []
  for (let i = 0; i < count; i++) {
    nodes.push({
      k: `include:p${i}`,
      label: `pkg-${i}`,
      kind: 'entry',
      state: states[i % states.length],
      consumers: (i * 7) % 40,
      provides: i % 5 === 0 ? 2 : 1,
      warns: i % 23 === 0 ? 2 : 0,
      origin: i % 11 === 0 ? 'community' : 'official',
      layer: 0,
    })
  }
  const edges = []
  for (let i = 1; i < count; i++) {
    const from = (i * 7 + 3) % count
    // The simulation drops self-loops, so the fixture must not contain any.
    if (from === i) continue
    edges.push({ from: `include:p${from}`, to: `include:p${i}`, services: ['svc'], n: 1 + (i % 3) })
  }
  return { nodes, edges }
}

// --------------------------------------------------- 1. client module load

let entry = null
globalThis.window = {
  __ModuleLoader__: {
    load(value) {
      entry = value
    },
  },
}

try {
  new Function('window', clientSource)(globalThis.window)
} catch (error) {
  check('client module evaluates', false, error.message)
  process.exit(1)
}

check('client module registers', !!entry, entry && entry.id)
check('module id is stable', entry && entry.id === '@local/dsh-cordis-composition', entry && entry.id)

// ------------------------------------------------------- 2. apply contract

const registrations = []
const effects = []
const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useRef: (value) => ({ current: value }),
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
}

const ctx = {
  effect(fn, label) {
    effects.push(label)
    return () => {}
  },
  slots: {
    inject(slot, callback) {
      registrations.push({ slot, dispose: callback() })
    },
    register(options, component) {
      registrations.push({ options, component })
      return () => {}
    },
  },
  locale: {
    register: () => () => {},
    bind: () => (key) => `t:${key}`,
  },
}

try {
  const applied = entry.factory((name) => {
    if (name === 'react') return fakeReact
    throw new Error(`unexpected require ${name}`)
  })
  check('factory returns inject + apply', Array.isArray(applied.inject) && typeof applied.apply === 'function')
  applied.apply(ctx)
} catch (error) {
  check('apply() runs', false, error && error.stack ? error.stack.split('\n')[0] : String(error))
}

const tab = registrations.find((item) => item.options && item.options.name === 'plugins.tab')
check('registers plugins.tab', !!tab)
check('tab id is cordis-state', tab && tab.options.id === 'cordis-state', tab && tab.options.id)
check('tab label resolves through locale', tab && tab.options.label() === 't:tab', tab && tab.options.label())
check('tab component is a function', tab && typeof tab.component === 'function')
check('locale dictionaries registered', effects.some((label) => String(label).includes('dictionaries')))

// ------------------------------------------------------------- 3. physics

function extract(source, from, to) {
  const start = source.indexOf(from)
  const end = source.indexOf(to)
  if (start < 0 || end < 0 || end <= start) return null
  return source.slice(start, end)
}

const radiusChunk = extract(clientSource, 'function radiusOf', 'function shortLabel')
const simChunk = extract(clientSource, 'function createSimulation', 'function GraphPlane')
const plane = syntheticPlane()

if (!radiusChunk || !simChunk) {
  check('layout source located', false)
} else {
  const radiusOf = new Function(`${radiusChunk}; return radiusOf;`)()
  const { createSimulation, step } = new Function(
    'radiusOf',
    'MAX_ALPHA_STEP',
    `${simChunk}; return { createSimulation, step };`,
  )(radiusOf, 2.6)

  const sim = createSimulation(plane.nodes, plane.edges, null)
  check(
    'simulation built from the synthetic plane',
    sim.points.length === plane.nodes.length && sim.links.length === plane.edges.length,
    `${sim.points.length} points / ${sim.links.length} links`,
  )

  const warmStart = process.hrtime.bigint()
  sim.alpha = 0.55
  for (let i = 0; i < 190; i++) {
    step(sim)
    sim.alpha *= 0.985
  }
  const warmMs = Number(process.hrtime.bigint() - warmStart) / 1e6
  check('warmup fits a one-off budget', warmMs < 900, `${warmMs.toFixed(1)}ms for 190 iterations`)

  const tickStart = process.hrtime.bigint()
  for (let i = 0; i < 30; i++) step(sim)
  const perTick = Number(process.hrtime.bigint() - tickStart) / 1e6 / 30
  check('one tick stays under a 30fps frame', perTick < 32, `${perTick.toFixed(2)}ms per tick`)

  check(
    'no NaN positions',
    sim.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)),
  )

  const maxRadius = Math.max(...sim.points.map((point) => Math.hypot(point.x, point.y)))
  check('layout stays bounded', maxRadius < 4000, `max radius ${maxRadius.toFixed(0)}`)

  let overlapping = 0
  for (let i = 0; i < sim.points.length; i++) {
    for (let j = i + 1; j < sim.points.length; j++) {
      const a = sim.points[i]
      const b = sim.points[j]
      if (Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * 0.6) overlapping += 1
    }
  }
  check('overlaps stay rare', overlapping < sim.points.length * 0.5, `${overlapping} pairs`)
}

// ------------------------------------------------------------ 4. mind map

const layoutChunk = extract(clientSource, 'function layoutMind', 'function roundRectPath')
if (!layoutChunk) {
  check('mind map layout located', false)
} else {
  const layoutMind = new Function(`${layoutChunk}; return layoutMind;`)()
  const branches = [
    { id: 'deps', label: 'requires', items: [{ key: 'dep:a', label: 'a', nav: 'include:a' }] },
    {
      id: 'provides',
      label: 'provides',
      items: Array.from({ length: 12 }, (_, i) => ({ key: `p${i}`, label: `svc-${i}`, sub: `${i} consumers` })),
    },
    { id: 'listens', label: 'listens', items: [{ key: 'ev:x', label: 'tools/execute' }] },
  ]
  const open = layoutMind(branches, new Set())
  const closed = layoutMind(branches, new Set(branches.map((branch) => branch.id)))

  check('mind map builds shapes and links', open.shapes.length > branches.length && open.links.length === open.shapes.length,
    `${open.shapes.length} shapes / ${open.links.length} links`)
  check('mind map coordinates are finite', open.shapes.every((shape) => Number.isFinite(shape.x) && Number.isFinite(shape.y)))
  check('collapsing folds every leaf', closed.shapes.length === branches.length, `${closed.shapes.length} vs ${open.shapes.length}`)
  const overflow = open.shapes.filter((shape) => shape.type === 'more')
  check('long branches fold into a +N marker', overflow.length >= 1, overflow.map((shape) => shape.label).join(', '))
}

// -------------------------------------------------------------- 5. cycles

const cycleChunk = extract(hostSource, 'function findCycles', 'let cycleCache')
if (!cycleChunk) {
  check('cycle finder located', false)
} else {
  const findCycles = new Function('keyOfUid', `${cycleChunk}; return findCycles;`)(
    (_snap, uid) => (uid == null ? null : `k${uid}`),
  )
  const svc = (providerUid, dependentUids) => ({ providerUid, dependentUids })

  const two = findCycles({ services: [svc(1, [2]), svc(2, [1])] }, 4)
  check('finds a two-node cycle', two.length === 1 && two[0].length === 3, JSON.stringify(two))

  const three = findCycles({ services: [svc(1, [2]), svc(2, [3]), svc(3, [1])] }, 4)
  check('finds a three-node cycle', three.length === 1 && three[0].length === 4, JSON.stringify(three))

  check('reports no cycle for a chain', findCycles({ services: [svc(1, [2]), svc(2, [3])] }, 4).length === 0)

  const limited = findCycles(
    { services: [svc(1, [2]), svc(2, [1]), svc(3, [4]), svc(4, [3]), svc(5, [6]), svc(6, [5])] },
    2,
  )
  check('respects the cycle limit', limited.length === 2, `${limited.length} returned`)
}

// -------------------------------------------------------------- 6. origin

const originChunk = extract(hostSource, 'const originCache', '/** Group effect labels')
if (!originChunk) {
  check('origin classifier located', false)
} else {
  const known = [
    'C:/install/node_modules/@deepseek-ai/dsh-llm/package.json',
    'C:/profile/node_modules/dsh-world/package.json',
  ]
  const norm = (value) => String(value).replace(/\\/g, '/')
  const classifyOrigin = new Function(
    'existsSync',
    'join',
    'process',
    `${originChunk}; return classifyOrigin;`,
  )(
    (value) => known.includes(norm(value)),
    path.join,
    { env: { DSH_INSTALL_DIR: 'C:/install', DSH_PROFILE_DIR: 'C:/profile' } },
  )

  check('official package resolves from the install dir', classifyOrigin('@deepseek-ai/dsh-llm') === 'official')
  check('profile package is community', classifyOrigin('dsh-world') === 'community')
  check('cordis builtin is official', classifyOrigin('cordis:include') === 'official')
  check('file: under the profile is community', classifyOrigin('file:///C:/profile/node_modules/x/index.mjs') === 'community')
  check('unknown scope falls back to community', classifyOrigin('@someone/plugin') === 'community')
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed')
process.exit(failures ? 1 : 0)
