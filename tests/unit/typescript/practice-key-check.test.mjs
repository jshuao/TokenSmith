import assert from 'node:assert/strict'
import test from 'node:test'
import { requireTranspiledTs } from './ts-module-loader.mjs'
const { withKeyCheck } = requireTranspiledTs('src/main/engine/practice-key-check.ts')

const sources = [{ materialId: 'book/1', documentId: 1, chunkId: 'p1', excerpt: 'Splits propagate to the parent.' }]
const request = { requestId: 'r1', practiceTask: 'true_false_question', prompt: '{"targetAnswer":true}', retrievedSources: [...sources, { chunkId: 'dropped' }] }
const generated = (key = true) => ({ text: JSON.stringify({ question: ' A leaf split can update its parent. ', correctAnswer: key, explanation: 'Splits propagate upward.' }), sources })
const judge = verdict => async next => { judge.calls.push(next); return { text: JSON.stringify({ reasoning: 'From the passage.', verdict }), sources: next.retrievedSources } }

test('the checker is blind: same request and passages, only the visible statement', async () => {
  judge.calls = []
  const result = await withKeyCheck(request, generated(), judge('true'))
  const [check] = judge.calls
  assert.equal(check.practiceTask, 'true_false_key_check')
  assert.equal(check.requestId, 'r1', 'Same request ID, so Cancel also stops the check')
  assert.deepEqual(check.retrievedSources, sources, 'The passages the generator actually received')
  assert.equal(JSON.parse(check.prompt).statement, 'A leaf split can update its parent.')
  assert(!/correctAnswer|targetAnswer|explanation|propagate upward/.test(check.prompt))
  assert.equal(result.keyVerification, 'agreed')
  assert.equal(result.text, generated().text, 'The question itself is returned unchanged')
})

test('verdicts map to agreed, disagreed, unsupported and failed', async () => {
  judge.calls = []
  assert.equal((await withKeyCheck(request, generated(false), judge('false'))).keyVerification, 'agreed')
  assert.equal((await withKeyCheck(request, generated(true), judge('false'))).keyVerification, 'disagreed')
  assert.equal((await withKeyCheck(request, generated(), judge('not_supported'))).keyVerification, 'unsupported')
  assert.equal((await withKeyCheck(request, generated(), judge('maybe'))).keyVerification, 'failed')
  assert.equal((await withKeyCheck(request, generated(), async () => { throw new Error('Model disconnected') })).keyVerification, 'failed')
})

test('cancellation propagates, and an unreadable question is passed through unchecked', async () => {
  const controller = new AbortController()
  await assert.rejects(withKeyCheck(request, generated(), async () => { controller.abort(); throw new Error('Cancelled') }, controller.signal), /Cancelled/)
  const broken = { text: 'broken JSON', sources }
  assert.equal(await withKeyCheck(request, broken, async () => { throw new Error('Must not check') }), broken)
})
