import { setTimeout as delay } from 'node:timers/promises'

const retryDelays = [1000, 2000, 4000]

// A per-call receiver for BasicCompactionEngine's summarize hook. Native range
// selection, replay, validation and commit stay in DSH. Never patch shared services.
export function validBackup(x) {
  return !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === 2 &&
    typeof x.provider === 'string' && /^[\w.-]{1,96}$/.test(x.provider) &&
    typeof x.model === 'string' && /^[^\s\x00-\x1f\x7f]{1,180}$/.test(x.model)
}
export function failureKind(error) {
  const msg = [error, error?.cause, error?.cause?.cause].map(e => e?.message ?? e?.failure?.message ?? '').join(' ')
  if (/session_turn_limit_exceeded|reached 100 model turns/i.test(msg)) return 'limit'
  if (/reasoning[_ .-]?effort/i.test(msg)) return 'effort'
  return ['busy','cancelled','changed','commit','persistence'].includes(error?.code) ? error.code : 'summary'
}
export function validReasoningEffort(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128 && !/[\x00-\x1f\x7f]/.test(value)
}

export async function reasoningInfo(llm, selection, signal) {
  const selected = selection && typeof selection.provider === 'string' && typeof selection.model === 'string'
    ? { provider: selection.provider, model: selection.model,
      reasoningEffort: validReasoningEffort(selection.reasoningEffort) ? selection.reasoningEffort : null }
    : null
  const empty = { selection: selected, available: false, efforts: [] }
  if (!selected || !llm?.resolveModelInfo) return empty
  try {
    const info = await llm.resolveModelInfo(selected.provider, selected.model, signal)
    signal?.throwIfAborted()
    return { ...empty, available: true,
      efforts: (info.reasoning?.efforts ?? []).filter(e => validReasoningEffort(e?.id))
        .map(e => ({ id: e.id, name: typeof e.name === 'string' && e.name ? e.name : e.id })) }
  } catch (error) {
    if (signal?.aborted) throw error
    return empty
  }
}

function unsupportedEffort(effort, provider, model) {
  const error = new Error(`Unsupported reasoning effort "${effort}" for ${provider}/${model}`)
  error.code = 'UNSUPPORTED_REASONING_EFFORT'
  return error
}

export async function compatible(llm, options, preference = {}) {
  if (options.purpose !== 'compaction') return options
  const manual = preference.reasoningEffort
  if (manual !== undefined && manual !== null && !validReasoningEffort(manual)) {
    throw unsupportedEffort(manual, options.provider, options.model)
  }
  if (!llm?.resolveModelInfo) {
    if (manual) throw unsupportedEffort(manual, options.provider, options.model)
    return options
  }
  const { provider, model, signal } = options
  const info = await llm.resolveModelInfo(provider, model, signal)
  signal?.throwIfAborted()
  const levels = info.reasoning?.efforts ?? []
  const supports = effort => !!effort && levels.some(e => e.id === effort)
  if (manual) {
    if (!supports(manual)) throw unsupportedEffort(manual, provider, model)
    return { ...options, reasoningEffort: manual }
  }
  const selected = preference.selection?.reasoningEffort
  if (supports(selected)) return { ...options, reasoningEffort: selected }
  // Keep an explicit summarizer setting. Auto-selection is only needed when no
  // request effort was supplied, and must use a level this exact route advertises.
  if (options.reasoningEffort) return options
  const fallback = info.reasoning?.defaultEffort
  if (supports(fallback) && !['off', 'none'].includes(fallback)) {
    return { ...options, reasoningEffort: fallback }
  }
  if (supports('low')) return { ...options, reasoningEffort: 'low' }
  return options
}

export function scheduledEngine(engine, backup, current, preference = () => ({})) {
  if (typeof engine.summarize !== 'function' || !engine.ctx?.get?.('llm') || !Array.isArray(engine.config?.modelPolicies)) return engine
  const llm = engine.ctx.get('llm')
  const local = Object.create(engine)
  Object.defineProperty(local, 'summarize', { value: async (input, agent, signal) => {
    let primary
    const attempt = async route => {
      signal?.throwIfAborted()
      const receiver = Object.create(engine)
      const context = {}
      Object.defineProperty(context, 'llm', { value: { stream(options) {
        if (options.purpose !== 'compaction' || options.sessionId !== agent.session.id) throw Error('Unexpected compaction request')
        if (!route) primary = { provider: options.provider, model: options.model }
        return (async function* () {
          const request = await compatible(llm, options, preference())
          signal?.throwIfAborted()
          if (route && !current()) throw Error('Backup disabled')
          yield* llm.stream(request)
        })()
      } } })
      Object.defineProperty(receiver, 'ctx', { value: context })
      if (route) {
        const fields = { summarizationProvider: route.provider, summarizationModel: route.model }
        Object.defineProperty(receiver, 'config', { value: { ...engine.config, ...fields,
          modelPolicies: engine.config.modelPolicies.map(p => ({ ...p, ...fields })) } })
      }
      return engine.summarize.call(receiver, input, agent, signal)
    }
    for (let i = 0; ; i++) {
      primary = undefined
      try { return await attempt(null) } catch (e) {
        if (!primary || signal?.aborted || e?.name === 'AbortError' ||
            ['ABORTED','cancelled','IMAGE_OFFLOAD_REQUIRED'].includes(e?.code) || !current()) throw e
        if (i === retryDelays.length) {
          if (!backup || (primary.provider === backup.provider && primary.model === backup.model)) throw e
          return attempt(backup)
        }
        await delay(retryDelays[i], undefined, { signal })
        if (!current()) throw e
      }
    }
  } })
  return local
}
