# -*- coding: utf-8 -*-
"""tax-engine.js 자동 검산 실행기 (Node 없이 돌아가는 단위 테스트).

dukpy(임베디드 JS 엔진)로 tax-engine.js와 tests/assertions.js를 그대로 실행해
책 검산 항목 + tests/vectors.json(파이썬 독립 구현) 대조 결과를 출력한다.

    pip install dukpy
    python3 tests/run_tests.py           # vectors.json 이 없으면 먼저 생성
"""
import json
import os
import subprocess
import sys

import dukpy

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ENGINE = os.path.join(ROOT, "assets", "js", "tax-engine.js")
ASSERTIONS = os.path.join(HERE, "assertions.js")
VECTORS = os.path.join(HERE, "vectors.json")


def main():
    if not os.path.exists(VECTORS):
        subprocess.check_call([sys.executable, os.path.join(HERE, "gen_vectors.py")])

    with open(ENGINE, encoding="utf-8") as f:
        engine_src = f.read()
    with open(ASSERTIONS, encoding="utf-8") as f:
        assert_src = f.read()
    with open(VECTORS, encoding="utf-8") as f:
        vectors = json.load(f)

    js = engine_src + "\n" + assert_src + "\n"
    js += "var VECTORS = %s;\n" % json.dumps(vectors, ensure_ascii=False)
    js += "var RESULT = runEngineTests(TaxEngine, VECTORS);\n"
    js += "JSON.stringify(RESULT);"
    raw = dukpy.evaljs(js)
    res = json.loads(raw)

    for f in res.get("failures", []):
        print("  FAIL %-52s got=%s want=%s" % (f["label"], f["got"], f["want"]))
    print("\n통과 %d / 전체 %d (실패 %d)" % (res["passed"], res["total"], res["failed"]))
    if res["failed"]:
        sys.exit(1)
    print("모든 검산 통과")


if __name__ == "__main__":
    main()
