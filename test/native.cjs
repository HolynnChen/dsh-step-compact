'use strict'
// Launch via run-native.mjs. Everything below runs in one fresh, read-only Electron process.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { join } = require('node:path')
const { setImmediate: tick } = require('node:timers/promises')
const { runInNewContext } = require('node:vm')
assert.ok(process.versions.electron && process.permission, 'Use run-native.mjs in DSH Desktop')
for (const permission of ['fs.write', 'net', 'child']) assert.equal(process.permission.has(permission), false)
const fromDSH = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
const cli = fromDSH('./package.json')
assert.equal(cli.name, '@deepseek-ai/dsh')
const pkg = name => fromDSH(`@deepseek-ai/${name}`)
const { Context } = pkg('cordis')
const sessionApi = pkg('dsh-session')
const { SessionId } = sessionApi
const { Session, SessionStore } = sessionApi.SessionStore ? sessionApi : pkg('dsh-session-store')
const { SessionProjectionRegistry } = pkg('dsh-session-projection')
const { CommandRuntime } = pkg('dsh-commands')
const { TokenMeter } = pkg('dsh-token-meter')
const { BasicCompactionEngine } = pkg('dsh-compaction-basic')
const { isCompactCheckpointSource } = pkg('dsh-compaction')
const { createScope, scopeTarget } = pkg('dsh-scope')
const llm = pkg('dsh-llm')
const model = { provider: 'offline', model: 'fixture' }
const text = value => ({ type: 'text', text: value })
const append = { surfaceOp: 'append' }
const signal = () => new AbortController().signal
const history = 'Synthetic offline conversation history. '.repeat(100)
const events = (session, type) => session.snapshotEvents().filter(event => event.type === type)

// No provider adapters. Keep the native selection, pricing, locking, commit and flush.
class OfflineEngine extends BasicCompactionEngine {
  async summarize({ messages }, agent, abort) {
    abort?.throwIfAborted()
    assert.equal(messages[0].role, 'system')
    assert.ok(messages.length > 1)
    assert.equal(agent.session.snapshotEvents().at(-1).type, 'compaction/start')
    return { ...model, summary: [text('offline summary')] }
  }
}

async function makeAgent(root, name, meta) {
  const agent = {
    id: SessionId(`offline-${name}`), options: model, status: 'idle', maintenance: 0,
    runMaintenance(task) {
      assert.equal(this.status, 'idle')
      assert.ok(!this.pending, 'overlapping idle maintenance')
      this.maintenance++
      return this.pending = task(signal()).finally(() => { this.pending = undefined })
    },
    async whenIdle() { await this.pending },
  }
  agent.ctx = createScope(root, agent).ctx
  const sessions = agent.ctx.get('sessions')
  if (sessions.create) {
    agent.session = sessions.create(agent.id, meta ? { meta } : undefined)
  } else {
    await agent.ctx.effect(async function* () {
      const data = await agent.ctx.get('sessionData').create(agent.id, meta)
      yield () => data.close()
      agent.session = sessions.prepare(data, { mode: 'create' })
      await data.flush()
      yield sessions.enter(agent.session)
      sessions.announce(agent.session)
    })
  }
  assert.equal(agent.session.seq, 0)
  return agent
}

function status(agent, next) {
  agent.status = next
  agent.ctx.emit(scopeTarget(agent, agent), 'agent/status', { agent, status: next })
}

function begin(agent, turn) {
  status(agent, 'running')
  agent.session.append('turn/start', { turn })
}

async function finish(agent, turn, kind = 'completed') {
  agent.session.append('turn/end', { turn, reason: { kind } })
  status(agent, 'idle')
  await tick()
  await agent.whenIdle()
  await tick()
}

function prompt(turn) {
  return llm.createUserMessage({ source: { kind: 'user' }, content: [text(`Turn ${turn}: ${history}`)] })
}

