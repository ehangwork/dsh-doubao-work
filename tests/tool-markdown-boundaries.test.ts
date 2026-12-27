import { test } from 'vitest'
import assert from 'node:assert/strict'
import { parseToolCalls, type InboundTool } from '../src/doubao/tools.js'

const tools: InboundTool[] = [{ type: 'function', function: { name: 'read_file', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } } }]
const call = '{"name":"read_file","arguments":{"path":"a.ts"}}'
const parse = (text: string) => parseToolCalls(text, tools, index => `call-${index}`)

test('removing an explicit call preserves the surrounding paragraphs and indentation', () => {
  const source = `上段。\n\n\`\`\`doubao-tool\n${call}\n\`\`\`\n\n  下段。  \n`
  const parsed = parse(source)
  assert.equal(parsed.text, '上段。\n\n\n\n  下段。  \n')
  assert.equal(parsed.calls.length, 1)
  assert.equal(parsed.calls[0].name, 'read_file')
  assert.equal(parsed.rejectedCalls, false)
})

test('removing an explicit call cannot join adjacent prose into one paragraph', () => {
  const parsed = parse(`上段。\n\`\`\`doubao-tool\n${call}\n\`\`\`\n下段。`)
  assert.equal(parsed.text, '上段。\n\n下段。')
  assert.equal(parsed.calls.length, 1)
})

test.each([
  '  \n```json\n{"example":true}\n```\n\n  ',
  '\t```js\nconst example = true\n```\n\n',
  '  \n普通正文  \n\n',
  '```json\n{"name":"read_file","arguments":"not valid JSON"}\n```\n',
  `上段。\n\n\`\`\`json\n${call}\n\`\`\`\n\n  下段。  \n`,
  '```json\n{"name":"unknown_tool","arguments":{}}\n```',
])('ordinary code and prose retain their original whitespace: %j', source => {
  assert.deepEqual(parse(source), { calls: [], text: source, rejectedCalls: false })
})

test.each([
  ['````markdown', '````'],
  ['~~~markdown', '~~~'],
  ['```markdown', '```'],
])('tool examples inside %s remain visible code', (opening, closing) => {
  // A shorter inner fence cannot close the four-backtick or tilde example.
  // For a three-backtick example, indent the nested marker as literal code.
  const indent = opening === '```markdown' ? '    ' : ''
  const source = `${opening}\n${indent}\`\`\`doubao-tool\n${call}\n${indent}\`\`\`\n${closing}\n`
  assert.deepEqual(parse(source), { calls: [], text: source, rejectedCalls: false })
})

test('a JSON tool example inside a larger ordinary fence does not invoke a tool', () => {
  const source = `\`\`\`\`markdown\n\`\`\`json\n${call}\n\`\`\`\n\`\`\`\`\n`
  assert.deepEqual(parse(source), { calls: [], text: source, rejectedCalls: false })
})

test('an unclosed ordinary code fence keeps embedded tool syntax as literal code', () => {
  const source = `~~~text\n\`\`\`doubao-tool\n${call}\n\`\`\``
  assert.deepEqual(parse(source), { calls: [], text: source, rejectedCalls: false })
})

test('a closing fence with a text suffix cannot expose a nested tool example', () => {
  const source = `\`\`\`\`markdown\n\`\`\`\`not-a-closing-fence\n\`\`\`doubao-tool\n${call}\n\`\`\`\n\`\`\`\`\n`
  assert.deepEqual(parse(source), { calls: [], text: source, rejectedCalls: false })
})

test('indented prose after a valid call keeps its Markdown code indentation', () => {
  const parsed = parse(`\`\`\`doubao-tool\n${call}\n\`\`\`\n\n    const answer = 42\n`)
  assert.equal(parsed.text, '\n\n    const answer = 42\n')
  assert.equal(parsed.calls.length, 1)
})

test('an unfinished explicit call is hidden while preceding prose is preserved', () => {
  const parsed = parse('上段。  \n\n```doubao-tool\n{"name":"read_file","arguments":{"path":')
  assert.equal(parsed.text, '上段。  \n\n\n\n工具调用内容不完整，未交给 Harness 执行。')
  assert.deepEqual(parsed.calls, [])
  assert.equal(parsed.rejectedCalls, true)
  assert.ok(!parsed.text.includes('"arguments"'))
})

test('a complete call without a closing fence is accepted and its markup is removed', () => {
  const parsed = parse(`上段。  \n\n\`\`\`doubao-tool\n${call}`)
  assert.equal(parsed.text, '上段。  \n\n')
  assert.equal(parsed.calls.length, 1)
  assert.equal(parsed.calls[0].name, 'read_file')
  assert.equal(parsed.rejectedCalls, false)
})

test('the closing fence accepts CRLF without consuming surrounding prose whitespace', () => {
  const parsed = parse(`上段。\r\n\r\n\`\`\`doubao-tool\r\n${call}\r\n\`\`\`\r\n\r\n下段。`)
  assert.equal(parsed.text, '上段。\r\n\r\n\r\n\r\n下段。')
  assert.equal(parsed.calls.length, 1)
})

test('an invalid explicit call stays rejected while a following JSON example remains visible', () => {
  const parsed = parse(`\`\`\`doubao-tool\n{"name":"read_file","arguments":{"path":1}}\n\`\`\`\n\n\`\`\`json\n${call}\n\`\`\``)
  assert.equal(parsed.calls.length, 0)
  assert.equal(parsed.rejectedCalls, true)
  assert.ok(!parsed.text.includes('"path":1'))
  assert.ok(parsed.text.includes('```json\n' + call + '\n```'))
})

