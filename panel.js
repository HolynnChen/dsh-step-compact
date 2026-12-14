// A single exact, owner-only DSH Connection route. It speaks Connection's unary
// envelope so the desktop and browser clients both use their own transport.
import { validBackup, validReasoningEffort } from './routes.js'
import { validRequest, steps } from './steps.js'

export const endpoint = 'local-step-compact'
const json = body => Response.json(body, { headers: { 'cache-control': 'no-store' } })
const record = v => !!v && typeof v === 'object' && !Array.isArray(v)
const exact = (v, keys) => record(v) && Object.keys(v).every(k => keys.includes(k))
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 512 && !/[\x00-\x1f/\\]/.test(id) && id !== '.' && id !== '..'

// Turn a projection change or a non-log change (settings, request size, outcome)
// into a wake-up. No repeated history reads or agent activation while idle.
export class Changes {
  constructor() {
    this.pending = new Map()
    this.revisions = new WeakMap()
    this.serial = 0
    this.closed = false
  }
  revision(session) { return this.revisions.get(session) ?? 0 }
  notify(session) {
    this.revisions.set(session, ++this.serial)
    for (const finish of this.pending.get(session.id) ?? []) finish(true)
  }
  wait(id, signal, timeout = 25000) {
    if (signal.aborted || this.closed) return Promise.resolve(false)
    return new Promise(resolve => {
      const group = this.pending.get(id) ?? new Set()
      const finish = changed => {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
        group.delete(finish)
        if (!group.size) this.pending.delete(id)
        resolve(changed)
      }
      const abort = () => finish(false)
      const timer = setTimeout(abort, timeout)
      this.pending.set(id, group)
      group.add(finish)
      signal.addEventListener('abort', abort, { once: true })
    })
  }
  stop() {
    this.closed = true
    for (const group of this.pending.values()) for (const finish of group) finish(false)
  }
}

async function readDormant(query, service, id, signal) {
  const read = (session, values) => {
    if (session.header.origin === 'subagent' || session.id !== id) return null
    return { ...service.snapshot(session, undefined, values), revision: 0,
      reasoning: { selection: null, available: false, efforts: [] } }
  }
  if (typeof query.inspectSession === 'function') return query.inspectSession(id, session => read(session), signal)
  const observation = await query.observeSession(id, { signal })
  try {
    const { header, projections } = observation
    if (signal.aborted || service.closed) return null
    if (!projections?.values?.[steps.key] || projections.meta?.[steps.key]?.error) throw Error('Step metrics unavailable')
    return read({ id: header.id, header }, projections.values)
  } finally {
    observation[Symbol.dispose]()
  }
}