// A real assistant stream followed by matching tool/call and tool/result events.
function step(agent, turn, n, { messages = n === 1 ? [prompt(turn)] : [], calls = 0, interrupted = false } = {}) {
  const { session } = agent
  const pos = { turn, step: n }
  session.append('step/start', pos)
  if (!session.surface.nodes.length) {
    session.append('system/message', { ...pos, message: llm.createSystemMessage('Offline test') }, append)
  }
  for (const message of messages) session.append('user/message', message, append)
  const tools = Array.from({ length: calls }, (_, i) => ({
    type: 'tool-call', id: llm.ToolCallId(`call-${turn}-${n}-${i}`), name: 'fixture', arguments: '{}',
  }))
  const content = [text(`Step ${turn}.${n}. ${history}`), ...tools]
  const stream = new llm.AssistantStreamAccumulator()
  const push = chunk => stream.push({ time: Date.now(), chunk })
  for (const [index, block] of content.entries()) {
    push({ type: 'block-start', index, blockType: block.type })
    push(block.type === 'text' ? { type: 'text-delta', index, text: block.text } : {
      type: 'tool-call-delta', index, id: block.id, name: block.name, argumentsDelta: block.arguments,
    })
    push({ type: 'block-end', index, block })
  }
  if (!interrupted) push({ type: 'finish', reason: { kind: calls ? 'tool-calls' : 'stop' } })
  const reply = session.append('assistant/message', {
    ...pos, message: llm.createAssistantMessage({ content, source: model }),
    stream: stream.snapshot(), ...(interrupted ? { interrupted: true } : {}),
  }, append)
  for (const { id: callId, name, arguments: args } of tools) {
    session.append('tool/call', { ...pos, callId, name, arguments: args })
    const message = llm.createToolResultMessage({ callId, content: [text('fixture result')], isError: false })
    session.append('tool/result', { ...pos, message }, append)
  }
  session.append('step/end', pos)
  return reply.seq
}

function snapshot(agent) {
  const { session } = agent
  return { seq: session.seq, nodes: [...session.surface.nodes], tokens: agent.ctx.get('tokenMeter').measure(session).surfaceTokens }
}

// The newest assistant and every result from its batch must remain verbatim on the surface.
async function verifyCommit(agent, before, tail, turn) {
  const { session } = agent
  const log = session.snapshotEvents(before.seq)
  const [start, summary, checkpoint, end] = log.filter(e => e.type.startsWith('compaction/') || e.surfaceOp?.op === 'replace')
  assert.equal(start?.type, 'compaction/start')
  assert.equal(start.data.turn, turn)
  assert.equal(summary?.type, 'compaction/summary', JSON.stringify(log.map(e => [e.type, e.data.error])))
  assert.equal(end?.type, 'compaction/end')
  assert.equal(end.data.error, undefined)
  assert.deepEqual(end.data, start.data)
  assert.equal(summary.data.compactionId, start.data.compactionId)
  assert.equal(checkpoint.type, 'user/message')
  assert.ok(isCompactCheckpointSource(checkpoint.data.source))
  assert.match(checkpoint.data.content.map(block => block.text).join(''), /offline summary/)
  const cut = before.nodes.indexOf(tail)
  assert.ok(cut > 1)
  assert.deepEqual(summary.data.shadowedSeqs, before.nodes.slice(1, cut))
  assert.deepEqual(checkpoint.sourceEventSeqs, [start.seq, summary.seq, ...summary.data.shadowedSeqs])
  const after = snapshot(agent)
  assert.deepEqual(after.nodes, [before.nodes[0], checkpoint.seq, ...before.nodes.slice(cut)])
  assert.ok(after.tokens < before.tokens)
  const [system, , assistant, ...results] = session.deriveMessages()
  assert.equal(system.role, 'system')
  assert.equal(assistant.role, 'assistant')
  const callIds = assistant.content.filter(b => b.type === 'tool-call').map(b => b.id)
  assert.ok(callIds.length > 0)
  assert.ok(results.every(message => message.role === 'tool'))
  assert.deepEqual(results.map(message => message.toolCallId), callIds)
  const data = Session.create ? undefined : await agent.ctx.get('sessionData').create(session.header, { seed: await session.readEvents() })
  try {
    const replay = data ? Session.fromData(data, { mode: 'create' }) : Session.create(session.id, session.snapshotEvents(), session.header)
    assert.deepEqual(replay.deriveMessages(), session.deriveMessages())
  } finally {
    await data?.close()
  }
  console.log(`PASS ${agent.id} turn=${turn} surface=[${before.nodes}] -> [${after.nodes}] tokens=${before.tokens}->${after.tokens} retained=[${callIds}]`)
}

