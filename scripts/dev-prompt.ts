import { buildWorkPrompt } from '../src/adapter.js'
const tools = [{ type: 'function', function: { name: 'read_file', description: 'Read a local file', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } } }]
const prompt = buildWorkPrompt({ messages: [{ role: 'user', content: [{ type: 'text', text: '请调用 read_file 工具读取 /tmp/x.txt' }] }] } as any, tools as any)
console.log(prompt.slice(0, 1500))
console.log('...has tool contract:', prompt.includes('read_file'), prompt.includes('doubao-tool'))
