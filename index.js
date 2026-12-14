import { scheduledEngine, failureKind, reasoningInfo, validReasoningEffort } from './routes.js'
import { randomUUID } from 'node:crypto'
import { steps, spec, metricsSpec, schedule, editOptions, changeRule, historyRange, parseLine, validRequest, help } from './steps.js'
import { Changes, installPanel } from './panel.js'

export const name = 'local-step-compact'
export const inject = ['commands', 'tools', 'sessionProjections', 'storageDomain']

const ok = text => ({ kind: 'success', text })
const fail = (text, code = 'invalid') => ({ kind: 'error', text, code })
const unavailable = '此会话的智能体预设不支持原生压缩。请使用带 /compact 的预设。'
const reasons = {
  effort: '模型拒绝了推理强度', limit: '服务商会话轮数已达上限',
  busy: '已有任务正在运行', cancelled: '已取消', changed: '压缩期间历史发生变化',
  summary: '未能生成更短的摘要', commit: '未能完整提交摘要，请检查会话',
  persistence: '摘要已生成，但会话保存失败，请检查会话',
}
const assistantCount = messages => messages.reduce((n, m) => n + Number(m.role === 'assistant'), 0)

class StepCompactor {
  constructor(ctx, projection, rules, outcomes) {
    this.ctx = ctx
    this.projection = projection
    this.rules = rules
    this.outcomes = outcomes
    this.active = new Map()
    this.holds = new Map()
    this.pending = new Map()
    this.baselines = new WeakMap()
    this.reviews = new WeakMap()
    this.notes = new WeakMap()
    this.sent = new WeakMap()
    this.context = new WeakMap()
    this.localTotals = new WeakMap()
    this.changes = new Changes()
    this.closed = false
  }

  engine(agent) {
    return this.ctx.get('agentPresets')?.serviceFor(agent, 'compaction') ?? this.ctx.get('compaction')
  }

  rule(session) {
    const r = this.rules.get(session.id)
    return r && r.createdAt === session.header.createdAt ? r : undefined
  }

  // The activation manager, not a caller-supplied parent id, owns tree membership.
  owner(agent) {
    if (agent.session.header.origin !== 'subagent') return agent
    const agents = this.ctx.get('agents')
    try {
      const root = this.ctx.get('subagents')?.rootOf(agent)
      if (root && root !== agent && root.session.header.origin !== 'subagent' &&
          agents.get(root.id) === root && agents.get(agent.id) === agent) return root
    } catch { /* Detached and unmanaged children have no inherited rule. */ }
  }

  members(root) {
    return (this.ctx.get('agents')?.list?.() ?? []).filter(a => a !== root && this.owner(a) === root)
  }

  childRule(session, rule) {
    if (!rule?.children) return
    const { since, starts } = rule.children
    const { createdAt } = session.header
    let base = starts.find(([id, time]) => id === session.id && time === createdAt)?.[2]
    // A suspended child may not have been resident when the switch was enabled.
    // Replay only its counters once on resume, never materialize a dormant agent.
    if (base === undefined && createdAt < since && session.eventAt) {
      let cached = this.baselines.get(session)
      if (cached?.since !== since) {
        let state = steps.init(session.header, session.inheritedEventCount ?? 0)
        for (let i = state.inherited; i < session.seq; i++) {
          const event = session.eventAt(i)
          if (!event || event.time >= since) break
          if (['step/start', 'assistant/message', 'step/end', 'turn/end'].includes(event.type)) {
            state = steps.apply(state, event)
          }
        }
        cached = { since, total: state.total }
        this.baselines.set(session, cached)
      }
      base = cached.total
    }
    return { mode: rule.mode, n: rule.n, base: base ?? 0, createdAt,
      ...(rule.reasoningEffort ? { reasoningEffort: rule.reasoningEffort } : {}) }
  }

  metrics(session) {
    const row = this.localTotals.get(session) ?? this.outcomes?.get(session.id)
    return row?.createdAt === session.header.createdAt ? row
      : { createdAt: session.header.createdAt, triggered: 0, succeeded: 0 }
  }

