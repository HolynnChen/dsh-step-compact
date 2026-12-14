window.__ModuleLoader__.load({
  id: '@local/dsh-step-compact',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const { createElement: h, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useId } = React
    const key = 'localStepCompact', slot = 'conversation.composer.dock'
    const modes = ['every', 'turn', 'once', 'at']
    const zh = {
      backup: '主模型压缩失败时使用备用模型', backupModel: '备用摘要模型', chooseBackup: '请选择备用模型',
      backupHint: '主模型重试 3 次仍失败后，待摘要的历史将发送给所选服务商，可能产生额外费用。', backupInvalid: '请选择备用模型，或取消勾选。',
      noModels: '没有可选模型，请先在 DSH 设置中配置模型。', modelsError: '暂时无法读取模型列表。', partialModels: '部分服务商的模型未能加载。',
      unavailableBackup: '该模型不在当前列表中。可重新选择或取消勾选。', refreshModels: '刷新列表',
      reasoning: '摘要推理强度', followReasoning: '跟随当前模型设置', reasoningHint: '仅用于按步摘要。手动档位需摘要模型支持。',
      noLevels: '当前模型没有可手动选择的档位。', noReasoningOptions: '未能读取当前模型支持列表；可继续跟随当前设置。', reasoningInvalid: '推理强度无效。', reasoningUnavailable: '无法读取当前模型支持的推理强度；请使用跟随当前。', reasoningUnsupported: '当前模型不支持所选推理强度，请重新选择。',
      saveFirst: '请先保存或恢复设置，再点「重试压缩」。', savedHold: '保存后，请点「重试压缩」继续。', paused: '压缩暂停', child: '子智能体', main: '主会话', retryNow: '重试压缩', effort: '模型不支持当前推理强度。', limit: '服务商会话轮数已达上限。', protection: '摘要失败会暂停后续请求。', upgrade: '重启 DSH 后可使用压缩保护和备用模型。',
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
      inactiveContext: '会话恢复运行后显示上下文保留步数。',
      scope: '仅当前会话。摘要可能消耗模型额度并省略细节。', children: '同时应用于子智能体', childrenHint: '嵌套的子智能体也按同一规则独立计步和压缩。默认关闭。', childrenOn: '子智能体已启用', reviewChildren: '将同时应用于子智能体', reviewChildCount: '已有 {n} 个子智能体达到新上限，需要确认。', reviewMain: '主会话也达到新上限，将同时压缩主会话。', reviewOnlyChildren: '主会话尚未达到新上限，只会压缩已达标的子智能体。', saved: '修改已保存', enabled: '已启用', disabled: '已关闭，系统自带压缩不受影响。',
      legacyHost: '按步压缩后台尚未加载子智能体功能。请完全退出并重新打开 DeepSeek Harness。',
      incompatible: '后台无法识别保存请求，请重启 DeepSeek Harness 后重试。',
      success: '压缩成功', saving: '保存中…', invalid: '请输入有效的正整数。', past: '目标至少为 {n} 步，请避开已压缩的历史。',
      session: '会话暂不可用，请重新打开。', cancelled: '已取消。', saveError: '保存失败，请检查本地存储。',
      readError: '正在重新连接按步压缩插件…', refresh: '重试', unsupported: '当前预设不支持原生压缩。',
      short: '可压缩的历史太短。', summary: '未能生成更短的摘要。', busy: '压缩进行中，请稍后修改。',
      changed: '压缩时历史发生了变化。', commit: '摘要提交失败，请检查会话。', persistence: '摘要保存失败，请检查会话。',
      statsWarning: '按步触发次数暂未持久保存。', reschedule: '完成下一步后再试。', rescheduleTurn: '新一轮将重新计步。',
      conflict: '压缩模型、进度或规则已更新，请恢复当前值后再修改。', unconfirmed: '未收到保存结果，正在重新读取规则。',
      expired: '确认已失效，请重新核对后保存。', reviewTitle: '已达到新上限', reviewBody: '已积累 {a} 步，新上限为 {b} 步。',
      compactName: '压缩', reviewRule: '{before} → {after}', waitForStep: '等待步骤完成',
      reviewHint: '确认后保存新规则并尝试压缩一次。正常空闲时立即执行，运行中或中断后等步骤安全结束。',
      untouched: '取消会保留原规则。', back: '取消', accept: '确认保存并压缩',
    }
    const en = {
      backup: 'Use a fallback if summarization fails', backupModel: 'Fallback summary model', chooseBackup: 'Select a fallback model',
      backupHint: 'After 3 unsuccessful retries, the selected provider will receive the history to summarize. Extra charges may apply.', backupInvalid: 'Choose a fallback model or uncheck the option.',
      noModels: 'No models available. Add a model in DSH settings first.', modelsError: 'Could not load the model list.', partialModels: 'Some providers could not be loaded.',
      unavailableBackup: 'This model is missing from the list. Choose another or uncheck the option.', refreshModels: 'Refresh list',
      reasoning: 'Summary reasoning effort', followReasoning: 'Follow current model', reasoningHint: 'By default, summaries follow this chat’s current model effort. Manual levels come from that model’s supported list. If the summarizer route does not support a selected level, compaction pauses with a warning.',
      noLevels: 'No manual levels for this model.', noReasoningOptions: 'Could not read this model’s supported levels; follow-current remains available.', reasoningInvalid: 'Invalid reasoning effort.', reasoningUnavailable: 'Could not read this model’s supported levels. Choose follow-current.', reasoningUnsupported: 'This model does not support the selected reasoning effort. Choose another level.',
      saveFirst: 'Save or reset settings before retrying.', savedHold: 'After saving, click Retry compaction to resume.', paused: 'Compaction paused', child: 'Sub-agent', main: 'Main chat', retryNow: 'Retry compaction', effort: 'Unsupported reasoning effort.', limit: 'Provider turn limit reached.', protection: 'Failed summaries pause further requests.', upgrade: 'Restart DSH to enable protection and fallback.',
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
      inactiveContext: 'The retained step count will appear when the chat resumes.',
      scope: 'This chat only. Summaries may cost tokens and omit details.', children: 'Also apply to sub-agents', childrenHint: 'Nested sub-agents use the same rule and count and compact independently. Off by default.', childrenOn: 'Sub-agents enabled', reviewChildren: 'This will also apply to sub-agents.', reviewChildCount: '{n} sub-agents have reached the new limit and need confirmation.', reviewMain: 'The main chat has also reached the new limit and will be compacted.', reviewOnlyChildren: 'The main chat has not reached the new limit; only the due sub-agents will be compacted.', saved: 'Changes saved', enabled: 'Enabled', disabled: 'Off. Built-in compaction remains available.',
      legacyHost: 'The plugin backend has not loaded sub-agent support. Fully quit and reopen DeepSeek Harness.',
      incompatible: 'The backend rejected the settings format. Restart DeepSeek Harness and try again.',
      success: 'Compacted', saving: 'Saving…', invalid: 'Enter a valid positive whole number.', past: 'Choose at least {n} steps to skip already compacted history.',
      session: 'Chat unavailable. Reopen this chat.', cancelled: 'Cancelled.', saveError: 'Save failed. Check local storage.',
      readError: 'Reconnecting to step compaction…', refresh: 'Retry', unsupported: 'This preset does not support native compaction.',
      short: 'Too little history to compact.', summary: 'Could not produce a shorter summary.', busy: 'Wait for compaction to finish before editing.',
      changed: 'History changed during compaction.', commit: 'Could not commit the summary.', persistence: 'Could not save the summary.',
      statsWarning: 'Attempt counts have not been saved.', reschedule: 'Retry after the next completed step.', rescheduleTurn: 'The count resets next turn.',
      conflict: 'Model, progress or rule changed. Reset the fields before editing.', unconfirmed: 'Save unconfirmed. Rechecking the rule.',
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
        .lsc-pop .lsc-option{position:relative;display:flex;align-items:center;gap:3px;margin:8px 0 6px;padding:5px 9px;border-radius:9px;background:var(--dsw-alias-bg-layer-1)}
      .lsc-pop .lsc-check{flex-direction:row;align-items:center;gap:8px;cursor:pointer;color:var(--dsw-alias-label-primary)}
      .lsc-pop .lsc-check input{width:16px;height:16px;flex:none;margin:0;padding:0;accent-color:var(--dsw-alias-state-success-primary)}
      .lsc-pop button.lsc-help{flex:none;width:24px;min-height:24px;padding:0;color:var(--dsw-alias-label-secondary);cursor:help}
      .lsc-pop .lsc-help:hover,.lsc-pop .lsc-help:focus-visible{color:var(--dsw-alias-label-primary)}
      .lsc-pop .lsc-tooltip{position:absolute;z-index:2;bottom:100%;inset-inline:0;padding:9px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);box-shadow:0 3px 15px #0002;font-size:12px;line-height:1.55}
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
    // Hosts before 1.3 omit this flag and reject even children:false.
    const supportsChildren = state => typeof state?.children === 'boolean'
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
      async function save(req, review, children, backup, hold, reasoningEffort) {
        if (!state || pending.current || readError) return null
        if (children && req.action !== 'off' && !supportsChildren(state)) {
          setError('legacyHost')
          return null
        }
        controller.current?.abort()
        const job = new AbortController(), id = ++serial.current
        pending.current = job
        setError(null)
        setSaving(true)
        try {
          const payload = { req, createdAt: state.createdAt, expected: state.ruleKey,
            ...(req.action !== 'off' && supportsChildren(state) && typeof children === 'boolean' ? { children } : {}),
            ...(review ? { review } : {}),
            ...(hold ? { hold } : req.action !== 'off' && 'backup' in state && backup !== undefined ? { backup } : {}),
            ...(!hold && req.action !== 'off' && 'reasoningEffort' in state && reasoningEffort !== undefined ? { reasoningEffort } : {}) }
          const reply = await transport(ctx, sessionId, payload, AbortSignal.any([job.signal, AbortSignal.timeout(15000)]))
          if (job.signal.aborted || id !== serial.current) return null
          if (!reply.ok) {
            const { code, details } = reply.error
            if (code === 'confirm' && children && details?.children !== true) { setError('incompatible'); return null }
            if (code === 'confirm' && details?.review && details.mode === req.action && details.threshold === req.steps &&
                (details.children === undefined || details.children === children) &&
                (details.reasoningEffort === undefined || details.reasoningEffort === (reasoningEffort ?? null))) {
              return { review: { ...details, children: details.children === undefined ? !!children : details.children,
                childCount: Number.isSafeInteger(details.childCount) ? details.childCount : 0,
                mainDue: details.mainDue !== false } }
            }
            setError(code === 'invalid' ? 'incompatible' : Object.hasOwn(zh, code) ? code : 'saveError')
            return null
          }
          if (reply.value?.sessionId !== sessionId) throw Error()
          if (children && req.action !== 'off' && reply.value.children !== true) {
            setError('incompatible')
            return null
          }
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
      if (data.holds?.length) return t('paused')
      if (data.active || data.compacting) return t('active')
      if (!data.enabled && !data.children) return ''
      if (data.supported === false) return t('unsupported')
      if (!data.enabled && data.children) return t('childrenOn')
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
      const inputHint = t(data.sent !== null ? 'sentHint' : data.retained === null ? 'inactiveContext' : 'initial')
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
          cell(data.sent === null ? 'retained' : 'sent', data.sent ?? data.retained ?? '—', inputHint)),
        h('div', { className: 'lsc-row lsc-info lsc-mini' },
          h('details', null, h('summary', null, t('about')),
            h('div', null, t('historyHint'), ' ', t('allStats', { a: data.compactions, b: Math.max(0, data.attempts - data.compactions - Number(data.compacting)) })),
            h('div', null, stats), data.lastCompact !== null && h('div', null, label(t, 'last', data.lastCompact)),
            h('div', null, data.retained !== null && label(t, 'context', data.retained) + ' ', inputHint)),
          data.step && h('span', null, label(t, 'current', data.step))),
        data.statsWarning && h('div', { className: 'lsc-note lsc-caution' }, t('statsWarning')),
        !data.holds?.length && data.warning && data.enabled && !data.active && !data.compacting && h('div', { className: 'lsc-note lsc-caution', role: 'status' },
          t(data.warning), ' ', data.retry && t(plan.nextTurn ? 'rescheduleTurn' : 'reschedule')))
    }

    // The catalog also contains a deployment default. Only the user's explicit
    // provider/model pair belongs in the per-chat fallback rule.
    const emptyBackup = () => ({ provider: '', model: '' })
    const backupKey = route => route?.provider && route.model ? JSON.stringify([route.provider, route.model]) : ''
    function backupGroups(catalog) {
      return catalog.groups.flatMap(group => {
        if (typeof group?.id !== 'string' || !/^[\w.-]{1,96}$/.test(group.id) || !Array.isArray(group.models)) return []
        const models = group.models.filter(model => typeof model?.id === 'string' && /^[^\s\x00-\x1f\x7f]{1,180}$/.test(model.id)).map(model => {
          const route = { provider: group.id, model: model.id }
          return { key: backupKey(route), route, label: model.name && model.name !== model.id ? `${model.name} (${model.id})` : model.id }
        })
        const label = group.name && group.name !== group.id ? `${group.name} (${group.id})` : group.id
        return models.length ? [{ id: group.id, label, models }] : []
      })
    }
    const findBackup = (groups, key) => groups.flatMap(group => group.models).find(item => item.key === key)?.route
    async function readBackupCatalog(ctx) {
      // The models namespace is optional on older DSH clients. Resolve it on
      // each refresh and only use the legacy endpoint when the new one is absent.
      const models = ctx.get('remote.models')
      const result = typeof models?.catalog === 'function'
        ? await models.catalog()
        : await ctx.remote.session.modelCatalog?.()
      if (!result?.ok || !Array.isArray(result.value?.groups)) throw Error('Catalog unavailable')
      const groups = backupGroups(result.value)
      const warning = result.value.failures?.length ? (groups.length ? 'partialModels' : 'modelsError') : groups.length ? null : 'noModels'
      return { groups, warning }
    }
    function useBackupCatalog(ctx, enabled) {
      const [catalog, setCatalog] = useState(null), [revision, setRevision] = useState(0)
      useEffect(() => {
        setCatalog(null)
        if (!enabled) return
        let active = true
        const failed = () => {
          if (active) setCatalog({ groups: [], warning: 'modelsError' })
          active = false
        }
        const timer = setTimeout(failed, 15000)
        readBackupCatalog(ctx).then(result => {
          if (active) setCatalog(result)
        }, failed).finally(() => clearTimeout(timer))
        return () => { active = false; clearTimeout(timer) }
      }, [ctx, enabled, revision])
      return { groups: catalog?.groups ?? [], warning: catalog?.warning, loading: !catalog,
        refresh: () => setRevision(r => r + 1) }
    }

    function Popover({ ctx, t, anchor, panelId, close, dashboard, stateLabel }) {
      const { state: data, readError, saving, error, clear, save, reload } = dashboard
      const box = useRef(null), exit = useRef(null), cancel = useRef(null), input = useRef(null)
      const hintId = useId(), [hint, setHint] = useState(false)
      const messageId = useId(), headingId = useId(), style = usePlacement(anchor, box)
      const [draft, setDraft] = useState(null), [review, setReview] = useState(null)
      const [feedback, setFeedback] = useState(null), previous = useRef(data?.compactions)
      const children = draft?.children ?? !!data?.children
      const backup = draft ? draft.backup : data?.backup
      const reasoningEffort = draft ? draft.reasoningEffort : data?.reasoningEffort ?? null
      const reasoning = data?.reasoning, efforts = reasoning?.efforts ?? []
      const reasoningInvalid = reasoningEffort !== null && reasoning?.available && !efforts.some(e => e.id === reasoningEffort)
      const catalog = useBackupCatalog(ctx, !!backup)
      const selectedKey = backupKey(backup), selected = findBackup(catalog.groups, selectedKey)
      const backupHintId = useId()
      const backupInvalid = !!backup && (!selectedKey || !selected && selectedKey !== backupKey(data?.backup))
      const editing = !!data?.enabled, busy = data?.active || data?.compacting
      const mode = draft?.mode ?? (editing ? data.rule.mode : 'every')
      const value = draft?.value ?? String(editing ? data.rule.n : 20)
      const n = Number(value), opt = data?.options[mode]
      const dirty = !editing || JSON.stringify(backup) !== JSON.stringify(data.backup) || children !== !!data.children || mode !== data.rule.mode || n !== data.rule.n ||
        'reasoningEffort' in data && reasoningEffort !== (data.reasoningEffort ?? null)
      const stale = draft && (data?.ruleKey !== draft.original || data.createdAt !== draft.createdAt)
      const invalid = !data ? null : stale ? 'conflict' : !/^\d+$/.test(value) || n < 1 || !Number.isSafeInteger(n + data.total)
        ? 'invalid' : n < opt.min ? 'past' : null
      const locked = !!readError || saving || !data
      const blocked = locked || busy || (children && !supportsChildren(data)) || !!invalid || backupInvalid || !!reasoningInvalid || data?.supported === false || !dirty
      const outdated = !!review && (stale || review.ruleKey !== data?.ruleKey ||
        review.reasoningEffort !== undefined && review.reasoningEffort !== (reasoningEffort ?? null) ||
        review.mainDue && review.mode === 'turn' && (review.turns !== data.turns || !data.inTurn))
      const focus = el => el?.focus({ preventScroll: true })
      const back = () => { setReview(null); clear() }
      const reset = () => { setDraft(null); setFeedback(null); back() }
      const change = (next, text, scope = children, route = backup, effort = reasoningEffort) => {
        clear(); setFeedback(null)
        setDraft({ mode: next, value: text, children: scope, backup: route, reasoningEffort: effort,
          original: draft?.original ?? data.ruleKey, createdAt: draft?.createdAt ?? data.createdAt })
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
        const result = await save(action === 'off' ? { action } : { action, steps: n }, proof, children, backup, undefined, reasoningEffort)
        if (result?.review) { setReview(result.review); return }
        setReview(null)
        if (result?.saved) {
          setDraft(null)
          setFeedback(action === 'off' ? 'disabled' : data.holds?.length ? 'savedHold' : editing ? 'saved' : 'enabled')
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
            value, disabled: locked || busy || !!stale, 'aria-invalid': ['invalid','past'].includes(invalid), 'aria-describedby': messageId,
            onChange: e => change(mode, e.target.value.trim()) }))),
        h('div', { id: messageId, className: 'lsc-mini' + (invalid ? ' lsc-err' : ''), 'aria-live': 'polite' }, preview()),
        'reasoningEffort' in data && h(React.Fragment, null,
          h('div', { className: 'lsc-fields', style: { gridTemplateColumns: '1fr' } },
            h('label', null, t('reasoning'), h('select', { value: reasoningEffort ?? '', disabled: locked || busy || !!stale,
              'aria-invalid': !!reasoningInvalid, onChange: e => change(mode, value, children, backup, e.target.value || null) },
              h('option', { value: '' }, t('followReasoning') + (reasoning?.selection?.reasoningEffort ? ' · ' + reasoning.selection.reasoningEffort : '')),
              ...efforts.map(e => h('option', { key: e.id, value: e.id }, e.name)),
              reasoningEffort && !efforts.some(e => e.id === reasoningEffort) &&
                h('option', { disabled: true, value: reasoningEffort }, reasoningEffort + ' · ' + t('unknown'))))),
          h('div', { className: 'lsc-mini' }, t('reasoningHint')),
          (!reasoning?.available || !efforts.length) && h('div', { className: 'lsc-mini lsc-caution' }, t(reasoning?.available ? 'noLevels' : 'noReasoningOptions')),
          reasoningInvalid && h('div', { className: 'lsc-mini lsc-err', role: 'alert' }, t('reasoningUnsupported'))),
        h('div', { className: 'lsc-option' },
          h('label', { className: 'lsc-check' },
            h('input', { type: 'checkbox', checked: children, disabled: !supportsChildren(data) || locked || busy || !!stale,
              onChange: e => change(mode, value, e.target.checked) }), t('children')),
          h('button', { type: 'button', className: 'lsc-help', 'aria-label': t('children') + ' ?',
            'aria-describedby': hintId, onPointerEnter: e => { if (e.pointerType !== 'touch') setHint(true) },
            onPointerLeave: () => setHint(false), onFocus: () => setHint(true), onBlur: () => setHint(false),
            onClick: () => setHint(true), onKeyDown: e => {
              if (e.key === 'Escape' && hint) { e.stopPropagation(); setHint(false) }
            } }, icon('M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M7.7 7.5a2.3 2.3 0 1 1 3.6 1.9Q10 10.2 10 11.3M10 14h.01', 15)),
          h('span', { id: hintId, className: 'lsc-tooltip', role: 'tooltip', hidden: !hint }, t('childrenHint'))),
        !supportsChildren(data) && h('div', { className: 'lsc-mini lsc-caution', role: 'status' }, t('legacyHost')),
        'backup' in data ? h(React.Fragment, null,
          h('label', { className: 'lsc-check lsc-option' }, h('input', { type: 'checkbox', checked: !!backup,
            disabled: locked || busy || !!stale, onChange: e => change(mode, value, children, e.target.checked ? emptyBackup() : null) }), t('backup')),
          backup && h(React.Fragment, null,
            h('div', { className: 'lsc-row' },
              h('label', { htmlFor: backupHintId + '-model' }, t('backupModel')),
              h('button', { type: 'button', className: 'lsc-quiet lsc-mini', onClick: catalog.refresh,
                disabled: locked || busy || !!stale || catalog.loading }, t('refreshModels'))),
            h('select', { id: backupHintId + '-model', value: selectedKey, required: true,
              disabled: locked || busy || !!stale || catalog.loading || !catalog.groups.length,
              'aria-invalid': !!backupInvalid && !catalog.loading, 'aria-describedby': backupHintId,
              onChange: e => change(mode, value, children, findBackup(catalog.groups, e.target.value) ?? emptyBackup()) },
              h('option', { value: '' }, t(catalog.loading ? 'loading' : 'chooseBackup')),
              selectedKey && !selected && h('option', { value: selectedKey, disabled: true }, backup.provider + ' / ' + backup.model),
              ...catalog.groups.map(group => h('optgroup', { key: group.id, label: group.label },
                ...group.models.map(item => h('option', { key: item.key, value: item.key }, item.label))))),
            h('div', { id: backupHintId, className: 'lsc-mini', 'aria-live': 'polite' },
              selectedKey && h('div', null, backup.provider + ' / ' + backup.model),
              catalog.warning && h('div', { className: 'lsc-caution' }, t(catalog.warning)),
              !catalog.loading && !['modelsError', 'partialModels'].includes(catalog.warning) && selectedKey && !selected &&
                h('div', { className: 'lsc-caution' }, t('unavailableBackup')),
              !catalog.loading && !selectedKey && !!catalog.groups.length && h('div', null, t('backupInvalid')),
              t('backupHint'))),
          h('div', { className: 'lsc-mini' }, t('protection')))
          : h('div', { className: 'lsc-mini lsc-caution' }, t('upgrade')),
        stale && h('button', { type: 'button', onClick: reset }, t('reset')),
        h('div', { className: 'lsc-mini' }, t('scope')),
        h('div', { className: 'lsc-row lsc-controls' },
          (editing || data.children) && h('button', { type: 'button', className: 'lsc-quiet', disabled: locked || !!stale, onClick: () => commit('off') }, t('disable')),
          h('button', { type: 'button', className: 'lsc-primary', disabled: blocked, onClick: () => commit(mode) },
            t(saving ? 'saving' : editing ? 'apply' : 'enable'))))
      const confirmation = review && h('div', { className: 'lsc-review' },
        h('h3', { className: 'lsc-caution', id: headingId + '-review' }, t('reviewTitle')),
        h('div', { id: messageId },
          !outdated && data.rule && h('p', null, h('strong', null, t('reviewRule', {
            before: label(t, data.rule.mode + 'Rule', data.rule.n), after: label(t, review.mode + 'Rule', review.threshold) }))),
          !outdated && review.childCount > 0 && h('p', null, label(t, 'reviewChildCount', review.childCount), ' ',
            t(review.mainDue ? 'reviewMain' : 'reviewOnlyChildren')),
          !outdated && review.mainDue && h('p', null, t('reviewBody', { a: Math.max(review.elapsed, opt.elapsed), b: review.threshold })),
          !outdated && h('p', null, t(data?.holds?.length ? 'savedHold' : 'reviewHint')),
          !outdated && backup && h('p', { className: 'lsc-caution' }, backup.provider + '/' + backup.model, ' ', t('backupHint')),
          !outdated && 'reasoningEffort' in data && h('p', null, t('reasoning'), ' · ', reasoningEffort ?? t('followReasoning')),
          !outdated && h('p', { className: 'lsc-mini' }, t('scope'), ' ', t('untouched')),
          outdated && h('p', { className: 'lsc-err', role: 'alert' }, t('expired'))),
        h('div', { className: 'lsc-row' },
          h('button', { type: 'button', className: 'lsc-cancel', ref: cancel, disabled: saving, onClick: outdated ? reset : back }, t('back')),
          h('button', { type: 'button', className: 'lsc-primary', disabled: blocked || outdated || armed !== review.review,
            onClick: () => commit(review.mode, review.review) }, t(saving ? 'saving' : data?.holds?.length ? 'apply' : 'accept'))))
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
          h('span', { className: (editing || data?.children) && !readError ? 'lsc-on' : 'lsc-mute' }, stateLabel),
          h('button', { type: 'button', ref: exit, className: 'lsc-close', 'aria-label': t('close'), title: t('close'),
            onClick: () => close(true) }, icon('M5 5l10 10M15 5L5 15', 17))),
        readError && h('div', { className: 'lsc-err', role: 'status' }, t(readError), h('button', { type: 'button', onClick: reload }, t('refresh'))),
        data?.supported === false && h('div', { className: 'lsc-caution' }, t('unsupported')),
        !review && !!data?.holds?.length && draft && h('div', { className: 'lsc-note lsc-caution' }, t('saveFirst'), h('button', { type: 'button', onClick: reset }, t('reset'))),
        !review && data?.holds?.map((item, i) => h('div', { key: item.id, className: 'lsc-option lsc-caution', role: 'alert' },
          h('span', { style: { flex: 1 } }, t(item.child ? 'child' : 'main'), item.child ? ' #' + (i + 1) : '', ' · ', t('total'), ' ', item.total, ' · ', t(item.reason)),
          h('button', { type: 'button', className: 'lsc-primary', disabled: locked || !!draft || !item.waiting,
            onClick: () => save({ action: 'retry' }, undefined, undefined, undefined, item.id) }, t(item.waiting ? 'retryNow' : 'active')))),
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
      const on = !!(data?.enabled || data?.children) && !readError
      const stateLabel = t(readError ? 'unknown' : !data ? 'loading' : data.plan.done ? (data.children ? 'childrenOn' : 'done') : on ? 'on' : 'off')
      const status = data && !readError && nextLabel(t, data)
      const tip = t(status ? 'tip' : 'label', { name: t('name'), state: stateLabel, status: status || '' })
      return h(React.Fragment, null, h('style', null, css),
        h('button', { type: 'button', className: 'lsc-trigger', style: data?.holds?.length ? { color: 'var(--dsw-alias-state-warn-primary)' } : undefined, ref: anchor, 'data-on': on,
          'aria-label': tip, title: tip, 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? panelId : undefined,
          onClick: e => { e.stopPropagation(); if (open) close(true); else { dashboard.clear(); setOpen(true) } },
          onKeyDown: e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(true) } } },
          icon(on ? 'M3 10h14M6 3l4 4 4-4M7 14l2.5 2.5L14 12' : symbol),
          h('span', { className: 'lsc-text' }, t(data?.holds?.length ? 'paused' : 'name')), h('span', { className: 'lsc-short' }, t(data?.holds?.length ? 'paused' : 'compactName')),
          icon(open ? 'M5 7.5l5 5 5-5' : 'M5 12.5l5-5 5 5', 12, 'lsc-caret')),
        open && h(Popover, { key: data?.createdAt ?? 0, ctx, t, anchor, panelId, close, dashboard, stateLabel }))
    }
    return {
      inject: ['slots', 'locale', 'connection', 'remote', 'remote.session'],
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
