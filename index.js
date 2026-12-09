/**
 * Host half of @local/dsh-cordis-composition.
 *
 * Read-only description of the running Cordis composition: every plugin entry,
 * its fibers, the services each fiber requires and provides, and the event-bus
 * traffic between them.
 *
 * Everything here only READS runtime structures (ctx.registry, ctx.reflect.store,
 * ctx.events._hooks, ctx.loader). All of that lives behind `safe()` so a future
 * Cordis release that renames a field degrades one column instead of breaking
 * the plugin.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'

const STATE_LABELS = ['pending', 'loading', 'active', 'failed', 'disposed', 'unloading']
const LOG_LEVELS = ['error', 'warn', 'info', 'debug']
const MAX_TEXT = 14000

/** Map a FiberState ordinal to its stable label. */
function stateName(value) {
  return STATE_LABELS[value] ?? String(value)
}

/** Read a nested runtime field without letting a shape change throw. */
function safe(read, fallback) {
  try {
    return read()
  } catch {
    return fallback
  }
}

const SECRET_KEY = /(token|secret|password|passwd|api[-_]?key|credential|authorization|cookie)/i
/** A name/path/reference is an indirection, not the secret itself. */
const INDIRECT_KEY = /(env|variable|name|path|file|ref|dir)$/i

/** Strip secret-looking values before any config leaves the process. */
function maskValue(value, depth = 0) {
  if (depth > 6) return '…'
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => maskValue(item, depth + 1))
  if (value && typeof value === 'object') {
    const result = {}
    for (const key of Object.keys(value).slice(0, 40)) {
      const secret = SECRET_KEY.test(key) && !INDIRECT_KEY.test(key)
      result[key] = secret ? '***' : maskValue(value[key], depth + 1)
    }
    return result
  }
  if (typeof value === 'string' && value.length > 240) return `${value.slice(0, 240)}…`
  return value
}

const originCache = new Map()

/**
 * Where a plugin module comes from. Official means it ships with the dsh
 * installation; community means it was added to this profile.
 */
function classifyOrigin(specifier) {
  const text = String(specifier || '')
  if (originCache.has(text)) return originCache.get(text)
  const installPath = String(process.env.DSH_INSTALL_DIR || '').replace(/\\/g, '/')
  const profilePath = String(process.env.DSH_PROFILE_DIR || '').replace(/\\/g, '/')
  const installDir = installPath.toLowerCase()
  const profileDir = profilePath.toLowerCase()
  const normalized = text.replace(/\\/g, '/')
  const lowered = normalized.toLowerCase()
  let origin = 'community'
  if (!normalized) {
    origin = 'community'
  } else if (normalized.startsWith('cordis:')) {
    origin = 'official'
  } else if (/^(file:|\.|\/|[a-z]:)/.test(normalized)) {
    if (profileDir && lowered.includes(profileDir)) origin = 'community'
    else if (installDir && lowered.includes(installDir)) origin = 'official'
    else origin = 'community'
  } else {
    const parts = normalized.split('/')
    const pkg = normalized.startsWith('@') && parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0]
    const segments = pkg.split('/')
    if (installPath && existsSync(join(installPath, 'node_modules', ...segments, 'package.json'))) origin = 'official'
    else if (profilePath && existsSync(join(profilePath, 'node_modules', ...segments, 'package.json'))) origin = 'community'
    else if (pkg.startsWith('@deepseek-ai/')) origin = 'official'
    else origin = 'community'
  }
  originCache.set(text, origin)
  return origin
}

