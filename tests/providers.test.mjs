// Unit check of the OpenAI / Gemini / Claude request shapes and response parsing (no network).
//   node tests/providers.test.mjs
import assert from 'node:assert/strict';
import { callClaude, callClaudeJson, verifyUrls, PROVIDERS, defaultModel } from '../shared/claude.js';

const reply = (body, status = 200) => async (url, init) => { reply.last = { url, init, body: JSON.parse(init.body) }; return { ok: status < 400, status, json: async () => body }; };

// ---- OpenAI Responses API
{
  const f = reply({ output: [
    { type: 'web_search_call', action: { type: 'search', sources: [{ url: 'https://www.mext.go.jp/a' }] } },
    { type: 'web_search_call', action: { type: 'open_page', url: 'https://example.org/page' } },
    { type: 'message', content: [{ type: 'output_text', text: '```json\n{"ok":1}\n```', annotations: [{ type: 'url_citation', url: 'https://example.org/c', title: 'C' }] }] },
  ], usage: { input_tokens: 11, output_tokens: 22 } });
  const r = await callClaudeJson({ provider: 'openai', apiKey: 'sk-x', model: 'gpt-x', system: 'SYS', maxTokens: 500, webSearch: 3, webFetch: 1,
    messages: [{ role: 'user', content: 'hi' }], fetchImpl: f });
  const { url, init, body } = reply.last;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(init.headers.authorization, 'Bearer sk-x');
  assert.equal(body.instructions, 'SYS'); assert.deepEqual(body.tools, [{ type: 'web_search' }]);
  assert.deepEqual(body.input, [{ role: 'user', content: 'hi' }]);
  assert.deepEqual(r.json, { ok: 1 });
  assert.deepEqual(r.searchResults.map((x) => x.url).sort(), ['https://example.org/c', 'https://www.mext.go.jp/a']);
  assert.equal(r.fetchResults[0].ok, true); assert.equal(r.usage.web_search_requests, 2); assert.equal(r.usage.output_tokens, 22);
  const items = verifyUrls([{ url: 'https://mext.go.jp/a/' }, { url: 'https://fake.example/x' }], r.searchResults);
  assert.deepEqual(items.map((i) => i.verified), [true, false]);
}

// ---- OpenAI: no tools when no search; refusal; HTTP error text
{
  const f = reply({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'x' }] }] });
  await callClaude({ provider: 'openai', apiKey: 'k', model: 'm', system: 's', messages: [{ role: 'user', content: 'q' }], fetchImpl: f });
  assert.equal(reply.last.body.tools, undefined);
  await assert.rejects(callClaude({ provider: 'openai', apiKey: 'k', model: 'm', system: 's', messages: [], fetchImpl: reply({ error: { message: 'bad key' } }, 401) }), /APIキーが正しくありません/);
}

// ---- Gemini generateContent
{
  const f = reply({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '```json\n{"g":2}\n```' }] },
    groundingMetadata: { groundingChunks: [{ web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/AAA', title: 'mext.go.jp' } }], webSearchQueries: ['q1'] },
    urlContextMetadata: { urlMetadata: [{ retrievedUrl: 'https://example.org/art', urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' }] } }],
    usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 6, thoughtsTokenCount: 7 } });
  const r = await callClaudeJson({ provider: 'gemini', apiKey: 'AIza-x', model: 'gemini-flash-latest', system: 'SYS', maxTokens: 500, webSearch: 3, webFetch: 1,
    messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }, { role: 'user', content: 'again' }], fetchImpl: f });
  const { url, init, body } = reply.last;
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
  assert.equal(init.headers['x-goog-api-key'], 'AIza-x');
  assert.deepEqual(body.tools, [{ google_search: {} }, { url_context: {} }]);
  assert.deepEqual(body.contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.equal(body.systemInstruction.parts[0].text, 'SYS');
  assert.deepEqual(r.json, { g: 2 });                      // thought parts are dropped
  assert.equal(r.fetchResults[0].ok, true); assert.equal(r.usage.output_tokens, 13); assert.equal(r.usage.web_search_requests, 1);
  const items = verifyUrls([{ url: 'https://www.mext.go.jp/policy' }, { url: 'https://made-up.example/x' }], r.searchResults);
  assert.deepEqual(items.map((i) => i.verified), [true, false]);   // verified by domain
  await assert.rejects(callClaude({ provider: 'gemini', apiKey: 'k', model: 'm', system: 's', messages: [], fetchImpl: reply({ promptFeedback: { blockReason: 'SAFETY' }, candidates: [] }) }), /SAFETY/);
  await assert.rejects(callClaude({ provider: 'gemini', apiKey: 'k', model: 'm', system: 's', messages: [], fetchImpl: reply({ error: { status: 'INVALID_ARGUMENT', message: 'API key not valid' } }, 400) }), /APIキーが正しくありません/);
}

// ---- Claude path unchanged (default provider)
{
  const f = reply({ content: [{ type: 'text', text: 'hello' }], usage: { input_tokens: 1, output_tokens: 2 }, stop_reason: 'end_turn' });
  const r = await callClaude({ apiKey: 'sk-ant-x', model: 'claude-x', system: 's', messages: [{ role: 'user', content: 'q' }], webSearch: 2, fetchImpl: f });
  assert.equal(reply.last.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(reply.last.init.headers['x-api-key'], 'sk-ant-x');
  assert.equal(reply.last.body.tools[0].type, 'web_search_20250305'); assert.equal(r.text, 'hello');
}

for (const p of Object.keys(PROVIDERS)) { assert.ok(defaultModel(p, 'main') && defaultModel(p, 'fast')); }
await assert.rejects(callClaude({ provider: 'openai', model: 'm', messages: [] }), /APIキーが設定されていません/);
console.log('providers unit ok');