  // The AgentLoop passes session.deriveMessages() at the llm/stream boundary.
  // Store only the number, never a reference to the request, messages or signal.
  observeRequest(options) {
    if (options.purpose !== undefined || !options.sessionId || !Object.isFrozen(options) || !Array.isArray(options.messages)) return
    const agent = this.ctx.get('agents')?.get(options.sessionId)
    if (!agent || agent.session.header.origin === 'subagent' || !this.projection.stateOf(agent.session).open) return
    const session = agent.session
    this.sent.set(session, assistantCount(options.messages))
    this.changes.notify(session)
  }

  retained(session) {
    const surface = session.surface
    const previous = this.context.get(session)
    const length = surface.nodes.length
    if (previous && previous.length === length && previous.generation === surface.contentGeneration) return previous.count
    const count = assistantCount(session.deriveMessages())
    this.context.set(session, { generation: surface.contentGeneration, length, count })
    return count
  }

  selection(agent, session = agent?.session) {
    try {
      const selected = agent?.model?.current?.() ?? (() => {
        const header = session?.requestHeader?.()
        const config = header?.config
        return config && { provider: config.provider, model: config.model,
          reasoningEffort: header.adapterDefaults?.reasoningEffort === true ? undefined : config.reasoningEffort }
      })()
      if (!selected || typeof selected.provider !== 'string' || typeof selected.model !== 'string') return null
      return { provider: selected.provider, model: selected.model,
        ...(validReasoningEffort(selected.reasoningEffort) ? { reasoningEffort: selected.reasoningEffort } : {}) }
    } catch { return null }
  }

  // A normal step may advance while the editor is open. A changed rule, model
  // selection, or new compaction invalidates the user's original editing context.
  ruleKey(s, rule, agent, selected = this.selection(agent)) {
    return JSON.stringify([rule?.mode, rule?.n, rule?.base, s.compactions, rule?.children?.since, rule?.backup,
      rule?.reasoningEffort, selected?.provider, selected?.model, selected?.reasoningEffort])
  }

  // The UI receives only counters, flags, model capability IDs and the current
  // rule. No user content enters this response.
  snapshot(session, agent, observed) {
    // Newer DSH exposes a read-only projection for dormant chats, not a live Session.
    const view = observed?.[steps.key]
    const s = view ? { ...view, compacted: view.lastCompact ?? 0 } : this.projection.stateOf(session)
    const selected = view ? observed.modelSelection?.next ?? null : this.selection(agent, session)
    const rule = this.rule(session)
    const { text, ...plan } = schedule(s, rule)
    const note = this.notes.get(session)
    const engine = agent && this.engine(agent)
    const metrics = this.metrics(session)
    const retry = plan.due && (s.failed === s.total || note?.at === s.total && note.kind !== 'success')
    if (rule?.mode === 'turn' && !s.inTurn && (retry || !s.ready)) {
      plan.due = false
      plan.nextTurn = true
      plan.left = rule.n
      plan.elapsed = 0
    }
    return {
      sessionId: session.id, createdAt: session.header.createdAt, revision: this.changes.revision(session),
      ruleKey: this.ruleKey(s, rule, agent, selected), options: editOptions(s, rule),
      ...(view ?? steps.wire.view(s)), plan, rule: rule ? { mode: rule.mode, n: rule.n, base: rule.base } : null,
      backup: rule?.backup ?? null, reasoningEffort: rule?.reasoningEffort ?? null,
      holds: [...this.holds.values()].filter(h => h.root === session).map(h => ({
        id: h.id, child: h.agent.session !== session, total: h.total, reason: h.reason, waiting: !h.running,
      })),
      children: !!rule?.children,
      enabled: !!rule && !plan.done, supported: agent ? !!(engine?.compactNow && engine?.compactRegion) : null,
      active: this.active.has(session), waitForStep: plan.due && !s.ready,
      triggered: metrics.triggered, succeeded: metrics.succeeded,
      statsWarning: !this.outcomes || !!metrics.unsaved, retry: !!retry,
      warning: note?.at === s.total && note.kind !== 'success' ? note.kind : null,
      retained: view ? null : this.retained(session), sent: this.sent.get(session) ?? null,
    }
  }

