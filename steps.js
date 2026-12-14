import { validBackup, validReasoningEffort } from './routes.js'

// All counters are derived from durable event boundaries. No prompt or reply text is cached.
const count = n => Number.isSafeInteger(n) && n >= 0
const positive = n => count(n) && n > 0
const position = x => x && positive(x.turn) && positive(x.step) && (x.reply === null || count(x.reply))
const same = (x, y) => x && x.turn === y.turn && x.step === y.step

// Only these scalar fields are published to the UI. The host keeps the replay bookkeeping.
const views = new WeakMap()
function view(s) {
  if (!views.has(s)) views.set(s, {
    turns: s.turns, total: s.total, turnSteps: s.turnSteps, inTurn: s.inTurn,
    step: s.open?.step ?? null, compactions: s.compactions, compacting: s.compacting,
    attempts: s.attempts, lastCompact: s.compactions ? s.compacted : null,
    ready: s.ready, failed: s.failed,
  })
  return views.get(s)
}

export const steps = {
  key: 'localStepCompact', stateVersion: 2,
  wire: {
    summary: false, view,
    viewSchema: { parse(v) {
      if (!v || ![v.total, v.turns, v.turnSteps, v.compactions, v.attempts].every(count) ||
          (v.step !== null && !positive(v.step)) || (v.lastCompact !== null && !count(v.lastCompact)) ||
          typeof v.inTurn !== 'boolean' || typeof v.compacting !== 'boolean' || typeof v.ready !== 'boolean' ||
          !(v.failed === -1 || count(v.failed) && v.failed <= v.total)) throw new Error('Invalid step metrics')
      return v
    } },
  },
  stateSchema: {
    parse(s) {
      if (!s || !count(s.inherited) || ![null, true, false].includes(s.system) ||
          !count(s.total) || !(s.open === null || position(s.open)) || !count(s.turn) ||
          !(s.total === 0 ? s.last === null : position(s.last) && s.last.reply !== null) ||
          typeof s.ready !== 'boolean' || !count(s.compacted) || s.compacted > s.total ||
          !(s.failed === -1 || count(s.failed) && s.failed <= s.total) || !count(s.surfaceRevision) ||
          !count(s.turnSteps) || s.turnSteps > s.total) throw new Error('Invalid step compaction checkpoint')
      steps.wire.viewSchema.parse(view(s))
      return s
    },
  },
  init(_header, inherited) {
    return { inherited, system: null, total: 0, open: null, last: null, ready: false, compacted: 0, failed: -1,
      turns: 0, turn: 0, inTurn: false, turnSteps: 0, compactions: 0, compacting: false, attempts: 0, surfaceRevision: 0 }
  },
  apply(s, { type, data, seq, surfaceOp }) {
    // Inherited surface messages still belong to model input, not to this chat's counters.
    if (s.system === null && surfaceOp === 'append') s = { ...s, system: type === 'system/message' }
    if (seq < s.inherited) return s
    if (surfaceOp?.op === 'replace') s = { ...s, surfaceRevision: seq + 1 }
    switch (type) {
      case 'turn/start':
        if (s.turn === data.turn) return s
        return { ...s, turns: s.turns + 1, turn: data.turn, inTurn: true, turnSteps: 0, open: null }
      case 'step/start':
        return { ...s, open: { turn: data.turn, step: data.step, reply: null }, ready: false }
      case 'assistant/message':
        if (!same(s.open, data) || data.interrupted) return s
        return { ...s, open: { ...s.open, reply: seq } }
      case 'step/end':
        if (!same(s.open, data)) return s
        // step/end also fires on exceptions. Count only attempts with a settled reply.
        if (s.open.reply === null || same(s.last, data)) return { ...s, open: null, ready: false }
        return { ...s, total: s.total + 1, turnSteps: s.turnSteps + 1, last: s.open, open: null, ready: true }
      case 'turn/end':
        return { ...s, inTurn: false, open: null,
          ready: s.ready && ['completed', 'max-tokens'].includes(data.reason.kind) }
      case 'compaction/start':
        return { ...s, compacting: true, attempts: s.attempts + 1 }
      case 'compaction/end': {
        const closed = { ...s, compacting: false, attempts: s.attempts + (s.compacting ? 0 : 1) }
        return data.error === undefined
          ? { ...closed, compacted: s.total, compactions: s.compactions + 1, failed: -1 }
          : { ...closed, failed: s.total }
      }
      default:
        return s
    }
  },
}

const modes = ['every', 'once', 'at', 'turn']
// Old v1 rows without child settings remain valid. Plugin-only outcomes live independently of rule changes.
export const spec = {
  name: 'local_step_compact', version: 1,
  tables: { rules: { valueSchema: {
    parse(rule) {
      if (!rule || (rule.backup !== undefined && !validBackup(rule.backup)) ||
          (rule.reasoningEffort !== undefined && !validReasoningEffort(rule.reasoningEffort)) ||
          !modes.includes(rule.mode) || !positive(rule.n) || !count(rule.base) ||
          !count(rule.createdAt) || (rule.children !== undefined && (!count(rule.children.since) ||
            !Array.isArray(rule.children.starts) || !rule.children.starts.every(row => Array.isArray(row) &&
              row.length === 3 && typeof row[0] === 'string' && count(row[1]) && count(row[2])))) || (rule.mode === 'at' && rule.n <= rule.base)) {
        throw new Error('Invalid step compaction rule')
      }
      return rule
    },
  } } },
}
export const metricsSpec = {
  name: 'local_step_compact_metrics', version: 1,
  tables: { outcomes: { valueSchema: { parse(row) {
    if (!row || ![row.createdAt, row.triggered, row.succeeded].every(count) || row.triggered < row.succeeded) {
      throw new Error('Invalid step compaction outcomes')
    }
    return row
  } } } },
}

