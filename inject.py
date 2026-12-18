from playwright.sync_api import sync_playwright
import os
import sys
import time

CDP = os.environ.get("TT_CDP", "http://127.0.0.1:9225")
HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = open(os.path.join(HERE, "timetable.js"), encoding="utf-8").read()

with sync_playwright() as p:
    browser = p.chromium.connect_over_cdp(CDP, timeout=15000)
    ctx = browser.contexts[0]
    ctx.add_init_script(script=SCRIPT)
    pages = [pg for pg in ctx.pages if "ss.bnu.edu.cn" in pg.url]
    if not pages:
        print("未找到已打开的教务系统页面（ss.bnu.edu.cn）")
        sys.exit(1)
    for pg in pages:
        pg.add_init_script(script=SCRIPT)
        pg.evaluate(SCRIPT)
        for fr in pg.frames:
            if fr == pg.main_frame:
                continue
            try:
                fr.evaluate(SCRIPT)
            except Exception as exc:
                print("frame hook 注入失败:", exc)
        time.sleep(0.3)
    time.sleep(2.2)
    for i, pg in enumerate(pages):
        info = pg.evaluate(
            """() => {
              const h = document.getElementById('tt-fav-timetable-host');
              if (!h) return null;
              const s = h.shadowRoot;
              const q = id => s.getElementById(id);
              return {
                version: window.__TT_TIMETABLE__ && window.__TT_TIMETABLE__.version,
                live: q('tt-live') && q('tt-live').textContent,
                stats: q('tt-stats') && q('tt-stats').innerText.replace(/\\n/g, ' '),
              };
            }"""
        )
        print("tab %d: %s" % (i + 1, info))
