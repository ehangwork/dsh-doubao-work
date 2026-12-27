import { Script, createContext } from 'node:vm';
import { NATIVE_IMAGE_TOOL } from './image-routing.js';
/** The fence the model is told to use, and that we parse back. */
export const TOOL_FENCE_LANGUAGE = 'doubao-tool';
const PATTERN_MAX_LENGTH = 4096;
const PATTERN_TIMEOUT_MS = 25;
const PATTERN_BATCH_BUDGET_MS = 50;
const compilePattern = new Script('new RegExp(pattern); true');
const matchPattern = new Script('new RegExp(pattern).test(value)');
/** Only fixed source and primitive strings enter the timed context. */
class SchemaPatterns {
    context;
    deadline;
    supported = new Set();
    supports(pattern) {
        if (pattern.length > PATTERN_MAX_LENGTH)
            return false;
        if (!this.supported.has(pattern)) {
            this.run(compilePattern, pattern);
            this.supported.add(pattern);
        }
        return true;
    }
    matches(pattern, value) {
        return this.run(matchPattern, pattern, value);
    }
    run(script, pattern, value = '') {
        this.context ??= createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false } });
        this.deadline ??= performance.now() + PATTERN_BATCH_BUDGET_MS;
        const remaining = Math.floor(this.deadline - performance.now());
        if (remaining < 1)
            throw new Error('Tool schema pattern budget exhausted');
        this.context.pattern = pattern;
        this.context.value = value;
        const result = script.runInContext(this.context, { timeout: Math.min(PATTERN_TIMEOUT_MS, remaining) });
        if (performance.now() >= this.deadline)
            throw new Error('Tool schema pattern budget exhausted');
        return result;
    }
}
/** Read complete Markdown fences without interpreting examples inside ordinary code. */
function codeFences(text) {
    const fences = [];
    let open;
    for (const match of text.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)) {
        if (!match[0])
            break;
        const line = match[0].replace(/[\r\n]+$/, '');
        if (open) {
            const closing = /^[ ]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
            if (closing && closing[1]?.[0] === open.marker[0] && closing[1].length >= open.marker.length) {
                // Leave the closing line's newline outside the removed fence so prose
                // on either side keeps its original paragraph and indentation boundaries.
                fences.push({ ...open, end: match.index + line.length, body: text.slice(open.bodyStart, match.index), closed: true });
                open = undefined;
            }
            continue;
        }
        const opening = /^[ ]{0,3}(`{3,}|~{3,})([^\r\n]*)$/.exec(line);
        if (!opening || (opening[1]?.[0] === '`' && opening[2]?.includes('`')))
            continue;
        open = { start: match.index, bodyStart: match.index + match[0].length, marker: opening[1], language: opening[2].trim() };
    }
    if (open)
        fences.push({ ...open, end: text.length, body: text.slice(open.bodyStart), closed: false });
    return fences;
}
const MAX_TOOL_MARKUP_BYTES = 1_000_000;
/**
 * Models sometimes ignore the declared fence: `<doubao-tool>{...}</doubao-tool>`,
 * internal delimiter tokens leak before the opening fence, or ordinary prose
 * runs directly into it (`…点击。```doubao-tool`). Recognize only call-shaped
 * payloads so prose that mentions the syntax is not treated as a call. The
 * extracted body still goes through the same declared-tool and schema
 * validation as a canonical fence.
 */
function alternateToolMarkup(text) {
    const spans = [];
    const callAttempt = (body) => {
        if (body.length > MAX_TOOL_MARKUP_BYTES)
            return false;
        const value = body.trim();
        return value.startsWith('{') || value.startsWith('[');
    };
    // XML-ish <doubao-tool>...</doubao-tool>. A broken JSON body inside the pair is
    // preserved so the shared parser reports invalid-json instead of prose.
    let cursor = 0;
    while (spans.length < 16) {
        const open = text.indexOf('<doubao-tool>', cursor);
        if (open < 0)
            break;
        const bodyStart = open + '<doubao-tool>'.length;
        const close = text.indexOf('</doubao-tool>', bodyStart);
        if (close < 0)
            break;
        const body = text.slice(bodyStart, close);
        if (callAttempt(body)) {
            const end = close + '</doubao-tool>'.length;
            spans.push({ start: open, end, body, closed: true });
            cursor = end;
        }
        else
            cursor = bodyStart;
    }
    // A doubao-tool fence whose opening marker shares its line with prose or a
    // leaked prefix (e.g. `…点击。```doubao-tool` / `<|DELIM_Q7b|>```doubao-tool`).
    // codeFences only opens a fence at the start of a line, so such a block never
    // parsed. Keep ordinary prose before the marker, but strip leaked pollution.
    const lines = text.split('\n'), starts = [];
    let at = 0;
    for (const line of lines) {
        starts.push(at);
        at += line.length + 1;
    }
    const lineAt = (index) => lines[index].replace(/\r$/, '');
    for (let index = 0; index < lines.length; index++) {
        const opening = /^(.*?)(`{3,}|~{3,})doubao-tool[ \t]*$/.exec(lineAt(index));
        if (!opening || !opening[1]?.trim())
            continue;
        const prefix = opening[1];
        const marker = opening[2];
        const leaked = /<\||\|>|<｜|｜>|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(prefix);
        const trimmedPrefix = prefix.trimEnd();
        const afterSentence = /[。！？.!?][”’"'）)\]】》」』]*$/.test(trimmedPrefix);
        // A colon or other inline label still introduces a Markdown example. A
        // completed sentence directly running into the fence is the model drift.
        if (!leaked && !afterSentence)
            continue;
        let closeIndex = -1;
        for (let next = index + 1; next < lines.length; next++) {
            const closing = /^[ ]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(lineAt(next));
            if (closing && closing[1][0] === marker[0] && closing[1].length >= marker.length) {
                closeIndex = next;
                break;
            }
        }
        const closed = closeIndex >= 0;
        const body = text.slice(starts[index] + lines[index].length + 1, closed ? starts[closeIndex] : text.length);
        if (!callAttempt(body))
            continue;
        const start = leaked ? starts[index] : starts[index] + trimmedPrefix.length;
        const end = closed ? starts[closeIndex] + lines[closeIndex].length : text.length;
        spans.push({ start, end, body, closed });
        if (closed)
            index = closeIndex;
        else
            break;
    }
    return spans.sort((left, right) => left.start - right.start);
}
/**
 * Render the tool contract appended to the prompt.
 *
 * MEASURED, and the reason this reads like a rulebook rather than a suggestion
 * (2026-11-02, same task, same model, only the wording changed):
 *
 *   polite wording  → 0/2 tool calls, and the model answered 「已完成修改：…」
 *                     while touching nothing. That is the worst outcome
 *                     available: the user believes the file changed.
 *   hard wording    → 2/2 tool calls (read first, then edit).
 *
 * So the rules forbid the failure modes explicitly instead of implying them:
 * "never claim completion without a [tool result]", "do not paste code for the
 * user to apply themselves", and "your first reply must be a call". A simulation
 * has no protocol to fall back on — the prompt is the only enforcement there is,
 * and a soft prompt measurably produces the hallucination.
 */
export function buildToolContract(tools) {
    const usable = tools
        .filter((tool) => tool.type === 'function')
        .map((tool) => tool.function?.name)
        .filter((name) => typeof name === 'string' && name !== '');
    if (usable.length === 0)
        return '';
    const lines = tools
        .filter((tool) => tool.type === 'function' && typeof tool.function?.name === 'string')
        .map((tool) => {
        const fn = tool.function;
        const schema = fn?.parameters === undefined ? '' : ` — 参数: ${summarizeParameters(fn.parameters)}`;
        const desc = typeof fn?.description === 'string' ? ` — ${compactText(fn.description, 160)}` : '';
        return `- ${compactText(fn?.name ?? '', 160)}${desc}${schema}`;
    });
    return [
        '',
        '',
        '你是执行型助手，只能通过本次 DSH 请求明确列出的工具操作当前工作区。可用工具：',
        ...lines,
        '',
        '需要调用工具时，可先用一句话告诉用户当前要做的步骤，然后输出一个代码围栏，语言标记为 ' + TOOL_FENCE_LANGUAGE + '，' +
            '围栏内放恰好一个 JSON 对象：{"name":"<工具名>","arguments":{...}}。',
        '只调用上面的工具名，不要伪造工具或绕过 DSH 权限。执行结果会以 [tool result] 开头的消息回给你，然后你继续推进。',
        '向用户显示简短进度与操作结果，不输出隐藏的逐步思维链。',
        '',
        '硬性规则：',
        '- 需要文件操作时，先用一句简短进度说明，再调用工具；不要长篇计划或贴代码让用户手工执行。',
        '- 严禁在回复里声称「已完成」「已修改」——除非你真的执行了工具调用并收到 [tool result]。没有结果就等于没做。',
        '- 不要把修改后的代码贴给用户让他自己粘贴；直接调用工具去改。',
        '- 一次只调用一个工具；JSON 必须严格合法（双引号、无注释、无尾逗号）。',
        '- 不要重复刚刚已经做过的调用。',
        // MEASURED: without this rule the model chains several blind edits, and
        // because `old_string` must be unique, edit N invalidates the text edit N+1
        // was computed against. The observed run made 4 edits, 2 failed with
        // 「出现 75 次」/「出现 0 次」, and left a corrupted file. Reading after every
        // mutation is what keeps a multi-step edit honest.
        '- 每次修改文件之后，先重新读取该文件，再决定下一步；不要凭记忆连续拼接多次改动。',
        '- 全部完成后，用下列格式说明你做了什么（不要只说「已修改」）：',
        '  **改了哪个文件** → 具体改了什么（哪个函数/哪一行），为什么这么改。',
        '  报告新增/删除行数时，必须引用工具结果中的 diff 或统计；没有数据就明确写「工具未提供」，不能估算。',
        '  如果有多处改动，逐条列出。',
    ].join('\n');
}
/** Harness CUA puts method and params on each branch of the root union. */
export function methodSignature(schema) {
    if (!isJsonObject(schema) || schema.properties || !Array.isArray(schema.oneOf) || !schema.oneOf.length)
        return;
    const methods = [];
    for (const branch of schema.oneOf) {
        const props = branch?.properties;
        if (typeof props?.method?.const !== 'string' || !props.method.const || !props.params
            || !Array.isArray(branch.required) || !branch.required.includes('method') || !branch.required.includes('params'))
            return;
        const params = isJsonObject(props.params) ? props.params : {};
        const type = params.type === 'object' ? 'object' : compactSchemaType(params, 0);
        methods.push({ name: props.method.const, type });
    }
    const shared = methods[0].type;
    const summary = methods.every(method => method.type === shared)
        ? `{method: string (必填), params: ${shared} (必填)} method ∈ ${methods.map(method => method.name).join('|')}`
        : methods.map(({ name, type }) => `{method: ${JSON.stringify(name)}, params: ${type}}`).join(' | ');
    return compactText(summary, 320);
}
/** Keep only the call signature, never the full JSON Schema, in the prompt. */
function summarizeParameters(schema) {
    if (!isJsonObject(schema))
        return '{}';
    const signature = methodSignature(schema);
    if (signature)
        return signature;
    const properties = isJsonObject(schema.properties) ? schema.properties : {};
    const required = new Set(Array.isArray(schema.required) ? schema.required.filter((item) => typeof item === 'string') : []);
    const ordered = Object.entries(properties).sort(([left], [right]) => Number(required.has(right)) - Number(required.has(left)));
    const entries = ordered.slice(0, 24).map(([name, raw]) => {
        const property = isJsonObject(raw) ? raw : {};
        const type = compactSchemaType(property, 0);
        const description = typeof property.description === 'string' ? compactText(property.description, 96) : '';
        const choices = summarizeEnum(property.enum);
        return `${compactText(name, 64)}: ${type}${required.has(name) ? ' (必填)' : ''}${choices ? ` [${choices}]` : ''}${description ? ` — ${description}` : ''}`;
    });
    if (ordered.length > entries.length)
        entries.push('…');
    const summary = `{${entries.join(', ')}}`;
    return compactText(summary, 320);
}
function compactSchemaType(schema, depth) {
    const declared = typeof schema.type === 'string' ? schema.type : undefined;
    if (depth >= 2)
        return declared ?? (isJsonObject(schema.properties) ? 'object' : 'any');
    if (declared === 'array') {
        const items = isJsonObject(schema.items) ? compactSchemaType(schema.items, depth + 1) : 'any';
        return `array<${items}>`;
    }
    if (declared !== 'object' && !isJsonObject(schema.properties))
        return declared ?? 'any';
    const properties = isJsonObject(schema.properties) ? schema.properties : {};
    const required = new Set(Array.isArray(schema.required) ? schema.required.filter((item) => typeof item === 'string') : []);
    const ordered = Object.entries(properties).sort(([left], [right]) => Number(required.has(right)) - Number(required.has(left)));
    const nested = ordered.slice(0, 8).map(([name, raw]) => {
        const property = isJsonObject(raw) ? raw : {};
        return `${compactText(name, 32)}: ${compactSchemaType(property, depth + 1)}${required.has(name) ? '!' : ''}`;
    });
    if (ordered.length > nested.length)
        nested.push('…');
    return `{${nested.join(', ')}}`;
}
function summarizeEnum(value) {
    if (!Array.isArray(value) || value.length === 0)
        return '';
    const rendered = [];
    for (const choice of value.slice(0, 8)) {
        try {
            const serialized = JSON.stringify(choice);
            if (serialized !== undefined)
                rendered.push(compactText(serialized, 16));
        }
        catch { /* Ignore non-JSON values in an otherwise usable tool declaration. */ }
    }
    if (value.length > rendered.length)
        rendered.push('…');
    return compactText(rendered.join(' | '), 64);
}
function compactText(value, maxBytes) {
    const singleLine = value.replace(/[\u0000-\u001f\u007f`]+/g, ' ').trim();
    if (Buffer.byteLength(singleLine, 'utf8') <= maxBytes)
        return singleLine;
    const suffix = '…';
    const budget = maxBytes - Buffer.byteLength(suffix, 'utf8');
    let result = '';
    let bytes = 0;
    for (const character of singleLine) {
        const length = Buffer.byteLength(character, 'utf8');
        if (bytes + length > budget)
            break;
        result += character;
        bytes += length;
    }
    return result + suffix;
}
/**
 * Split a model reply into tool calls and the text the user should see.
 *
 * The fence is REMOVED from the visible text: a tool call is not prose, and
 * leaving it in would show the user JSON they never asked to read.
 *
 * Malformed or unfinished explicit tool fences are removed and rejected so the
 * caller can report an invalid call without exposing its raw JSON as prose.
 */
export function parseToolCalls(text, declaredTools, makeId = (i) => 'call_' + Date.now() + '_' + i) {
    const candidates = [];
    let rejectedCalls = false;
    const rejectedReasons = new Set();
    const rejectedToolNames = new Set();
    const patterns = new SchemaPatterns();
    const fences = codeFences(text), removed = new Set();
    for (const fence of fences) {
        if (fence.marker !== '```' || fence.language !== TOOL_FENCE_LANGUAGE)
            continue;
        removed.add(fence);
        const parsed = parseCallJsonList(fence.body.trim(), declaredTools, patterns, fence.closed);
        rejectedCalls ||= parsed.rejected;
        for (const reason of parsed.reasons)
            rejectedReasons.add(reason);
        for (const name of parsed.rejectedToolNames)
            rejectedToolNames.add(name);
        for (const call of parsed.calls)
            candidates.push({ start: fence.start, ...call });
    }
    const excluded = [...removed].map(fence => ({ start: fence.start, end: fence.end }));
    if (declaredTools.length > 0) {
        // Examples inside complete fences remain visible code. Mask them
        // (offset-preserving) before looking for recognizable markup drift.
        let masked = '', maskedAt = 0;
        for (const fence of fences) {
            if (!fence.closed)
                continue;
            masked += text.slice(maskedAt, fence.start) + text.slice(fence.start, fence.end).replace(/[^\r\n]/g, ' ');
            maskedAt = fence.end;
        }
        masked += text.slice(maskedAt);
        for (const markup of alternateToolMarkup(masked)) {
            const parsed = parseCallJsonList(markup.body.trim(), declaredTools, patterns, markup.closed);
            rejectedCalls ||= parsed.rejected;
            for (const reason of parsed.reasons)
                rejectedReasons.add(reason);
            for (const name of parsed.rejectedToolNames)
                rejectedToolNames.add(name);
            for (const call of parsed.calls)
                candidates.push({ start: markup.start, ...call });
            excluded.push({ start: markup.start, end: markup.end });
        }
    }
    candidates.sort((left, right) => left.start - right.start);
    const calls = candidates.map((call, index) => ({ id: makeId(index), name: call.name, arguments: call.arguments }));
    // Only an explicit tool fence requests execution. Ordinary JSON may be a
    // tutorial or quoted example even when its shape matches a declared tool.
    let rest = '', cursor = 0;
    excluded.sort((left, right) => left.start - right.start);
    for (const span of excluded) {
        if (span.start < cursor)
            continue;
        rest += text.slice(cursor, span.start);
        cursor = span.end;
    }
    rest += text.slice(cursor);
    const rejection = rejectedReasons.has('unclosed-fence')
        ? '工具调用内容不完整，未交给 Harness 执行。'
        : '工具调用未执行：调用未在本次 DSH 工具列表中，或参数不符合声明。';
    const cleanText = rejectedCalls ? [rest, rejection].filter(Boolean).join('\n\n') : rest;
    return {
        calls: dedupeCalls(calls), text: cleanText, rejectedCalls,
        ...(rejectedCalls ? { rejectedReasons: [...rejectedReasons], rejectedToolNames: [...rejectedToolNames] } : {}),
    };
}
/** Native handoffs must obey the same final allow-list and schema as text calls. */
export function validateDeclaredToolCalls(calls, declaredTools) {
    const accepted = [];
    const rejectedReasons = new Set();
    const rejectedToolNames = new Set();
    const patterns = new SchemaPatterns();
    for (const call of calls) {
        if (!isJsonObject(call)) {
            rejectedReasons.add('malformed-call');
            continue;
        }
        const parsed = parseCallJsonList(call, declaredTools, patterns);
        if (parsed.rejected || parsed.calls.length !== 1) {
            for (const reason of parsed.reasons)
                rejectedReasons.add(reason);
            for (const name of parsed.rejectedToolNames)
                rejectedToolNames.add(name);
            continue;
        }
        accepted.push({ ...parsed.calls[0], id: call.id });
    }
    return rejectedReasons.size
        ? { calls: [], rejected: true, rejectedReasons: [...rejectedReasons], rejectedToolNames: [...rejectedToolNames] }
        : { calls: dedupeCalls(accepted), rejected: false, rejectedReasons: [], rejectedToolNames: [] };
}
// JSON.parse accepts exponents that overflow to Infinity. Reject them before
// serialization can silently substitute null for a nested numeric argument.
function serializeArguments(args) {
    return JSON.stringify(args, (_key, value) => {
        if (typeof value === 'number' && !Number.isFinite(value))
            throw new RangeError('Non-finite tool argument');
        return value;
    });
}
/** Match the declared name before checking arguments so malformed calls
 * retain their identity for the adapter's correction decision. */
function parseCallJsonList(raw, declaredTools, patterns, closed = true) {
    let value;
    try {
        value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
    catch {
        return { calls: [], rejected: true, reasons: [closed ? 'invalid-json' : 'unclosed-fence'], rejectedToolNames: [] };
    }
    const items = Array.isArray(value) ? value : [value];
    const calls = [];
    const reasons = new Set();
    const rejectedToolNames = new Set();
    if (!items.length)
        reasons.add('malformed-call');
    for (const item of items) {
        if (!isJsonObject(item)) {
            reasons.add('malformed-call');
            continue;
        }
        const record = typeof raw === 'string' && isJsonObject(item.function) ? item.function : item;
        const name = typeof raw === 'string' ? record.name ?? record.tool ?? record.function : record.name;
        if (typeof name !== 'string' || !name) {
            reasons.add('malformed-call');
            continue;
        }
        const declared = declaredTools.find(tool => tool.type === 'function' && tool.function?.name === name);
        if (!declared) {
            reasons.add('unknown-tool');
            continue;
        }
        // Keep only declared names, never untrusted names or argument values.
        const reject = (reason) => { reasons.add(reason); rejectedToolNames.add(name); };
        // Missing text arguments default to an empty object. Explicit null
        // cannot fall through to an alias; native calls use a JSON string.
        const field = ['arguments', 'params', 'input'].find(key => Object.hasOwn(record, key));
        let args = typeof raw !== 'string' ? raw.arguments : field ? record[field] : {};
        if (typeof raw !== 'string' && typeof args !== 'string') {
            reject('malformed-call');
            continue;
        }
        if (typeof args === 'string') {
            try {
                args = JSON.parse(args);
            }
            catch {
                reject('invalid-json');
                continue;
            }
        }
        if (!isJsonObject(args)) {
            reject('malformed-call');
            continue;
        }
        let serialized;
        try {
            serialized = serializeArguments(args);
        }
        catch {
            reject('invalid-json');
            continue;
        }
        let matches = false;
        try {
            matches = matchesDeclaredSchema(declared.function?.parameters, args, patterns);
        }
        catch { /* Exhausted budgets reject the whole call, including under not/anyOf. */ }
        if (!matches) {
            reject('schema-mismatch');
            continue;
        }
        calls.push({ name, arguments: serialized });
    }
    if (!closed) {
        // A missing closing fence at EOF is harmless when the JSON body is already
        // complete and every call passes the same declared-tool/schema checks. A
        // truncated body still fails JSON parsing and is never executed.
        if (reasons.size > 0 || calls.length === 0) {
            for (const call of calls)
                rejectedToolNames.add(call.name);
            return { calls: [], rejected: true, reasons: ['unclosed-fence', ...reasons], rejectedToolNames: [...rejectedToolNames] };
        }
        return { calls, rejected: false, reasons: [], rejectedToolNames: [] };
    }
    return { calls, rejected: reasons.size > 0, reasons: [...reasons], rejectedToolNames: [...rejectedToolNames] };
}
function isJsonObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}
// Keep this validator deliberately fail-closed.  A schema keyword that is not
// implemented here must never silently widen the accepted argument set.
const SCHEMA_ANNOTATIONS = new Set([
    '$comment', '$schema', '$id', 'id', 'title', 'description', 'default',
    'examples', 'deprecated', 'readOnly', 'writeOnly', 'allowComments',
]);
const SCHEMA_KEYWORDS = new Set([
    'type', 'const', 'enum', 'properties', 'required', 'additionalProperties',
    '$defs', 'definitions', '$ref', 'propertyNames', 'multipleOf',
    'minProperties', 'maxProperties', 'items', 'prefixItems', 'uniqueItems',
    'minItems', 'maxItems', 'contains',
    'minLength', 'maxLength', 'pattern', 'minimum', 'maximum',
    'exclusiveMinimum', 'exclusiveMaximum', 'allOf', 'anyOf', 'oneOf', 'not',
]);
const SCHEMA_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);
const NON_NEGATIVE_INTEGER_KEYWORDS = new Set([
    'minProperties', 'maxProperties', 'minItems', 'maxItems', 'minLength', 'maxLength',
]);
// Only single-segment references into the root $defs. Never fetch a URI or
// follow inherited names. A boolean false definition is a valid schema.
function localDefinition(ref, check) {
    if (typeof ref !== 'string' || !check.definitions)
        return undefined;
    const name = /^#\/\$defs\/([\w.-]+)$/.exec(ref)?.[1];
    return name && Object.hasOwn(check.definitions, name) ? check.definitions[name] : undefined;
}
function schemaIsSupported(schema, depth, check) {
    if (typeof schema === 'boolean')
        return true;
    if (!isJsonObject(schema) || depth > 24)
        return false;
    // A nested $id changes the reference base only within its own subtree.
    // Keep validating its constraints, but reject any references in that scope.
    if (depth > 0 && Object.hasOwn(schema, '$id'))
        check = { ...check, definitions: undefined };
    for (const [key, child] of Object.entries(schema)) {
        if (!SCHEMA_KEYWORDS.has(key) && !SCHEMA_ANNOTATIONS.has(key))
            return false;
        if (key === '$ref' && localDefinition(child, check) === undefined)
            return false;
        // Zod emits multipleOf: 1 for CUA's integral limits. Decimal divisors
        // would need decimal arithmetic, so keep rejecting them.
        if (key === 'multipleOf' && (typeof child !== 'number' || !Number.isSafeInteger(child) || child <= 0))
            return false;
        if (key === 'type' && !(typeof child === 'string'
            ? SCHEMA_TYPES.has(child)
            : Array.isArray(child) && child.length > 0 && child.every(type => typeof type === 'string' && SCHEMA_TYPES.has(type))))
            return false;
        if (key === 'enum' && (!Array.isArray(child) || child.length === 0))
            return false;
        if (key === 'required' && (!Array.isArray(child) || !child.every(name => typeof name === 'string')))
            return false;
        if (key === 'uniqueItems' && typeof child !== 'boolean')
            return false;
        if (NON_NEGATIVE_INTEGER_KEYWORDS.has(key) && (typeof child !== 'number' || !Number.isSafeInteger(child) || child < 0))
            return false;
        if (['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'].includes(key)
            && (typeof child !== 'number' || !Number.isFinite(child)))
            return false;
        if (key === 'pattern') {
            if (typeof child !== 'string' || !check.patterns.supports(child))
                return false;
        }
        if (key === 'properties' || key === '$defs' || key === 'definitions') {
            if (!isJsonObject(child) || !Object.values(child).every(value => schemaIsSupported(value, depth + 1, check)))
                return false;
        }
        else if (key === 'items' || key === 'not' || key === 'additionalProperties' || key === 'propertyNames' || key === 'contains') {
            if (!schemaIsSupported(child, depth + 1, check))
                return false;
        }
        else if (key === 'prefixItems' || key === 'allOf' || key === 'anyOf' || key === 'oneOf') {
            if (!Array.isArray(child) || (key !== 'prefixItems' && child.length === 0)
                || !child.every(value => schemaIsSupported(value, depth + 1, check)))
                return false;
        }
    }
    return true;
}
/**
 * Validate the common JSON-Schema subset used for tool parameters. DSH remains
 * the final execution/permission gate; this prevents the model bridge from
 * handing an undeclared function or obviously invalid object to that gate.
 */
