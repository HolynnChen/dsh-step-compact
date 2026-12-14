import test from 'node:test'
import assert from 'node:assert/strict'
import { scheduledEngine } from '../routes.js'

function run(success, backup, signal) {
  const calls = []
  const llm = { async *stream({model}) {
    calls.push(model)
    if (calls.length !== success) throw Error('offline')
    yield 'ok'
  } }
  const engine = scheduledEngine({ctx:{get:()=>llm}, config:{modelPolicies:[]}, async summarize() {
    for await (const text of this.ctx.llm.stream({purpose:'compaction', sessionId:'s', provider:'p', model:this.config.summarizationModel ?? 'main'})) return text
  }}, backup, () => true)
  return { calls, result:engine.summarize({}, {session:{id:'s'}}, signal) }
}
const backup = {provider:'p',model:'reserve'}
test('cancel during backoff prevents retry and fallback', async () => {
  const c = new AbortController()
  const { calls, result } = run(2, backup, c.signal)
  setImmediate(() => c.abort())
  await assert.rejects(result, {name:'AbortError'})
  assert.deepEqual(calls,['main'])
})
test('early success stops retries and no backup stops at four attempts', async () => {
  const a = run(2, backup), b = run(5)
  const [value] = await Promise.all([a.result, assert.rejects(b.result,/offline/)])
  assert.equal(value,'ok')
  assert.deepEqual(a.calls,['main','main'])
  assert.deepEqual(b.calls,Array(4).fill('main'))
})
