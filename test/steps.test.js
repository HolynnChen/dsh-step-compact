import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { apply } from '../index.js'
import { steps, spec, metricsSpec, historyRange, schedule } from '../steps.js'
import { endpoint } from '../panel.js'

async function harness(records = new Map(), totals = new Map()) {
  const listeners = {}, calls = [], logs = [], agents = new Map()
  agents.list = () => [...agents.values()]
  const rootOf = agent => {
    if (!agent?.session) return undefined
    if (agent.session.header.origin !== 'subagent') return agents.get(agent.id) === agent ? agent : undefined
    const seen = new Set()
    let current = agent
    while (current?.session?.header?.origin === 'subagent') {
      if (seen.has(current)) return undefined
      seen.add(current)
      const parentId = current.session.header.parentSession
      if (typeof parentId !== 'string') return undefined
      current = agents.get(parentId)
      if (!current) return undefined
    }
    if (!current || seen.has(current) || current.session.header.origin === 'subagent') return undefined
    return agents.get(current.id) === current ? current : undefined
  }
  const outcomes = {
    get: key => totals.get(key),
    async put(key, row) { totals.set(key, structuredClone(metricsSpec.tables.outcomes.valueSchema.parse(row))) },
  }
  const table = {
    get: key => records.get(key),
    async put(key, rule) { records.set(key, structuredClone(spec.tables.rules.valueSchema.parse(rule))) },
    async delete(key) { return records.delete(key) },
  }
  const engine = {
    async compactRegion(start, end, agent, signal) { return call('region', agent, signal, [start, end]) },
    async compactNow(agent, signal) { return call('idle', agent, signal, []) },
  }
  async function call(kind, agent, signal, range) {
    calls.push({ kind, id: agent.session.id, total: agent.session.state.total, range })
    if (host.attempt) return host.attempt(agent, signal)
    agent.emit('compaction/end', {})
    return { endSeq: agent.session.seq - 1 }
  }
  const host = {
    calls, records, logs, table, engine, totals, outcomes, listeners, agents,
    subagents: { rootOf },
    storageDomain: { async open(d) {
      if (d === metricsSpec) return { table: () => outcomes, async close() {} }
      assert.equal(d, spec)
      return { table: () => table, async close() { host.closed = true } }
    } },
    get: name => name === 'agentPresets' ? { serviceFor: (a, key) => key === 'compaction' && a.preset ? a.preset : undefined } : name === 'compaction' ? host.fallback : host[name],
    sessionProjections: { async register(def) { assert.equal(def, steps); return { stateOf: s => s.state } }, onChanged(fn) { host.changed = fn } },
    inject(_keys, fn) { fn(host) },
    connection: { fetch: { register(route) { host.route = route } } },
    sessionQuery: { async inspectSession(_id, read) { return read(host.cold) } },
    sessionController: { async resolveAgent() { return { error: 'missing' } } },
    async rpc(payload, signal) {
      const packet = { type: 'client-request', method: endpoint, rpcId: 't', payload }
      const response = await host.route.fetch(new Request('http://offline/api/' + endpoint, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(packet), signal,
      }))
      const result = await response.json()
      assert.equal(result.rpcId, packet.rpcId)
      return result.result
    },
    on(name, f) { listeners[name] = f },
    effect(f) { host.dispose = f() },
    commands: { register(def) { host.command = def } }, tools: { register(def) { host.tool = def } },
    logger: { warn: text => logs.push(text) },
  }
  await apply(host)
  host.make = (id = 'a', header = {}, inherited = 0) => {
    const h = { id, createdAt: 5, ...header }
    const s = { id, header: h, surface: { nodes: [], contentGeneration: 0 }, seq: 0, state: steps.init(h, inherited),
      messages: [], deriveMessages() { return this.messages } }
    const a = {
      id, session: s, status: 'running', preset: engine, modelSelection: undefined,
      model: { current: () => a.modelSelection },
      panel: (req = { action: 'status' }, rest = {}, signal) => host.rpc({ sessionId: id, createdAt: h.createdAt, req, ...rest }, signal),
      emit(type, data, surfaceOp) {
        const seq = s.seq++
        if (surfaceOp === 'append') s.surface.nodes.push(seq)
        if (surfaceOp === 'append' && type === 'assistant/message') s.messages.push({ role: 'assistant' })
        const old = s.state
        s.state = steps.apply(s.state, { type, seq, data, surfaceOp })
        if (s.state !== old) host.changed(s, steps.key, steps.wire.view(s.state), seq)
        return seq
      },
      step(step, turn = 1, tools = 0) {
        const pos = { turn, step }
        if (step === 1) a.emit('turn/start', { turn })
        a.emit('step/start', pos)
        if (!s.surface.nodes.length) a.emit('system/message', pos, 'append')
        if (step === 1) a.emit('user/message', {}, 'append')
        const reply = a.emit('assistant/message', pos, 'append')
        for (let i = 0; i < tools; i++) {
          a.emit('tool/call', pos)
          a.emit('tool/result', pos, 'append')
        }
        a.emit('step/end', pos)
        return reply
      },
      command: (rawInput = '') => host.command.handler({ agent: a, rawInput, signal: new AbortController().signal }),
      tool: args => host.tool.execute(args, { agent: a, signal: new AbortController().signal }),
      pre: (next = async () => ({ kind: 'enter', messages: [] }), signal = new AbortController().signal) => {
        a.status = 'running'
        return listeners['agent/pre-step']({ agent: a, signal }, next)
      },
      async idle() {
        a.status = 'idle'
        listeners['agent/status']({ agent: a, status: 'idle' })
        await tick()
      },
      dispose() { listeners['agent/disposed']({ agent: a }) },
    }
    agents.set(id, a)
    return a
  }
  return host
}