test('tag-wrapped and leaked-token fence calls are accepted through the same declared schema', () => {
  for (const source of [
    `继续读取文件。\n\n<doubao-tool>\n${call}\n</doubao-tool>`,
    `继续读取文件。\n<|DELIM_Q7b|><|<|DELIM_Q7b|>\`\`\`doubao-tool\n${call}\n\`\`\``,
    `继续读取文件。\n<|DELIM_Q7b|>\`\`\`\`doubao-tool\n${call}\n\`\`\`\`\``,
  ]) {
    const parsed = parse(source)
    assert.equal(parsed.rejectedCalls, false)
    assert.equal(parsed.rejectedReasons, undefined)
    assert.equal(parsed.calls.length, 1)
    assert.equal(parsed.calls[0].name, 'read_file')
    assert.deepEqual(JSON.parse(parsed.calls[0].arguments), { path: 'a.ts' })
    assert.equal(parsed.text.trim(), '继续读取文件。')
    assert.doesNotMatch(parsed.text, /DELIM|doubao-tool|"arguments"/)
  }
})

test('a doubao-tool fence attached directly to prose is accepted while the prose is preserved', () => {
  const parsed = parse(`继续读取文件。\`\`\`doubao-tool\n${call}\n\`\`\``)
  assert.equal(parsed.rejectedCalls, false)
  assert.equal(parsed.rejectedReasons, undefined)
  assert.equal(parsed.calls.length, 1)
  assert.equal(parsed.calls[0].name, 'read_file')
  assert.deepEqual(JSON.parse(parsed.calls[0].arguments), { path: 'a.ts' })
  assert.equal(parsed.text, '继续读取文件。')
  assert.doesNotMatch(parsed.text, /doubao-tool|"arguments"/)
})

test('inline-attached fences accept complete JSON without a closing fence but still reject truncated or undeclared calls', () => {
  const complete = parse(`继续读取文件。\`\`\`doubao-tool\n${call}`)
  assert.equal(complete.rejectedCalls, false)
  assert.equal(complete.calls.length, 1)
  assert.equal(complete.text, '继续读取文件。')

  const truncated = parse('继续读取文件。```doubao-tool\n{"name":"read_file","arguments":{"path":')
  assert.equal(truncated.calls.length, 0)
  assert.equal(truncated.rejectedCalls, true)
  assert.deepEqual(truncated.rejectedReasons, ['unclosed-fence'])
  assert.match(truncated.text, /继续读取文件。/)
  assert.doesNotMatch(truncated.text, /doubao-tool|"arguments"/)

  const undeclared = parse('继续读取文件。```doubao-tool\n{"name":"delete_everything","arguments":{}}\n```')
  assert.equal(undeclared.calls.length, 0)
  assert.equal(undeclared.rejectedCalls, true)
  assert.deepEqual(undeclared.rejectedReasons, ['unknown-tool'])
  assert.match(undeclared.text, /继续读取文件。/)
  assert.doesNotMatch(undeclared.text, /doubao-tool|delete_everything/)
})

test('alternate-markup calls still fail closed on broken JSON, undeclared names and wrong schemas', () => {
  const brokenTag = parse(`说明。\n\n<doubao-tool>\n{"name":"read_file","arguments":{"path":\n</doubao-tool>`)
  assert.equal(brokenTag.calls.length, 0)
  assert.equal(brokenTag.rejectedCalls, true)
  assert.deepEqual(brokenTag.rejectedReasons, ['invalid-json'])
  assert.match(brokenTag.text, /说明。/)
  assert.doesNotMatch(brokenTag.text, /doubao-tool|"arguments"/)

  const undeclared = parse(`说明。\n<|DELIM_Q7b|>\`\`\`doubao-tool\n{"name":"delete_everything","arguments":{}}\n\`\`\``)
  assert.equal(undeclared.calls.length, 0)
  assert.equal(undeclared.rejectedCalls, true)
  assert.deepEqual(undeclared.rejectedReasons, ['unknown-tool'])
  assert.doesNotMatch(undeclared.text, /DELIM|doubao-tool|delete_everything/)

  const wrongSchema = parse(`说明。\n\n<doubao-tool>\n{"name":"read_file","arguments":{"path":1}}\n</doubao-tool>`)
  assert.equal(wrongSchema.calls.length, 0)
  assert.equal(wrongSchema.rejectedCalls, true)
  assert.deepEqual(wrongSchema.rejectedReasons, ['schema-mismatch'])
})

test('mentions of the markup syntax and tool-shaped examples inside ordinary fences are not rejected', () => {
  for (const prose of [
    '正文提到 doubao-tool 或 <doubao-tool> 的写法，但没有给出调用内容。',
    '<doubao-tool> 标签</doubao-tool> 只是文字说明。',
  ]) {
    assert.deepEqual(parse(prose), { calls: [], text: prose, rejectedCalls: false })
  }
  const example = `说明：\n\n\`\`\`markdown\n<doubao-tool>\n${call}\n</doubao-tool>\n\`\`\`\n`
  assert.deepEqual(parse(example), { calls: [], text: example, rejectedCalls: false })
  const noTools = parseToolCalls(`<doubao-tool>\n${call}\n</doubao-tool>`, [])
  assert.equal(noTools.rejectedCalls, false)
})