  async panelSnapshot(session, agent, signal) {
    const value = this.snapshot(session, agent)
    value.reasoning = await reasoningInfo(this.ctx.get('llm'), this.selection(agent), signal)
    return value
  }

  status(agent) {
    const session = agent.session
    const s = this.projection.stateOf(session)
    const rule = this.rule(session)
    const plan = schedule(s, rule)
    const lines = [`本会话累计完成 ${s.total} 步 · ${plan.text}`]
    const stats = this.snapshot(session, agent)
    lines.push('压缩保护 v1.7.1 · 主模型失败后自动重试 3 次 · 备用摘要模型：' + (rule?.backup ? rule.backup.provider + '/' + rule.backup.model : '未启用'))
    lines.push('摘要推理强度：' + (rule?.reasoningEffort ? `手动 ${rule.reasoningEffort}` : '跟随当前模型设置'))
    if (stats.holds.length) lines.push('有 ' + stats.holds.length + ' 个压缩任务待处理，请在「按步压缩」中重试。')
    if (stats.children) lines.push('已同步到本会话的子智能体，各自计步和压缩。')
    if (stats.enabled && !stats.plan.nextTurn) lines.push(`本次进度 ${stats.plan.elapsed} / ${stats.plan.span} 步`)
    lines.push(`累计 ${s.turns} 轮 · 压缩成功 ${s.compactions} 次 · 按步触发 ${stats.triggered} 次，成功 ${stats.succeeded} 次（自 1.1 起）`)
    lines.push(`当前上下文 ${stats.retained} 步 · 最近一次模型输入 ${stats.sent ?? '—'} 步`)
    if (s.last) lines.push(`最近完成第 ${s.last.turn} 轮的第 ${s.last.step} 步`)
    if (s.compactions) lines.push(`最近一次成功压缩时累计 ${s.compacted} 步`)
    if (!rule) lines.push('可在输入框下方的「按步压缩」中启用，或用 /stepcompact help 查看用法。')
    else if (this.active.has(session)) lines.push('正在压缩…')
    else if (!stats.supported) lines.push(unavailable)
    else {
      const note = this.notes.get(session)
      const retry = rule.mode === 'turn' ? '本轮还有下一步时会再试，新一轮重新计步。' : '下一步完成后会再试。'
      if (stats.holds.some(h => !h.child)) lines.push('已暂停后续请求，等待重试压缩。')
      else if (note?.at === s.total && (s.compacted < s.total || note.kind !== 'success')) {
        lines.push(note.text + (plan.due ? retry : ''))
      } else if (plan.due) {
        lines.push(s.failed === s.total ? `上次压缩未成功。${retry}` : '已到步数，等待安全的压缩时机。')
      }
    }
    return ok(lines.join('\n'))
  }

