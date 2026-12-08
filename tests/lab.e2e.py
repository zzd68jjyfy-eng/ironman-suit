"""End-to-end check of ironman-suit lab with a mocked Claude API.

Run from the repo root:
    python3 -m http.server 8777 &   # serves the repo
    python3 tests/lab.e2e.py
Needs: pip install playwright && playwright install chromium
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8777/lab/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None

NODES = [
    {"key": "n1", "field": "L1", "title": "朝食と学力の追跡調査", "publisher": "研究所A", "url": "https://example.org/a", "summary": "朝食欠食と学力の関係", "claim": "家庭差がある"},
    {"key": "n2", "field": "L1", "title": "給食の栄養寄与", "publisher": "大学B", "url": "https://example.org/b", "summary": "給食が栄養を補う", "claim": "給食は差を縮める"},
    {"key": "n3", "field": "L2", "title": "共働き世帯の夕食", "publisher": "会社C", "url": "https://example.org/c", "summary": "時間がない", "claim": "家庭に限界"},
    {"key": "n4", "field": "L3", "title": "食育推進計画", "publisher": "省D", "url": "https://example.org/d", "summary": "連携方針", "claim": "社会で支える"},
    {"key": "n5", "field": "L4", "title": "給食に頼りすぎ投稿", "publisher": "SNS", "url": "https://made-up.example/e", "summary": "家庭責任論", "claim": "家庭の責任"},
]
ALPHA = {"nodes": NODES, "relations": [{"a": "n1", "b": "n2", "type": "similar", "note": "家庭差"}, {"a": "n3", "b": "n5", "type": "opposing", "note": "時間 vs 責任"}]}
COA = {
    "COA": {"title": "家庭を基本に補う", "stance": "家庭が基本", "why": "計画と統計", "steps": [
        {"claim": "家庭差がある", "nodes": ["L1-01"]}, {"claim": "給食が補う", "nodes": ["L1-02"]}, {"claim": "方針も連携", "nodes": ["L3-01", "ZZ-99"]}],
        "conclusion": "家庭を基本に給食と地域で補う", "weakness": "時間の限界"},
    "COAA": {"title": "外部機関が入る", "stance": "社会で埋める", "why": "時間の限界", "steps": [
        {"claim": "時間がない", "nodes": ["L2-01"]}, {"claim": "投稿は実態を見ていない", "nodes": ["L4-01"]}, {"claim": "連携を広げる", "nodes": ["L3-01"]}],
        "conclusion": "NPOと学校の連携を広げる", "weakness": "財源"},
}
REBRANCH = {"steps": [{"claim": "時間の限界を前提に給食を拡充する", "nodes": ["L2-01", "L1-02"]}, {"claim": "家庭と学校の役割を分ける", "nodes": ["L3-01"]}],
            "conclusion": "給食を拡充し、家庭は無理のない範囲で担う", "gaps": "財源の資料"}

def reply(obj, search=False):
    content = []
    if search:
        content.append({"type": "server_tool_use", "id": "srvtoolu_1", "name": "web_search", "input": {"query": "食育"}})
        content.append({"type": "web_search_tool_result", "tool_use_id": "srvtoolu_1", "content": [
            {"type": "web_search_result", "url": n["url"], "title": n["title"], "encrypted_content": "x"} for n in NODES[:4]]})
    content.append({"type": "text", "text": "集めました。\n```json\n" + json.dumps(obj, ensure_ascii=False) + "\n```"})
    return {"id": "msg_1", "type": "message", "role": "assistant", "content": content, "stop_reason": "end_turn",
            "usage": {"input_tokens": 10, "output_tokens": 10, "server_tool_use": {"web_search_requests": 3 if search else 0}}}

async def main():
    calls = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1600, "height": 960})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

        async def handle(route):
            req = route.request
            body = json.loads(req.post_data)
            h = req.headers
            assert h.get("x-api-key") == "sk-test", "api key header"
            assert h.get("anthropic-dangerous-direct-browser-access") == "true"
            assert h.get("anthropic-version") == "2023-06-01"
            sysmsg = body["system"]
            calls.append({"model": body["model"], "tools": body.get("tools"), "sys": sysmsg[:40]})
            if "情報空間 α を作る" in sysmsg: data = reply(ALPHA, search=True)
            elif "2つの道筋" in sysmsg: data = reply(COA)
            elif "組み直す" in sysmsg: data = reply(REBRANCH)
            else: data = {"error": {"type": "invalid_request_error", "message": "unexpected"}}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(data, ensure_ascii=False))
        await pg.route("https://api.anthropic.com/v1/messages", handle)

        await pg.goto(BASE); await pg.wait_for_timeout(600)
        # settings
        await pg.click("#btnSettings"); await pg.fill("#formSettings [name=apiKey]", "sk-test")
        await pg.click("#formSettings button[value=ok]")
        # β
        await pg.click("#btnNew"); await pg.fill("#formNew [name=question]", "日本の食育のあり方を考えたい")
        await pg.click("#formNew button[value=ok]"); await pg.wait_for_timeout(200)
        # α
        await pg.click("#btnGather"); await pg.wait_for_function("window.__lab.state.inquiries[0].alpha.nodes.length===5")
        st = await pg.evaluate("window.__lab.state.inquiries[0]")
        ids = [n["id"] for n in st["alpha"]["nodes"]]
        assert ids == ["L1-01", "L1-02", "L2-01", "L3-01", "L4-01"], ids
        ver = {n["id"]: n["verified"] for n in st["alpha"]["nodes"]}
        assert ver["L1-01"] and not ver["L4-01"], ver
        assert len(st["alpha"]["relations"]) == 2
        await pg.click('#map .node[data-id="L4-01"]'); await pg.wait_for_timeout(150)
        assert "確認できなかった" in await pg.inner_text("#inspector")
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lab-1-alpha.png")
        # COA / COAA
        await pg.click("#btnCoa"); await pg.wait_for_selector('[data-adopt="COA"]')
        st = await pg.evaluate("window.__lab.state.inquiries[0]")
        assert st["coas"]["COA"]["steps"][2]["nodes"] == ["L3-01"], "unknown ids are dropped"
        await pg.click('[data-adopt="COAA"]'); await pg.wait_for_timeout(100)
        await pg.click('[data-adopt="COA"]'); await pg.wait_for_timeout(100)
        st = await pg.evaluate("window.__lab.state.inquiries[0]")
        assert st["logic"]["base"] == "COA"
        assert any("選び直した" in e["text"] for e in st["log"]), "re-choice is logged"
        # agree, dispute → rebranch
        await pg.click('[data-agree="0"]'); await pg.wait_for_timeout(100)
        await pg.click('[data-dispute="1"]'); await pg.fill("#dispReason", "時間の限界を見ていない")
        await pg.click("#btnRebranch"); await pg.wait_for_function("window.__lab.state.inquiries[0].logic.steps[1]?.source==='rebranch'")
        st = await pg.evaluate("window.__lab.state.inquiries[0]")
        assert [s["source"] for s in st["logic"]["steps"]] == ["COA", "rebranch", "rebranch"]
        assert st["logic"]["steps"][0]["status"] == "agreed"
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lab-2-rebranch.png")
        # agree all → γ
        for i in (1, 2):
            await pg.click(f'[data-agree="{i}"]'); await pg.wait_for_timeout(80)
        await pg.fill("#gammaText", "給食を拡充し、家庭は無理のない範囲で担う。")
        await pg.click("#btnDecide"); await pg.wait_for_timeout(150)
        st = await pg.evaluate("window.__lab.state.inquiries[0]")
        assert st["gamma"]["text"].startswith("給食を拡充")
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lab-3-gamma.png")
        # export markdown
        async with pg.expect_download() as dl:
            await pg.click("#btnExport"); await pg.click("#btnExportMd")
        md = open(await (await dl.value).path(), encoding="utf-8").read()
        assert "## γ 結論（人間が確定）" in md and "| 人間 |" in md and "URL未確認" in md
        await pg.keyboard.press("Escape")
        # persistence: reload keeps the inquiry; key is not stored by default
        await pg.reload(); await pg.wait_for_timeout(400)
        st = await pg.evaluate("window.__lab.state")
        assert st["inquiries"][0]["gamma"], "inquiry persisted"
        stored = await pg.evaluate("localStorage.getItem('ims-lab:v1')")
        assert "sk-test" not in stored, "key not written to localStorage unless remember is on"
        # sample works without a key
        await pg.evaluate("sessionStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(300)
        await pg.click("#btnSample"); await pg.wait_for_selector('[data-adopt="COAA"]')
        await pg.click('[data-adopt="COAA"]'); await pg.click('[data-dispute="0"]'); await pg.click("#btnSwitch"); await pg.wait_for_timeout(150)
        st = await pg.evaluate("window.__lab.state.inquiries.find(q=>q.sample)")
        assert st["logic"]["steps"][0]["source"] == "COA", "switch to the other path"
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lab-4-sample.png")
        await pg.set_viewport_size({"width": 820, "height": 1000}); await pg.wait_for_timeout(200)
        if SHOTS: await pg.screenshot(path=f"{SHOTS}/lab-5-narrow.png", full_page=True)

        assert calls[0]["tools"][0]["type"] == "web_search_20250305"
        assert not errs, errs
        await b.close()
    print(f"lab e2e ok ({len(calls)} API calls)")

asyncio.run(main())