/** Group effect labels so a plugin's registrations read as an inventory. */
function classifyEffect(label) {
  const text = String(label || '')
  if (text.includes('ctx.on(')) return 'listener'
  if (text.includes('ctx.provide(')) return 'service'
  if (text.includes('ctx.plugin(')) return 'child'
  if (text.includes('accessor(') || text.includes('ctx.mixin(')) return 'accessor'
  if (/logger\.exporter/i.test(text)) return 'logger'
  if (/tool/i.test(text)) return 'tool'
  if (/slot/i.test(text)) return 'slot'
  if (/route|webserver|upgrade/i.test(text)) return 'route'
  if (/command/i.test(text)) return 'command'
  if (/section|prompt|context/i.test(text)) return 'prompt'
  // Anything that looks like it owns an OS resource deserves its own bucket:
  // these are the registrations that can outlive a plugin if cleanup is missed.
  if (/(timer|interval|watch|worker|process|socket|server|stream|close|dispose|cleanup|teardown|pty)/i.test(text)) {
    return 'resource'
  }
  return 'other'
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function fmtClock(ts) {
  if (!(ts > 0)) return '-'
  const date = new Date(ts)
  return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

function fmtDuration(ms) {
  if (!(ms >= 0)) return '-'
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m${seconds % 60}s`
  return `${Math.floor(minutes / 60)}h${minutes % 60}m`
}

function oneLine(text, limit = 160) {
  const flat = String(text).replace(/\s+/g, ' ').trim()
  return flat.length > limit ? flat.slice(0, limit - 1) + '…' : flat
}

/** Write one JSON response without leaving the stream half-open. */
function sendJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
  })
  res.end(text)
}

/** Hostname part of a Host or Origin authority, without port or brackets. */
function hostnameOf(authority) {
  const value = String(authority ?? '').trim().toLowerCase()
  if (!value) return ''
  if (value.startsWith('[')) {
    const end = value.indexOf(']')
    return end > 0 ? value.slice(1, end) : ''
  }
  const colon = value.lastIndexOf(':')
  return colon >= 0 ? value.slice(0, colon) : value
}

/**
 * Same-origin guard for the read-only surface: a cross-origin page must not be
 * able to read which plugins this process runs.
 */
function sameOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  const host = hostnameOf(req.headers.host)
  if (!host) return false
  const origin = req.headers.origin
  if (typeof origin === 'string' && origin.length > 0) {
    if (hostnameOf(origin.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')) !== host) return false
  }
  return isLocalPeer(req.socket && req.socket.remoteAddress)
}

/**
 * These routes are registered ahead of the browser token gate, so they carry
 * their own boundary: loopback and private-network peers only. A public
 * address never learns which plugins this process runs.
 */
function isLocalPeer(address) {
  const value = String(address ?? '').trim().toLowerCase()
  if (!value) return false
  const plain = value.startsWith('::ffff:') ? value.slice(7) : value
  if (plain === '::1' || plain === 'localhost') return true
  const octets = plain.split('.')
  if (octets.length === 4) {
    const first = Number(octets[0])
    const second = Number(octets[1])
    if (first === 127) return true
    if (first === 10) return true
    if (first === 192 && second === 168) return true
    if (first === 172 && second >= 16 && second <= 31) return true
    if (first === 169 && second === 254) return true
    return false
  }
  return plain.startsWith('fc') || plain.startsWith('fd') || plain.startsWith('fe80')
}

/** Build the read-only collector and its report renderers. */
function createCollector(ctx) {
  const selfUid = safe(() => ctx.fiber?.uid ?? null, null)
  const bootAt = Date.now()
  // The loader records the process start, which is the reference a developer
  // means by "since boot"; fall back to this collector's own start time.
  const processStart = safe(() => ctx.get('loader', false)?.envData?.startTime, 0) || bootAt
  const stateSince = new Map()
  const transitions = new Map()
  const dispatches = new Map()
  // Lifecycle durations: a fiber is "unloading" until it is "disposed".
  const unloadingAt = new Map()
  const teardownByEntry = new Map()
  const serviceChanges = new Map()
  const logStats = new Map()
  const seen = new Map()

  function bump(counters, key, field = 'count', at = Date.now()) {
    let entry = counters.get(key)
    if (entry === undefined) {
      entry = { firstAt: at }
      counters.set(key, entry)
    }
    entry[field] = (entry[field] ?? 0) + 1
    if (at) entry.lastAt = at
  }

  /** Dispatches per second across the observed window; 0 while too young to tell. */
  function rateOf(stats) {
    if (!stats || !stats.count || !stats.firstAt) return 0
    const span = (stats.lastAt || stats.firstAt) - stats.firstAt
    if (span < 500) return 0
    return Math.round((stats.count / (span / 1000)) * 10) / 10
  }

  function recordState(uid, from, to, at = Date.now()) {
    stateSince.set(uid, at)
    const list = transitions.get(uid) ?? []
    list.push({ at, from, to })
    while (list.length > 8) list.shift()
    transitions.set(uid, list)
  }

  function note(uid, name, entryId) {
    if (uid == null) return
    seen.set(uid, { name, entryId: entryId ?? null })
  }

  /** Loader entry id that owns this fiber, when the loader can tell us. */
  function entryKeyFor(fiber) {
    const loader = safe(() => ctx.get('loader', false), undefined)
    if (!loader || typeof loader.locate !== 'function') return null
    return safe(() => loader.locate(fiber), null)
  }

  /** Readable owner label: uid 0 is the root fiber, not a dead one. */
  function ownerOf(snap, uid) {
    if (uid == null) return '(no fiber)'
    if (uid === 0) return 'root'
    const fiber = snap.fiberByUid.get(uid)
    if (fiber) return fiber.entryId ?? fiber.plugin
    return seen.get(uid)?.entryId ?? `#${uid}`
  }

  /** A listener nobody alive owns: null owners and the root fiber are not stale. */
  function notStale(uid) {
    return uid == null || uid === 0
  }

  // ---- change notification: one signal drives every viewer's refetch ----
  const listeners = new Set()
  let revision = 0
  let pendingFlush = null

  function touch() {
    revision += 1
    if (!listeners.size || pendingFlush) return
    pendingFlush = setTimeout(() => {
      pendingFlush = null
      for (const listener of [...listeners]) {
        try {
          listener(revision)
        } catch {
          // A viewer must never break the runtime it observes.
        }
      }
    }, 350)
  }

  function subscribe(listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function dispose() {
    if (pendingFlush) clearTimeout(pendingFlush)
    pendingFlush = null
    listeners.clear()
  }

  /** Wire live observation; each registration is owned by this plugin's fiber. */
  function observe() {
    ctx.on('internal/plugin', (fiber) => {
      if (!fiber || fiber === ctx.fiber) return
      if (fiber.uid == null) return
      note(fiber.uid, safe(() => fiber.name, '?'), null)
      if (!stateSince.has(fiber.uid)) stateSince.set(fiber.uid, Date.now())
      touch()
    })

    ctx.on('internal/status', (fiber, oldValue) => {
      if (!fiber || fiber === ctx.fiber) return
      if (fiber.uid == null) return
      note(fiber.uid, safe(() => fiber.name, '?'), null)
      const next = stateName(fiber.state)
      const previous = stateName(oldValue)
      // Teardown is the one lifecycle duration Cordis reports: unloading → disposed.
      if (next === 'unloading') {
        unloadingAt.set(fiber.uid, Date.now())
      } else if (next === 'disposed') {
        const startedAt = unloadingAt.get(fiber.uid)
        unloadingAt.delete(fiber.uid)
        if (startedAt != null) {
          const key = safe(() => fiber.entry?.id, null) ?? entryKeyFor(fiber)
          if (key) teardownByEntry.set(key, Date.now() - startedAt)
        }
      }
      recordState(fiber.uid, previous, next)
      touch()
    })

    ctx.on('internal/service', (name) => {
      bump(serviceChanges, String(name), 'count')
      touch()
    })

    ctx.on('internal/dispatch', (_mode, name) => {
      bump(dispatches, String(name), 'count')
    })

    // LoggerService owns exporters on the ROOT fiber, so hold our own disposer.
    ctx.effect(() => {
      const dispose = ctx.logger.exporter({
        levels: { default: 3 },
        export(message) {
          try {
            const fiber = message?.fiber?.deref?.()
            const uid = fiber?.uid
            if (uid == null) return
            const counters = logStats.get(uid) ?? {}
            counters[message.type] = (counters[message.type] ?? 0) + 1
            counters.lastAt = message.ts
            counters.last = { type: message.type, name: message.name, text: oneLine(describeArgs(message.args), 200) }
            logStats.set(uid, counters)
          } catch {
            // A logging observer must never break the logging path.
          }
        },
      })
      return () => dispose()
    }, 'cordis-composition:logger')
  }

  function describeArgs(args) {
    if (!Array.isArray(args) || !args.length) return ''
    const [first, ...rest] = args
    if (first instanceof Error) return first.stack || first.message
    const format = typeof first === 'string' ? first : typeof first === 'object' ? '%o' : String(first)
    const values = typeof first === 'string' ? rest : [first, ...rest]
    let index = 0
    const filled = format.replace(/%[sdifoOcC]/g, () => {
      const value = values[index++]
      if (value instanceof Error) return value.message
      return typeof value === 'object' ? safe(() => JSON.stringify(value), String(value)) : String(value)
    })
    const tail = typeof first === 'string' ? values.slice(index) : []
    return [filled, ...tail.map((value) => (typeof value === 'object' ? safe(() => JSON.stringify(value), '') : String(value)))].join(' ')
  }

  /** Capture the whole composition synchronously so rows cannot tear. */
  function snapshot() {
    const takenAt = Date.now()
    const loader = safe(() => ctx.get('loader', false), undefined)

    const entries = []
    const entryByFiberUid = new Map()
    if (loader) {
      safe(() => {
        for (const entry of loader.entries()) {
          if (!entry) continue
          const fiberUid = entry.fiber && entry.fiber.uid != null ? entry.fiber.uid : null
          const row = {
            id: safe(() => entry.id, '?'),
            name: safe(() => entry.options?.name, '?'),
            origin: classifyOrigin(safe(() => entry.options?.name, '')),
            disabled: safe(() => entry.disabled === true, false),
            group: safe(() => entry.options?.group === true, false),
            // Declared injects still describe a plugin that never got a fiber
            // (disabled entries), so the dependency column is never blank.
            declared: safe(() => {
              const declared = entry.options?.inject
              if (Array.isArray(declared)) return declared.filter((name) => typeof name === 'string')
              if (declared && typeof declared === 'object') return Object.keys(declared)
              return []
            }, []),
            fiberUid,
          }
          entries.push(row)
          if (fiberUid != null) entryByFiberUid.set(fiberUid, row)
        }
      }, undefined)
    }

    const fibers = []
    const fiberByUid = new Map()
    const entryIds = new Set(entries.map((entry) => entry.id))
    safe(() => {
      for (const runtime of ctx.registry.values()) {
        for (const fiber of runtime.fibers) {
          if (!fiber || fiber.uid == null || fiber.uid === selfUid) continue
          const row = describeFiber(fiber, runtime, entryByFiberUid, loader, entryIds)
          fibers.push(row)
          fiberByUid.set(row.uid, row)
        }
      }
    }, undefined)

    const services = []
    safe(() => {
      const store = ctx.reflect.store
      for (const key of Reflect.ownKeys(store)) {
        const impl = store[key]
        if (!impl || typeof impl !== 'object') continue
        const dependents = safe(() => [...impl.dependents].map((fiber) => fiber?.uid).filter((uid) => uid != null), [])
        services.push({
          name: impl.name,
          uid: impl.uid,
          providerUid: safe(() => impl.ctx?.fiber?.uid ?? null, null),
          dependentUids: dependents,
          guarded: !!impl.check,
        })
      }
    }, undefined)

    const events = []
    safe(() => {
      const hooks = ctx.events._hooks
      for (const key of Reflect.ownKeys(hooks)) {
        const list = hooks[key]
        if (!Array.isArray(list) || !list.length) continue
        const listeners = list.map((hook) => ({
          uid: safe(() => hook.ctx?.fiber?.uid ?? null, null),
          global: !!hook.global,
          prepend: !!hook.prepend,
        }))
        events.push({
          name: String(key),
          listeners,
          dispatches: dispatches.get(String(key))?.count ?? 0,
          rate: rateOf(dispatches.get(String(key))),
          lastAt: dispatches.get(String(key))?.lastAt ?? null,
        })
      }
    }, undefined)

    // Attribute listeners back onto their owning fibers.
    const listensByUid = new Map()
    for (const event of events) {
      for (const listener of event.listeners) {
        if (listener.uid == null) continue
        const list = listensByUid.get(listener.uid) ?? []
        list.push(event.name)
        listensByUid.set(listener.uid, list)
      }
    }
    for (const fiber of fibers) {
      fiber.listens = listensByUid.get(fiber.uid) ?? []
    }

    const health = { total: fibers.length, pending: 0, loading: 0, active: 0, failed: 0, unloading: 0, disposed: 0 }
    for (const fiber of fibers) {
      if (fiber.state in health) health[fiber.state] += 1
    }

    return { takenAt, bootAt, entries, fibers, fiberByUid, services, events, health, selfUid, entryIds }
  }

  function describeFiber(fiber, runtime, entryByFiberUid, loader, entryIds) {
    const uid = fiber.uid
    const inject = safe(() => Object.keys(fiber.inject || {}), [])
    const committed = safe(() => fiber.committed || {}, {})
    const missing = inject.filter((name) => !committed[name])
    const provided = safe(() => [...fiber.provisions].map((impl) => (impl && impl.name) || null).filter(Boolean), [])
    const parentFiber = safe(() => fiber.parent?.fiber, null)
    const parentUid = parentFiber && parentFiber !== fiber && parentFiber.uid != null ? parentFiber.uid : null
    const effectLabels = safe(() => (fiber.getEffects() || []).map((meta) => (meta && meta.label) || '').filter(Boolean), [])
    const entryId =
      safe(() => (loader && typeof loader.locate === 'function' ? loader.locate(fiber) : undefined), undefined) ??
      entryByFiberUid.get(uid)?.id ??
      null
    const error = safe(() => {
      const raised = fiber._error
      if (!raised) return null
      return oneLine(raised.message || String(raised), 300)
    }, null)
    const errorStack = safe(() => {
      const raised = fiber._error
      if (!raised) return null
      return String(raised.stack || raised.message || raised).slice(0, 6000)
    }, null)
    // A Config schema may rewrite what the plugin actually receives; surfacing
    // the difference saves a "why is my option ignored" hunt.
    const configNormalized = safe(() => {
      const raw = fiber.config
      const effective = fiber.effectiveConfig
      if (raw === undefined || effective === undefined) return null
      return JSON.stringify(raw) !== JSON.stringify(effective)
    }, null)
    const row = {
      uid,
      entryId,
      entryKnown: entryId != null && entryIds.has(entryId),
      plugin: safe(() => runtime?.name || '(unnamed)', '(unnamed)'),
      name: safe(() => fiber.name, '?'),
      state: stateName(safe(() => fiber.state, -1)),
      since: stateSince.get(uid) ?? null,
      parentUid,
      inject,
      missing,
      committed: Object.keys(committed),
      provided,
      listens: [],
      effects: effectLabels.length,
      effectLabels: effectLabels.slice(0, 60),
      effectTotal: effectLabels.length,
      error,
      errorStack,
      configNormalized,
      logs: logStats.get(uid) ?? null,
      transitions: transitions.get(uid) ?? [],
    }
    note(uid, row.name, entryId)
    return row
  }

  function renderOverview(snap) {
    const lines = []
    const activeEntries = snap.entries.filter((entry) => !entry.disabled).length
    const deadEntries = snap.entries.filter((entry) => entry.disabled).length
    const providedNames = new Set(snap.services.map((service) => service.name))
    lines.push(`Cordis composition · ${fmtClock(snap.takenAt)} · observing ${fmtDuration(snap.takenAt - snap.bootAt)}`)
    lines.push(
      `entries ${snap.entries.length} (enabled ${activeEntries} / disabled ${deadEntries})` +
        `   official ${snap.entries.filter((entry) => entry.origin === 'official').length}` +
        ` / community ${snap.entries.filter((entry) => entry.origin === 'community').length}` +
        `   fibers ${snap.health.total}` +
        ` (active ${snap.health.active}, pending ${snap.health.pending}, loading ${snap.health.loading}, failed ${snap.health.failed}, unloading ${snap.health.unloading})` +
        `   services ${snap.services.length}   events ${snap.events.length}`,
    )

    const outside = snap.fibers.filter((fiber) => !fiber.entryKnown).length
    if (outside) {
      lines.push('')
      lines.push(`${outside} fiber(s) have no entry in the root loader tree: spawned by a plugin, or composed by a preset.`)
    }

    const failed = snap.fibers.filter((fiber) => fiber.state === 'failed')
    lines.push('')
    lines.push(`failed (${failed.length}):`)
    if (!failed.length) lines.push('  none')
    for (const fiber of failed.slice(0, 8)) {
      lines.push(`  #${fiber.uid} ${fiber.entryId ?? fiber.plugin} — ${fiber.error ?? 'no captured error'}`)
    }

    const pending = snap.fibers.filter((fiber) => fiber.state === 'pending')
    lines.push('')
    lines.push(`pending, waiting on services (${pending.length}):`)
    if (!pending.length) lines.push('  none')
    for (const fiber of pending.slice(0, 10)) {
      const why = fiber.missing.length
        ? `missing ${fiber.missing.map((name) => (providedNames.has(name) ? name : `${name} (no provider mounted)`)).join(', ')}`
        : 'no missing service (restarting)'
      lines.push(`  #${fiber.uid} ${fiber.entryId ?? fiber.plugin} — ${why}`)
    }

    const ranked = [...snap.services].sort((left, right) => right.dependentUids.length - left.dependentUids.length)
    lines.push('')
    lines.push('most depended-on services:')
    for (const service of ranked.slice(0, 6)) {
      const provider = snap.fiberByUid.get(service.providerUid)
      lines.push(`  ${service.name} — ${service.dependentUids.length} consumer(s), provided by ${provider?.entryId ?? provider?.plugin ?? `#${service.providerUid}`}`)
    }

    const hot = [...snap.events].sort((left, right) => right.dispatches - left.dispatches)
    lines.push('')
    lines.push('busiest events:')
    for (const event of hot.slice(0, 6)) {
      lines.push(`  ${event.name} — ${event.dispatches} dispatch(es), ${event.listeners.length} listener(s)`)
    }

    const unheard = hot.filter(
      (event) => event.dispatches > 0 && event.listeners.some((listener) => !notStale(listener.uid) && !snap.fiberByUid.has(listener.uid)),
    )
    lines.push('')
    lines.push(`busiest events whose listener owners are no longer live (${unheard.length}):`)
    if (!unheard.length) lines.push('  none')
    for (const event of unheard.slice(0, 6)) {
      const dead = event.listeners.filter((listener) => !notStale(listener.uid) && !snap.fiberByUid.has(listener.uid)).length
      lines.push(`  ${event.name} — ${event.dispatches} dispatch(es), ${dead}/${event.listeners.length} stale listener(s)`)
    }

    const noisy = snap.fibers.filter((fiber) => (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0) > 0)
    lines.push('')
    lines.push(`plugins with warnings or errors (${noisy.length}):`)
    if (!noisy.length) lines.push('  none')
    for (const fiber of noisy.slice(0, 8)) {
      const logs = fiber.logs
      lines.push(`  ${fiber.entryId ?? fiber.plugin} — error ${logs.error ?? 0}, warn ${logs.warn ?? 0}${logs.last ? ` · last: ${oneLine(logs.last.text, 100)}` : ''}`)
    }

    const flapping = snap.fibers.filter((fiber) => fiber.transitions.length >= 4)
    if (flapping.length) {
      lines.push('')
      lines.push(`frequently transitioning fibers (${flapping.length}):`)
      for (const fiber of flapping.slice(0, 6)) {
        const trail = fiber.transitions.slice(-4).map((step) => step.to).join(' → ')
        lines.push(`  #${fiber.uid} ${fiber.entryId ?? fiber.plugin} — ${trail}`)
      }
    }

    if (selfUid != null) {
      lines.push('')
      lines.push(`note: the observer fiber #${selfUid} is excluded from these counts.`)
    }
    return lines.join('\n')
  }

  function renderPlugins(snap, args) {
    const limit = Math.max(1, Math.min(200, Number(args.limit) || 25))
    const filter = typeof args.filter === 'string' && args.filter ? args.filter.toLowerCase() : null
    const wanted = typeof args.state === 'string' && args.state ? args.state : null
    const wantedOrigin = typeof args.origin === 'string' && args.origin ? args.origin : null
    const rows = []
    const mapped = new Set()
    for (const entry of snap.entries) {
      const fiber = entry.fiberUid != null ? snap.fiberByUid.get(entry.fiberUid) : undefined
      if (fiber) mapped.add(fiber.uid)
      const isSelf = entry.fiberUid != null && entry.fiberUid === selfUid
      rows.push({
        id: entry.id,
        pkg: isSelf ? `${entry.name} · this observer` : entry.name,
        state: entry.disabled ? 'disabled' : isSelf ? 'active' : fiber ? fiber.state : 'not started',
        deps: isSelf ? '-' : fiber ? `${fiber.inject.length - fiber.missing.length}/${fiber.inject.length}` : '-',
        provides: fiber ? fiber.provided.length : 0,
        listens: fiber ? fiber.listens.length : 0,
        warns: fiber ? (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0) : 0,
        uid: entry.fiberUid,
        origin: entry.origin,
      })
    }
    for (const fiber of snap.fibers) {
      if (mapped.has(fiber.uid)) continue
      rows.push({
        id: fiber.entryId ?? `#${fiber.uid}`,
        pkg: fiber.entryId ? (fiber.entryKnown ? fiber.plugin : `${fiber.plugin} · outside root tree`) : `${fiber.plugin} · nested`,
        state: fiber.state,
        deps: `${fiber.inject.length - fiber.missing.length}/${fiber.inject.length}`,
        provides: fiber.provided.length,
        listens: fiber.listens.length,
        warns: (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0),
        uid: fiber.uid,
      })
    }
    const filtered = rows.filter((row) => {
      if (wanted && row.state !== wanted) return false
      if (wantedOrigin && row.origin !== wantedOrigin) return false
      if (!filter) return true
      return row.id.toLowerCase().includes(filter) || row.pkg.toLowerCase().includes(filter)
    })
    const severity = { failed: 0, loading: 1, pending: 2, active: 3, 'not started': 4, disabled: 5 }
    filtered.sort((left, right) => (severity[left.state] ?? 9) - (severity[right.state] ?? 9) || left.id.localeCompare(right.id))
    const shown = filtered.slice(0, limit)
    const lines = [`rows ${filtered.length} shown of ${rows.length} (${snap.entries.length} entries + ${rows.length - snap.entries.length} nested fibers), worst state first`, '']
    lines.push('state      deps prov lis warn  uid    src        id')
    for (const row of shown) {
      const origin = row.origin === 'official' ? 'official' : row.origin === 'community' ? 'community' : '-'
      lines.push(
        `${row.state.padEnd(10)} ${row.deps.padStart(4)} ${String(row.provides).padStart(4)} ${String(row.listens).padStart(3)} ${String(row.warns).padStart(4)} ${String(row.uid ?? '-').padStart(5)}  ${origin.padEnd(10)} ${row.id}  [${row.pkg}]`,
      )
    }
    if (filtered.length > shown.length) lines.push(`… ${filtered.length - shown.length} more; narrow with filter/state or raise limit.`)
    return { text: lines.join('\n'), truncated: filtered.length > shown.length }
  }

  function renderPlugin(snap, args) {
    const wanted = typeof args.id === 'string' ? args.id.trim() : ''
    if (!wanted) return { text: 'pass id: an entry id such as include:llm, a package name, or #<fiber uid>.', truncated: false }
    const byNumber = wanted.replace(/^#/, '')
    let fiber = /^\d+$/.test(byNumber) ? snap.fiberByUid.get(Number(byNumber)) : undefined
    let entry = snap.entries.find((candidate) => candidate.id === wanted) ?? snap.entries.find((candidate) => candidate.name === wanted)
    if (!fiber && entry && entry.fiberUid != null) fiber = snap.fiberByUid.get(entry.fiberUid)
    if (!fiber && !entry) {
      fiber = snap.fibers.find((candidate) => candidate.entryId === wanted || candidate.plugin === wanted)
    }
    if (!fiber && !entry) return { text: `no plugin matches "${wanted}".`, truncated: false }

    const lines = []
    const title = entry?.id ?? fiber.entryId ?? `#${fiber.uid}`
    lines.push(`${title}`)
    lines.push(`package ${entry?.name ?? (fiber ? (fiber.entryKnown ? fiber.plugin : `${fiber.plugin} (entry outside the root loader tree)`) : '?')}${entry?.group ? ' (group)' : ''}${entry?.disabled ? ' · disabled' : ''}${entry ? ` · ${entry.origin === 'official' ? 'official' : 'community'}` : ''}`)
    if (fiber) {
      lines.push(
        `fiber #${fiber.uid} · ${fiber.state}${fiber.since ? ` since ${fmtClock(fiber.since)}` : ''} · effects ${fiber.effects} · plugin ${fiber.plugin}`,
      )
      if (fiber.error) lines.push(`error: ${fiber.error}`)
    } else if (entry && entry.fiberUid === selfUid) {
      lines.push(`fiber #${selfUid} · active · this observer (excluded from its own counts)`)
    } else {
      lines.push('fiber: none (entry has not started)')
    }

    if (fiber?.transitions.length) {
      lines.push('')
      lines.push('recent transitions:')
      for (const step of fiber.transitions.slice(-6)) {
        lines.push(`  ${fmtClock(step.at)}  ${step.from} → ${step.to}`)
      }
    }

    if (fiber) {
      lines.push('')
      lines.push(`requires ${fiber.inject.length} service(s):`)
      if (!fiber.inject.length) lines.push('  none')
      for (const name of fiber.inject) {
        const satisfied = fiber.committed.includes(name)
        const impl = snap.services.find((service) => service.name === name)
        const provider = impl ? snap.fiberByUid.get(impl.providerUid) : undefined
        const who = impl ? ownerOf(snap, impl.providerUid) : 'no provider'
        lines.push(`  ${satisfied ? 'ok  ' : 'MISS'} ${name} ← ${who}`)
      }

      lines.push('')
      lines.push(`provides ${fiber.provided.length} service(s):`)
      if (!fiber.provided.length) lines.push('  none')
      for (const name of fiber.provided) {
        const impl = snap.services.find((service) => service.name === name && service.providerUid === fiber.uid)
        const consumers = impl ? impl.dependentUids.map((uid) => ownerOf(snap, uid)) : []
        const providers = snap.services.filter((service) => service.name === name).length
        const flag = providers <= 1 && consumers.length ? ' · sole provider' : ''
        lines.push(`  ${name} → ${consumers.length} consumer(s)${flag}${consumers.length ? `: ${consumers.slice(0, 6).join(', ')}` : ''}`)
      }

      const blastKey = entry ? entry.id : keyOfUid(snap, fiber.uid)
      const blast = impactOf(snap, blastKey)
      if (blast.transitive > 0) {
        lines.push('')
        lines.push(`blast radius: ${blast.transitive} plugin(s) lose a service if this stops (${blast.direct} direct)`)
      }
      const teardown = entry ? teardownByEntry.get(entry.id) : null
      if (teardown != null) {
        lines.push(`last teardown: ${teardown}ms${teardown > 2000 ? ' (slow)' : ''}`)
      }

      if (fiber.effectLabels && fiber.effectLabels.length) {
        const byKind = new Map()
        for (const label of fiber.effectLabels) {
          const kind = classifyEffect(label)
          byKind.set(kind, (byKind.get(kind) ?? 0) + 1)
        }
        const summary = [...byKind.entries()]
          .sort((left, right) => right[1] - left[1])
          .map(([kind, count]) => `${kind} ${count}`)
          .join(', ')
        const total = fiber.effectTotal ?? fiber.effectLabels.length
        lines.push('')
        lines.push(`registrations (${total}): ${summary}`)
        for (const label of fiber.effectLabels.slice(0, 8)) lines.push(`  ${label}`)
        if (total > 8) lines.push(`  … ${total - 8} more`)
      }

      const options = entry ? entryOptionsFor(entry.id) : null
      if (options && options.config !== undefined) {
        lines.push('')
        lines.push('config:')
        lines.push('  ' + oneLine(JSON.stringify(maskValue(options.config)), 600))
      }
      if (entry) {
        lines.push('')
        lines.push(`patch row: id=${(options && options.id) || entry.id} name=${(options && options.name) || entry.name}`)
      }
      if (fiber.errorStack) {
        lines.push('')
        lines.push('error stack:')
        for (const line of fiber.errorStack.split('\n').slice(0, 6)) lines.push(`  ${oneLine(line, 200)}`)
      }

      lines.push('')
      lines.push(`listens to ${fiber.listens.length} event(s):`)
      if (!fiber.listens.length) lines.push('  none')
      for (const name of fiber.listens.slice(0, 20)) {
        const event = snap.events.find((candidate) => candidate.name === name)
        const rate = event && event.rate ? ` @${event.rate}/s` : ''
        lines.push(`  ${name} — ${event?.dispatches ?? 0} dispatch(es)${rate}`)
      }

      const logs = fiber.logs
      lines.push('')
      lines.push(`log records: error ${logs?.error ?? 0}, warn ${logs?.warn ?? 0}, info ${logs?.info ?? 0}, debug ${logs?.debug ?? 0}`)
      if (logs?.last) lines.push(`last: [${logs.last.type}] ${logs.last.name}: ${oneLine(logs.last.text, 200)}`)

      const children = snap.fibers.filter((candidate) => candidate.parentUid === fiber.uid)
      if (children.length) {
        lines.push('')
        lines.push(`child fibers (${children.length}):`)
        for (const child of children.slice(0, 15)) {
          lines.push(`  #${child.uid} ${child.state.padEnd(10)} ${child.plugin}${child.missing.length ? ` (missing ${child.missing.join(', ')})` : ''}`)
        }
      }
    }
    return { text: lines.join('\n'), truncated: false }
  }

  function renderServices(snap, args) {
    const limit = Math.max(1, Math.min(200, Number(args.limit) || 25))
    const filter = typeof args.filter === 'string' && args.filter ? args.filter.toLowerCase() : null
    const rows = snap.services
      .filter((service) => (filter ? String(service.name).toLowerCase().includes(filter) : true))
      .sort((left, right) => right.dependentUids.length - left.dependentUids.length)
    const shown = rows.slice(0, limit)
    const lines = [`services ${rows.length} (limit ${limit}) · name — consumers — provider`, '']
    for (const service of shown) {
      const provider = snap.fiberByUid.get(service.providerUid)
      const labels = service.dependentUids.map((uid) => ownerOf(snap, uid))
      const orphan = service.dependentUids.length === 0 ? '  [no consumer]' : ''
      lines.push(`${service.name} — ${service.dependentUids.length}${orphan} — ${ownerOf(snap, service.providerUid)}`)
      if (labels.length) lines.push(`    ← ${labels.slice(0, 8).join(', ')}${labels.length > 8 ? ` +${labels.length - 8}` : ''}`)
    }
    if (rows.length > shown.length) lines.push(`… ${rows.length - shown.length} more; raise limit or use filter.`)
    return { text: lines.join('\n'), truncated: rows.length > shown.length }
  }

  function renderEvents(snap, args) {
    const limit = Math.max(1, Math.min(200, Number(args.limit) || 25))
    const filter = typeof args.filter === 'string' && args.filter ? args.filter.toLowerCase() : null
    const rows = snap.events
      .filter((event) => (filter ? event.name.toLowerCase().includes(filter) : true))
      .sort((left, right) => right.dispatches - left.dispatches || right.listeners.length - left.listeners.length)
    const shown = rows.slice(0, limit)
    const lines = [`events with listeners ${rows.length} (limit ${limit}) · name — dispatches — listeners`, '']
    for (const event of shown) {
      const owners = event.listeners.map((listener) => ownerOf(snap, listener.uid)).filter(Boolean)
      const last = event.lastAt ? ` · last ${fmtClock(event.lastAt)}` : ''
      const rate = event.rate ? ` · ${event.rate}/s` : ''
      lines.push(`${event.name} — ${event.dispatches} dispatch(es)${rate}${last} — ${event.listeners.length} listener(s)`)
      if (owners.length) lines.push(`    → ${[...new Set(owners)].slice(0, 8).join(', ')}`)
    }
    if (rows.length > shown.length) lines.push(`… ${rows.length - shown.length} more; raise limit or use filter.`)
    return { text: lines.join('\n'), truncated: rows.length > shown.length }
  }

  function renderErrors(snap, args) {
    const limit = Math.max(1, Math.min(100, Number(args.limit) || 20))
    const buffer = safe(() => ctx.logger.buffer || [], [])
    const rows = []
    for (const message of buffer) {
      if (!message || (message.type !== 'error' && message.type !== 'warn')) continue
      const fiber = safe(() => message.fiber?.deref?.(), undefined)
      const uid = fiber?.uid ?? null
      const owner = uid != null ? ownerOf(snap, uid) : '(no fiber)'
      rows.push({ at: message.ts, type: message.type, owner, name: message.name, text: oneLine(describeArgs(message.args), 300) })
    }
    rows.reverse()
    const shown = rows.slice(0, limit)
    const lines = [`recent warnings and errors ${rows.length} buffered (limit ${limit}), newest first`, '']
    if (!shown.length) lines.push('none')
    for (const row of shown) {
      const source = row.owner === row.name ? row.owner : `${row.owner} · ${row.name}`
      lines.push(`${fmtClock(row.at)} [${row.type}] ${source}: ${row.text}`)
    }
    if (rows.length > shown.length) lines.push(`… ${rows.length - shown.length} more; raise limit.`)
    return { text: lines.join('\n'), truncated: rows.length > shown.length }
  }

  function report(view, args = {}) {
    const snap = snapshot()
    let result
    if (view === 'plugins') result = renderPlugins(snap, args)
    else if (view === 'plugin') result = renderPlugin(snap, args)
    else if (view === 'services') result = renderServices(snap, args)
    else if (view === 'events') result = renderEvents(snap, args)
    else if (view === 'errors') result = renderErrors(snap, args)
    else result = { text: renderOverview(snap), truncated: false }

    if (result.text.length > MAX_TEXT) {
      result.text = result.text.slice(0, MAX_TEXT) + `\n… output clipped at ${MAX_TEXT} characters.`
      result.truncated = true
    }
    return result
  }

  // ---- UI projections: compact payloads for the browser tab ----

  /** Map a fiber uid to the key used in the graph. The observer itself is omitted. */
  function keyOfUid(snap, uid) {
    if (uid == null) return null
    if (uid === 0) return 'root'
    if (uid === selfUid) return null
    const fiber = snap.fiberByUid.get(uid)
    if (!fiber) return `#${uid}`
    return fiber.entryKnown && fiber.entryId ? fiber.entryId : `#${uid}`
  }

  /** How many fibers consume services provided by each provider uid. */
  function consumerIndex(snap) {
    const counts = new Map()
    for (const service of snap.services) {
      if (service.providerUid == null) continue
      counts.set(service.providerUid, (counts.get(service.providerUid) ?? 0) + service.dependentUids.length)
    }
    return counts
  }

  function resolveFocus(raw, snap) {
    const text = String(raw ?? '').trim()
    if (!text) {
      if (snap.entryIds.has('include:tools')) return 'include:tools'
      return snap.entries[0] ? snap.entries[0].id : null
    }
    if (snap.entryIds.has(text)) return text
    if (/^#?\d+$/.test(text)) {
      const key = keyOfUid(snap, Number(text.replace('#', '')))
      if (key) return key
    }
    const entry = snap.entries.find((candidate) => candidate.name === text || candidate.id === text)
    if (entry) return entry.id
    const fiber = snap.fibers.find((candidate) => candidate.entryId === text || candidate.plugin === text)
    if (fiber) return keyOfUid(snap, fiber.uid)
    return null
  }

  /** Bounded DFS cycle finder over the provider→consumer graph. */
  function findCycles(snap, limit = 4) {
    const graph = new Map()
    for (const service of snap.services) {
      const from = keyOfUid(snap, service.providerUid)
      if (!from) continue
      for (const uid of service.dependentUids) {
        const to = keyOfUid(snap, uid)
        if (!to || to === from) continue
        let list = graph.get(from)
        if (!list) {
          list = []
          graph.set(from, list)
        }
        if (!list.includes(to)) list.push(to)
      }
    }
    const cycles = []
    const found = new Set()
    const state = new Map()
    const stack = []
    let visits = 0
    const budget = 60000
    const walk = (node) => {
      if (cycles.length >= limit || visits > budget) return
      visits += 1
      state.set(node, 1)
      stack.push(node)
      for (const next of graph.get(node) ?? []) {
        if (cycles.length >= limit || visits > budget) break
        const seen = state.get(next) ?? 0
        if (seen === 1) {
          const start = stack.indexOf(next)
          if (start >= 0) {
            const path = stack.slice(start).concat(next)
            const key = path.slice().sort().join('|')
            if (!found.has(key)) {
              found.add(key)
              cycles.push(path)
            }
          }
          continue
        }
        if (seen === 0) walk(next)
      }
      stack.pop()
      state.set(node, 2)
    }
    for (const node of graph.keys()) {
      if (cycles.length >= limit) break
      if ((state.get(node) ?? 0) === 0) walk(node)
    }
    return cycles
  }

  let cycleCache = { rev: -1, paths: [] }

  function overview() {
    const snap = snapshot()
    const consumers = consumerIndex(snap)
    const ribbon = snap.entries.map((entry) => {
      const fiber = entry.fiberUid != null ? snap.fiberByUid.get(entry.fiberUid) : undefined
      const isSelf = entry.fiberUid != null && entry.fiberUid === selfUid
      return {
        k: entry.id,
        name: entry.name,
        origin: entry.origin,
        state: entry.disabled ? 'disabled' : isSelf ? 'active' : fiber ? fiber.state : 'not started',
        consumers: fiber ? consumers.get(fiber.uid) ?? 0 : 0,
        provides: fiber ? fiber.provided.length : 0,
        deps: fiber
          ? [fiber.inject.length - fiber.missing.length, fiber.inject.length]
          : [0, (entry.declared || []).length],
        warns: fiber ? (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0) : 0,
        listens: fiber ? fiber.listens.length : 0,
        restarts: fiber ? Math.max(0, fiber.transitions.filter((step) => step.to === 'active').length - 1) : 0,
        self: isSelf,
      }
    })

    // Fibers that never got a Loader row (preset-composed, plugin-spawned) are
    // absent from the entry ribbon; add the ones in an abnormal state so a
    // "1 pending" counter always has something to point at.
    const orphans = []
    for (const fiber of snap.fibers) {
      if (fiber.entryKnown || fiber.state === 'active') continue
      const key = keyOfUid(snap, fiber.uid)
      if (!key) continue
      orphans.push({
        k: key,
        name: fiber.entryId ? String(fiber.entryId).split(':').pop() : fiber.plugin,
        origin: null,
        state: fiber.state,
        consumers: consumers.get(fiber.uid) ?? 0,
        provides: fiber.provided.length,
        deps: [fiber.inject.length - fiber.missing.length, fiber.inject.length],
        warns: (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0),
        listens: fiber.listens.length,
        restarts: Math.max(0, fiber.transitions.filter((step) => step.to === 'active').length - 1),
        self: false,
        synthetic: true,
      })
      if (orphans.length >= 24) break
    }

    const problems = []
    for (const fiber of snap.fibers) {
      const key = keyOfUid(snap, fiber.uid)
      if (!key) continue
      if (fiber.state === 'failed') {
        problems.push({ k: key, kind: 'failed', title: fiber.entryId ?? fiber.plugin, detail: fiber.error ?? 'no captured error' })
      } else if (fiber.state === 'pending') {
        problems.push({
          k: key,
          kind: 'pending',
          title: fiber.entryId ?? fiber.plugin,
          detail: fiber.missing.length ? `missing ${fiber.missing.join(', ')}` : 'waiting for a service',
        })
      }
    }
    for (const fiber of snap.fibers) {
      const warns = (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0)
      if (!warns) continue
      const key = keyOfUid(snap, fiber.uid)
      if (!key) continue
      problems.push({ k: key, kind: 'warn', title: fiber.entryId ?? fiber.plugin, detail: `${warns} record(s) · ${fiber.logs?.last?.text ?? ''}` })
    }

    const health = snap.health
    const cyclePaths = cycleCache.rev === revision ? cycleCache.paths : findCycles(snap, 4)
    if (cycleCache.rev !== revision) cycleCache = { rev: revision, paths: cyclePaths }

    return {
      rev: revision,
      takenAt: snap.takenAt,
      observingMs: snap.takenAt - snap.bootAt,
      stats: {
        entries: snap.entries.length,
        enabled: snap.entries.filter((entry) => !entry.disabled).length,
        disabled: snap.entries.filter((entry) => entry.disabled).length,
        fibers: health.total,
        active: health.active,
        pending: health.pending,
        loading: health.loading,
        failed: health.failed,
        unloading: health.unloading,
        services: snap.services.length,
        events: snap.events.length,
        outside: snap.fibers.filter((fiber) => !fiber.entryKnown).length,
        official: snap.entries.filter((entry) => entry.origin === 'official').length,
        community: snap.entries.filter((entry) => entry.origin === 'community').length,
      },
      ribbon: ribbon.concat(orphans),
      problems,
      cycles: cyclePaths,
    }
  }

  /** One focus plugin plus its two-hop neighbourhood, with service-labelled edges. */
  function graph(args = {}) {
    const snap = snapshot()
    const consumers = consumerIndex(snap)
    const entryByKey = new Map(snap.entries.map((entry) => [entry.id, entry]))
    const fiberByKey = new Map()
    for (const fiber of snap.fibers) {
      const key = keyOfUid(snap, fiber.uid)
      if (key) fiberByKey.set(key, fiber)
    }

    function describe(key) {
      const entry = entryByKey.get(key)
      const fiber = fiberByKey.get(key)
      const base = {
        consumers: fiber ? consumers.get(fiber.uid) ?? 0 : 0,
        provides: fiber ? fiber.provided.length : 0,
        warns: fiber ? (fiber.logs?.error ?? 0) + (fiber.logs?.warn ?? 0) : 0,
        deps: fiber
          ? [fiber.inject.length - fiber.missing.length, fiber.inject.length]
          : [0, (entry ? (entry.declared || []).length : 0)],
      }
      if (entry) {
        const isSelf = entry.fiberUid != null && entry.fiberUid === selfUid
        return { k: key, label: entry.name, origin: entry.origin, kind: 'entry', state: entry.disabled ? 'disabled' : isSelf ? 'active' : fiber ? fiber.state : 'not started', ...base }
      }
      if (fiber) {
        const tail = fiber.entryId ? String(fiber.entryId).split(':').pop() : ''
        return { k: key, label: tail || fiber.plugin, origin: null, kind: 'fiber', state: fiber.state, ...base }
      }
      if (key === 'root') return { k: 'root', label: 'root fiber', kind: 'root', state: 'active', ...base }
      return null
    }

    const edgeMap = new Map()
    for (const service of snap.services) {
      const from = keyOfUid(snap, service.providerUid)
      if (!from) continue
      for (const uid of service.dependentUids) {
        const to = keyOfUid(snap, uid)
        if (!to || to === from) continue
        const id = `${from}\u0000${to}`
        let edge = edgeMap.get(id)
        if (!edge) {
          edge = { from, to, services: [] }
          edgeMap.set(id, edge)
        }
        if (!edge.services.includes(service.name)) edge.services.push(service.name)
      }
    }

    const adjacency = new Map()
    const link = (left, right) => {
      let set = adjacency.get(left)
      if (!set) {
        set = new Set()
        adjacency.set(left, set)
      }
      set.add(right)
    }
    for (const edge of edgeMap.values()) {
      link(edge.from, edge.to)
      link(edge.to, edge.from)
    }

    const degreeOf = (key) => {
      const neighbours = adjacency.get(key)
      return neighbours ? neighbours.size : 0
    }

    // Whole-plane mode: every plugin and every merged dependency edge at once.
    if (args.scope === 'all') {
      const keys = new Set(snap.entries.map((entry) => entry.id))
      for (const edge of edgeMap.values()) {
        keys.add(edge.from)
        keys.add(edge.to)
      }
      // A plugin that never started has no service edges, so it would vanish from
      // the graph exactly when the reader is looking for it.
      for (const fiber of snap.fibers) {
        if (fiber.state === 'active') continue
        const key = keyOfUid(snap, fiber.uid)
        if (key) keys.add(key)
      }
      const nodes = []
      for (const key of keys) {
        const info = describe(key)
        if (!info) continue
        nodes.push({ ...info, degree: degreeOf(key) })
      }
      nodes.sort((left, right) => right.degree - left.degree || left.k.localeCompare(right.k))
      const edges = []
      for (const edge of edgeMap.values()) {
        edges.push({ from: edge.from, to: edge.to, services: edge.services.slice(0, 4), n: edge.services.length })
      }
      edges.sort((left, right) => right.n - left.n)
      return {
        rev: revision,
        scope: 'all',
        focus: null,
        focusLabel: '',
        depth: 2,
        cap: 0,
        nodes,
        edges,
        hidden: 0,
        hiddenLayer2: 0,
        neighbours: 0,
        linked: nodes.filter((node) => node.degree > 0).length,
      }
    }

    const focus = resolveFocus(args.focus, snap)
    if (!focus) return { rev: revision, focus: null, nodes: [], edges: [], hidden: 0, focusLabel: '' }

    const cap = Math.max(4, Math.min(60, Number(args.limit) || 24))
    const depth = Number(args.depth) === 1 ? 1 : 2
    const rank = (key) => {
      const info = describe(key)
      if (!info) return [1, 0, key]
      // Named entries first: an anonymous fiber sitting in the ring is noise.
      return [info.kind === 'entry' ? 0 : 1, -(info.consumers + info.warns * 2), key]
    }
    const sorted = (keys) =>
      [...keys].sort((left, right) => {
        const a = rank(left)
        const b = rank(right)
        return a[0] - b[0] || a[1] - b[1] || a[2].localeCompare(b[2])
      })

    const layer1All = sorted(adjacency.get(focus) ?? [])
    const layer1 = layer1All.slice(0, cap)
    let layer2 = []
    let layer2All = []
    if (depth >= 2) {
      const seen = new Set([focus, ...layer1])
      const rest = []
      for (const key of layer1) {
        for (const next of adjacency.get(key) ?? []) {
          if (seen.has(next)) continue
          seen.add(next)
          rest.push(next)
        }
      }
      layer2All = sorted(rest)
      layer2 = layer2All.slice(0, cap)
    }

    const included = new Set([focus, ...layer1, ...layer2])
    const nodes = []
    const push = (key, layer) => {
      const info = describe(key)
      if (info) nodes.push({ ...info, layer })
    }
    push(focus, 0)
    layer1.forEach((key) => push(key, 1))
    layer2.forEach((key) => push(key, 2))

    const edges = []
    for (const edge of edgeMap.values()) {
      if (!included.has(edge.from) || !included.has(edge.to)) continue
      edges.push({ from: edge.from, to: edge.to, services: edge.services.slice(0, 6), n: edge.services.length })
    }
    edges.sort((left, right) => right.n - left.n)

    const focusNode = describe(focus)
    return {
      rev: revision,
      focus,
      focusLabel: focusNode ? focusNode.label : focus,
      depth,
      cap,
      nodes,
      edges,
      hidden: layer1All.length - layer1.length,
      hiddenLayer2: layer2All.length - layer2.length,
      neighbours: layer1All.length,
    }
  }

  /** One plugin's full text report, for the detail panel. */
  function detail(raw) {
    const snap = snapshot()
    const focus = resolveFocus(raw, snap)
    if (!focus) return { rev: revision, title: String(raw ?? ''), text: 'no matching plugin' }
    return { rev: revision, title: focus, text: renderPlugin(snap, { id: focus }).text }
  }

  /** Raw loader options for one entry id, read on demand. */
  function entryOptionsFor(id) {
    const loader = safe(() => ctx.get('loader', false), undefined)
    if (!loader || typeof loader.entries !== 'function') return null
    let found = null
    safe(() => {
      for (const candidate of loader.entries()) {
        if (candidate && safe(() => candidate.id) === id) {
          found = candidate.options
          break
        }
      }
    }, undefined)
    return found
  }

  /** Direct and transitive dependents of one node (blast radius). */
  function impactOf(snap, focus) {
    if (!focus) return { direct: 0, transitive: 0 }
    const dependents = new Map()
    for (const service of snap.services) {
      const from = keyOfUid(snap, service.providerUid)
      if (!from) continue
      let set = dependents.get(from)
      if (!set) {
        set = new Set()
        dependents.set(from, set)
      }
      for (const uid of service.dependentUids) {
        const to = keyOfUid(snap, uid)
        if (to && to !== from) set.add(to)
      }
    }
    const visited = new Set([focus])
    const queue = [focus]
    while (queue.length) {
      const current = queue.shift()
      for (const next of dependents.get(current) ?? []) {
        if (visited.has(next)) continue
        visited.add(next)
        queue.push(next)
      }
    }
    const directSet = dependents.get(focus)
    return { direct: directSet ? directSet.size : 0, transitive: Math.max(0, visited.size - 1) }
  }

  /** Structured projection of one node, for the inspector and the mind map. */
  function node(raw) {
    const snap = snapshot()
    const focus = resolveFocus(raw, snap)
    if (!focus) return { rev: revision, k: null }
    const entry = snap.entries.find((candidate) => candidate.id === focus)
    let fiber
    for (const candidate of snap.fibers) {
      if (keyOfUid(snap, candidate.uid) === focus) {
        fiber = candidate
        break
      }
    }

    const parentOf = (id) => {
      const parts = String(id).split(':')
      parts.pop()
      return parts.join(':')
    }
    const childEntries = entry
      ? snap.entries.filter((candidate) => candidate.id !== entry.id && candidate.id.startsWith(`${entry.id}:`))
      : []
    const siblings = entry
      ? snap.entries.filter((candidate) => candidate.id !== entry.id && parentOf(candidate.id) === parentOf(entry.id))
      : []

    const declaredDeps = entry && Array.isArray(entry.declared) ? entry.declared : []
    const deps = fiber
      ? fiber.inject.map((name) => {
          const impl = snap.services.find((service) => service.name === name)
          const provider = impl ? snap.fiberByUid.get(impl.providerUid) : undefined
          return {
            service: name,
            ok: fiber.committed.includes(name),
            provider: impl ? ownerOf(snap, impl.providerUid) : null,
            providerState: provider ? provider.state : null,
            providerK: impl ? keyOfUid(snap, impl.providerUid) : null,
            // Consuming a service nobody else uses means the provider serves you alone.
            soleConsumer: impl ? impl.dependentUids.length === 1 : false,
          }
        })
      : // No live fiber: fall back to the injects the config declares, so a
        // disabled plugin still shows what it would have wired.
        declaredDeps.map((name) => ({
          service: name,
          ok: false,
          provider: null,
          providerState: null,
          providerK: null,
          soleConsumer: false,
          declared: true,
        }))

    const provides = fiber
      ? fiber.provided.map((name) => {
          const impl = snap.services.find((service) => service.name === name && service.providerUid === fiber.uid)
          const providers = snap.services.filter((service) => service.name === name).length
          const consumers = impl
            ? impl.dependentUids.map((uid) => ({ k: keyOfUid(snap, uid), label: ownerOf(snap, uid) }))
            : []
          return {
            service: name,
            count: consumers.length,
            // One provider and many consumers means stopping this plugin breaks them.
            sole: providers <= 1,
            unused: consumers.length === 0,
            consumers: consumers.slice(0, 10),
          }
        })
      : []

    const listens = fiber
      ? fiber.listens.map((name) => {
          const event = snap.events.find((candidate) => candidate.name === name)
          return {
            event: name,
            dispatches: event ? event.dispatches : 0,
            rate: event ? event.rate || 0 : 0,
            listeners: event ? event.listeners.length : 0,
          }
        })
      : []

    const children = fiber
      ? snap.fibers
          .filter((candidate) => candidate.parentUid === fiber.uid)
          .map((candidate) => ({
            k: keyOfUid(snap, candidate.uid),
            uid: candidate.uid,
            state: candidate.state,
            label: candidate.plugin,
            missing: candidate.missing,
          }))
      : []

    const isSelf = !!entry && entry.fiberUid != null && entry.fiberUid === selfUid
    const state = entry
      ? entry.disabled
        ? 'disabled'
        : isSelf
          ? 'active'
          : fiber
            ? fiber.state
            : 'not started'
      : fiber
        ? fiber.state
        : 'unknown'

    // ---- blast radius: who loses a service (transitively) if this stops ----
    const impact = impactOf(snap, focus)

    // ---- developer extras: config, patch row, effect inventory, timing ----
    const entryOptions = entry ? entryOptionsFor(entry.id) : null

    const config = entryOptions && entryOptions.config !== undefined ? maskValue(entryOptions.config) : null
    const patch = entry
      ? {
          id: (entryOptions && entryOptions.id) || entry.id,
          name: (entryOptions && entryOptions.name) || entry.name,
          inject: entryOptions && entryOptions.inject ? maskValue(entryOptions.inject) : null,
          disabled: entryOptions && entryOptions.disabled ? true : null,
          config,
        }
      : null

    const effectGroups = []
    if (fiber && fiber.effectLabels) {
      const byKind = new Map()
      for (const label of fiber.effectLabels) {
        const kind = classifyEffect(label)
        let list = byKind.get(kind)
        if (!list) {
          list = []
          byKind.set(kind, list)
        }
        list.push(label)
      }
      for (const [kind, labels] of byKind) effectGroups.push({ kind, count: labels.length, labels: labels.slice(0, 8) })
      effectGroups.sort((left, right) => right.count - left.count)
    }

    const transitions = fiber ? fiber.transitions : []
    const loads = transitions.filter((step) => step.to === 'active').length
    const timing = {
      bootAt: processStart,
      now: Date.now(),
      observingMs: Date.now() - bootAt,
      stateSinceMs: fiber && fiber.since ? Date.now() - fiber.since : null,
      loads,
      restarts: Math.max(0, loads - 1),
      observedMs: transitions.length ? Date.now() - transitions[0].at : null,
      hiddenEffects: fiber ? Math.max(0, (fiber.effectTotal || 0) - (fiber.effectLabels || []).length) : 0,
      // Last observed unloading → disposed duration for this entry, if any.
      teardownMs: entry ? teardownByEntry.get(entry.id) ?? null : null,
    }

    return {
      rev: revision,
      k: focus,
      id: entry ? entry.id : fiber ? fiber.entryId ?? focus : focus,
      label: entry ? entry.name : fiber ? fiber.plugin : focus,
      kind: entry ? 'entry' : fiber ? 'fiber' : 'root',
      state,
      origin: entry ? entry.origin : null,
      self: isSelf,
      entry: entry
        ? {
            id: entry.id,
            module: entry.name,
            origin: entry.origin,
            disabled: entry.disabled,
            group: entry.group,
            hasFiber: entry.fiberUid != null,
            childEntries: childEntries.length,
          }
        : null,
      fiber: fiber
        ? {
            uid: fiber.uid,
            name: fiber.name,
            plugin: fiber.plugin,
            parentUid: fiber.parentUid,
            effects: fiber.effectLabels,
            effectCount: fiber.effects,
            since: fiber.since,
            error: fiber.error,
          }
        : null,
      deps,
      provides,
      listens,
      impact,
      effectGroups,
      config,
      patch,
      configNormalized: fiber ? fiber.configNormalized ?? null : null,
      timing,
      errorStack: fiber ? fiber.errorStack ?? null : null,
      logs: fiber ? fiber.logs ?? null : null,
      transitions: fiber ? fiber.transitions : [],
      children,
      siblings: siblings.slice(0, 12).map((candidate) => ({ k: candidate.id, label: candidate.name, state: candidate.disabled ? 'disabled' : 'active' })),
      childEntries: childEntries.slice(0, 12).map((candidate) => ({
        k: candidate.id,
        label: candidate.name,
        state: candidate.disabled ? 'disabled' : candidate.fiberUid != null ? 'active' : 'not started',
      })),
    }
  }

  function currentRev() {
    return revision
  }

  return { observe, snapshot, report, selfUid, overview, graph, detail, node, subscribe, dispose, currentRev }
}

/** Cordis plugin name. */
export const name = 'cordis-composition'

/** Services this plugin needs to run. */
export const inject = ['tools']

/**
 * Register the composition collector, its service, and the Agent tool.
 * @param ctx - the plugin context.
 */
export function apply(ctx) {
  const collector = createCollector(ctx)
  collector.observe()
  ctx.effect(() => () => collector.dispose(), 'cordis-composition:dispose')

  ctx.provide('cordisComposition', {
    snapshot: () => collector.snapshot(),
    report: (view, args) => collector.report(view, args),
    overview: () => collector.overview(),
    graph: (args) => collector.graph(args),
    detail: (focus) => collector.detail(focus),
    node: (focus) => collector.node(focus),
  })

  // ---- read-only browser surface for the Plugins page tab ----
  const webServer = safe(() => ctx.get('webServer', false), undefined)
  if (webServer && typeof webServer.register === 'function') {
    const streams = new Set()

    const handler = async (req, res) => {
      try {
        if (!sameOrigin(req)) return sendJson(res, 403, { error: 'forbidden origin' })
        const method = req.method ?? 'GET'
        if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { error: 'read-only surface' })
        const url = new URL(req.url ?? '/', 'http://127.0.0.1')
        const path = url.pathname.replace(/\/+$/, '')
        if (path === '/cordis/api/overview') return sendJson(res, 200, collector.overview())
        if (path === '/cordis/api/graph') {
          return sendJson(res, 200, collector.graph({
            scope: url.searchParams.get('scope'),
            focus: url.searchParams.get('focus'),
            depth: url.searchParams.get('depth'),
            limit: url.searchParams.get('limit'),
          }))
        }
        if (path === '/cordis/api/plugin') return sendJson(res, 200, collector.detail(url.searchParams.get('focus')))
        if (path === '/cordis/api/node') return sendJson(res, 200, collector.node(url.searchParams.get('focus')))
        if (path === '/cordis/api/stream') {
          if (streams.size >= 6) return sendJson(res, 429, { error: 'too many streams' })
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-cache, no-transform',
            connection: 'keep-alive',
            'x-accel-buffering': 'no',
            'x-content-type-options': 'nosniff',
          })
          res.write('retry: 2000\n\n')
          res.write(`data: ${JSON.stringify({ rev: collector.currentRev(), at: Date.now() })}\n\n`)
          streams.add(res)
          const release = () => streams.delete(res)
          req.on('close', release)
          res.on('close', release)
          res.on('error', release)
          return
        }
        return sendJson(res, 404, { error: 'not found' })
      } catch {
        if (!res.headersSent) sendJson(res, 500, { error: 'internal error' })
        else res.destroy()
      }
    }

    ctx.effect(() => {
      const dispose = webServer.register({ kind: 'prefix', path: '/cordis', handler })
      return () => {
        dispose()
        for (const stream of streams) {
          try {
            stream.end()
          } catch {
            // Already closed; nothing to release.
          }
        }
        streams.clear()
      }
    }, 'cordis-composition:routes')

    ctx.effect(() => {
      const unsubscribe = collector.subscribe((rev) => {
        const frame = `data: ${JSON.stringify({ rev, at: Date.now() })}\n\n`
        for (const stream of [...streams]) {
          if (stream.writableEnded || stream.destroyed) {
            streams.delete(stream)
            continue
          }
          if (stream.writableLength > 1_000_000) {
            streams.delete(stream)
            stream.destroy()
            continue
          }
          try {
            stream.write(frame)
          } catch {
            streams.delete(stream)
          }
        }
      })
      const heartbeat = setInterval(() => {
        for (const stream of [...streams]) {
          if (stream.writableEnded || stream.destroyed) {
            streams.delete(stream)
            continue
          }
          try {
            stream.write(': ping\n\n')
          } catch {
            streams.delete(stream)
          }
        }
      }, 15000)
      return () => {
        unsubscribe()
        clearInterval(heartbeat)
      }
    }, 'cordis-composition:streams')
  }

  const views = ['overview', 'plugins', 'plugin', 'services', 'events', 'errors']
  const states = ['active', 'pending', 'loading', 'failed', 'unloading']

  ctx.tools.register({
    name: 'describe_composition',
    description:
      'Read the running Cordis composition that this Harness is built from: every plugin entry, its fiber lifecycle state, the services it requires and provides, and event-bus traffic. Read-only; nothing here can start, stop, or configure a plugin.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        view: {
          type: 'string',
          enum: views,
          description:
            'overview: health summary, failures, pending reasons, hot services and events. plugins: table of entries with state, dependency counts, listener counts. plugin: one entry or fiber in full, including why it is pending. services: providers and their consumers, plus services nobody consumes. events: listener tables with dispatch counts. errors: buffered warnings and errors attributed to plugins.',
        },
        id: {
          type: 'string',
          description: 'view=plugin only: an entry id such as include:llm, a package name, or #<fiber uid>.',
        },
        state: {
          type: 'string',
          enum: states,
          description: 'view=plugins only: keep rows in this lifecycle state.',
        },
        origin: {
          type: 'string',
          enum: ['official', 'community'],
          description:
            'view=plugins only: official means the module ships with the dsh installation, community means it was added to this profile.',
        },
        filter: {
          type: 'string',
          description: 'Case-insensitive substring over entry id, package name, service name, or event name.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 200,
          description: 'Maximum rows to return; defaults to 25.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string', description: 'The rendered report.' },
          truncated: { type: 'boolean', description: 'True when rows or characters were cut.' },
        },
        required: ['text'],
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
    },
    async execute(args, exec) {
      const view = typeof args?.view === 'string' ? args.view : 'overview'
      const result = collector.report(views.includes(view) ? view : 'overview', args ?? {})
      if (exec?.signal?.aborted) throw new Error('aborted')
      return { text: result.text, truncated: !!result.truncated }
    },
  })
}