test('disabled by default; other sessions, reused ids and child agents cannot inherit rules', async () => {
  const h = await harness(), a = h.make(), b = h.make('b'), child = h.make('x', { origin: 'subagent' })
  assert.match((await a.command()).text, /未开启/)
  await a.command('1')
  for (const x of [b, child, h.make('a', { createdAt: 6 })]) { x.step(1); await x.pre(); await x.idle() }
  assert.equal((await child.command('1')).kind, 'error')
  await assert.rejects(child.tool({ action: 'every', steps: 1 }))
  assert.equal(h.calls.length, 0)
  assert.equal(h.records.size, 1)
})

test('long task: step 20 and 40 in the same turn, parallel tools count only once', async () => {
  const h = await harness(), a = h.make()
  await a.command('20')
  for (let i = 1; i <= 41; i++) {
    a.step(i, 1, 5)
    await a.pre()
  }
  assert.deepEqual(h.calls.map(c => [c.kind, c.total]), [['region', 20], ['region', 40]])
  assert.equal(a.session.state.total, 41)
  assert.match((await a.command('status')).text, /还差 19 步/)
})

test('cross-turn count and idle trigger, even when there is no next model call', async () => {
  const h = await harness(), a = h.make()
  await a.command('every 3')
  for (let turn = 1; turn <= 6; turn++) {
    a.step(1, turn)
    a.emit('turn/end', { turn, reason: { kind: 'completed' } })
    await a.idle(); await a.idle(); await a.pre()
  }
  assert.deepEqual(h.calls.map(c => [c.kind, c.total]), [['idle', 3], ['idle', 6]])
})

test('per-turn threshold, setting after a target does not retroactively trigger it', async () => {
  const h = await harness(), a = h.make()
  a.step(1); a.step(2)
  await a.command('turn 2'); await a.pre(); a.step(3); await a.idle()
  for (let turn = 2; turn < 5; turn++) {
    for (let i = 1; i <= 5; i++) { a.step(i, turn, 2); await a.pre() }
    await a.idle()
  }
  assert.deepEqual(h.calls.map(c => c.total), [5, 10, 15])
})

test('once and at use a relative and an absolute target, and finish after success', async () => {
  for (const rule of ['at 4', 'once 2']) {
    const h = await harness(), a = h.make()
    a.step(1); a.step(2)
    assert.equal((await a.command('at 2')).kind, 'error')
    await a.command(rule); a.step(3); a.emit('compaction/end', {}); await a.pre()
    for (let i = 4; i <= 7; i++) { a.step(i); await a.pre() }
    assert.deepEqual(h.calls.map(c => c.total), [4])
    assert.match((await a.command()).text, /已完成/)
  }
})

test('replay after restart, checkpoint schema, own steps only, no duplicate trigger', async () => {
  const h = await harness(), a = h.make('main')
  await a.command('2')
  a.step(1); await a.pre(); a.step(2); await a.pre(); a.step(3)
  const checkpoint = structuredClone(a.session.state)
  await h.dispose()
  const r = await harness(h.records), b = r.make('main')
  b.session.state = steps.stateSchema.parse(checkpoint)
  b.session.surface.nodes = [...a.session.surface.nodes]; b.session.seq = a.session.seq
  await b.pre(); b.step(4); await b.pre()
  assert.deepEqual(r.calls.map(c => c.total), [4])
  const fork = r.make('fork', {}, 6)
  fork.step(1); assert.equal(fork.session.state.total, 0)
  fork.step(1, 2); assert.equal(fork.session.state.total, 1)
  assert.throws(() => steps.stateSchema.parse({ ...checkpoint, total: -1 }))
  assert.throws(() => spec.tables.rules.valueSchema.parse({ mode: 'every', n: 0 }))
})

test('ignore retry attempts, interrupted assistant, spurious ends and duplicate events', async () => {
  const h = await harness(), a = h.make()
  await a.command('1')
  const pos = { turn: 1, step: 1 }
  a.emit('step/start', pos); a.emit('assistant/attempt', pos); a.emit('step/end', pos)
  a.emit('step/start', pos); a.emit('assistant/message', { ...pos, interrupted: true }, 'append')
  a.emit('step/end', pos); await a.idle()
  assert.equal(a.session.state.total, 0)
  a.step(1, 2); a.emit('step/end', { turn: 2, step: 1 }); await a.idle()
  assert.equal(a.session.state.total, 1)
  assert.equal(h.calls.length, 1)
})

test('cancelled or rejected step never runs compaction, pass through exact decisions and errors', async () => {
  const h = await harness(), a = h.make()
  await a.command('1'); a.step(1)
  const reject = { kind: 'reject' }, enter = { kind: 'enter', startsRequestSeries: true, messages: [{}] }
  assert.equal(await a.pre(() => reject), reject)
  assert.equal(await a.pre(() => enter, AbortSignal.abort()), enter)
  await assert.rejects(a.pre(() => { throw new Error('other plugin') }), /other plugin/)
  a.emit('turn/end', { turn: 1, reason: { kind: 'aborted' } }); await a.idle()
  assert.equal(h.calls.length, 0)
})

test('use surface order after replacement, protect system head and newest tool pair', async () => {
  const h = await harness(), a = h.make()
  await a.command('once 2'); a.step(1, 1, 3); const reply = a.step(2, 1, 4)
  a.session.surface.nodes = [104, 103, 6, 101, reply, reply + 2, reply + 4, reply + 6, reply + 8]
  await a.pre()
  assert.deepEqual(h.calls[0].range, [103, 101])
  assert.equal(historyRange({ surface: { nodes: [104, reply] } }, a.session.state), null)
})

test('manual or pressure compaction resets interval before hook, no redundant summary', async () => {
  const h = await harness(), a = h.make()
  await a.command('2'); a.step(1); a.step(2)
  await a.pre(() => { a.emit('compaction/end', {}); return { kind: 'enter' } })
  a.step(3); await a.pre(); assert.equal(h.calls.length, 0)
  a.step(4); await a.pre(); assert.equal(h.calls[0].total, 4)
})

