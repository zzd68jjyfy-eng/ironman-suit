"""Provider switching (Claude / ChatGPT / Gemini) in lite-web and lab, with mocked APIs.

    python3 -m http.server 8777 &
    python3 tests/providers.e2e.py
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8777'
CLASSIFY = {"field": "L1", "confidence": .7, "reason": "統計の解説", "topic": "朝食と学力", "claim": "朝食は大事", "tone": "neutral", "lang": "ja"}
BODY = "朝食を抜く子どもの学力の伸びは小さいという調査がある。" * 5
fence = lambda o: "```json\n" + json.dumps(o, ensure_ascii=False) + "\n```"

async def main():
    calls = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(**p.devices["iPhone 13"])
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

        async def openai(route):
            req = route.request; calls.append(("openai", req.headers.get("authorization"), json.loads(req.post_data)))
            data = {"output": [{"type": "message", "content": [{"type": "output_text", "text": fence(CLASSIFY), "annotations": []}]}], "usage": {"input_tokens": 1, "output_tokens": 1}}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(data))
        async def gemini(route):
            req = route.request; calls.append(("gemini", req.headers.get("x-goog-api-key"), json.loads(req.post_data), req.url))
            data = {"candidates": [{"content": {"parts": [{"text": fence(CLASSIFY)}]}}], "usageMetadata": {"promptTokenCount": 1, "candidatesTokenCount": 1}}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(data))
        async def claude(route):
            req = route.request; calls.append(("claude", req.headers.get("x-api-key"), json.loads(req.post_data)))
            data = {"content": [{"type": "text", "text": fence(CLASSIFY)}], "stop_reason": "end_turn", "usage": {"input_tokens": 1, "output_tokens": 1}}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(data))
        await pg.route("https://api.openai.com/v1/responses", openai)
        await pg.route("https://generativelanguage.googleapis.com/**", gemini)
        await pg.route("https://api.anthropic.com/v1/messages", claude)

        # ---------- lite-web: a key saved by the old version (single Claude key) still works
        await pg.goto(ROOT + "/lite-web/"); await pg.evaluate("localStorage.setItem('ims-litew:key', JSON.stringify('sk-old'))")
        await pg.reload(); await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.click("#btnSettings")
        assert await pg.input_value("#setProvider") == "claude" and await pg.input_value("#setKey") == "sk-old"
        opts = await pg.eval_on_selector_all("#setProvider option", "o=>o.map(x=>x.value)")
        assert opts == ["claude", "openai", "gemini"], opts

        # switch to ChatGPT: empty key box, own model list, then analyze
        await pg.select_option("#setProvider", "openai")
        assert await pg.input_value("#setKey") == ""
        assert "gpt" in await pg.input_value("#setModel")
        assert "api.openai.com" in await pg.inner_text("#setKeyNote")
        await pg.fill("#setKey", "sk-openai"); await pg.click("#btnSave")
        await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.evaluate("document.getElementById('textBox').open = true"); await pg.fill("#inText", BODY); await pg.click("#btnAnalyze")
        await pg.wait_for_function("document.getElementById('fieldBadge').textContent.startsWith('L1')")
        assert calls[-1][0] == "openai" and calls[-1][1] == "Bearer sk-openai", calls[-1][:2]

        # Gemini
        await pg.click("#btnSettings"); await pg.select_option("#setProvider", "gemini")
        assert await pg.input_value("#setKey") == ""
        await pg.fill("#setKey", "AIza-test"); await pg.click("#btnSave")
        await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.evaluate("document.getElementById('textBox').open = true"); await pg.fill("#inText", BODY + "。"); await pg.click("#btnAnalyze")
        await pg.wait_for_function("window.__litew.history.length === 2")
        c = calls[-1]; assert c[0] == "gemini" and c[1] == "AIza-test" and ":generateContent" in c[3], c[:2]

        # all three keys are remembered; switching back shows the Claude key again
        await pg.reload(); await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.click("#btnSettings")
        assert await pg.input_value("#setProvider") == "gemini" and await pg.input_value("#setKey") == "AIza-test"
        await pg.select_option("#setProvider", "claude"); assert await pg.input_value("#setKey") == "sk-old"
        await pg.select_option("#setProvider", "openai"); assert await pg.input_value("#setKey") == "sk-openai"
        await pg.click("#btnSave")
        await pg.evaluate("document.getElementById('textBox').open = true"); await pg.fill("#inText", BODY + "！"); await pg.click("#btnAnalyze")
        await pg.wait_for_function("window.__litew.history.length === 3")
        assert calls[-1][0] == "openai"

        # ---------- lab: provider choice and per-provider keys survive a reload
        await pg.goto(ROOT + "/lab/"); await pg.wait_for_timeout(300)
        await pg.click("#btnSettings") if await pg.query_selector("#btnSettings") else await pg.click("[title*='設定'], #btnCfg")
        await pg.wait_for_selector("#dlgSettings[open]")
        assert await pg.input_value("#formSettings [name=provider]") == "claude"
        await pg.select_option("#formSettings [name=provider]", "gemini")
        assert "AIza" in (await pg.get_attribute("#formSettings [name=apiKey]", "placeholder"))
        assert "gemini" in await pg.input_value("#formSettings [name=model]")
        await pg.fill("#formSettings [name=apiKey]", "AIza-lab"); await pg.check("#formSettings [name=remember]")
        await pg.click("#formSettings button[value=ok]")
        await pg.reload(); await pg.wait_for_timeout(300)
        await pg.click("#btnSettings") if await pg.query_selector("#btnSettings") else await pg.click("[title*='設定'], #btnCfg")
        assert await pg.input_value("#formSettings [name=provider]") == "gemini"
        assert await pg.input_value("#formSettings [name=apiKey]") == "AIza-lab"
        # ---------- lite (extension side panel, run as a plain page): same switching
        await pg.goto(ROOT + "/lite/sidepanel.html"); await pg.evaluate("localStorage.clear()"); await pg.reload()
        await pg.click("#btnWelcomeSettings")
        await pg.select_option("#setProvider", "openai"); await pg.fill("#setKey", "sk-ext-openai"); await pg.click("#btnSave")
        await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.reload(); await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.click("#btnSettings")
        assert await pg.input_value("#setProvider") == "openai" and await pg.input_value("#setKey") == "sk-ext-openai"
        assert "gpt" in await pg.input_value("#setModel")
        assert not errs, errs
        await b.close()
    print("providers e2e ok")

asyncio.run(main())