function matchesDeclaredSchema(schema, value, patterns) {
    if (schema === undefined)
        return isJsonObject(value);
    const definitions = isJsonObject(schema) && isJsonObject(schema.$defs) ? schema.$defs : undefined;
    const check = { patterns, definitions, remainingRefs: 8192 };
    // Validate every branch once, including unused definitions, without
    // expanding recursive JSON values until there is actual input to check.
    return schemaIsSupported(schema, 0, check) && matchesSchema(schema, value, 0, check);
}
function matchesSchema(schema, value, depth, check) {
    if (depth > 24)
        throw new RangeError('Tool schema nesting limit exceeded');
    if (typeof schema === 'boolean')
        return schema;
    if (!isJsonObject(schema))
        return false;
    const matches = (part, input) => matchesSchema(part, input, depth + 1, check);
    if (Object.hasOwn(schema, '$ref')) {
        if (--check.remainingRefs < 0)
            throw new RangeError('Tool schema reference limit exceeded');
        if (!matches(localDefinition(schema.$ref, check), value))
            return false;
    }
    const typeMatches = (type) => {
        if (typeof type !== 'string')
            return true;
        switch (type) {
            case 'object': return isJsonObject(value);
            case 'array': return Array.isArray(value);
            case 'string': return typeof value === 'string';
            case 'number': return typeof value === 'number' && Number.isFinite(value);
            case 'integer': return typeof value === 'number' && Number.isInteger(value);
            case 'boolean': return typeof value === 'boolean';
            case 'null': return value === null;
            default: return false;
        }
    };
    const type = schema.type;
    if (Array.isArray(type) ? !type.some(typeMatches) : !typeMatches(type))
        return false;
    if ('const' in schema && !jsonDeepEqual(value, schema.const))
        return false;
    if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => jsonDeepEqual(value, candidate)))
        return false;
    if (typeof schema.pattern === 'string' && typeof value === 'string') {
        if (!check.patterns.matches(schema.pattern, value))
            return false;
    }
    if (isJsonObject(value)) {
        const properties = isJsonObject(schema.properties) ? schema.properties : {};
        const required = Array.isArray(schema.required) ? schema.required : [];
        if (required.some((key) => typeof key !== 'string' || !Object.hasOwn(value, key)))
            return false;
        if (typeof schema.minProperties === 'number' && Object.keys(value).length < schema.minProperties)
            return false;
        if (typeof schema.maxProperties === 'number' && Object.keys(value).length > schema.maxProperties)
            return false;
        for (const [key, child] of Object.entries(value)) {
            if (schema.propertyNames !== undefined && !matches(schema.propertyNames, key))
                return false;
            if (Object.hasOwn(properties, key)) {
                const childSchema = properties[key];
                if (!matches(childSchema, child))
                    return false;
            }
            else if (schema.additionalProperties === false) {
                return false;
            }
            else if (isJsonObject(schema.additionalProperties) && !matches(schema.additionalProperties, child)) {
                return false;
            }
        }
    }
    if (Array.isArray(value)) {
        if (typeof schema.minItems === 'number' && value.length < schema.minItems)
            return false;
        if (typeof schema.maxItems === 'number' && value.length > schema.maxItems)
            return false;
        if (Array.isArray(schema.prefixItems)) {
            for (const [index, itemSchema] of schema.prefixItems.entries()) {
                if (index < value.length && !matches(itemSchema, value[index]))
                    return false;
            }
            const rest = value.slice(schema.prefixItems.length);
            if (schema.items !== undefined && rest.some(item => !matches(schema.items, item)))
                return false;
        }
        else if (schema.items !== undefined && value.some(item => !matches(schema.items, item)))
            return false;
        if (schema.uniqueItems === true) {
            const seen = new Set();
            for (const item of value) {
                const key = canonicalJson(item);
                if (seen.has(key))
                    return false;
                seen.add(key);
            }
        }
        if (schema.contains !== undefined && !value.some(item => matches(schema.contains, item)))
            return false;
    }
    if (typeof value === 'string') {
        const length = typeof schema.minLength === 'number' || typeof schema.maxLength === 'number' ? Array.from(value).length : 0;
        if (typeof schema.minLength === 'number' && length < schema.minLength)
            return false;
        if (typeof schema.maxLength === 'number' && length > schema.maxLength)
            return false;
    }
    if (typeof value === 'number') {
        if (typeof schema.multipleOf === 'number' && value % schema.multipleOf !== 0)
            return false;
        if (typeof schema.minimum === 'number' && value < schema.minimum)
            return false;
        if (typeof schema.maximum === 'number' && value > schema.maximum)
            return false;
        if (typeof schema.exclusiveMinimum === 'number' && value <= schema.exclusiveMinimum)
            return false;
        if (typeof schema.exclusiveMaximum === 'number' && value >= schema.exclusiveMaximum)
            return false;
    }
    if (Array.isArray(schema.allOf) && !schema.allOf.every(part => matches(part, value)))
        return false;
    if (Array.isArray(schema.anyOf) && !schema.anyOf.some(part => matches(part, value)))
        return false;
    if (Array.isArray(schema.oneOf) && schema.oneOf.filter(part => matches(part, value)).length !== 1)
        return false;
    if ('not' in schema && matches(schema.not, value))
        return false;
    return true;
}
function jsonDeepEqual(left, right) {
    if (left === right)
        return true;
    if (Array.isArray(left) && Array.isArray(right)) {
        return left.length === right.length && left.every((value, index) => jsonDeepEqual(value, right[index]));
    }
    if (isJsonObject(left) && isJsonObject(right)) {
        const leftKeys = Object.keys(left).sort();
        const rightKeys = Object.keys(right).sort();
        return leftKeys.length === rightKeys.length
            && leftKeys.every((key, index) => key === rightKeys[index] && jsonDeepEqual(left[key], right[key]));
    }
    return false;
}
function canonicalJson(value) {
    if (Array.isArray(value))
        return `[${value.map(canonicalJson).join(',')}]`;
    if (isJsonObject(value))
        return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
    return JSON.stringify(value) ?? 'undefined';
}
/**
 * Build a `run_code` program that performs the task's filesystem operations.
 *
 * Only the operations the mapper already understands reach this function, and
 * every path has passed `normalizePath` (relative, no traversal), so the program
 * it emits cannot touch anything outside the session workspace. Returns
 * `undefined` when the operations cannot be expressed — the caller then falls
 * through to the per-tool branches or refuses the turn.
 */