export function installPanel(ctx, service) {
  const { changes } = service
  ctx.sessionProjections.onChanged((session, key) => {
    if (key === steps.key) {
      if (service.holds.has(session)) {
        const state = service.projection.stateOf(session)
        if (state.compacted >= service.holds.get(session).total && !service.active.has(session)) service.clearHold(session)
      }
      changes.notify(session)
    }
  })
  ctx.on('agent/created', ({ agent }) => { changes.notify(agent.session) })
  ctx.on('agent-preset/selected', id => {
    const agent = ctx.agents.get(id)
    if (agent) changes.notify(agent.session)
  })
  ctx.on('session/event', (session, event) => {
    if (event.type === 'model/selection' || event.type === 'request/header') changes.notify(session)
  })
  ctx.on('llm/models-updated', provider => {
    for (const agent of ctx.agents.list()) if (service.selection(agent)?.provider === provider) changes.notify(agent.session)
  })
  ctx.on('llm/adapters-updated', () => {
    for (const agent of ctx.agents.list()) changes.notify(agent.session)
  })
  ctx.connection.fetch.register({
    path: `/api/${endpoint}`, methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      let packet
      try {
        if (request.method !== 'POST' || request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw Error()
        const body = await request.text()
        if (body.length > 4096) throw Error()
        packet = JSON.parse(body)
        if (packet?.method !== endpoint || packet.type !== 'client-request' || typeof packet.rpcId !== 'string') throw Error()
      } catch { return new Response(null, { status: 400 }) }
      const respond = result => json({ type: 'server-response', rpcId: packet.rpcId, result })
      const reject = (code, details = {}) => respond({ ok: false, error: { code, message: code, details } })
      const accept = value => respond({ ok: true, value })
      const payload = packet.payload
      if (!exact(payload, ['sessionId', 'req', 'after', 'createdAt', 'expected', 'review', 'children', 'backup', 'reasoningEffort', 'hold'])) return reject('invalid')
      const { sessionId: id, req, after, createdAt, expected, review, children, backup, reasoningEffort, hold } = payload
      const retry = req?.action === 'retry' && exact(req, ['action']) && typeof hold === 'string' && hold.length === 36
      if ((hold !== undefined && !retry) || (retry && (review !== undefined || children !== undefined || backup !== undefined || reasoningEffort !== undefined))) return reject('invalid')
      if (backup !== undefined && (['off', 'status'].includes(req?.action) || backup !== null && !validBackup(backup))) return reject('backupInvalid')
      if (reasoningEffort !== undefined && (['off', 'status'].includes(req?.action) || reasoningEffort !== null && !validReasoningEffort(reasoningEffort))) return reject('reasoningInvalid')
      if (!validId(id) || (!retry && !validRequest(req)) || req.action === 'help' || (after !== undefined &&
          (req.action !== 'status' || !Number.isSafeInteger(after) || after < 0))) return reject('invalid')
      if (expected !== undefined && (req.action === 'status' || typeof expected !== 'string' || expected.length > 1024)) return reject('invalid')
      if (review !== undefined && (!req.steps || typeof review !== 'string' || review.length !== 36)) return reject('invalid')
      if (children !== undefined && (typeof children !== 'boolean' || ['off', 'status'].includes(req.action))) return reject('invalid')
      const signal = request.signal
      try {
        if (service.closed || signal.aborted) return reject('cancelled')
        const current = ctx.agents.get(id)
        if (current?.session.header.origin === 'subagent') return reject('session')
        if (req.action !== 'status') {
          if (!Number.isSafeInteger(createdAt) || createdAt < 0) return reject('session')
          if (retry && !current) return reject('expired')
          const { agent } = current ? { agent: current } : await ctx.sessionController.resolveAgent(id)
          if (!agent || agent.session.id !== id || agent.session.header.createdAt !== createdAt ||
              agent.session.header.origin === 'subagent' || agent !== ctx.agents.get(id)) return reject('session')
          if (retry) {
            if (expected !== undefined && expected !== service.snapshot(agent.session, agent).ruleKey) return reject('conflict')
            if (!service.retry(agent, hold)) return reject('expired')
            return accept(await service.panelSnapshot(agent.session, agent, signal))
          }
          const result = await service.request(agent, req, signal, { expected, review, children, backup, reasoningEffort })
          if (result.kind === 'error') return reject(result.code ?? 'saveError', result.details)
          return accept(await service.panelSnapshot(agent.session, agent, signal))
        }
        // Subscribe synchronously with the revision check. A slow or background
        // page cannot lose a revision between two reads. Cold sessions stay cold.
        if (after !== undefined && (current ? changes.revision(current.session) : 0) === after &&
            (!current || current.session.header.createdAt === createdAt)) {
          const changed = await changes.wait(id, signal)
          if (!changed) return accept(null)
        }
        if (service.closed || signal.aborted) return reject('cancelled')
        const live = ctx.agents.get(id)
        if (live) return live.session.header.origin === 'subagent' ? reject('session') : accept(await service.panelSnapshot(live.session, live, signal))
        const value = await readDormant(ctx.sessionQuery, service, id, signal)
        if (service.closed || signal.aborted) return reject('cancelled')
        const promoted = ctx.agents.get(id)
        if (promoted?.session.header.origin === 'subagent') return reject('session')
        if (promoted) return accept(await service.panelSnapshot(promoted.session, promoted, signal))
        return value ? accept(value) : reject('session')
      } catch { return reject(signal.aborted ? 'cancelled' : 'readError') }
    },
  })
}