  // Only the owner panel can consume a short-lived review from the same session.
  // A further step in the same interval may arrive while the user reads the prompt.
  reviewChange(session, s, original, candidate, plan, panel, due, agent) {
    const key = JSON.stringify([this.ruleKey(s, original, agent), candidate.mode, candidate.n,
      !!candidate.children, candidate.backup, candidate.reasoningEffort, plan.due, candidate.mode === 'turn' ? s.turn : null,
      due.map(({ session }) => {
        const state = this.projection.stateOf(session)
        return [session.id, session.header.createdAt, state.compactions, candidate.mode === 'turn' ? state.turn : null]
      })])
    const previous = this.reviews.get(session)
    if (panel?.review !== undefined) {
      if (!previous || previous.id !== panel.review || previous.key !== key || !(plan.due || due.length) ||
          previous.expires < Date.now() || s.total < previous.total) {
        return fail('确认已失效。请重新检查当前进度。', 'expired')
      }
      this.reviews.delete(session)
      return null
    }
    if (!plan.due && !due.length) return null
    const reason = [plan.due && `已积累 ${plan.elapsed} 步`, due.length && `${due.length} 个子智能体已达标`].filter(Boolean).join('，')
    const result = fail(`${reason}，新上限 ${candidate.n} 步已达到。原规则未变。请在输入框下方的「按步压缩」面板修改并确认。`, 'confirm')
    if (panel) {
      const id = randomUUID()
      this.reviews.set(session, { key, id, total: s.total, expires: Date.now() + 120000 })
      result.details = { childCount: due.length, mainDue: plan.due, children: !!candidate.children, review: id, elapsed: plan.elapsed, threshold: candidate.n,
        ruleKey: this.ruleKey(s, original, agent), turns: s.turns, mode: candidate.mode,
        reasoningEffort: candidate.reasoningEffort ?? null }
    }
    return result
  }

  // The dock, command and tool bind the agent independently and share all write semantics.
  async request(agent, req, signal, panel) {
    if (!agent?.session || agent.session.header.origin === 'subagent') return fail('请在目标主会话中操作。', 'session')
    if (!validRequest(req)) return fail(`请输入正整数步数。\n${help}`)
    if (req.action === 'help') return ok(help)
    if (this.closed || signal?.aborted) return fail('操作已取消。', 'cancelled')
    const session = agent.session
    if (this.pending.has(session)) return fail('本会话的设置正在保存，请稍后再试。', 'saving')
    if (req.action === 'status') return this.status(agent)
    const s = this.projection.stateOf(session)
    const original = this.rule(session)
    if (panel?.expected !== undefined && panel.expected !== this.ruleKey(s, original, agent)) {
      return fail('进度、规则或当前模型已更新，请重新检查。', 'conflict')
    }
    if (panel?.reasoningEffort !== undefined && panel.reasoningEffort !== null && !validReasoningEffort(panel.reasoningEffort)) {
      return fail('请选择有效的推理强度。', 'reasoningInvalid')
    }
    const children = panel?.children ?? !!original?.children
    const backup = panel?.backup === undefined ? original?.backup : panel.backup ?? undefined
    const reasoningEffort = panel?.reasoningEffort === undefined ? original?.reasoningEffort : panel.reasoningEffort ?? undefined
    const sameBackup = backup?.provider === original?.backup?.provider && backup?.model === original?.backup?.model
    let candidate, due = []
    if (req.action !== 'off') {
      if (!Number.isSafeInteger(req.steps + s.total)) return fail('步数过大，请改用较小的正整数。')
      const engine = this.engine(agent)
      if (!engine?.compactNow || !engine.compactRegion) return fail(unavailable, 'unsupported')
      if (this.active.has(session) || s.compacting) return fail('正在压缩，稍后再修改上限。', 'busy')
      if (panel?.reasoningEffort) {
        const key = this.ruleKey(s, original, agent)
        const info = await reasoningInfo(this.ctx.get('llm'), this.selection(agent), signal)
        if (this.closed || signal?.aborted || this.ctx.get('agents')?.get(session.id) !== agent) return fail('操作已取消。', 'cancelled')
        if (this.pending.has(session) || this.active.has(session) || s !== this.projection.stateOf(session) ||
            key !== this.ruleKey(s, this.rule(session), agent)) return fail('设置已更新，请重新检查。', 'conflict')
        if (!info.selection || !info.available) return fail('无法读取当前模型支持的推理强度；请改用「跟随当前」。', 'reasoningUnavailable')
        if (!info.efforts.some(e => e.id === panel.reasoningEffort)) return fail('当前模型不支持所选推理强度，请重新选择。', 'reasoningUnsupported')
      }
      if (sameBackup && reasoningEffort === original?.reasoningEffort && !panel?.review && original?.mode === req.action && original.n === req.steps && children === !!original.children && !schedule(s, original).done) {
        return ok(`规则未变，已保留进度。\n${this.status(agent).text}`)
      }
      const change = changeRule(s, original, req, session.header.createdAt)
      if (change.min) return fail(`请选择至少 ${change.min} 步的目标，避免重复压缩。`, 'past')
      candidate = change.candidate
      if (backup) candidate.backup = { provider: backup.provider, model: backup.model }
      if (reasoningEffort) candidate.reasoningEffort = reasoningEffort
      if (children) {
        const members = this.members(agent)
        const continuing = original?.children && original.mode === candidate.mode && !schedule(s, original).done
        candidate.children = continuing ? original.children : {
          since: Date.now(), starts: members.map(({ session: child }) =>
            [child.id, child.header.createdAt, this.projection.stateOf(child).total]),
        }
        for (const member of members) {
          const child = member.session, state = this.projection.stateOf(child)
          const inherited = this.childRule(child, candidate)
          if (continuing && (original.n !== candidate.n || original.reasoningEffort !== candidate.reasoningEffort) &&
              (state.compacting || this.active.has(child))) {
            return fail('Child compaction in progress', 'busy')
          }
          if (schedule(state, inherited).due) due.push(member)
        }
      }
      const action = this.reviewChange(session, s, original, candidate, change.plan, panel, due, agent)
      if (action) return action
    }
    this.reviews.delete(session)
    try {
      const save = req.action === 'off' ? this.rules.delete(session.id)
        : this.rules.put(session.id, spec.tables.rules.valueSchema.parse(candidate))
      this.pending.set(session, save)
      await save
      this.notes.delete(session)
      for (const [target, h] of this.holds) {
        if (h.root !== session) continue
        const updated = target === session ? candidate : this.childRule(target, candidate)
        if (!updated || !schedule(this.projection.stateOf(target), updated).due) this.clearHold(target)
      }
      if (req.action === 'off') this.active.get(session)?.controller.abort()
      if (!candidate?.children) {
        for (const job of this.active.values()) if (job.root === session) job.controller.abort()
      }
    } catch {
      return fail('会话规则保存失败。请检查本地存储并确认原设置。', 'saveError')
    } finally {
      this.pending.delete(session)
      this.changes.notify(session)
    }
    if (req.action === 'off') return ok('本会话已关闭按步压缩。DSH 自带的上下文压缩仍按原设置运行。')
    // Don't wait for a model call in a UI request. Idle compaction reserves the agent
    // synchronously. A running agent reaches check() through its normal safe hooks.
    if (panel?.review) for (const child of due) {
      if (child.status === 'idle' && this.owner(child) === agent) void this.check(child).catch(() => {})
    }
    if (panel?.review && agent.status === 'idle' && agent === this.ctx.get('agents')?.get(session.id)) {
      void this.check(agent).catch(() => this.ctx.logger.warn('[stepcompact] 本次压缩未能开始。'))
    }
    return ok(`已设置，仅当前会话生效。\n${this.status(agent).text}\n生成摘要可能消耗模型额度。用 /stepcompact off 关闭。`)
  }

