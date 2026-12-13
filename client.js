window.__ModuleLoader__.load({
  id: '@local/dsh-step-compact',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const { createElement: h, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useId } = React
    const key = 'localStepCompact', slot = 'conversation.composer.dock'
    const modes = ['every', 'turn', 'once', 'at']
    const zh = {
      name: '按步压缩', on: '已启用', off: '未启用', done: '单次已完成', loading: '读取中…', unknown: '状态未知',
      active: '正在压缩', waiting: '等待压缩', next: '下轮第 {n} 步', remaining: '还剩 {n} 步', retryStep: '下步重试',
      label: '{name}，{state}', tip: '{name}，{state}，{status}', progress: '本次压缩进度',
      ratio: '{a} / {b} 步', everyRule: '每隔 {n} 步', turnRule: '每轮第 {n} 步', onceRule: '单次累计 {n} 步', atRule: '累计到第 {n} 步',
      close: '关闭面板', enable: '启用按步压缩', apply: '保存修改', disable: '关闭按步压缩', reset: '恢复当前值',
      mode: '触发方式', threshold: '步数上限', every: '每隔 N 步', turn: '每轮第 N 步', once: '累计 N 步一次', at: '累计到第 N 步一次',
      everyHint: '跨轮累计，每次成功压缩后重新计步。', turnHint: '本轮按已完成步数计，每轮最多压缩一次。',
      onceHint: '跨轮累计，成功压缩一次后自动关闭。', atHint: '按会话总步数计，压缩一次后自动关闭。',
      nextHint: '从下一轮开始，在第 {n} 步触发。', startHint: '从保存时开始计步，还需 {n} 步。',
      keep: '已积累 {a} 步，改后还剩 {b} 步。', due: '已积累 {a} 步，已达到新上限。保存时需确认。',
      turns: '累计轮数', total: '累计步数', turnSteps: '本轮完成', prior: '上轮完成', current: '本轮第 {n} 步进行中',
      compressed: '全部压缩', runs: '按步触发', sent: '模型输入', retained: '当前上下文', statistics: '会话统计', about: '统计说明',
      historyHint: '全部压缩包含手动、系统和插件成功生成的摘要。', stats: '自 1.1 版起，按步触发 {a} 次，成功 {b} 次。',
      allStats: '全部压缩成功 {a} 次，失败 {b} 次。', context: '当前上下文保留 {n} 步。', last: '最近一次成功压缩在累计第 {n} 步。',
      sentHint: '模型输入按最近一次主模型请求中的历史助手消息数计算。', initial: '本次加载后尚无主模型请求，暂显示上下文保留步数。',
      scope: '仅当前会话。摘要可能消耗模型额度并省略细节。', saved: '修改已保存', enabled: '已启用', disabled: '已关闭，系统自带压缩不受影响。',
      success: '压缩成功', saving: '保存中…', invalid: '请输入有效的正整数。', past: '目标至少为 {n} 步，请避开已压缩的历史。',
      session: '会话暂不可用，请重新打开。', cancelled: '已取消。', saveError: '保存失败，请检查本地存储。',
      readError: '正在重新连接按步压缩插件…', refresh: '重试', unsupported: '当前预设不支持原生压缩。',
      short: '可压缩的历史太短。', summary: '未能生成更短的摘要。', busy: '压缩进行中，请稍后修改。',
      changed: '压缩时历史发生了变化。', commit: '摘要提交失败，请检查会话。', persistence: '摘要保存失败，请检查会话。',
      statsWarning: '按步触发次数暂未持久保存。', reschedule: '完成下一步后再试。', rescheduleTurn: '新一轮将重新计步。',
      conflict: '压缩进度或规则已更新，请恢复当前值后再修改。', unconfirmed: '未收到保存结果，正在重新读取规则。',
      expired: '确认已失效，请重新核对后保存。', reviewTitle: '已达到新上限', reviewBody: '已积累 {a} 步，新上限为 {b} 步。',
      compactName: '压缩', reviewRule: '{before} → {after}', waitForStep: '等待步骤完成',
      reviewHint: '确认后保存新规则并尝试压缩一次。正常空闲时立即执行，运行中或中断后等步骤安全结束。',
      untouched: '取消会保留原规则。', back: '取消', accept: '确认保存并压缩',
    }
    const en = {
      name: 'Step compaction', on: 'On', off: 'Off', done: 'One-shot done', loading: 'Loading…', unknown: 'Status unknown',
      active: 'Compacting', waiting: 'Waiting to compact', next: 'Next turn, step {n}', remaining: '{n} steps left', retryStep: 'Retry next step',
      label: '{name}, {state}', tip: '{name}, {state}, {status}', progress: 'Progress to next compaction',
      ratio: '{a} / {b} steps', everyRule: 'Every {n} steps', turnRule: 'Step {n} per turn', onceRule: 'Once after {n} steps', atRule: 'Once at step {n}',
      close: 'Close panel', enable: 'Enable step compaction', apply: 'Save changes', disable: 'Turn off', reset: 'Reset fields',
      mode: 'Trigger', threshold: 'Step limit', every: 'Every N steps', turn: 'Step N per turn', once: 'Once after N steps', at: 'Once at total N',
      everyHint: 'Count across turns. Each successful compaction resets the counter.', turnHint: 'Count completed steps in this turn. At most one compaction per turn.',
      onceHint: 'Count across turns and stop after one successful compaction.', atHint: 'Use the chat total and stop after one successful compaction.',
      nextHint: 'Start next turn at step {n}.', startHint: 'Count from now. {n} steps left after saving.',
      keep: '{a} steps counted. {b} left after saving.', due: 'Already counted {a} steps. Saving will ask for confirmation.',
      turns: 'Total turns', total: 'Total steps', turnSteps: 'This turn', prior: 'Last turn', current: 'Running step {n} of this turn',
      compressed: 'Compactions', runs: 'Triggered', sent: 'Model input', retained: 'Context', statistics: 'Chat statistics', about: 'About the counts',
      historyHint: 'Compactions include all successful manual, system and scheduled summaries.', stats: 'Since v1.1, {a} scheduled attempts with {b} successful.',
      allStats: 'All sources had {a} successes and {b} failures.', context: 'Current context holds {n} steps.', last: 'Last compacted at step {n} overall.',
      sentHint: 'Model input counts prior assistant messages in the latest main model request.', initial: 'No main request since loading. Showing retained steps instead.',
      scope: 'This chat only. Summaries may cost tokens and omit details.', saved: 'Changes saved', enabled: 'Enabled', disabled: 'Off. Built-in compaction remains available.',
      success: 'Compacted', saving: 'Saving…', invalid: 'Enter a valid positive whole number.', past: 'Choose at least {n} steps to skip already compacted history.',
      session: 'Chat unavailable. Reopen this chat.', cancelled: 'Cancelled.', saveError: 'Save failed. Check local storage.',
      readError: 'Reconnecting to step compaction…', refresh: 'Retry', unsupported: 'This preset does not support native compaction.',
      short: 'Too little history to compact.', summary: 'Could not produce a shorter summary.', busy: 'Wait for compaction to finish before editing.',
      changed: 'History changed during compaction.', commit: 'Could not commit the summary.', persistence: 'Could not save the summary.',
      statsWarning: 'Attempt counts have not been saved.', reschedule: 'Retry after the next completed step.', rescheduleTurn: 'The count resets next turn.',
      conflict: 'Progress or rule changed. Reset the fields before editing.', unconfirmed: 'Save unconfirmed. Rechecking the rule.',
      expired: 'Confirmation expired. Check your settings and save again.', reviewTitle: 'New limit reached', reviewBody: '{a} steps counted against a new limit of {b}.',
      compactName: 'Compact', reviewRule: '{before} → {after}', waitForStep: 'Waiting for a step to finish',
      reviewHint: 'Save and attempt one compaction at the next safe point. Normally this is now if idle, or after a completed step if running or interrupted.',
      untouched: 'Cancel to keep your existing rule.', back: 'Cancel', accept: 'Save and compact',
    }
    const css = `
      .lsc-trigger,.lsc-pop,.lsc-pop *{box-sizing:border-box}
      button.lsc-trigger{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;gap:4px;vertical-align:middle;white-space:nowrap;height:23px;padding:0 5px;margin:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font:inherit;font-size:12px;line-height:1;cursor:pointer}
      button.lsc-trigger[data-on=true]{font-weight:500}
      button.lsc-trigger[data-on=true],.lsc-pop .lsc-on,.lsc-pop .lsc-good{color:var(--dsw-alias-state-success-primary)}
      button.lsc-trigger[data-on=true]:is(:hover,[aria-expanded=true]),.lsc-pop button:hover:not(:disabled):not(.lsc-primary){background:var(--dsw-alias-bg-layer-2)}
      button.lsc-trigger[data-on=false][aria-expanded=true]{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}
      @media(hover:hover){button.lsc-trigger[data-on=false]:hover{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}}
      button.lsc-trigger:focus-visible,.lsc-pop :is(button,select,input,summary):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
      .lsc-trigger svg,.lsc-pop svg{display:block;flex:none}
      .lsc-pop{position:fixed;z-index:1100;overflow:auto;overscroll-behavior:contain;width:min(350px,calc(100vw - 20px));padding:15px 16px;border-radius:16px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);box-shadow:0 8px 36px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent),0 2px 6px color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.5;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;text-align:start;white-space:normal;cursor:auto}
      .lsc-pop :is(button,input,select){font:inherit;color:inherit;min-width:0;max-width:100%;border-radius:8px;margin:0}
      .lsc-pop button{display:inline-flex;align-items:center;justify-content:center;min-height:30px;padding:4px 9px;background:transparent;border:0;cursor:pointer;font-weight:500}
      .lsc-pop :disabled{opacity:.5;cursor:default}.lsc-pop .lsc-primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);padding:6px 13px;border-radius:9px}
      .lsc-pop .lsc-primary:hover:not(:disabled){opacity:.88}.lsc-pop .lsc-mute,.lsc-pop .lsc-mini,.lsc-pop .lsc-quiet{color:var(--dsw-alias-label-secondary)}
      .lsc-pop .lsc-mini{font-size:12px;line-height:1.55}.lsc-pop .lsc-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between}
      .lsc-pop .lsc-head{display:flex;align-items:center;gap:8px;margin:-2px 0 12px}.lsc-pop .lsc-head strong{font-size:15px;font-weight:600}.lsc-pop .lsc-head span{font-size:12px;margin-inline-start:auto}
      .lsc-pop button.lsc-close{min-height:26px;width:26px;padding:0;margin-inline-end:-5px;color:var(--dsw-alias-label-secondary)}
      .lsc-pop .lsc-progress{margin-bottom:14px}.lsc-pop .lsc-main{font-size:18px;line-height:1.4;font-weight:600}.lsc-pop .lsc-track{height:5px;border-radius:6px;overflow:hidden;margin-top:8px;background:var(--dsw-alias-border-l1)}
      .lsc-pop .lsc-track i{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-state-success-primary)}
      .lsc-pop .lsc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:12px 10px;gap:12px 6px;background:var(--dsw-alias-bg-layer-1);border-radius:11px;margin:0;text-align:center}
      .lsc-pop dt{margin:0;font-size:12px;line-height:1.35;color:var(--dsw-alias-label-secondary)}.lsc-pop dd{margin:3px 0 0;font-size:16px;font-weight:550;line-height:1.35}
      .lsc-pop details{margin:0}.lsc-pop summary{cursor:pointer;padding:4px 0;list-style:revert}.lsc-pop .lsc-info{margin-top:5px;gap:4px 8px}
      .lsc-pop .lsc-editor{border-top:1px solid var(--dsw-alias-border-l1);margin-top:10px;padding-top:13px}.lsc-pop .lsc-fields{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(86px,1fr);gap:10px;margin-bottom:7px}
      .lsc-pop label{display:flex;min-width:0;flex-direction:column;gap:5px;font-size:12px;color:var(--dsw-alias-label-secondary)}
      .lsc-pop :is(select,input){display:block;width:100%;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);height:34px;font-size:13px;border:1px solid var(--dsw-alias-border-l2);padding:4px 8px}
      .lsc-pop input[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}.lsc-pop .lsc-err{color:var(--dsw-alias-state-error-primary)}.lsc-pop .lsc-caution{color:var(--dsw-alias-state-warn-primary)}
      .lsc-pop .lsc-controls{margin-top:13px}.lsc-pop .lsc-controls .lsc-primary{margin-inline-start:auto}.lsc-pop .lsc-quiet{padding-inline:5px}
      .lsc-pop .lsc-note{margin-top:7px;font-size:12px}.lsc-pop .lsc-review h3{font-size:16px;font-weight:600;margin:0 0 6px}.lsc-pop .lsc-review p{margin:7px 0}.lsc-pop .lsc-review .lsc-row{justify-content:space-between;flex-direction:row-reverse;gap:10px;margin-top:16px}
      .lsc-trigger .lsc-short{display:none}.lsc-pop .lsc-cancel{min-width:75px;border:1px solid var(--dsw-alias-border-l2)}
      @media(max-width:520px){button.lsc-trigger{gap:3px;padding:0 3px}.lsc-trigger .lsc-caret{display:none}}
      @media(max-width:360px){.lsc-pop{padding:12px}.lsc-pop .lsc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.lsc-pop .lsc-fields{grid-template-columns:1fr}.lsc-trigger .lsc-text{display:none}.lsc-trigger .lsc-short{display:inline}}
      @media(pointer:coarse){button.lsc-trigger{min-height:32px;padding-inline:6px}.lsc-pop input{font-size:16px}.lsc-pop .lsc-controls button,.lsc-pop .lsc-review button{min-height:38px}}
    `

    const icon = (path, size = 15, className) => h('svg', { width: size, height: size, viewBox: '0 0 20 20',
      fill: 'none', 'aria-hidden': true, className }, h('path', { d: path, stroke: 'currentColor',
      strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    const symbol = 'M3 10h14M6 3l4 4 4-4M6 17l4-4 4 4'
    const label = (t, k, n) => t(k, { n })
    function transport(ctx, sessionId, payload, signal) {
      return ctx.connection.rpc.call('/api', 'local-step-compact', { sessionId, ...payload }, signal)
    }
    // One outstanding read per visible button. Writes supersede older reads.
    function useDashboard(ctx, sessionId) {
      const [state, setState] = useState(null), [error, setError] = useState(null)
      const [saving, setSaving] = useState(false), [readError, setReadError] = useState(null)
      const [refresh, setRefresh] = useState(0)
      const controller = useRef(null), pending = useRef(null), serial = useRef(0)
      const reload = () => setRefresh(r => r + 1)
      useEffect(() => () => { serial.current++; controller.current?.abort(); pending.current?.abort() }, [])
      useEffect(() => {
        if (saving) return
        const job = new AbortController(), id = ++serial.current
        controller.current = job
        let timer, failures = 0
        async function listen() {
          let cursor
          while (!job.signal.aborted && id === serial.current) {
            try {
              const result = await transport(ctx, sessionId, { req: { action: 'status' }, ...cursor },
                AbortSignal.any([job.signal, AbortSignal.timeout(35000)]))
              if (id !== serial.current || job.signal.aborted) return
              if (!result.ok) throw result.error
              if (result.value !== null) {
                const data = result.value
                if (data.sessionId !== sessionId || !Number.isSafeInteger(data.revision) || !data.options) throw Error()
                cursor = { after: data.revision, createdAt: data.createdAt }
                setState(data)
              }
              setReadError(null)
              failures = 0
            } catch (err) {
              if (id !== serial.current || job.signal.aborted) return
              setReadError(err?.code === 'session' ? 'session' : 'readError')
              timer = setTimeout(listen, Math.min(15000, 1000 * 2 ** failures++))
              return
            }
          }
        }
        listen()
        return () => { clearTimeout(timer); job.abort() }
      }, [ctx, sessionId, refresh, saving])
      async function save(req, review) {
        if (!state || pending.current || readError) return null
        controller.current?.abort()
        const job = new AbortController(), id = ++serial.current
        pending.current = job
        setError(null)
        setSaving(true)
        try {
          const reply = await transport(ctx, sessionId, { req, createdAt: state.createdAt,
            expected: state.ruleKey, ...(review ? { review } : {}) }, AbortSignal.any([job.signal, AbortSignal.timeout(15000)]))
          if (job.signal.aborted || id !== serial.current) return null
          if (!reply.ok) {
            const { code, details } = reply.error
            if (code === 'confirm' && details?.review && details.mode === req.action && details.threshold === req.steps) return { review: details }
            setError(Object.hasOwn(zh, code) ? code : 'saveError')
            return null
          }
          if (reply.value?.sessionId !== sessionId) throw Error()
          setState(reply.value)
          return { saved: true }
        } catch {
          if (!job.signal.aborted && id === serial.current) setError('unconfirmed')
          return null
        } finally {
          if (id === serial.current) { pending.current = null; setSaving(false); reload() }
        }
      }
      return { state, readError, saving, error, clear: () => setError(null), save, reload }
    }

    // The composer contains fixed elements, so render only the open panel through
    // a React portal. Measure this plugin's own button, never surrounding controls.
    function usePlacement(anchor, box) {
      const [style, setStyle] = useState({ visibility: 'hidden' })
      useLayoutEffect(() => {
        let last = '', frame
        function locate() {
          const trigger = anchor.current, panel = box.current
          if (!trigger || !panel) return
          const rect = trigger.getBoundingClientRect(), vp = window.visualViewport
          const x = vp?.offsetLeft ?? 0, y = vp?.offsetTop ?? 0
          const width = vp?.width ?? window.innerWidth, height = vp?.height ?? window.innerHeight
          const w = Math.max(0, Math.min(350, width - 20))
          const left = Math.round(Math.max(x + 10, Math.min(rect.right - w, x + width - w - 10)))
          const above = rect.top - y - 18, below = y + height - rect.bottom - 18
          const up = above >= below || above >= 420
          const maxHeight = Math.max(0, Math.floor(up ? above : below))
          const pos = { left, width: w, maxHeight, ...(up ? { bottom: Math.round(window.innerHeight - rect.top + 8) }
            : { top: Math.round(rect.bottom + 8) }) }
          const hash = JSON.stringify(pos)
          if (last !== hash) { last = hash; setStyle(pos) }
        }
        const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(locate) }
        locate()
        const observer = new ResizeObserver(update)
        observer.observe(anchor.current); observer.observe(box.current)
        window.addEventListener('resize', update)
        window.addEventListener('scroll', update, true)
        window.visualViewport?.addEventListener('resize', update)
        window.visualViewport?.addEventListener('scroll', update)
        return () => {
          observer.disconnect(); cancelAnimationFrame(frame)
          window.removeEventListener('resize', update)
          window.removeEventListener('scroll', update, true)
          window.visualViewport?.removeEventListener('resize', update)
          window.visualViewport?.removeEventListener('scroll', update)
        }
      }, [anchor, box])
      return style
    }

    function nextLabel(t, data) {
      if (data.active || data.compacting) return t('active')
      if (!data.enabled) return ''
      if (data.supported === false) return t('unsupported')
      if (data.plan.nextTurn) return label(t, 'next', data.rule.n)
      if (data.retry) return t('retryStep')
      if (data.waitForStep) return t('waitForStep')
      return data.plan.due ? t('waiting') : label(t, 'remaining', data.plan.left)
    }
    function Numbers({ data, t }) {
      const { plan, rule } = data
      const percent = plan.span ? Math.min(100, Math.round(plan.elapsed * 100 / plan.span)) : 0
      const cell = (key, n, title) => h('div', { title }, h('dt', null, t(key)), h('dd', null, n))
      const stats = t('stats', { a: data.triggered, b: data.succeeded })
      return h(React.Fragment, null,
        data.enabled && data.supported !== false && h('div', { className: 'lsc-progress' },
          h('div', { className: 'lsc-row' }, h('strong', { className: 'lsc-main' }, nextLabel(t, data)),
            h('span', { className: 'lsc-mini' }, plan.nextTurn ? label(t, rule.mode + 'Rule', rule.n)
              : t('ratio', { a: plan.elapsed, b: plan.span }))),
          !plan.nextTurn && h('div', { className: 'lsc-track', role: 'progressbar', 'aria-label': t('progress'),
            'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuetext': nextLabel(t, data) },
            h('i', { style: { width: percent + '%' } }))),
        h('dl', { className: 'lsc-grid', 'aria-label': t('statistics') },
          cell('turns', data.turns), cell('total', data.total), cell(data.inTurn ? 'turnSteps' : 'prior', data.turnSteps),
          cell('compressed', data.compactions, t('historyHint')), cell('runs', data.triggered, stats),
          cell(data.sent === null ? 'retained' : 'sent', data.sent ?? data.retained, t(data.sent === null ? 'initial' : 'sentHint'))),
        h('div', { className: 'lsc-row lsc-info lsc-mini' },
          h('details', null, h('summary', null, t('about')),
            h('div', null, t('historyHint'), ' ', t('allStats', { a: data.compactions, b: Math.max(0, data.attempts - data.compactions - Number(data.compacting)) })),
            h('div', null, stats), data.lastCompact !== null && h('div', null, label(t, 'last', data.lastCompact)),
            h('div', null, label(t, 'context', data.retained), ' ', t(data.sent === null ? 'initial' : 'sentHint'))),
          data.step && h('span', null, label(t, 'current', data.step))),
        data.statsWarning && h('div', { className: 'lsc-note lsc-caution' }, t('statsWarning')),
        data.warning && data.enabled && !data.active && !data.compacting && h('div', { className: 'lsc-note lsc-caution', role: 'status' },
          t(data.warning), ' ', data.retry && t(plan.nextTurn ? 'rescheduleTurn' : 'reschedule')))
    }

    function Popover({ t, anchor, panelId, close, dashboard, stateLabel }) {
      const { state: data, readError, saving, error, clear, save, reload } = dashboard
      const box = useRef(null), exit = useRef(null), cancel = useRef(null), input = useRef(null)
      const messageId = useId(), headingId = useId(), style = usePlacement(anchor, box)
      const [draft, setDraft] = useState(null), [review, setReview] = useState(null)
      const [feedback, setFeedback] = useState(null), previous = useRef(data?.compactions)
      const editing = !!data?.enabled, busy = data?.active || data?.compacting
      const mode = draft?.mode ?? (editing ? data.rule.mode : 'every')
      const value = draft?.value ?? String(editing ? data.rule.n : 20)
      const n = Number(value), opt = data?.options[mode]
      const dirty = !editing || mode !== data.rule.mode || n !== data.rule.n
      const stale = draft && (data?.ruleKey !== draft.original || data.createdAt !== draft.createdAt)
      const invalid = !data ? null : stale ? 'conflict' : !/^\d+$/.test(value) || n < 1 || !Number.isSafeInteger(n + data.total)
        ? 'invalid' : n < opt.min ? 'past' : null
      const locked = !!readError || saving || !data
      const blocked = locked || busy || !!invalid || data?.supported === false || !dirty
      const outdated = !!review && (stale || review.ruleKey !== data?.ruleKey ||
        review.mode === 'turn' && (review.turns !== data.turns || !data.inTurn))
      const focus = el => el?.focus({ preventScroll: true })
      const back = () => { setReview(null); clear() }
      const reset = () => { setDraft(null); setFeedback(null); back() }
      const change = (next, text) => {
        clear(); setFeedback(null)
        setDraft({ mode: next, value: text, original: draft?.original ?? data.ruleKey, createdAt: draft?.createdAt ?? data.createdAt })
      }
      useEffect(() => {
        const outside = event => {
          if (!anchor.current?.contains(event.target) && !box.current?.contains(event.target)) close(false)
        }
        document.addEventListener('pointerdown', outside, true)
        document.addEventListener('focusin', outside, true)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          document.removeEventListener('focusin', outside, true)
        }
      }, [anchor, close])
      const wasReview = useRef(false)
      const [armed, setArmed] = useState(null)
      useEffect(() => {
        const field = input.current
        if (review) focus(cancel.current)
        else if (wasReview.current && field && !field.disabled) focus(field)
        else focus(exit.current)
        wasReview.current = !!review
        if (!review) return
        const timer = setTimeout(() => setArmed(review.review), 450)
        return () => clearTimeout(timer)
      }, [review])
      useEffect(() => {
        if (data && data.compactions > previous.current) setFeedback('success')
        previous.current = data?.compactions
      }, [data?.compactions])
      useEffect(() => {
        if (!feedback) return
        const timeout = setTimeout(() => setFeedback(null), 3000)
        return () => clearTimeout(timeout)
      }, [feedback])
      async function commit(action, proof) {
        if (locked || (action !== 'off' && (blocked || outdated))) return
        setFeedback(null)
        const result = await save(action === 'off' ? { action } : { action, steps: n }, proof)
        if (result?.review) { setReview(result.review); return }
        setReview(null)
        if (result?.saved) {
          setDraft(null)
          setFeedback(action === 'off' ? 'disabled' : editing ? 'saved' : 'enabled')
        }
      }
      function preview() {
        if (invalid) return label(t, invalid, opt.min)
        if (mode === 'turn' && (opt.next || (n <= opt.elapsed && !opt.canEditTurn) || (!dirty && data.plan.nextTurn))) return label(t, 'nextHint', n)
        if (!dirty) return t(mode + 'Hint')
        if (opt.elapsed || mode === 'at') return t(opt.elapsed >= n ? 'due' : 'keep', { a: opt.elapsed, b: n - opt.elapsed })
        return mode === 'every' || mode === 'once' ? label(t, 'startHint', n) : t(mode + 'Hint')
      }
      const fields = data && h('div', { className: 'lsc-editor' },
        h('div', { className: 'lsc-fields' },
          h('label', null, t('mode'), h('select', { value: mode, disabled: locked || busy || !!stale,
            onChange: e => {
              const next = e.target.value
              change(next, editing && next === data.rule.mode ? String(data.rule.n)
                : next === 'at' && n <= data.total ? String(data.total + 20) : value)
            } }, ...modes.map(k => h('option', { key: k, value: k }, t(k))))),
          h('label', null, t('threshold'), h('input', { ref: input, type: 'text', inputMode: 'numeric', maxLength: 16,
            value, disabled: locked || busy || !!stale, 'aria-invalid': !!invalid, 'aria-describedby': messageId,
            onChange: e => change(mode, e.target.value.trim()) }))),
        h('div', { id: messageId, className: 'lsc-mini' + (invalid ? ' lsc-err' : ''), 'aria-live': 'polite' }, preview()),
        stale && h('button', { type: 'button', onClick: reset }, t('reset')),
        h('div', { className: 'lsc-mini' }, t('scope')),
        h('div', { className: 'lsc-row lsc-controls' },
          editing && h('button', { type: 'button', className: 'lsc-quiet', disabled: locked || !!stale, onClick: () => commit('off') }, t('disable')),
          h('button', { type: 'button', className: 'lsc-primary', disabled: blocked, onClick: () => commit(mode) },
            t(saving ? 'saving' : editing ? 'apply' : 'enable'))))
      const confirmation = review && h('div', { className: 'lsc-review' },
        h('h3', { className: 'lsc-caution', id: headingId + '-review' }, t('reviewTitle')),
        h('div', { id: messageId },
          !outdated && data.rule && h('p', null, h('strong', null, t('reviewRule', {
            before: label(t, data.rule.mode + 'Rule', data.rule.n), after: label(t, review.mode + 'Rule', review.threshold) }))),
          !outdated && h('p', null, t('reviewBody', { a: Math.max(review.elapsed, opt.elapsed), b: review.threshold })),
          !outdated && h('p', null, t('reviewHint')),
          !outdated && h('p', { className: 'lsc-mini' }, t('scope'), ' ', t('untouched')),
          outdated && h('p', { className: 'lsc-err', role: 'alert' }, t('expired'))),
        h('div', { className: 'lsc-row' },
          h('button', { type: 'button', className: 'lsc-cancel', ref: cancel, disabled: saving, onClick: outdated ? reset : back }, t('back')),
          h('button', { type: 'button', className: 'lsc-primary', disabled: blocked || outdated || armed !== review.review,
            onClick: () => commit(review.mode, review.review) }, t(saving ? 'saving' : 'accept'))))
      return createPortal(h('section', { id: panelId, ref: box, role: 'dialog',
        'aria-labelledby': review ? headingId + '-review' : headingId, 'aria-describedby': review ? messageId : undefined,
        className: 'lsc-pop', style, onClick: e => e.stopPropagation(), onPointerDown: e => e.stopPropagation(),
        onKeyDown: e => {
          e.stopPropagation()
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') { e.preventDefault(); if (review && !saving) back(); else close(true) }
          if (e.key === 'Enter' && e.target === input.current) { e.preventDefault(); if (!e.repeat && !review) commit(mode) }
        } },
        h('div', { className: 'lsc-head' }, icon(symbol, 17), h('strong', { id: headingId }, t('name')),
          h('span', { className: editing && !readError ? 'lsc-on' : 'lsc-mute' }, stateLabel),
          h('button', { type: 'button', ref: exit, className: 'lsc-close', 'aria-label': t('close'), title: t('close'),
            onClick: () => close(true) }, icon('M5 5l10 10M15 5L5 15', 17))),
        readError && h('div', { className: 'lsc-err', role: 'status' }, t(readError), h('button', { type: 'button', onClick: reload }, t('refresh'))),
        data?.supported === false && h('div', { className: 'lsc-caution' }, t('unsupported')),
        review ? confirmation : data && h(React.Fragment, null, h(Numbers, { data, t }), fields),
        error && h('div', { className: 'lsc-note lsc-err', role: 'alert' }, label(t, error, opt?.min)),
        feedback && !error && !readError && h('div', { className: 'lsc-note lsc-good', role: 'status' }, t(feedback))), document.body)
    }

    function Button({ ctx, t, sessionId }) {
      const dashboard = useDashboard(ctx, sessionId)
      const [open, setOpen] = useState(false), anchor = useRef(null), panelId = useId()
      const close = React.useCallback(restore => {
        setOpen(false)
        if (restore) anchor.current?.focus({ preventScroll: true })
      }, [])
      const { state: data, readError } = dashboard
      const on = !!data?.enabled && !readError
      const stateLabel = t(readError ? 'unknown' : !data ? 'loading' : data.plan.done ? 'done' : on ? 'on' : 'off')
      const status = data && !readError && nextLabel(t, data)
      const tip = t(status ? 'tip' : 'label', { name: t('name'), state: stateLabel, status: status || '' })
      return h(React.Fragment, null, h('style', null, css),
        h('button', { type: 'button', className: 'lsc-trigger', ref: anchor, 'data-on': on,
          'aria-label': tip, title: tip, 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? panelId : undefined,
          onClick: e => { e.stopPropagation(); if (open) close(true); else { dashboard.clear(); setOpen(true) } },
          onKeyDown: e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(true) } } },
          icon(on ? 'M3 10h14M6 3l4 4 4-4M7 14l2.5 2.5L14 12' : symbol),
          h('span', { className: 'lsc-text' }, t('name')), h('span', { className: 'lsc-short' }, t('compactName')),
          icon(open ? 'M5 7.5l5 5 5-5' : 'M5 12.5l5-5 5 5', 12, 'lsc-caret')),
        open && h(Popover, { key: data?.createdAt ?? 0, t, anchor, panelId, close, dashboard, stateLabel }))
    }
    return {
      inject: ['slots', 'locale', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(key, { zh, en }))
        const t = ctx.locale.bind(key)
        const subscribe = fn => ctx.locale.subscribe(fn), get = () => ctx.locale.getSnapshot()
        const generation = ctx.connection.generation
        function Entry({ sessionId, useSession }) {
          useSyncExternalStore(subscribe, get)
          const link = useSyncExternalStore(generation.subscribe, generation.getSnapshot)
          const hidden = useSession(s => !!(s.subagent || s.removed))
          if (!sessionId || hidden) return null
          return h(Button, { key: sessionId + ':' + (link?.id ?? 0), ctx, t, sessionId })
        }
        ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, id: 'local-step-compact', order: 2,
          label: () => t('name') }, Entry))
      },
    }
  },
})