async function nativeServices(root) {
  const agent = await makeAgent(root, 'services')
  const { session } = agent
  const engine = root.get('compaction')
  assert.ok(engine instanceof BasicCompactionEngine)
  assert.deepEqual(root.get('commands').list(agent), [])
  begin(agent, 1)
  const first = step(agent, 1, 1, { calls: 2 })
  const tail = step(agent, 1, 2, { calls: 1 })
  const before = snapshot(agent)
  const start = before.nodes[1]
  const cutoff = before.nodes[before.nodes.indexOf(tail) - 1]
  await assert.rejects(engine.compactRegion(start, first, agent, signal()), /not a balanced boundary/)
  assert.equal(session.seq, before.seq, 'unsafe selection must not write any marker')
  const result = await engine.compactRegion(start, cutoff, agent, signal())
  assert.deepEqual(result.shadowedRange, { start, end: cutoff })
  await verifyCommit(agent, before, tail, 1)
  await finish(agent, 1)
  console.log('PASS rejected split tool pair before any writes; native summary replayed')
}

async function command(agent, input, kind = 'success') {
  const { session } = agent
  const seq = session.seq
  const line = `/stepcompact ${input}`
  const run = await agent.ctx.get('commands').execute(agent, line, [], signal())
  assert.ok(run, `unresolved ${line}`)
  assert.equal(run.result.kind, kind, run.result.text)
  const lifecycle = session.snapshotEvents(seq)
  assert.deepEqual(lifecycle.map(e => e.type), ['command/run', 'command/done'])
  assert.ok(lifecycle.every(e => e.data.commandId === run.commandId))
  assert.equal(lifecycle[1].data.kind, kind)
  return run.result.text
}

async function preStep(agent, turn, n, reject = false) {
  const messages = n === 1 ? [prompt(turn)] : []
  const decision = reject ? { kind: 'reject' } : { kind: 'enter', messages, startsRequestSeries: true }
  const payload = { agent, turn, step: n, signal: signal(), messages, modelSelection: model }
  const before = agent.session.seq
  let calls = 0
  const result = await agent.ctx.waterfall(scopeTarget(agent, agent), 'agent/pre-step', payload, async () => {
    calls++
    await tick()
    assert.equal(agent.session.seq, before, 'must await next() before starting compaction')
    return decision
  })
  assert.equal(calls, 1)
  assert.deepEqual(result, decision)
  return messages
}

// Exercise the picker through the installed Cordis namespace and the real
// generated descriptor. The in-memory carrier answers only the catalog read.
async function testCatalog() {
  const client = new Context()
  const calls = []
  const route = { provider: 'offline', model: 'family/summary' }
  const catalog = { default: route, routableProviders: [route.provider], failures: [],
    groups: [{ id: route.provider, name: 'Offline', models: [{id: route.model, name: 'Summary'}] }] }
  try {
    client.provide('connection', { interactions: 'none', rpc: {
      open() { throw Error('unexpected stream') },
      async call(path, method, payload) {
        calls.push([path, method, JSON.parse(JSON.stringify(payload))])
        return { ok: true, value: catalog }
      },
    } })
    await client.plugin(pkg('dsh-typert-registry/client'))
    await client.plugin(pkg('dsh-api-gateway/client'))
    await client.remote.$mount(pkg('dsh-api-settings-controller/remote').default)
    await client.remote.$mount(pkg('dsh-api-session-controller/remote').default)
    const method = client.get('remote.models')?.catalog ? 'models/catalog' : 'session/modelCatalog'
    let registration
    const source = readFileSync(join(__dirname, '..', 'client.js'), 'utf8')
    runInNewContext(source.replace('      apply(ctx) {', '      readBackupCatalog, findBackup, backupKey, apply(ctx) {'),
      { window: { __ModuleLoader__: { load(value) { registration = value } } } })
    const picker = registration.factory(() => ({}))
    await client.plugin({ inject: picker.inject.filter(key => key.startsWith('remote')), async apply(ctx) {
      const {groups, warning} = await picker.readBackupCatalog(ctx)
      assert.equal(warning, null)
      assert.equal(picker.findBackup(groups, ''), undefined)
      assert.deepEqual({...picker.findBackup(groups, picker.backupKey(route))}, route)
    } })
    assert.deepEqual(calls, [['/api', method, {args:{}}]])
    console.log(`PASS native client ${method}, explicit backup selection and no model switch`)
  } finally { await client.fiber.dispose() }
}