  clearHold(session, proceed = true) {
    const h = this.holds.get(session)
    if (!h) return
    this.holds.delete(session)
    h.release(proceed)
    this.changes.notify(h.root)
  }

  pause(agent, root, reason) {
    const session = agent.session
    const old = this.holds.get(session)
    const gate = old ?? (() => {
      const { promise, resolve } = Promise.withResolvers()
      return { agent, root, promise, release: resolve }
    })()
    Object.assign(gate, { reason, id: randomUUID(), total: this.projection.stateOf(session).total, running: false })
    this.holds.set(session, gate)
    this.changes.notify(root)
  }

  retry(owner, id) {
    const h = [...this.holds.values()].find(x => x.id === id && x.root === owner.session)
    if (!h || h.running || this.closed || this.pending.has(h.root) || this.owner(h.agent) !== owner) return false
    const session = h.agent.session
    if (this.active.has(session) || this.projection.stateOf(session).compacting) return false
    if (!h.signal && h.agent.status !== 'idle') return false
    h.running = true
    this.changes.notify(h.root)
    void this.check(h.agent, h.signal, true).catch(() => {
      if (this.holds.has(session)) this.pause(h.agent, h.root, 'summary')
    }).finally(() => {
      if (this.holds.get(session) === h && h.running) this.pause(h.agent, h.root, 'busy')
    })
    return true
  }