test('no-op or failed summary: no spin, no reset, allow a later step', async () => {
  for (const failure of ['empty', 'failed', 'thrown']) {
    const h = await harness(), a = h.make()
    h.attempt = agent => {
      if (failure === 'empty') return null
      if (failure === 'failed') agent.emit('compaction/end', { error: 'no shrink' })
      throw new Error('do not print task input')
    }
    await a.command('once 1'); a.step(1)
    let admitted = false
    const pending = a.pre().then(d => { admitted = true; return d })
    await tick()
    assert.equal(h.calls.length, 1); assert.equal(a.session.state.compacted, 0)
    assert.doesNotMatch(h.logs.join(''), /task input/)
    h.attempt = null
    if (failure === 'empty') {
      assert.equal(admitted, true); a.step(2); await a.pre()
      assert.deepEqual(h.calls.map(c => c.total), [1, 2])
    } else {
      assert.equal(admitted, false)
      const hold = (await a.panel()).value.holds[0].id
      assert.ok((await a.panel({action:'retry'}, {hold})).ok)
      assert.equal((await pending).kind, 'enter')
      assert.equal((await a.panel({action:'retry'}, {hold})).ok, false)
      assert.deepEqual(h.calls.map(c => c.total), [1, 1])
    }
  }
})

test('overlapping hooks share one summary, stop/off/disposal propagate cancellation', async () => {
  for (const action of ['off', 'dispose', 'unload', 'turn']) {
    const h = await harness(), a = h.make(), controller = new AbortController()
    let observed
    h.attempt = (_agent, signal) => new Promise((resolve, reject) => {
      observed = signal
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
    await a.command('1'); a.step(1)
    const first = a.pre(undefined, controller.signal), second = a.pre()
    await tick()
    assert.equal(h.calls.length, 1); assert.match((await a.command()).text, /正在压缩/)
    if (action === 'off') await a.command('off')
    if (action === 'dispose') a.dispose()
    if (action === 'unload') await h.dispose()
    if (action === 'turn') controller.abort()
    await Promise.all([first, second]); assert.ok(observed.aborted)
    if (action === 'unload') assert.ok(h.closed)
    if (action === 'off') { a.step(2); await a.pre(); assert.equal(h.calls.length, 1) }
  }
})

test('the step hook waits for native compaction before returning, different sessions can progress', async () => {
  const h = await harness(), a = h.make(), b = h.make('b')
  const gate = Promise.withResolvers()
  h.attempt = async agent => { if (agent === a) await gate.promise; agent.emit('compaction/end', {}); return {} }
  await a.command('1'); await b.command('1'); a.step(1); b.step(1)
  let entered = false
  const first = a.pre().then(() => { entered = true })
  await b.pre(); assert.equal(entered, false); assert.equal(b.session.state.compacted, 1)
  gate.resolve(); await first; assert.ok(entered)
})

test('tool and command agree on status, changes and validation, no caller-supplied session', async () => {
  const h = await harness(), a = h.make()
  assert.equal(h.command.name, 'stepcompact'); assert.equal(h.tool.name, 'step_compact')
  const b = h.make('b')
  assert.equal(await a.tool({ action: 'every', steps: 20 }), (await b.command(' 20 ')).text)
  assert.equal(await b.tool({ action: 'every', steps: 20 }), (await a.command(' 20 ')).text)
  await b.command('off')
  assert.equal(await a.tool({ action: 'status' }), (await a.command('status')).text)
  await assert.rejects(a.tool({ action: 'off', sessionId: 'another' }))
  for (const raw of ['0', 'turn 0', '-1', '1e3', '1.5', 'at NaN', '1 2', '9999999999999999999', 'foo']) {
    assert.equal((await a.command(raw)).kind, 'error')
  }
  await assert.rejects(a.tool({ action: 'every', steps: 0 }))
  assert.equal(h.records.get('a').n, 20)
  await a.tool({ action: 'off' }); assert.equal(h.records.size, 0)
})

test('missing engine and rejected write are visible; host fallback works without a preset', async () => {
  const h = await harness(), a = h.make(); a.preset = null
  assert.equal((await a.command('1')).kind, 'error'); assert.equal(h.records.size, 0)
  h.fallback = h.engine; await a.command('1'); a.step(1); await a.pre()
  assert.equal(h.calls.length, 1)
  h.table.put = async () => { throw new Error('storage error') }
  assert.equal((await a.command('5')).kind, 'error'); assert.equal(h.records.get('a').n, 1)
})

test('panel and model tool set the same four rules, with no chat events or implicit steps', async () => {
  const h = await harness(), a = h.make(), b = h.make('b')
  assert.equal(h.route.path, '/api/local-step-compact')
  assert.deepEqual(h.route.methods, ['POST'])
  for (const action of ['every', 'turn', 'at', 'once']) {
    const req = { action, steps: 7 }
    const before = a.session.seq
    const panel = await a.panel(req)
    assert.equal(panel.ok, true)
    assert.equal(panel.value.plan.left, 7)
    assert.equal(panel.value.rule.mode, action)
    const stored = structuredClone(h.records.get('a'))
    await a.tool({ action: 'off', steps: 0 })
    await a.tool(req)
    assert.deepEqual(h.records.get('a'), stored)
    assert.equal(a.session.seq, before)
    assert.equal((await b.panel()).value.enabled, false)
    assert.equal((await a.panel({ action: 'off' })).value.enabled, false)
  }
  assert.equal(await a.tool({ action: 'status', steps: 0 }), (await a.command('status')).text)
  assert.equal(h.calls.length, 0)
})

test('live request count tracks assistant roles only, ignores summaries, retries, subagents and other chats', async () => {
  const h = await harness(), a = h.make(), b = h.make('b')
  const next = () => 'unchanged'
  a.step(1, 1, 3); a.step(2); a.emit('step/start', { turn: 1, step: 3 })
  const call = options => h.listeners['llm/stream'](Object.freeze(options), next)
  const messages = Object.freeze(['system', 'user', 'assistant', 'tool', 'tool', 'assistant', 'developer'].map(role => ({ role, content: 'sensitive' })))
  assert.equal(call({ sessionId: 'a', messages }), 'unchanged')
  call({ sessionId: 'a', purpose: 'compaction', messages: [] })
  call({ sessionId: 'b', messages })
  let latest = (await a.panel()).value
  assert.equal(latest.sent, 2); assert.equal(latest.total, 2); assert.equal(latest.step, 3)
  assert.doesNotMatch(JSON.stringify(latest), /sensitive|message|reply|inherited/)
  assert.equal((await b.panel()).value.sent, null)
  assert.equal((await a.panel({ action: 'every', steps: 4 })).value.plan.left, 4)
  call({ sessionId: 'a', messages: [{ role: 'assistant' }] })
  latest = (await a.panel()).value
  assert.equal(latest.sent, 1); assert.equal(latest.retained, 2); assert.equal(latest.plan.left, 4)
  a.emit('assistant/message', { turn: 1, step: 3 }, 'append'); a.emit('step/end', { turn: 1, step: 3 })
  assert.equal((await a.panel()).value.plan.left, 3)
  assert.equal((await a.panel()).value.retained, 3)
  a.session.messages = [{ role: 'user' }, { role: 'assistant' }]
  a.session.surface.contentGeneration++
  assert.equal((await a.panel()).value.retained, 1)
})

test('per-turn state resets at new turns, shows next turn after success, failed attempts do not count twice', async () => {
  const h = await harness(), a = h.make()
  let value = (await a.panel({ action: 'turn', steps: 2 })).value
  assert.equal(value.plan.nextTurn, true)
  a.step(1); value = (await a.panel()).value
  assert.equal(value.turns, 1); assert.equal(value.plan.left, 1)
  a.step(2); assert.equal((await a.panel()).value.plan.due, true)
  await a.pre(); value = (await a.panel()).value
  assert.equal(value.plan.nextTurn, true); assert.equal(value.plan.left, 2)
  assert.equal(value.compactions, 1); assert.equal(value.triggered, 1); assert.equal(value.succeeded, 1)
  a.emit('turn/end', { turn: 1, reason: { kind: 'completed' } }); a.emit('turn/start', { turn: 2 })
  value = (await a.panel()).value
  assert.equal(value.turns, 2); assert.equal(value.turnSteps, 0); assert.equal(value.plan.left, 2)
  a.step(1, 2); a.step(2, 2)
  h.attempt = agent => { agent.emit('compaction/start', {}); agent.emit('compaction/end', { error: 'failed' }); throw Error('error') }
  const stop = new AbortController()
  const admission = a.pre(undefined, stop.signal)
  await tick(); value = (await a.panel()).value
  assert.equal(value.holds.length, 1)
  stop.abort(); await admission
  assert.equal((await a.panel()).value.holds.length, 0)
  assert.equal(value.attempts, 2); assert.equal(value.compactions, 1); assert.equal(value.triggered, 2)
  assert.equal(value.succeeded, 1); assert.equal(value.retry, true); assert.equal(value.warning, 'summary')
  a.emit('turn/end', { turn: 2, reason: { kind: 'completed' } }); await a.idle()
  assert.equal((await a.panel()).value.plan.nextTurn, true)
})

test('all successful compactions vs plugin-only outcomes, done state, checkpoint restore and old rules', async () => {
  const h = await harness(new Map([['a', { createdAt: 5, base: 0, mode: 'once', n: 2 }]])), a = h.make()
  a.step(1); a.emit('compaction/start', {}); a.emit('compaction/end', {})
  const initial = (await a.panel()).value
  assert.equal(initial.plan.left, 1); assert.equal(initial.compactions, 1); assert.equal(initial.triggered, 0)
  a.step(2); await a.pre()
  const end = (await a.panel()).value
  assert.equal(end.plan.left, null); assert.equal(end.enabled, false); assert.equal(end.plan.done, true)
  assert.equal(end.compactions, 2); assert.equal(end.triggered, 1); assert.equal(end.succeeded, 1)
  const checkpoint = structuredClone(a.session.state)
  assert.equal(steps.stateVersion, 2)
  assert.throws(() => steps.stateSchema.parse({ ...checkpoint, attempts: -1 }))
  const next = await harness(h.records, h.totals), reopened = next.make()
  reopened.session.state = steps.stateSchema.parse(checkpoint)
  await reopened.panel({ action: 'off' })
  assert.equal((await reopened.panel()).value.triggered, 1)
  assert.equal((await next.make('a', { createdAt: 9 }).panel()).value.triggered, 0)
  assert.equal(steps.wire.view(checkpoint), steps.wire.view(checkpoint))
})

test('the current chat wakes on new counters and writes, late subscriptions see changes, teardown settles waits', { timeout: 2500 }, async () => {
  const h = await harness(), a = h.make(), b = h.make('b')
  const first = (await a.panel()).value
  const pending = a.panel(undefined, { after: first.revision })
  await tick(); b.step(1); a.step(1)
  const state = (await pending).value
  assert.equal(state.sessionId, 'a'); assert.equal(state.total, 1)
  await a.tool({ action: 'every', steps: 6 })
  const current = (await a.panel(undefined, { after: state.revision })).value
  assert.equal(current.plan.left, 6)
  const old = new AbortController()
  const previous = a.panel(undefined, { after: current.revision }, old.signal)
  await tick(); old.abort()
  assert.equal((await previous).value, null)
  const waiting = a.panel(undefined, { after: current.revision })
  await tick(); await h.dispose()
  assert.equal((await waiting).value, null)
})

test('observeSession reads a dormant chat from projections, preserves rules, and releases each lease', async () => {
  const h = await harness(), a = h.make()
  a.modelSelection = { provider: 'demo', model: 'chat', reasoningEffort: 'medium' }
  const backup = { provider: 'another', model: 'summary' }
  await a.panel({ action: 'every', steps: 9 }, { backup, children: true })
  a.step(1); a.emit('compaction/end', {}); a.step(2); a.step(3)
  const live = (await a.panel()).value
  h.agents.delete(a.id)
  const values = { [steps.key]: steps.wire.view(a.session.state), modelSelection: {next:a.modelSelection} }
  let released = 0, resumes = 0, header = a.session.header
  h.sessionController.resolveAgent = async () => { resumes++; return {} }
  h.sessionQuery = { async observeSession(id, {signal}) {
    assert.equal(id, a.id)
    assert.equal(signal.aborted, false)
    return { header, projections: {values}, get events() { assert.fail('should not copy the log') },
      [Symbol.dispose]() { released++ } }
  } }
  const dormant = (await a.panel()).value
  for (const key of ['plan','options','total','compactions','ruleKey','backup','children','rule','retry']) {
    assert.deepEqual(dormant[key], live[key], key)
  }
  assert.equal(dormant.plan.elapsed, 2)
  assert.equal(dormant.retained, null)
  assert.equal(dormant.revision, 0)
  header = { ...header, origin: 'subagent' }
  assert.equal((await a.panel()).error.code, 'session')
  header = { ...a.session.header, id: 'unrelated' }
  assert.equal((await a.panel()).error.code, 'session')
  header = a.session.header
  delete values[steps.key]
  assert.equal((await a.panel()).error.code, 'readError')
  assert.equal(released, 4)
  assert.equal(resumes, 0)
  assert.equal(h.calls.length, 0)
})

test('a chat activated during observation uses the latest live panel and releases the lease', async () => {
  const h = await harness(), a = h.make()
  a.step(1)
  h.agents.delete(a.id)
  let released = false
  h.sessionQuery = { async observeSession() {
    const values = { [steps.key]: steps.wire.view(a.session.state) }
    h.agents.set(a.id, a); a.step(2)
    return { header:a.session.header, projections:{values}, [Symbol.dispose]() { released = true } }
  } }
  const {value} = await a.panel()
  assert.equal(released, true)
  assert.equal(value.total, 2)
  assert.equal(value.retained, 2)
})

test('cold reads do not resume, stale IDs and nested targets cannot mutate rules, disabled engines report errors', async () => {
  const h = await harness(), a = h.make(), child = h.make('b', { origin: 'subagent' })
  a.step(1); h.cold = a.session; h.agents.delete('a')
  let resumes = 0
  h.sessionController.resolveAgent = async () => { resumes++; return { error: 'not found' } }
  assert.equal((await a.panel()).value.total, 1); assert.equal(resumes, 0)
  h.agents.set('a', a)
  const req = { action: 'every', steps: 5 }
  assert.equal((await a.panel(req, { createdAt: 9 })).error.code, 'session')
  assert.equal((await a.panel({ ...req, sessionId: 'b' })).error.code, 'invalid')
  assert.equal((await a.panel({ action: 'at', steps: 1 })).error.code, 'past')
  await assert.rejects(a.tool({ action: 'at', steps: 1 }))
  assert.equal((await child.panel(req)).error.code, 'session')
  assert.equal((await child.panel()).error.code, 'session')
  assert.equal((await a.panel(req, { after: 1 })).error.code, 'invalid')
  assert.equal((await a.panel(req, { sessionId: '../a' })).error.code, 'invalid')
  assert.equal((await h.route.fetch(new Request('http://offline/api/' + endpoint))).status, 400)
  a.preset = null
  assert.equal((await a.panel(req)).error.code, 'unsupported')
  assert.equal(h.records.size, 0)
})

test('a dashboard write can cancel a compaction in progress, and a failed save preserves the old rule', async () => {
  const h = await harness(), a = h.make()
  await a.panel({ action: 'every', steps: 1 }); a.step(1)
  h.attempt = (_agent, signal) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  h.table.put = async () => { throw Error('disk unavailable') }
  assert.equal((await a.panel({ action: 'once', steps: 4 })).error.code, 'saveError')
  assert.equal((await a.panel()).value.rule.mode, 'every')
  const first = a.pre(); await tick()
  assert.equal((await a.panel()).value.active, true)
  assert.equal((await a.panel({ action: 'once', steps: 4 })).error.code, 'busy')
  await a.panel({ action: 'off' }); await first
  const after = (await a.panel()).value
  assert.equal(after.enabled, false); assert.equal(after.active, false); assert.equal(after.succeeded, 0)
  assert.equal(after.triggered, 1)
})

test('short histories, storage failures, unsupported settings and external pressure preserve useful status', async () => {
  const h = await harness(), a = h.make()
  await a.panel({ action: 'every', steps: 1 }); a.step(1)
  h.attempt = () => null
  await a.pre()
  assert.equal((await a.panel()).value.warning, 'short')
  h.attempt = null
  h.outcomes.put = async () => { throw Error('read only') }
  a.step(2); await a.pre()
  const data = (await a.panel()).value
  assert.equal(data.statsWarning, true); assert.equal(data.succeeded, 1); assert.equal(data.compactions, 1)
  a.emit('compaction/start', {}); assert.equal((await a.panel()).value.compacting, true)
  a.emit('compaction/end', {}); assert.equal((await a.panel()).value.compactions, 2)
  assert.equal(schedule(a.session.state, h.records.get(a.id)).left, 1)
})

const limit = (steps, action = 'every') => ({ action, steps })
function reviewed(result) {
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'confirm')
  const { review, ruleKey: expected } = result.error.details
  assert.equal(review.length, 36)
  return { review, expected }
}

test('edits keep the current interval on increase, decrease, same value and reload', async () => {
  const h = await harness(), a = h.make()
  for (let n = 1; n <= 10; n++) a.step(n)
  await a.panel(limit(40))
  for (let n = 11; n <= 22; n++) a.step(n)
  const seq = a.session.seq
  assert.equal((await a.panel()).value.plan.left, 28)
  assert.equal((await a.panel(limit(50))).value.plan.left, 38)
  assert.equal((await a.panel(limit(50))).value.plan.left, 38)
  assert.match(await a.tool(limit(30)), /还差 18 步/)
  assert.match((await a.command('every 20')).text, /还差 8 步/)
  assert.equal(h.records.get(a.id).base, 10)
  const restart = await harness(h.records), b = restart.make()
  b.session.state = structuredClone(a.session.state)
  assert.equal((await b.panel()).value.options.every.elapsed, 12)
  assert.equal(a.session.seq, seq)
  a.emit('compaction/end', {})
  a.step(23); a.step(24)
  const v = (await a.panel(limit(5))).value
  assert.equal(v.plan.elapsed, 2); assert.equal(v.plan.left, 3)
  assert.equal(h.calls.length, 0)
})

test('threshold equality and overshoot are read-only until a second explicit UI action', async () => {
  const elapsed = 12, previous = 40
  for (const value of [elapsed, 10, 1]) {
    const h = await harness(), a = h.make()
    await a.panel(limit(previous))
    for (let i = 1; i <= elapsed; i++) a.step(i)
    a.emit('turn/end', { turn: 1, reason: { kind: 'completed' } }); await a.idle()
    const seq = a.session.seq, before = (await a.panel()).value
    const req = limit(value)
    const preview = await a.panel(req, { expected: before.ruleKey })
    const proof = reviewed(preview)
    assert.equal(preview.error.details.elapsed, elapsed)
    assert.equal(preview.error.details.threshold, value)
    await a.idle()
    assert.equal((await a.panel()).value.rule.n, previous)
    assert.equal(a.session.seq, seq); assert.equal(h.calls.length, 0)
    assert.equal((await a.command(String(value))).kind, 'error')
    await assert.rejects(a.tool(req), /面板/)
    await assert.rejects(a.tool({ ...req, ...proof }))
    assert.equal((await a.panel({ ...req, confirm: true })).error.code, 'invalid')
    assert.equal((await a.panel(req, { review: true })).error.code, 'invalid')
    assert.equal((await a.panel(req, proof)).ok, true)
    await tick(); await a.idle()
    assert.deepEqual(h.calls.map(c => [c.kind, c.total]), [['idle', elapsed]])
    assert.equal((await a.panel()).value.plan.left, value)
    assert.equal((await a.panel(req, proof)).ok, false)
    assert.equal(h.calls.length, 1)
  }
})

test('running edit waits for a full step, then compacts only once at the safe boundary', async () => {
  const h = await harness(), a = h.make()
  await a.panel(limit(30)); a.step(1); a.step(2)
  const pos = { turn: 1, step: 3 }
  a.emit('step/start', pos)
  const req = limit(2), confirmation = reviewed(await a.panel(req))
  const changed = await a.panel(req, confirmation)
  assert.equal(changed.value.plan.due, true)
  assert.equal(changed.value.waitForStep, true)
  await a.pre(); assert.equal(h.calls.length, 0)
  a.emit('assistant/message', pos, 'append'); a.emit('step/end', pos)
  await a.pre(); await a.idle()
  assert.deepEqual(h.calls.map(c => [c.kind, c.total]), [['region', 3]])
  assert.equal((await a.panel()).value.plan.left, 2)
})

test('the host rechecks progress, session, threshold, rule, and successful compaction at commit', async () => {
  const h = await harness(), a = h.make(), b = h.make('b')
  for (const chat of [a, b]) { await chat.panel(limit(35)); chat.step(1); chat.step(2) }
  const early = (await a.panel()).value.ruleKey
  a.step(3)
  const proposal = limit(3), proof = reviewed(await a.panel(proposal, { expected: early }))
  assert.equal((await b.panel(proposal, proof)).error.code, 'expired')
  assert.equal((await a.panel(limit(1), proof)).error.code, 'expired')
  assert.equal((await a.panel(limit(3, 'once'), proof)).error.code, 'expired')
  const newer = reviewed(await a.panel(proposal))
  assert.equal((await a.panel(proposal, proof)).error.code, 'expired')
  a.emit('compaction/end', {})
  assert.equal((await a.panel(proposal, newer)).error.code, 'conflict')
  assert.equal((await a.panel(proposal, { review: newer.review })).error.code, 'expired')
  assert.equal((await a.panel(limit(40), { expected: early })).error.code, 'conflict')
  a.step(4); a.step(5); a.step(6)
  const stale = reviewed(await a.panel(proposal))
  await a.command('40')
  assert.equal((await a.panel(proposal, stale)).error.code, 'conflict')
  assert.equal(h.records.get('a').n, 40); assert.equal(h.records.get('b').n, 35)
  assert.equal(h.calls.length, 0)
})

test('relative, absolute, and per-turn edits inherit their own counters and do not repeat', async () => {
  for (const mode of ['once', 'at', 'turn']) {
    const h = await harness(), a = h.make()
    await a.panel(limit(12, mode)); a.step(1); a.step(2); a.step(3)
    assert.equal((await a.panel(limit(6, mode))).value.plan.left, 3)
    const req = limit(2, mode), proof = reviewed(await a.panel(req))
    a.step(4)
    assert.equal((await a.panel(req, proof)).ok, true)
    await a.pre(); a.step(5); await a.pre()
    const after = (await a.panel()).value
    if (mode === 'turn') {
      assert.equal(after.plan.nextTurn, true)
      assert.equal((await a.panel(limit(6, mode))).value.plan.nextTurn, true)
      a.step(6); await a.pre()
    } else {
      assert.equal(after.plan.done, true)
      assert.equal(after.enabled, false)
    }
    assert.deepEqual(h.calls.map(c => c.total), [4])
  }
})

test('a new mode and re-enabling use their natural starting point, and closed turns do not fire retroactively', async () => {
  const h = await harness(), a = h.make()
  await a.panel(limit(10)); a.step(1); a.step(2); a.step(3)
  assert.equal((await a.panel(limit(5, 'once'))).value.plan.left, 5)
  await a.panel({ action: 'off' })
  assert.equal((await a.panel(limit(2))).value.plan.left, 2)
  await a.panel(limit(6, 'turn'))
  const proof = reviewed(await a.panel(limit(2, 'turn')))
  a.emit('turn/end', { turn: 1, reason: { kind: 'completed' } }); await a.idle()
  assert.equal((await a.panel(limit(2, 'turn'), proof)).error.code, 'expired')
  assert.equal((await a.panel(limit(2, 'turn'))).value.plan.nextTurn, true)
  await a.idle(); assert.equal(h.calls.length, 0)
  a.step(1, 2); a.step(2, 2); await a.pre()
  assert.equal(h.calls.length, 1)
})

test('a rejected persistence operation never starts the confirmed summary', async () => {
  const h = await harness(), a = h.make()
  await a.panel(limit(10)); a.step(1); a.step(2); await a.idle()
  const req = limit(1), proof = reviewed(await a.panel(req))
  h.table.put = async () => { throw Error('temporary failure') }
  assert.equal((await a.panel(req, proof)).error.code, 'saveError')
  assert.equal((await a.panel(req, proof)).error.code, 'expired')
  assert.equal((await a.panel()).value.rule.n, 10)
  await a.idle(); assert.equal(h.calls.length, 0)
})

const childOf = (h, parent, id) => h.make(id, { origin: 'subagent', parentSession: parent.id })
for (const mode of ['every', 'turn', 'once', 'at']) {
  test(`opt-in ${mode}: nested, independent agents, separate roots, opt-out`, async () => {
    const h = await harness(), a = h.make(), b = h.make('b')
    const c = childOf(h, a, 'c'), other = childOf(h, b, 'other')
    assert.equal((await a.panel()).value.children, false)
    const req = limit(2, mode)
    assert.equal((await a.panel(req, { children: true })).value.children, true)
    const d = childOf(h, c, 'd')
    for (const x of [a, c, d, other]) { x.step(1); await x.idle() }
    assert.equal(h.calls.length, 0)
    for (const x of [a, c, d, other]) { x.step(2); await x.idle() }
    assert.deepEqual(h.calls.map(x => x.id), ['a','c','d'])
    assert.equal((await a.panel()).value.total, 2)
    assert.equal((await c.panel(req)).ok, false)
    assert.equal((await a.panel({ action: 'off' })).value.children, false)
    d.step(1, 2); d.step(2, 2); await d.idle()
    assert.equal(h.calls.length, 3)
  })
}

test('existing child keeps only post-opt-in steps; child-only review cannot be redirected', async () => {
  const h = await harness(), a = h.make(), c = childOf(h, a, 'c')
  await a.panel(limit(8)); a.step(1); c.step(1); c.step(2)
  assert.equal((await a.panel(limit(8), { children: true })).value.plan.elapsed, 1)
  c.step(3); c.step(4); await c.idle()
  const req = limit(2), preview = await a.panel(req, { children: true })
  const proof = reviewed(preview)
  assert.equal(preview.error.details.childCount, 1)
  assert.equal(preview.error.details.mainDue, false)
  assert.equal(h.calls.length, 0)
  assert.equal((await a.panel(req, { ...proof, children: false })).ok, false)
  assert.equal((await a.panel(req, { ...proof, children: true })).ok, true)
  await tick(); assert.deepEqual(h.calls.map(x => x.id), ['c'])
  assert.equal((await a.panel(req, { children: false })).value.children, false)
  c.step(5); c.step(6); await c.idle(); a.step(2); await a.idle()
  assert.deepEqual(h.calls.map(x => x.id), ['c', 'a'])
})

test('detached and unmanaged children fail closed and the panel validates scope', async () => {
  const h = await harness(), a = h.make(), c = childOf(h, a, 'c')
  assert.equal((await a.panel(limit(1), { children: 'true' })).ok, false)
  await a.panel(limit(1), { children: true })
  h.subagents.rootOf = () => { throw Error('not managed') }
  c.step(1); await c.idle(); assert.equal(h.calls.length, 0)
})

test('fallback is opt-in per chat, survives other edits and clears explicitly', async () => {
  const h = await harness(), a = h.make(), b = h.make('other')
  a.modelSelection = { provider: 'chat', model: 'active', reasoningEffort: 'high' }
  const backup = { provider: 'example', model: 'family/summary' }
  const req = limit(20)
  assert.equal((await a.panel()).value.backup, null)
  assert.equal((await a.panel(req, {backup: {provider:'', model:''}})).error.code, 'backupInvalid')
  assert.equal(h.records.size, 0)
  await assert.rejects(a.tool({...req, backup}))
  assert.equal((await a.panel(req, {backup})).ok, true)
  assert.deepEqual((await a.panel()).value.backup, backup)
  assert.equal((await b.panel()).value.backup, null)
  a.step(1)
  await a.command('every 25')
  assert.deepEqual((await a.panel()).value.backup, backup)
  const cleared = (await a.panel(limit(25), {backup:null})).value
  assert.equal(cleared.backup, null)
  assert.equal(cleared.plan.elapsed, 1)
  assert.equal('backup' in h.records.get(a.id), false)
  assert.equal((await a.panel()).value.backup, null)
  assert.deepEqual(a.model.current(), { provider:'chat', model:'active', reasoningEffort:'high' })
})

test('idle failure blocks admission; stale or unrelated clicks cannot resume', async () => {
  const h = await harness(), a = h.make(), b = h.make('b')
  await a.panel(limit(95))
  for (let i=1;i<=95;i++) a.step(i)
  a.emit('turn/end', { turn: 1, reason: {kind:'completed'} })
  h.attempt = x => { x.emit('compaction/end', {error:'limit'}); throw Error('session_turn_limit_exceeded') }
  await a.idle()
  const status = (await a.panel()).value, hold = status.holds[0].id
  assert.equal(status.holds[0].reason, 'limit')
  assert.equal((await b.panel({action:'retry'}, {hold})).ok, false)
  a.emit('turn/start', {turn:2})
  let done=false
  const waiting = a.pre().then(d => {done=true;return d})
  await tick(); assert.equal(done,false)
  const backup = {provider:'fixture',model:'sample/backup'}
  const proof = reviewed(await a.panel(limit(95), {backup}))
  assert.equal((await a.panel(limit(95), {...proof,backup})).ok,true)
  assert.equal((await a.panel({action:'retry'}, {hold,expected:status.ruleKey})).ok,false)
  h.attempt=null
  assert.equal((await a.panel({action:'retry'}, {hold})).ok,true)
  assert.equal((await waiting).kind,'enter'); assert.equal(a.session.state.total,95)
  assert.equal((await a.panel()).value.plan.elapsed,0)
  assert.equal((await a.panel(limit(95),{backup:null})).value.backup,null)
  assert.equal((await a.panel(limit(95),{backup:{provider:'',model:'xx'}})).ok,false)
})

test('retry is scoped to the owner and a disabled child is released',async()=>{
  const h=await harness(),a=h.make(),c=childOf(h,a,'cc')
  await a.panel(limit(2),{children:true}); c.step(1);c.step(2)
  h.attempt=()=>{throw Error('reasoning effort')}
  const pending=c.pre();await tick()
  const [hold]=(await a.panel()).value.holds
  assert.equal(hold.child,true);assert.equal(hold.reason,'effort')
  assert.ok((await a.panel(limit(2),{children:false})).ok)
  assert.equal((await pending).kind,'enter');assert.deepEqual((await a.panel()).value.holds,[])
})

test('reasoning follows the current selection, manual choices stay route-compatible, and normal requests pass through',async()=>{
  const { compatible, reasoningInfo }=await import('../routes.js')
  let resolves=0, supported=[{id:'low',name:'Low'},{id:'medium',name:'Medium'},{id:'high',name:'High'}]
  const llm={resolveModelInfo:async()=>{resolves++;return{reasoning:{efforts:supported,defaultEffort:'none'}}}}
  const options={purpose:'compaction',provider:'p',model:'m'}
  assert.equal((await compatible(llm,options,{selection:{reasoningEffort:'high'}})).reasoningEffort,'high')
  assert.equal((await compatible(llm,options,{reasoningEffort:'medium'})).reasoningEffort,'medium')
  await assert.rejects(compatible(llm,options,{reasoningEffort:'max'}),/reasoning effort/i)
  assert.equal((await compatible(llm,options,{selection:{reasoningEffort:'none'}})).reasoningEffort,'low')
  const ordinary={...options,purpose:undefined}
  assert.equal(await compatible(llm,ordinary,{selection:{reasoningEffort:'high'}}),ordinary)
  assert.equal(resolves,4)
  assert.deepEqual(await reasoningInfo(llm,{provider:'p',model:'m',reasoningEffort:'high'}),{
    selection:{provider:'p',model:'m',reasoningEffort:'high'},available:true,efforts:supported,
  })
  assert.equal(spec.tables.rules.valueSchema.parse({mode:'every',n:4,base:0,createdAt:5}).reasoningEffort,undefined)
  assert.throws(()=>spec.tables.rules.valueSchema.parse({mode:'every',n:4,base:0,createdAt:5,reasoningEffort:null}))
})

test('panel exposes supported levels, persists a manual override, and rejects stale or unsupported choices',async()=>{
  const h=await harness(),a=h.make()
  a.modelSelection={provider:'p',model:'main',reasoningEffort:'high'}
  h.llm={async resolveModelInfo(provider,model){
    return{reasoning:{efforts:provider==='p'?[{id:'low',name:'Low'},{id:'high',name:'High'}]:[{id:'low',name:'Low'}]}}
  }}
  const initial=(await a.panel()).value
  assert.deepEqual(initial.reasoning.efforts,[{id:'low',name:'Low'},{id:'high',name:'High'}])
  assert.equal(initial.reasoning.selection.reasoningEffort,'high')
  const saved=await a.panel(limit(8),{expected:initial.ruleKey,reasoningEffort:'high'})
  assert.equal(saved.ok,true)
  assert.equal(saved.value.reasoningEffort,'high')
  assert.equal(h.records.get('a').reasoningEffort,'high')
  const current=saved.value
  a.modelSelection={provider:'other',model:'small',reasoningEffort:'low'}
  assert.equal((await a.panel(limit(10),{expected:current.ruleKey,reasoningEffort:'low'})).error.code,'conflict')
  const refreshed=(await a.panel()).value
  assert.deepEqual(refreshed.reasoning.efforts,[{id:'low',name:'Low'}])
  assert.equal((await a.panel(limit(10),{expected:refreshed.ruleKey,reasoningEffort:'high'})).error.code,'reasoningUnsupported')
  const follow=await a.panel(limit(10),{expected:refreshed.ruleKey,reasoningEffort:null})
  assert.equal(follow.ok,true)
  assert.equal(follow.value.reasoningEffort,null)
  assert.equal(h.records.get('a').reasoningEffort,undefined)
})

test('95 steps: enabling child scope on an existing limit saves and retains progress', async () => {
  const h = await harness(), a = h.make(), c = childOf(h, a, 'c')
  const req = limit(95)
  await a.panel(req)
  a.step(1); c.step(1)
  const before = (await a.panel()).value
  const saved = await a.panel(req, { expected: before.ruleKey, children: true })
  assert.equal(saved.ok, true)
  const after = (await a.panel()).value
  assert.equal(after.children, true)
  assert.equal(after.rule.n, 95)
  assert.equal(after.plan.elapsed, 1)
  assert.equal(h.calls.length, 0)
})