async function testPlugin(root, plugin) {
  const rows = new Map(), counts = new Map(), live = new Map()
  let tool, closed = false
  root.provide('storageDomain', {
    async open(spec) {
      return {
        table(name) {
          const schema = spec.tables[name].valueSchema
          const data = name === 'rules' ? rows : counts
          return {
            get: id => data.get(id),
            async put(id, value) { data.set(id, structuredClone(schema.parse(value))) },
            async delete(id) { return data.delete(id) },
          }
        },
        async close() { closed = true },
      }
    },
  })
  root.provide('tools', { register(definition) { tool = definition; return () => { tool = undefined } } })
  const { HostConnectionService } = pkg('dsh-client-connection')
  const { installConnection } = pkg('dsh-client-connection/client')
  const server = new HostConnectionService(root, [], {})
  const carrier = server.createSharedFetchHandler('/api')
  const client = new Context()
  installConnection(client, { transport: { fetch: (url, init) =>
    carrier.fetch(new Request(new URL(url, 'http://offline/'), init), server.browserPeer) } })
  const rpc = client.get('connection').rpc
  root.provide('sessionController', { resolveAgent: async id => ({ agent: live.get(id) }) })
  if (Session.create) root.provide('sessionQuery', { inspectSession: async () => { throw Error('unexpected cold read') } })
  else await root.plugin(pkg('dsh-session-query').SessionQueryEngine)
  root.provide('agents', { get: id => live.get(id), list: () => [...live.values()] })
  const owners = new Map()
  root.provide('subagents', { rootOf: child => owners.get(child) })
  const fiber = root.plugin(plugin)
  await fiber
  const agent = await makeAgent(root, 'plugin')
  live.set(agent.id, agent)
  const { session } = agent
  const dashboard = async (req = { action: 'status' }, after) => {
    const payload = { sessionId: agent.id, req, createdAt: session.header.createdAt, after }
    const result = await rpc.call('/api', 'local-step-compact', payload, AbortSignal.timeout(4000))
    assert.equal(result.ok, true, JSON.stringify(result.error))
    return result.value
  }
  await tick()
  assert.equal((await dashboard()).enabled, false)
  assert.equal(session.seq, 0)
  const commands = root.get('commands')
  assert.ok(commands.find(agent, 'stepcompact'))
  assert.equal(tool.name, 'step_compact')
  const run = (args, owner = agent) => tool.execute(args, { agent: owner, signal: signal() })
  const count = () => events(session, 'compaction/start').length

  // One historical step before enabling the interval; interrupted work must not count.
  begin(agent, 1)
  step(agent, 1, 1)
  await finish(agent, 1)
  await command(agent, '0', 'error')
  await command(agent, '2')
  begin(agent, 2)
  step(agent, 2, 1, { interrupted: true })
  await finish(agent, 2, 'interrupted')
  begin(agent, 3)
  step(agent, 3, 1)
  await finish(agent, 3)
  assert.equal(count(), 0)
  assert.equal(agent.maintenance, 0)
  const progress = await command(agent, 'status')
  assert.match(progress, /还差 1 步/)
  assert.equal(await run({ action: 'status' }), progress)
  assert.match(await run({ action: 'status' }, await makeAgent(root, 'other')), /未开启/)

  // The next admitted pre-step is inside the turn. Rejecting it must do nothing.
  begin(agent, 4)
  const messages = await preStep(agent, 4, 1)
  const tail = step(agent, 4, 1, { messages, calls: 2 })
  const before = snapshot(agent)
  await preStep(agent, 4, 2, true)
  assert.equal(count(), 0)
  await preStep(agent, 4, 2)
  await verifyCommit(agent, before, tail, 4)
  assert.equal(agent.maintenance, 0)
  assert.equal(count(), 1)

  // For the next interval, let the preset expose the same native engine and track dispatch.
  const engine = root.get('compaction')
  const dispatch = []
  const preset = {
    compactNow(...args) { dispatch.push('compactNow'); return engine.compactNow(...args) },
    compactRegion(...args) { dispatch.push('compactRegion'); return engine.compactRegion(...args) },
  }
  root.provide('agentPresets', { serviceFor: (a, key) => a === agent && key === 'compaction' ? preset : undefined })
  step(agent, 4, 2, { calls: 1 })
  await preStep(agent, 4, 3)
  assert.equal(count(), 1)
  const last = step(agent, 4, 3, { calls: 2 })
  const idle = snapshot(agent)
  await finish(agent, 4)
  assert.deepEqual(dispatch, ['compactNow'])
  assert.equal(agent.maintenance, 1)
  assert.equal(count(), 2)
  await verifyCommit(agent, idle, last, null)
  assert.match(await command(agent, 'status'), /还差 2 步/)
  const after = await dashboard()
  assert.equal(after.turns, 4)
  assert.equal(after.total, 5)
  assert.equal(after.compactions, 2)
  assert.equal(after.triggered, 2)
  assert.equal(after.succeeded, 2)
  assert.equal(after.retained, 1)
  const beforeUI = session.seq
  if (!Session.create) {
    live.delete(agent.id)
    const dormant = await dashboard()
    assert.equal(dormant.revision, 0)
    assert.equal(dormant.total, after.total)
    assert.equal(dormant.compactions, after.compactions)
    assert.deepEqual(dormant.plan, after.plan)
    assert.equal(dormant.ruleKey, after.ruleKey)
    assert.equal(dormant.retained, null)
    live.set(agent.id, agent)
    console.log('PASS observed panel without an active agent, with no new events')
  }
  assert.equal((await dashboard({ action: 'turn', steps: 8 })).plan.left, 8)
  assert.equal((await dashboard({ action: 'off' })).enabled, false)
  assert.equal(beforeUI, session.seq)
  const projections = root.get('sessionProjections')
  const projected = projections.getProjections ? projections.getProjections(session) : projections.snapshot(session)
  assert.equal(projected.error, undefined)
  assert.equal(projected.values.localStepCompact.compactions, 2)
  assert.match(await command(agent, 'status'), /未开启/)
  begin(agent, 5)
  const mid = session.seq
  assert.equal((await dashboard({ action: 'every', steps: 25 })).plan.left, 25)
  assert.equal((await dashboard({ action: 'off' })).enabled, false)
  assert.equal(session.seq, mid)
  const current = { turn: 5, step: 1 }
  session.append('step/start', current)
  const request = llm.markAgentLoopRequest(Object.freeze({ ...model, sessionId: session.id,
    signal: signal(), messages: Object.freeze(session.deriveMessages()) }))
  const llmRuntime = root.get('llm')
  const sentinel = Object.freeze([])
  assert.equal(root.waterfall(llmRuntime, 'llm/stream', request, () => sentinel), sentinel)
  assert.equal((await dashboard()).sent, 1)
  root.waterfall(llmRuntime, 'llm/stream', Object.freeze({ ...request, purpose: 'compaction', messages: [] }), () => sentinel)
  assert.equal((await dashboard()).sent, 1)
  session.append('assistant/attempt', { ...current, stream: [] })
  session.append('step/end', current)
  step(agent, 5, 2, { calls: 1 })
  await preStep(agent, 5, 3)
  step(agent, 5, 3)
  await finish(agent, 5)
  assert.equal(count(), 2)
  assert.equal(agent.maintenance, 1)
  console.log('PASS /stepcompact 2, status, off; cross-turn interval, interrupted and rejected steps, idle preset override')

  for (const action of ['every', 'once', 'at', 'turn']) {
    await assert.rejects(run({ action, steps: 0 }))
    await run({ action, steps: 10 })
    assert.equal(rows.get(agent.id).mode, action)
  }
  const listener = dashboard(undefined, (await dashboard()).revision)
  await tick()
  await run({ action: 'turn', steps: 15 })
  assert.equal((await listener).rule.n, 15)
  await run({ action: 'off', steps: 0 })
  assert.equal(rows.size, 0)
  // Reach a new, lower limit after the conversation has become idle. Verify the
  // native Connection error envelope preserves review data without adding events.
  const original = await dashboard({ action: 'every', steps: 40 })
  begin(agent, 6)
  step(agent, 6, 1, { calls: 1 }); step(agent, 6, 2, { calls: 1 }); step(agent, 6, 3, { calls: 1 })
  await finish(agent, 6)
  const beforeChange = session.seq
  assert.equal((await dashboard({ action: 'every', steps: 100 })).plan.left, 97)
  const requestChange = { sessionId: agent.id, req: { action: 'every', steps: 2 },
    createdAt: session.header.createdAt, expected: (await dashboard()).ruleKey }
  const send = args => rpc.call('/api', 'local-step-compact', args, AbortSignal.timeout(4000))
  const ask = await send(requestChange)
  assert.equal(ask.ok, false)
  assert.equal(ask.error.code, 'confirm')
  assert.equal(ask.error.details.elapsed, 3)
  assert.equal((await dashboard()).rule.n, 100)
  assert.equal(session.seq, beforeChange)
  assert.equal(count(), 2)
  const confirmed = await send({ ...requestChange, review: ask.error.details.review })
  assert.equal(confirmed.ok, true)
  await agent.whenIdle(); await tick()
  assert.equal(count(), 3)
  assert.equal((await dashboard()).plan.left, 2)
  assert.equal((await dashboard()).rule.base, original.rule.base)
  assert.equal(session.snapshotEvents(beforeChange).some(e => e.type.startsWith('command/')), false)
  console.log('PASS native edit inherited progress, confirmation details, explicit idle compaction exactly once')
  const child = await makeAgent(root, 'child', { origin: 'subagent', parentSession: agent.id, delegationDepth: 1 })
  live.set(child.id, child)
  owners.set(child, agent)
  assert.equal(child.session.header.origin, 'subagent')
  const parentSeq = session.seq
  const setChildren = children => send({ sessionId: agent.id, createdAt: session.header.createdAt,
    req: { action: 'every', steps: 2 }, children })
  assert.equal((await setChildren(true)).value.children, true)
  begin(child, 1)
  step(child, 1, 1, { calls: 1 }); step(child, 1, 2, { calls: 1 })
  await preStep(child, 1, 3)
  assert.equal(events(child.session, 'compaction/end').length, 1)
  assert.equal(events(child.session, 'compaction/end')[0].data.error, undefined)
  assert.equal((await setChildren(false)).value.children, false)
  step(child, 1, 3); step(child, 1, 4)
  await finish(child, 1)
  assert.equal(events(child.session, 'compaction/end').length, 1)
  assert.equal(session.seq, parentSeq)
  console.log('PASS panel opt-in via native RPC, child-only compaction and opt-out')
  // Drive the installed summarizer, including its real ctx.llm.stream() boundary.
  const guarded = await makeAgent(root, 'guarded')
  live.set(guarded.id, guarded)
  engine.summarize = BasicCompactionEngine.prototype.summarize
  const dispatches = []
  let outage = true
  const adapter = new class extends llm.LlmAdapter {
    async resolveModel(provider, id) {
      return { provider, id, name: id, inputModalities: ['text'], ...(provider === 'offline' ? { reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } } : {}) }
    }
    async * stream(opts) {
      dispatches.push([opts.provider,opts.model,opts.reasoningEffort,opts.purpose])
      if (opts.sessionId !== 'offline-efforts' && (outage || opts.provider === 'offline')) {
        yield {type:'finish',reason:{kind:'error',failure:{code:'INVALID_REQUEST',message:'reasoning effort none'}}}
        return
      }
      yield {type:'block-start',index:0,blockType:'text'}
      yield {type:'text-delta',index:0,text:'fallback checkpoint'}
      yield {type:'block-end',index:0,block:text('fallback checkpoint')}
      yield {type:'finish',reason:{kind:'stop'}}
    }
  }()
  const remove = llmRuntime.registerAdapter(['offline','reserve'], adapter)
  const sample = await makeAgent(root, 'efforts')
  live.set(sample.id, sample)
  sample.model = { current: () => ({ ...model, reasoningEffort: 'high' }) }
  const setEffort = reasoningEffort => send({sessionId: sample.id, createdAt: sample.session.header.createdAt,
    req: { action: 'every', steps: 2 }, reasoningEffort })
  for (const [turn, effort] of [[1, null], [2, 'low']]) {
    assert.equal((await setEffort(effort)).ok, true)
    begin(sample, turn)
    step(sample, turn, 1, {calls:1}); step(sample, turn, 2, {calls:1})
    await finish(sample, turn)
    assert.equal(dispatches.pop()[2], effort ?? 'high')
    assert.equal(sample.model.current().reasoningEffort, 'high')
    assert.equal(events(sample.session,'compaction/summary').length, turn)
  }
  console.log('PASS native follow high and manual low, chat unchanged')
  const guardedRpc = (req, extra={}) => send({sessionId:guarded.id,createdAt:guarded.session.header.createdAt,req,...extra})
  const backup = {provider:'reserve',model:'backup'}
  const config = await guardedRpc({action:'every',steps:95},{backup})
  assert.deepEqual(config.value.backup,backup)
  begin(guarded,1)
  for (let i=1;i<=95;i++) step(guarded,1,i,{calls:1})
  let advanced = false
  const pending = preStep(guarded,1,96).then(()=>{ advanced=true })
  for(let i=0;i<240 && !events(guarded.session,'compaction/end').length;i++) await new Promise(resolve => setTimeout(resolve, 50))
  await tick()
  const failed = await guardedRpc({action:'status'})
  assert.deepEqual(dispatches,[...Array(4).fill(['offline','fixture','low','compaction']),['reserve','backup',undefined,'compaction']],JSON.stringify(events(guarded.session,'compaction/end')))
  assert.equal(advanced,false)
  assert.equal(failed.value.holds.length,1)
  outage=false
  assert.equal((await guardedRpc({action:'retry'},{hold:failed.value.holds[0].id})).ok,true)
  await pending
  assert.equal(advanced,true)
  assert.equal(events(guarded.session,'step/start').length,95)
  assert.deepEqual(guarded.options,model)
  assert.equal(events(guarded.session,'compaction/summary')[0].data.provider,'reserve')
  assert.equal((await guardedRpc({action:'status'})).value.holds.length,0)
  await finish(guarded,1)
  remove()
  console.log('PASS native 95-step hold, low effort, reserve metadata, retry before step 96')
  await fiber.dispose()
  await assert.rejects(dashboard(), /404/)
  await client.fiber.dispose()
  console.log('PASS native Connection RPC round trip, live subscription, no new events, route cleanup')
  assert.ok(closed)
  assert.equal(commands.find(agent, 'stepcompact'), undefined)
  console.log('PASS step_compact status/every/once/at/turn/off, session isolation, command disposal')
}

