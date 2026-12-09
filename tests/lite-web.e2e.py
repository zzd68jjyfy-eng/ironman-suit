"""Checks the lite web version (for phones) with a mocked Claude API.

    python3 -m http.server 8777 &
    python3 tests/lite-web.e2e.py
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8777/lite-web/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
GOOD = 'https://news.example.jp/a/123'
BAD = 'https://spa.example.com/app'

def msg(content, obj):
    content = list(content) + [{"type": "text", "text": "```json\n" + json.dumps(obj, ensure_ascii=False) + "\n```"}]
    return {"content": content, "stop_reason": "end_turn", "usage": {"input_tokens": 1, "output_tokens": 1}}

async def main():
    seen = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(**p.devices["iPhone 13"])
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

        async def handle(route):
            req = route.request; body = json.loads(req.post_data); h = req.headers
            tools = [t["type"] for t in body.get("tools", [])]
            seen.append({"tools": tools, "beta": h.get("anthropic-beta"), "msg": body["messages"][0]["content"][:60]})
            user = body["messages"][0]["content"]
            if "web_fetch_20250910" in tools:
                assert h.get("anthropic-beta") == "web-fetch-2025-09-10"
                assert body["tools"][0]["max_uses"] == 1
                if GOOD in user:
                    res = [{"type": "server_tool_use", "id": "f1", "name": "web_fetch", "input": {"url": GOOD}},
                           {"type": "web_fetch_tool_result", "tool_use_id": "f1", "content": {"type": "web_fetch_result", "url": GOOD,
                            "content": {"type": "document", "source": {"type": "text", "media_type": "text/plain", "data": "本文"}, "title": "「給食に頼りすぎ」投稿が話題"}}}]
                    data = msg(res, {"title": "「給食に頼りすぎ」投稿が話題", "site": "まとめニュース", "field": "L4", "confidence": .9,
                                     "reason": "SNS投稿のまとめ", "topic": "学校給食", "claim": "食は家庭の責任", "tone": "emotional", "lang": "ja"})
                else:
                    res = [{"type": "web_fetch_tool_result", "tool_use_id": "f2", "content": {"type": "web_fetch_tool_error", "error_code": "url_not_accessible"}}]
                    data = msg(res, {"field": None, "reason": "取得できない"})
            elif "web_search_20250305" in tools:
                data = msg([{"type": "web_search_tool_result", "tool_use_id": "s1", "content": [
                    {"type": "web_search_result", "url": "https://www.example.go.jp/shokuiku", "title": "食育", "encrypted_content": "x"}]}],
                    {"items": [{"title": "食育の推進", "url": "https://www.example.go.jp/shokuiku", "publisher": "省庁（例）", "field": "L3", "why": "国の方針"}]})
            else:
                assert "貼った本文の例" in user
                data = msg([], {"field": "L1", "confidence": .7, "reason": "統計の解説", "topic": "朝食と学力", "claim": "朝食は大事", "tone": "neutral", "lang": "ja"})
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(data, ensure_ascii=False))
        await pg.route("https://api.anthropic.com/v1/messages", handle)

        # first visit: welcome, then the key
        await pg.goto(BASE); await pg.wait_for_timeout(300)
        assert await pg.is_visible("#viewWelcome")
        await pg.click("#btnWelcomeHelp"); assert "infoman-suit で見る" in await pg.inner_text("#viewHelp")
        base = await pg.inner_text("#shortcutBase"); assert base.endswith("/lite-web/?q="), base
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/litew-0-help.png", full_page=True)
        await pg.click("#btnHelpBack"); await pg.click("#btnWelcomeSettings")
        await pg.fill("#setKey", "sk-test"); await pg.click("#btnSave")
        await pg.wait_for_selector("#viewMain:not([hidden])")

        # opened from the share menu: analyzes on its own, then clears ?q= from the address
        from urllib.parse import quote
        await pg.goto(BASE + "?q=" + quote("話題の記事 " + GOOD))
        await pg.wait_for_selector("#resultCard:not([hidden])")
        assert "L4" in await pg.inner_text("#fieldBadge")
        assert "q=" not in pg.url, pg.url
        await pg.click('[data-mode="official"]'); await pg.wait_for_selector(".sug")
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/litew-1-shared.png", full_page=True)

        # a page that cannot be fetched → explains, opens the paste box
        await pg.fill("#inUrl", BAD); await pg.click("#btnAnalyze")
        await pg.wait_for_selector("#analyzeErr:not([hidden])")
        assert "読み込めませんでした" in await pg.inner_text("#analyzeErr")
        assert await pg.evaluate("document.getElementById('textBox').open")
        # paste the text instead
        await pg.fill("#inText", "貼った本文の例。" + "朝食を抜く子どもの学力の伸びは小さいという調査がある。" * 4)
        await pg.click("#btnAnalyze"); await pg.wait_for_function("document.getElementById('fieldBadge').textContent.startsWith('L1')")
        assert len(await pg.evaluate("window.__litew.history")) == 2
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/litew-2-pasted.png", full_page=True)

        # key stays after reload (remember is on by default), and nothing else is sent anywhere
        await pg.reload(); await pg.wait_for_selector("#viewMain:not([hidden])")
        assert not errs, errs
        await b.close()
    assert seen[0]["tools"] == ["web_fetch_20250910"] and seen[1]["tools"] == ["web_search_20250305"]
    print(f"lite-web e2e ok ({len(seen)} API calls)")

asyncio.run(main())