export const help = [
  '仅当前会话生效，也可直接使用输入框下方的「按步压缩」。',
  '调整同一规则的步数会保留进度。若新上限已达到，请在面板确认后生效。',
  '/stepcompact turn 20 每轮到第 20 步压缩一次',
  '/stepcompact 20 每累计 20 步压缩，跨轮计步',
  '/stepcompact once 20 累计 20 步只压缩一次',
  '/stepcompact at 100 会话累计到第 100 步只压缩一次',
  '/stepcompact status 查看进度 · /stepcompact off 关闭',
].join('\n')

export function parseLine(raw) {
  const line = raw.trim().toLowerCase()
  if (!line || line === 'status' || line === 'help' || line === 'off') return { action: line || 'status' }
  const match = /^(?:(every|once|at|turn)\s+)?(\d+)$/.exec(line)
  return match ? { action: match[1] || 'every', steps: Number(match[2]) } : null
}

export function validRequest(req) {
  if (!req || typeof req !== 'object' || Object.keys(req).some(k => k !== 'action' && k !== 'steps')) return false
  if (['status', 'help', 'off'].includes(req.action)) return req.steps === undefined || req.steps === 0
  return modes.includes(req.action) && positive(req.steps)
}

// Edits retain the running interval. A fresh rule never silently reuses a completed one-shot.
export function editOptions(s, rule) {
  const active = rule && !schedule(s, rule).done ? rule : null
  const everyStart = active?.mode === 'every' ? Math.max(active.base, s.compacted) : s.total
  const onceStart = active?.mode === 'once' ? active.base : s.total
  const turnStart = s.total - s.turnSteps
  const canEditTurn = active?.mode === 'turn' && s.inTurn && s.compacted <= turnStart
  return {
    every: { elapsed: s.total - everyStart, min: 1 },
    once: { elapsed: s.total - onceStart, min: Math.max(1, s.compacted - onceStart + 1) },
    at: { elapsed: s.total, min: (active?.mode === 'at' ? s.compacted : s.total) + 1 },
    turn: { elapsed: s.inTurn ? s.turnSteps : 0, min: 1, next: !s.inTurn || s.compacted > turnStart, canEditTurn },
  }
}

export function changeRule(s, rule, req, createdAt) {
  const mode = req.action, n = req.steps
  const options = editOptions(s, rule)[mode]
  if (n < options.min) return { min: options.min }
  let base = s.total
  const editing = rule?.mode === mode && !schedule(s, rule).done
  if (editing && (mode === 'every' || mode === 'once')) base = rule.base
  // An absolute target can precede the original save point, but must not have been compacted already.
  if (editing && mode === 'at') base = Math.min(n - 1, rule.base)
  if (mode === 'turn' && options.canEditTurn) base = s.total - s.turnSteps
  const candidate = { mode, n, base, createdAt }
  return { candidate, plan: schedule(s, candidate) }
}

// One scheduler for the command, the dock, and the automatic trigger. Only completed steps advance it.
export function schedule(s, rule) {
  if (!rule) return { due: false, done: false, left: null, target: null, span: 0, elapsed: 0, nextTurn: false, text: '未开启' }
  const { base, mode, n } = rule
  if (mode === 'turn') {
    const start = s.total - s.turnSteps
    const reached = s.turnSteps >= n
    const spent = s.compacted > start
    const due = reached && !spent && start + n > base && (s.inTurn || s.ready)
    const nextTurn = !due && (!s.inTurn || reached || spent)
    const elapsed = nextTurn ? 0 : s.turnSteps
    const left = Math.max(0, n - elapsed)
    return { due, done: false, nextTurn, left, elapsed, target: n, span: n,
      text: `每轮第 ${n} 步触发一次，${nextTurn ? '从下一轮计步' : due ? '已达标' : `还差 ${left} 步`}` }
  }
  const start = mode === 'every' ? Math.max(base, s.compacted) : mode === 'at' ? 0 : base
  const target = mode === 'at' ? n : start + n
  const done = mode !== 'every' && s.compacted >= target
  const left = done ? null : Math.max(0, target - s.total)
  const elapsed = done ? n : Math.max(0, s.total - start)
  const label = mode === 'every' ? `跨轮累计，每 ${n} 步压缩一次` : '单次'
  return { due: left === 0, done, left, target, elapsed, span: n, nextTurn: false,
    text: done ? `单次规则已完成（目标第 ${target} 步）`
      : `${label}，目标累计第 ${target} 步${left > 0 ? `，还差 ${left} 步` : ''}` }
}

export function historyRange(session, s) {
  // Surface order, not numeric seq order. Keep the newest reply and its complete batch of results.
  const nodes = session.surface.nodes
  const first = s.system ? 1 : 0
  const tail = nodes.indexOf(s.last.reply)
  if (s.system === null || tail <= first) return null
  return [nodes[first], nodes[tail - 1]]
}
