"""Checks ironman-suit lite's side panel as a plain page, with a mocked Claude API.
(Outside Chrome's extension runtime the panel uses localStorage and a fake tab.)

    python3 -m http.server 8777 &
    python3 tests/lite.e2e.py
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8777/lite/sidepanel.html'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None

INIT = """
window.__devTab = { id: 1, url: 'https://news.example.jp/a/123', title: '「給食に頼りすぎ」保護者の投稿が話題に' };
window.__devArticle = { url: 'https://news.example.jp/a/123', title: '「給食に頼りすぎ」保護者の投稿が話題に', site: 'まとめニュース',
  published: '', lang: 'ja', selection: '', text: '給食の量や献立への不満から、家庭で食べさせるべきという投稿が拡散した。' };
localStorage.setItem('ims-lite:history', JSON.stringify([
  {url:'https://x/1',title:'a',field:'L4',ts:1},{url:'https://x/2',title:'b',field:'L4',ts:2},{url:'https://x/3',title:'c',field:'L4',ts:3},
  {url:'https://x/4',title:'d',field:'L1',ts:4}]));
"""

def msg(obj, search=False):
    content = []
    if search:
        content.append({"type": "web_search_tool_result", "tool_use_id": "s1", "content": [
            {"type": "web_search_result", "url": "https://www.mext.example.go.jp/shokuiku", "title": "食育の推進", "encrypted_content": "x"}]})
    content.append({"type": "text", "text": "```json\n" + json.dumps(obj, ensure_ascii=False) + "\n```"})
    return {"content": content, "stop_reason": "end_turn", "usage": {"input_tokens": 1, "output_tokens": 1}}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 400, "height": 900})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(INIT)
        async def handle(route):
            body = json.loads(route.request.post_data)
            if "分析係" in body["system"]:
                data = msg({"field": "L4", "confidence": .86, "reason": "SNSの投稿をまとめた記事で、個人の意見が中心のため。", "topic": "学校給食と家庭の責任", "claim": "食は家庭の責任であるべきだ", "tone": "emotional", "lang": "ja"})
            else:
                assert body["tools"][0]["type"] == "web_search_20250305"
                data = msg({"items": [
                    {"title": "食育の推進", "url": "https://www.mext.example.go.jp/shokuiku", "publisher": "文部科学省（例）", "field": "L3", "why": "国の方針が読める"},
                    {"title": "推測のURL", "url": "https://made-up.example/x", "publisher": "?", "field": "L1", "why": "検証されない例"}]}, search=True)
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(data, ensure_ascii=False))
        await pg.route("https://api.anthropic.com/v1/messages", handle)

        await pg.goto(BASE); await pg.wait_for_timeout(300)
        assert await pg.is_visible("#viewWelcome"), "welcome when no key"
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lite-0-welcome.png")
        await pg.click("#btnWelcomeSettings"); await pg.fill("#setKey", "sk-test"); await pg.click("#btnSave")
        await pg.wait_for_selector("#viewMain:not([hidden])")
        await pg.click("#btnAnalyze"); await pg.wait_for_selector("#resultCard:not([hidden])")
        assert "L4" in await pg.inner_text("#fieldBadge")
        note = await pg.inner_text("#biasNote")
        assert "80%" in note, note       # 4 of 5 recent articles are L4
        await pg.click('[data-mode="official"]'); await pg.wait_for_selector(".sug")
        sug = await pg.inner_text("#suggestBox")
        assert "食育の推進" in sug and "確認できなかった" in sug
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lite-1-result.png", full_page=True)
        assert not errs, errs
        await b.close()
    print("lite e2e ok")

asyncio.run(main())
