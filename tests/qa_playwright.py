# -*- coding: utf-8 -*-
"""배포된 페이지 실제 화면 검수 (Playwright + Chromium).

- 데스크톱(1440x900)·모바일(390x844) 렌더링 확인
- 예시 채우기 → 결과 화면 → 결제 모달 → 결제 후 잠금 해제 흐름 확인
- 콘솔 오류·페이지 오류 0건 확인
- A4 인쇄용 PDF 생성(print 미디어) 로 리포트 레이아웃 확인

    python3 tests/qa_playwright.py
"""
import os
import sys

from playwright.sync_api import sync_playwright

URL = "https://mimistudiolab.github.io/tax-pro/"
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(os.path.dirname(HERE), "qa-shots")
os.makedirs(SHOTS, exist_ok=True)


def collect(page):
    errors = []
    page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("pageerror:" + str(e)))
    return errors


def run(pw):
    browser = pw.chromium.launch()
    report = {}

    # ---------- 데스크톱 ----------
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    errs = collect(page)
    page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(SHOTS, "desktop-hero.png"))

    page.click("#btn-sample")
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(SHOTS, "desktop-result-top.png"))
    for y, name in [(1500, "desktop-result-mid"), (2600, "desktop-result-bars"), (3800, "desktop-result-plan")]:
        page.evaluate("window.scrollTo(0, %d)" % y)
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(SHOTS, name + ".png"))

    page.evaluate("window.scrollTo(0, 4400)")
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, "desktop-whatif.png"))

    # 결제 모달
    page.evaluate("document.querySelector('#panel-plan [data-open-pay]').click()")
    page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(SHOTS, "desktop-paymodal.png"))
    page.click("#pay-submit")
    page.wait_for_timeout(1400)
    unlocked_text = page.inner_text("#res-plan")
    page.screenshot(path=os.path.join(SHOTS, "desktop-unlocked.png"))

    # A4 인쇄용 PDF (print 미디어 그대로)
    page.emulate_media(media="print")
    page.wait_for_timeout(400)
    page.pdf(path=os.path.join(SHOTS, "report-A4.pdf"), format="A4", print_background=True)
    page.emulate_media(media="screen")

    report["desktop"] = {
        "title": page.title(),
        "refund_text": page.inner_text("#res-amount"),
        "kpi_potential": page.inner_text("#kpi-potential"),
        "kpi_side": page.inner_text("#kpi-side"),
        "plan_has_amount": "+720,000원" in unlocked_text,
        "couple_best": "3,457,000원" in page.inner_text("#res-couple"),
        "errors": errs,
    }
    ctx.close()

    # ---------- 모바일 ----------
    m = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            is_mobile=True, has_touch=True)
    mp = m.new_page()
    merrs = collect(mp)
    mp.goto(URL, wait_until="networkidle")
    mp.wait_for_timeout(600)
    mp.screenshot(path=os.path.join(SHOTS, "mobile-hero.png"))
    mp.click("#btn-sample")
    mp.wait_for_timeout(800)
    mp.screenshot(path=os.path.join(SHOTS, "mobile-result-top.png"))
    mp.evaluate("window.scrollTo(0, 1200)")
    mp.wait_for_timeout(400)
    mp.screenshot(path=os.path.join(SHOTS, "mobile-result-2.png"))
    mp.evaluate("window.scrollTo(0, 2600)")
    mp.wait_for_timeout(400)
    mp.screenshot(path=os.path.join(SHOTS, "mobile-result-3.png"))

    # 가로 스크롤(넘침) 검사
    overflow = mp.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
    report["mobile"] = {"overflow_px": overflow, "errors": merrs}
    m.close()
    browser.close()
    return report


if __name__ == "__main__":
    with sync_playwright() as pw:
        rep = run(pw)
    import json
    print(json.dumps(rep, ensure_ascii=False, indent=1))
    bad = rep["desktop"]["errors"] + rep["mobile"]["errors"]
    if bad:
        print("콘솔 오류:", bad)
        sys.exit(1)
    if rep["mobile"]["overflow_px"] > 0:
        print("모바일 가로 넘침:", rep["mobile"]["overflow_px"], "px")
        sys.exit(2)
    if not rep["desktop"]["plan_has_amount"]:
        print("결제 후 금액이 열리지 않음")
        sys.exit(3)
    print("화면 검수 통과")