async function main() {
  console.log(`DSH ${cli.version}, Electron ${process.versions.electron}, Node ${process.version}, in-memory only`)
  const { evaluatePluginCompatibility } = pkg('dsh-app-boot')
  const manifest = require('../package.json')
  assert.equal(evaluatePluginCompatibility(manifest), undefined)
  for (const version of ['0.2.2-rc.5', '0.3.0-rc.2', '0.3.0']) {
    assert.equal(evaluatePluginCompatibility(manifest, {}, version), undefined, version)
  }
  assert.ok(evaluatePluginCompatibility(manifest, {}, '0.4.0'))
  const root = new Context()
  try {
    if (!Session.create) {
      // The shipped provider keeps all data in memory without a persistence backend.
      await root.plugin(pkg('dsh-session-data-persisted').default)
      assert.equal(root.get('sessionPersistence'), undefined)
    }
    for (const service of [SessionStore, SessionProjectionRegistry, CommandRuntime, llm.default, TokenMeter]) {
      await root.plugin(service)
    }
    await root.plugin(OfflineEngine, { auto: false })
    await nativeServices(root)
    if (!process.argv.includes('--services-only')) {
      await testCatalog()
      await testPlugin(root, await import('../index.js'))
    }
  } finally {
    await root.fiber.dispose()
  }
}

const watchdog = setTimeout(() => { console.error('Native test stalled'); process.exit(1) }, 25000)
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => clearTimeout(watchdog))