  async admit(agent, signal) {
    const session = agent.session
    await this.check(agent, signal)
    const h = this.holds.get(session)
    if (!h || signal.aborted) return !this.closed
    h.signal = signal
    this.changes.notify(h.root)
    const abort = () => this.clearHold(session, false)
    signal.addEventListener('abort', abort, { once: true })
    try { return await h.promise } finally { signal.removeEventListener('abort', abort) }
  }

  async check(agent, signal, manual = false) {
    const session = agent.session
    if (this.closed || signal?.aborted) return
    const owner = this.owner(agent)
    if (!owner) return
    const root = owner.session
    const saving = this.pending.get(root)
    if (saving) await saving.catch(() => {})
    if (this.closed || signal?.aborted || this.pending.has(root) || this.owner(agent) !== owner) return
    const stored = this.rule(root)
    const rule = owner === agent ? stored : this.childRule(session, stored)
    if (!rule) return
    if (this.active.has(session)) return this.active.get(session).task
    const s = this.projection.stateOf(session)
    const held = this.holds.has(session)
    if (held && !manual) return
    if (!s.last || s.open || s.compacting || (!held && !schedule(s, rule).due)) return
    if (!manual && s.failed === s.total) {
      if (signal) this.pause(agent, root, 'summary')
      return
    }
    if (!manual && (!s.ready || this.notes.get(session)?.at === s.total)) return
    if (!signal && agent.status !== 'idle') return
    const controller = new AbortController()
    const entry = { controller, root: owner === agent ? null : root }
    this.active.set(session, entry)
    this.changes.notify(session)
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
    // Reserve idle maintenance synchronously, before any stats storage I/O.
    entry.task = this.compact(agent, s, !!signal, combined).then(() => {
      if (combined.aborted || this.closed || this.owner(agent) !== owner) return
      const result = this.notes.get(session)
      const after = this.projection.stateOf(session)
      if (after.compactions > s.compactions || result?.kind === 'success') return this.clearHold(session)
      if (result?.kind === 'short' && s.total - s.compacted <= 1 && !held) return
      this.pause(agent, root, result?.kind ?? 'summary')
    }).finally(() => {
      this.active.delete(session)
      this.changes.notify(session)
    })
    return entry.task
  }

  async compact(agent, s, inTurn, signal) {
    const session = agent.session
    const note = (text, kind) => this.notes.set(session, { at: s.total, text, kind })
    let triggered = false, succeeded = false
    try {
      const native = this.engine(agent)
      const owner = this.owner(agent)
      const rule = owner && this.rule(owner.session)
      const backup = rule?.backup
      const reasoningEffort = rule?.reasoningEffort
      const selection = this.selection(agent)
      const engine = native && scheduledEngine(native, backup, () => {
        const current = owner && this.rule(owner.session)
        return !this.closed && !signal.aborted && owner && current && this.owner(agent) === owner &&
          (owner === agent || current?.children) && current?.backup?.provider === backup?.provider &&
          current?.backup?.model === backup?.model && current?.reasoningEffort === reasoningEffort
      }, () => ({ reasoningEffort, selection }))
      if (!engine) return note(unavailable, 'unsupported')
      const range = inTurn && historyRange(session, s)
      if (inTurn && !range) return note('暂无可安全压缩的历史。', 'short')
      triggered = true
      const result = inTurn ? await engine.compactRegion(...range, agent, signal) : await engine.compactNow(agent, signal)
      succeeded = !!result
      if (signal.aborted) return
      if (!result) note('暂无可安全压缩的历史。', 'short')
      else note(`已在累计第 ${s.total} 步压缩。`, 'success')
    } catch (error) {
      if (signal.aborted) return
      const kind = failureKind(error)
      const why = reasons[kind]
      note(`压缩提示：${why}。`, kind)
      this.ctx.logger.warn(`[stepcompact] ${s.total} steps: ${why}`)
    } finally {
      if (triggered) {
        try {
          const previous = this.metrics(session)
          const row = { createdAt: session.header.createdAt, triggered: previous.triggered + 1,
            succeeded: previous.succeeded + Number(succeeded) }
          this.localTotals.set(session, { ...row, unsaved: true })
          if (this.outcomes) {
            await this.outcomes.put(session.id, metricsSpec.tables.outcomes.valueSchema.parse(row))
            this.localTotals.set(session, row)
          }
        } catch { this.ctx.logger.warn('[stepcompact] 按步触发统计未能持久保存。') }
      }
    }
  }

