// Clip archive — shortened (not dropped) blocks and the reused-thread delta.
import test from 'node:test'
import assert from 'node:assert/strict'
import { renderDelta, renderTranscript } from '../lib/translate.mjs'

const big = (c, n) => c.repeat(n)

test('renderDelta records the full text of an oversized tool result when collecting', () => {
  const stats = {}
  const delta = [
    { role: 'tool', name: 'execute', tool_call_id: 't1', content: big('X', 90000) },
    { role: 'user', content: 'go on' },
  ]
  const out = renderDelta(delta, { maxBytes: 50 * 1024, stats, collectDropped: true })
  assert.ok(Buffer.byteLength(out) < 50 * 1024)
  assert.equal(stats.historyTrimmed, true)
  assert.equal(stats.clippedBlocks?.length, 1)
  assert.equal(stats.clippedBlocks[0].name, 'execute')
  assert.equal(stats.clippedBlocks[0].text.length, 90000, 'unabridged text kept')
})

test('renderDelta keeps every parallel result that was shortened', () => {
  const stats = {}
  const delta = [
    { role: 'tool', name: 'a', tool_call_id: '1', content: big('A', 40000) },
    { role: 'tool', name: 'b', tool_call_id: '2', content: big('B', 40000) },
    { role: 'user', content: 'next' },
  ]
  renderDelta(delta, { maxBytes: 50 * 1024, stats, collectDropped: true })
  assert.deepEqual(stats.clippedBlocks.map((b) => b.name).sort(), ['a', 'b'])
})

test('renderDelta records an oversized user message', () => {
  const stats = {}
  const delta = [{ role: 'user', content: big('U', 80000) }]
  renderDelta(delta, { maxBytes: 50 * 1024, stats, collectDropped: true })
  assert.equal(stats.clippedBlocks?.[0]?.text.length, 80000)
})

test('without collecting nothing is recorded and output is unchanged', () => {
  const delta = [
    { role: 'tool', name: 'execute', tool_call_id: 't1', content: big('X', 90000) },
    { role: 'user', content: 'go on' },
  ]
  const s1 = {}
  const s2 = {}
  const a = renderDelta(delta, { maxBytes: 50 * 1024, stats: s1 })
  const b = renderDelta(delta, { maxBytes: 50 * 1024, stats: s2, collectDropped: true })
  assert.equal(s1.clippedBlocks, undefined)
  assert.equal(a, b, 'collecting must not change the rendering')
})

test('renderTranscript records stale tool results squeezed to 2KB', () => {
  const stats = {}
  const msgs = [
    { role: 'user', content: 'start' },
    { role: 'assistant', content: '', tool_calls: [{ id: 't1', type: 'function', function: { name: 'execute', arguments: '{}' } }] },
    { role: 'tool', name: 'execute', tool_call_id: 't1', content: big('S', 10000) },
    { role: 'assistant', content: 'done' },
    { role: 'user', content: 'and now?' },
  ]
  renderTranscript(msgs, '', { maxBytes: 50 * 1024, stats, collectDropped: true })
  assert.equal(stats.clippedBlocks?.[0]?.text.length, 10000)
})