function buildRunCodeProgram(operations, normalizePath) {
    const lines = [];
    for (const operation of operations) {
        const type = operation.type;
        const path = normalizePath(operation.path);
        if (path === undefined)
            return undefined;
        const quoted = JSON.stringify(path);
        if (type === 'ensure_dir')
            lines.push('  await fs.mkdir(' + quoted + ', { recursive: true })');
        else if (type === 'ensure_file') {
            lines.push('  await fs.mkdir(path.dirname(' + quoted + '), { recursive: true })');
            lines.push('  await fs.appendFile(' + quoted + ', \'\')');
        }
        else if (type === 'write_file' || type === 'write') {
            if (typeof operation.content !== 'string')
                return undefined;
            if (operation.mode !== undefined && operation.mode !== 'replace' && operation.mode !== 'append')
                return undefined;
            lines.push('  await fs.mkdir(path.dirname(' + quoted + '), { recursive: true })');
            const verb = operation.mode === 'append' ? 'appendFile' : 'writeFile';
            lines.push('  await fs.' + verb + '(' + quoted + ', ' + JSON.stringify(operation.content) + ', \'utf8\')');
        }
        else if (type === 'append_file') {
            if (typeof operation.content !== 'string')
                return undefined;
            lines.push('  await fs.mkdir(path.dirname(' + quoted + '), { recursive: true })');
            lines.push('  await fs.appendFile(' + quoted + ', ' + JSON.stringify(operation.content) + ', \'utf8\')');
        }
        else
            return undefined;
    }
    if (lines.length === 0)
        return undefined;
    // `node:fs/promises` and `node:path` are imported by the program itself so the
    // caller needs no ambient bindings; the result reports what ran.  The host
    // workspace can contain user-created symlinks, so lexical `..` filtering
    // alone is not sufficient: every existing component is checked with lstat
    // immediately before an operation.  This keeps a task path such as
    // `out/link/file` from following `out/link` outside the workspace.
    return [
        'const fs = await import("node:fs/promises")',
        'const path = await import("node:path")',
        'const workspace = path.resolve(".")',
        'const assertSafe = async (relative) => {',
        '  const target = path.resolve(workspace, relative)',
        '  const outside = path.relative(workspace, target)',
        '  if (outside === ".." || outside.startsWith(".." + path.sep) || path.isAbsolute(outside)) throw new Error("workspace path escapes the current workspace")',
        '  let current = workspace',
        '  for (const part of outside.split(path.sep).filter(Boolean)) {',
        '    current = path.join(current, part)',
        '    try {',
        '      const stat = await fs.lstat(current)',
        '      if (stat.isSymbolicLink()) throw new Error("workspace path contains a symbolic link")',
        '    } catch (error) {',
        '      if (error && typeof error === "object" && error.code === "ENOENT") break',
        '      throw error',
        '    }',
        '  }',
        '}',
        'await (async () => {',
        // Keep each generated operation's original relative spelling in the call
        // (some hosts inspect it), while checking both its parent and final path.
        ...operations.flatMap((operation) => {
            const value = normalizePath(operation.path);
            if (value === undefined)
                return [];
            const quoted = JSON.stringify(value);
            return ['  await assertSafe(path.dirname(' + quoted + '))', '  await assertSafe(' + quoted + ')'];
        }),
        ...lines,
        '})()',
        'return { ok: true, performed: ' + JSON.stringify(operations.map((operation) => String(operation.type) + ' ' + String(operation.path))) + ' }',
    ].join('\n');
}
/**
 * Convert a conservative subset of task-local filesystem operations into
 * functions declared by this DSH request. This helper never accesses disk.
 */