  async stop() {
    this.closed = true
    for (const target of this.holds.keys()) this.clearHold(target, false)
    this.changes.stop()
    const tasks = [...this.active.values()]
    for (const job of tasks) job.controller.abort()
    await Promise.allSettled([...tasks.map(t => t.task), ...this.pending.values()])
  }
}

export async function apply(ctx) {
  const projection = await ctx.sessionProjections.register(steps)
  const domain = await ctx.storageDomain.open(spec)
  let metrics
  try { metrics = await ctx.storageDomain.open(metricsSpec) }
  catch { ctx.logger.warn('[stepcompact] 独立统计存储不可用，本次仅保留内存统计。') }
  const service = new StepCompactor(ctx, projection, domain.table('rules'), metrics?.table('outcomes'))
  ctx.effect(() => async () => {
    await service.stop()
    await Promise.all([domain.close(), metrics?.close()])
  })
  ctx.inject(['connection', 'agents', 'sessionController', 'sessionQuery', 'sessionProjections'], ui => { installPanel(ui, service) })
  const warn = () => ctx.logger.warn('[stepcompact] 无法读取会话状态，已跳过本次自动压缩。')
  ctx.on('llm/stream', (options, next) => {
    try { service.observeRequest(options) } catch { /* Observability must never interrupt generation. */ }
    return next()
  })
  ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'enter' && !signal.aborted && !await service.admit(agent, signal).catch(() => { warn(); return false })) return { kind: 'reject' }
    return decision
  }, { prepend: true })
  ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'idle') void service.check(agent).catch(warn)
  })
  ctx.on('agent/disposed', ({ agent }) => {
    for (const [target, h] of service.holds) if (target === agent.session || h.root === agent.session) service.clearHold(target, false)
    service.active.get(agent.session)?.controller.abort()
    for (const job of service.active.values()) if (job.root === agent.session) job.controller.abort()
    service.changes.notify(agent.session)
  })
  ctx.commands.register({
    name: 'stepcompact',
    description: '按步压缩当前会话 · 每轮第 N 步或跨轮每 N 步',
    input: { hint: 'turn 20 每轮第 20 步 · 20 跨轮每 20 步 · status 查进度 · off 关闭 · help 更多' },
    async handler({ agent, rawInput, signal }) {
      const { kind, text } = await service.request(agent, parseLine(rawInput), signal)
      return { kind, text }
    },
  })
  ctx.tools.register({
    name: 'step_compact',
    description: 'Check this chat’s step compaction. Change only on explicit user request. Summaries can cost tokens.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['action'],
      properties: {
        action: { type: 'string', enum: ['status', 'every', 'once', 'at', 'turn', 'off'] },
        steps: { type: 'integer', description: 'Positive count for every/once (from now), at (total), or turn (each turn). Omit or use 0 for status/off.' },
      },
    },
    output: { schema: { type: 'string' }, render: (_args, text) => [{ type: 'text', text }] },
    async execute(args, { agent, signal }) {
      const result = await service.request(agent, args, signal)
      if (result.kind === 'error') throw new Error(result.text)
      return result.text
    },
  })
}