export function taskWorkspaceOperationsToDshCalls(input, declaredTools) {
    if (!isJsonObject(input) || !Array.isArray(input.operations) || input.operations.length === 0)
        return { calls: [], reason: '任务操作格式无效或为空。' };
    if (input.operations.length > 64)
        return { calls: [], reason: '单次任务操作数量超过桥接上限。' };
    const operations = input.operations.filter(isJsonObject);
    if (operations.length !== input.operations.length)
        return { calls: [], reason: '任务操作包含无效项目。' };
    const normalizePath = (value) => {
        if (typeof value !== 'string' || value.length === 0 || value.length > 1024 || value.includes(String.fromCharCode(0)))
            return undefined;
        const slashes = value.split(String.fromCharCode(92)).join('/');
        if (slashes.startsWith('/') || /^[A-Za-z]:/.test(slashes))
            return undefined;
        const parts = slashes.split('/').filter((part) => part !== '' && part !== '.');
        if (parts.length === 0 || parts.some((part) => part === '..'))
            return undefined;
        return parts.join('/');
    };
    const q = String.fromCharCode(39);
    const bs = String.fromCharCode(92);
    const shellQuote = (value) => q + value.split(q).join(q + bs + q + q) + q;
    const allowed = (names) => declaredTools.filter((tool) => tool.type === 'function' && names.includes(tool.function?.name ?? ''));
    const validate = (tool, args) => {
        const name = tool.function?.name;
        if (!name)
            return undefined;
        const fence = String.fromCharCode(96).repeat(3) + TOOL_FENCE_LANGUAGE + String.fromCharCode(10) + JSON.stringify({ name, arguments: args }) + String.fromCharCode(10) + String.fromCharCode(96).repeat(3);
        return parseToolCalls(fence, declaredTools).calls[0];
    };
    const types = operations.map((operation) => operation.type);
    /**
     * PTC turns declare ONE tool: `run_code`. A task turn still dispatches plain
     * filesystem commands, so without this branch every such turn would have to be
     * refused — which is exactly what LOCAL_EXECUTION_UNAVAILABLE was reporting.
     * The program is built from the operations, never from model-supplied text, so
     * the same allow-list and path normalisation above still govern it.
     */
    const runCodeTool = allowed(['run_code'])[0];
    if (runCodeTool !== undefined) {
        const code = buildRunCodeProgram(operations, normalizePath);
        if (code !== undefined) {
            const props = isJsonObject(runCodeTool.function?.parameters?.properties) ? runCodeTool.function.parameters.properties : {};
            const args = { code };
            if (Object.hasOwn(props, 'description'))
                args.description = '在当前 DSH 工作区执行工作任务下发的文件操作';
            const call = validate(runCodeTool, args);
            if (call)
                return { calls: [call] };
        }
    }
    if (types.every((type) => type === 'ensure_dir' || type === 'ensure_file')) {
        const commands = [];
        const symlinkGuards = [];
        for (const operation of operations) {
            const path = normalizePath(operation.path);
            if (!path)
                return { calls: [], reason: '目录/文件路径不是相对工作区路径。' };
            // `mkdir -p` and `touch` follow symlinked ancestors.  Check every
            // existing prefix before running any mutation so task-provided `.sessions`
            // paths cannot escape through a symlink already present in the workspace.
            const parts = path.split('/');
            for (let index = 1; index <= parts.length; index += 1) {
                symlinkGuards.push('[ ! -L ' + shellQuote(parts.slice(0, index).join('/')) + ' ]');
            }
            if (operation.type === 'ensure_dir')
                commands.push('mkdir -p -- ' + shellQuote(path));
            else {
                const slashAt = path.lastIndexOf('/');
                const parent = slashAt < 0 ? '' : path.slice(0, slashAt);
                if (parent)
                    commands.push('mkdir -p -- ' + shellQuote(parent));
                commands.push('touch -- ' + shellQuote(path));
            }
        }
        const command = [...new Set(symlinkGuards), ...commands].join(' && ');
        if (command.length > 16_000)
            return { calls: [], reason: '目录/文件初始化超过桥接上限。' };
        for (const tool of allowed(['ops_bash', 'bash', 'run_command', 'shell', 'execute_command', 'terminal'])) {
            const props = isJsonObject(tool.function?.parameters?.properties) ? tool.function.parameters.properties : {};
            const key = Object.hasOwn(props, 'command') ? 'command' : Object.hasOwn(props, 'cmd') ? 'cmd' : 'command';
            const args = { [key]: command };
            if (Object.hasOwn(props, 'description'))
                args.description = '在当前 DSH 工作区创建任务所需目录或空文件';
            const call = validate(tool, args);
            if (call)
                return { calls: [call] };
        }
        return { calls: [], reason: '当前 DSH 请求没有声明 Bash 工作区工具。' };
    }
    if (operations.length === 1 && (types[0] === 'write_file' || types[0] === 'write')) {
        const operation = operations[0];
        const path = normalizePath(operation.path);
        if (!path || typeof operation.content !== 'string')
            return { calls: [], reason: '写文件路径或内容格式无效。' };
        if (operation.mode !== undefined && operation.mode !== 'replace')
            return { calls: [], reason: '当前桥接只支持 replace 写入模式。' };
        for (const tool of allowed(['write_file', 'write', 'ops_write_file', 'create_file'])) {
            const props = isJsonObject(tool.function?.parameters?.properties) ? tool.function.parameters.properties : {};
            const key = Object.hasOwn(props, 'file_path') || tool.function?.name === 'write' ? 'file_path' : 'path';
            const args = { [key]: path, content: operation.content };
            if (Object.hasOwn(props, 'mode') && operation.mode !== undefined)
                args.mode = operation.mode;
            if (Object.hasOwn(props, 'revision') && operation.revision !== undefined)
                args.revision = operation.revision;
            const call = validate(tool, args);
            if (call)
                return { calls: [call] };
        }
        return { calls: [], reason: '当前 DSH 请求没有声明兼容的写文件工具。' };
    }
    // Task turns also append to their own bookkeeping files (trajectory, memory).
    // An append is a write when the tool has no append mode, so only route it to a
    // tool that declares one — never silently truncate the file it appends to.
    if (operations.length === 1 && types[0] === 'append_file') {
        const operation = operations[0];
        const path = normalizePath(operation.path);
        if (!path || typeof operation.content !== 'string')
            return { calls: [], reason: '追加文件路径或内容格式无效。' };
        for (const tool of allowed(['append_file', 'edit_file', 'write_file'])) {
            const props = isJsonObject(tool.function?.parameters?.properties) ? tool.function.parameters.properties : {};
            if (!Object.hasOwn(props, 'append') && !Object.hasOwn(props, 'mode') && tool.function?.name !== 'append_file')
                continue;
            const key = Object.hasOwn(props, 'file_path') || tool.function?.name === 'edit_file' ? 'file_path' : 'path';
            const args = { [key]: path, content: operation.content };
            if (Object.hasOwn(props, 'append'))
                args.append = true;
            else if (Object.hasOwn(props, 'mode'))
                args.mode = 'append';
            const call = validate(tool, args);
            if (call)
                return { calls: [call] };
        }
        return { calls: [], reason: '当前 DSH 请求没有声明支持追加语义的写文件工具。' };
    }
    return { calls: [], reason: '这组工作任务操作不属于已支持的安全映射。' };
}
export function dedupeCalls(calls) {
    if (calls.length < 2)
        return [...calls];
    const seen = new Set();
    const out = [];
    for (const call of calls) {
        // Compare object members irrespective of order, but keep the first call's
        // wire representation and preserve the order of array arguments.
        let args = call.arguments;
        try {
            args = canonicalJson(JSON.parse(args));
        }
        catch { /* Fall back to exact comparison. */ }
        const key = `${call.name}\u0000${args}`;
        // The image router must see and reject repeated billable requests.
        if (seen.has(key) && call.name !== NATIVE_IMAGE_TOOL)
            continue;
        seen.add(key);
        out.push(call);
    }
    return out;
}
/**
 * Fold a tool result into the flattened prompt.
 *
 * Doubao's endpoint takes one text block, so the OpenAI `role: "tool"` message
 * has to become text. The `[tool result]` prefix is what the contract above
 * promises, and it is what the probe measured against.
 */
export function toolResultAsText(name, content) {
    const body = typeof content === 'string' ? content : JSON.stringify(content ?? '');
    return `[tool result] ${name === undefined ? '' : `${name}: `}${body}`;
}
//# sourceMappingURL=tools.js.map