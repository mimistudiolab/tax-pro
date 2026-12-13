# -*- coding: utf-8 -*-
"""tax-engine.js 대조 검증용 기준값 생성기.

책(2026년 귀속 연말정산·N잡러 절세 가이드) 검산 스크립트의 공식을 파이썬으로
독립 구현하고, 경계값·무작위 입력에 대한 기대값을 tests/vectors.json 으로 만든다.
JS 엔진과 파이썬이 같은 값을 내는지 브라우저 테스트(tests/engine-test.html)에서 대조한다.
"""
import json
import random
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def r0(x):
    """원 미만 반올림(0.5 이상 올림). JS 쪽과 동일 규칙."""
    return int(x + 0.5) if x >= 0 else -int(-x + 0.5)


# ---------------------------------------------------------------- 근로소득공제
def earned_deduction(gross):
    if gross <= 5_000_000:
        v = gross * 0.7
    elif gross <= 15_000_000:
        v = 3_500_000 + (gross - 5_000_000) * 0.4
    elif gross <= 45_000_000:
        v = 7_500_000 + (gross - 15_000_000) * 0.15
    elif gross <= 100_000_000:
        v = 12_000_000 + (gross - 45_000_000) * 0.05
    else:
        v = 14_750_000 + (gross - 100_000_000) * 0.02
    return min(20_000_000, r0(v))


BRACKETS = [(0, 0.06, 0), (14_000_000, 0.15, 1_260_000), (50_000_000, 0.24, 5_760_000),
            (88_000_000, 0.35, 15_440_000), (150_000_000, 0.38, 19_940_000),
            (300_000_000, 0.40, 25_940_000), (500_000_000, 0.42, 35_940_000),
            (1_000_000_000, 0.45, 65_940_000)]


def calc_tax(base):
    for low, rate, prog in reversed(BRACKETS):
        if base > low:
            return max(0, r0(base * rate - prog))
    return 0


def earned_credit(tax, gross):
    v = min(tax, 1_300_000) * 0.55 + max(0, tax - 1_300_000) * 0.30
    cap = 740_000 if gross <= 33_000_000 else 660_000 if gross <= 70_000_000 else \
        500_000 if gross <= 120_000_000 else 200_000
    return min(r0(v), cap)


# --------------------------------------------------------------------- 카드
def card(gross, credit, check, cash, market, transit, culture, children=0):
    th = r0(gross * 0.25)
    remain = th

    def take(amount):
        nonlocal remain
        t = min(amount, remain)
        remain -= t
        return amount - t

    ce = take(credit)
    ke = take(check)
    cae = take(cash)
    me = take(market)
    te = take(transit)
    cue = take(culture)
    base = r0(ce * 0.15) + r0(ke * 0.30) + r0(cae * 0.30)
    add = r0(me * 0.40) + r0(te * 0.40) + r0(cue * 0.30)
    base_limit = (3_000_000 if gross <= 70_000_000 else 2_500_000) + \
        (500_000 if children == 1 else 1_000_000 if children >= 2 else 0)
    ded = min(base, base_limit) + min(add, 3_000_000)
    return {"threshold": th, "base": base, "additional": add, "deduction": ded,
            "baseLimit": base_limit}


# ------------------------------------------------------------------- 의료비
def medical(gross, total, no_limit=0, infertility=0, premature=0, reimbursed=0, glasses=0):
    total = max(0, total - reimbursed)
    no_limit = min(no_limit, total)
    infertility = min(infertility, max(0, total - no_limit))
    premature = min(premature, max(0, total - no_limit - infertility))
    glasses = min(glasses, 500_000, max(0, total - no_limit - infertility - premature))
    general = max(0, total - no_limit - infertility - premature - glasses)
    th = r0(gross * 0.03)
    g_elig = min(max(0, general - th), 7_000_000)
    remain = max(0, th - general)
    nl_elig = max(0, no_limit + glasses - remain)
    credit = r0(g_elig * 0.15) + r0(nl_elig * 0.15) + r0(infertility * 0.30) + r0(premature * 0.20)
    return {"threshold": th, "generalElig": g_elig, "noLimitElig": nl_elig, "credit": credit}


def rent(gross, income, paid):
    if gross > 80_000_000:
        return {"eligible": min(paid, 10_000_000), "rate": 0, "credit": 0}
    rate = 0.17 if (gross <= 55_000_000 and income <= 45_000_000) else 0.15
    elig = min(paid, 10_000_000)
    return {"eligible": elig, "rate": rate, "credit": r0(elig * rate)}


def hometown(amount):
    if amount <= 100_000:
        t = amount * 100 / 110
    elif amount <= 200_000:
        t = 100_000 * 100 / 110 + (amount - 100_000) * 0.40
    else:
        t = 100_000 * 100 / 110 + 100_000 * 0.40 + (amount - 200_000) * 0.15
    return r0(t * 1.1)


def child_credit(cnt):
    return 250_000 if cnt == 1 else 550_000 if cnt == 2 else 550_000 + 400_000 * (cnt - 2) if cnt >= 3 else 0


# --------------------------------------------------------------- 연말정산 전체
def compute(inp):
    gross = inp["grossSalary"]
    dep = inp.get("dependents", 0)
    earned_ded = earned_deduction(gross)
    earned = gross - earned_ded
    personal = 1_500_000 * (1 + dep)
    pension = inp.get("nationalPension", r0(gross * 0.045))
    housing = 0
    hs = inp.get("housingSavings", 0)
    hrl = inp.get("housingRentLoan", 0)
    housing += min(min(hs * 0.40, 3_000_000) + hrl * 0.40, 4_000_000)
    mortgage_cap = {"long15fixedNonDeferred": 20_000_000, "long15fixedOrNon": 18_000_000,
                    "long15other": 8_000_000, "long10fixedOrNon": 6_000_000}.get(
        inp.get("mortgageCondition"), 0)
    housing += min(inp.get("mortgage", 0), mortgage_cap) if mortgage_cap else 0
    housing = r0(housing)
    c = inp.get("card") or {}
    card_res = card(gross, c.get("credit", 0), c.get("check", 0), c.get("cash", 0),
                    c.get("market", 0), c.get("transit", 0), c.get("culture", 0),
                    len(inp.get("children") or []))
    ded = personal + pension + housing + card_res["deduction"]
    base = max(0, earned - ded)
    tax = calc_tax(base)

    children = inp.get("children") or []
    cnt = 0
    for ch in children:
        by = ch["birthYear"] if isinstance(ch, dict) else ch
        if by and (2026 - 20) <= by <= (2026 - 10) and not (by >= 2017):
            cnt += 1
    c_credit = child_credit(cnt)
    birth_credit = 0
    for i, b in enumerate(inp.get("births") or []):
        order = b.get("order", i + 1) if isinstance(b, dict) else i + 1
        birth_credit += [300_000, 500_000, 700_000][min(order, 3) - 1]
    married = inp.get("marriedYear")
    marriage = 500_000 if married and 2024 <= married <= 2026 else 0

    ps = inp.get("pensionSaving", 0)
    irp = inp.get("irp", 0)
    p_amount = min(min(ps, 6_000_000) + irp, 9_000_000)
    p_rate = 0.15 if (gross <= 55_000_000 or (earned > 0 and earned <= 45_000_000)) else 0.12
    p_credit = r0(p_amount * p_rate)
    i_credit = r0(min(inp.get("insurancePremium", 0), 1_000_000) * 0.12)
    med = inp.get("medical") or {}
    m_credit = medical(gross, med.get("total", 0), med.get("noLimit", 0), med.get("infertility", 0),
                       med.get("premature", 0), med.get("reimbursed", 0), med.get("glasses", 0))["credit"]
    paid_rent = inp.get("rentAmount", 0) or inp.get("rentMonthly", 0) * 12
    r_credit = rent(gross, earned, paid_rent)["credit"]
    edu = r0(inp.get("educationSelf", 0) * 0.15) + \
        r0(min(inp.get("educationChild", 0), 3_000_000 * len(children)) * 0.15)
    don = 0
    pol = inp.get("politicalDonation", 0)
    don += r0(min(pol, 100_000) * 100 / 110) + r0(max(0, pol - 100_000) * 0.15)
    don += r0(inp.get("legalDonation", 0) * 1.0)
    dlim = r0(earned * 0.30)
    dsd = min(inp.get("designatedDonation", 0), dlim)
    don += r0(min(dsd, 10_000_000) * 0.15) + r0(max(0, dsd - 10_000_000) * 0.30)
    ht = hometown(inp.get("hometownDonation", 0))

    special = p_credit + i_credit + m_credit + edu + r_credit + don + ht
    use_std = special < 130_000
    credit_base = 130_000 if use_std else special
    e_credit = earned_credit(tax, gross)
    total_credit = e_credit + credit_base + c_credit + birth_credit + marriage
    determined = max(0, tax - total_credit)
    prepaid = inp.get("prepaidTax", r0(tax * 0.9))
    return {"earnedDeduction": earned_ded, "earnedIncome": earned, "totalDeduction": ded,
            "taxBase": base, "calcTax": tax, "totalCredit": total_credit,
            "determined": determined, "settle": determined - prepaid,
            "cardDeduction": card_res["deduction"], "medicalCredit": m_credit,
            "rentCredit": r_credit, "childCount": cnt, "specialSum": special}


def main():
    random.seed(20261213)
    out = {"card": [], "medical": [], "rent": [], "hometown": [], "child": [], "hometownAll": [],
           "compute": [], "earned": [], "tax": []}

    # 근로소득공제·산출세액 (경계값 포함)
    for g in [0, 1_000_000, 4_999_999, 5_000_000, 5_000_001, 15_000_000, 15_000_001,
              44_999_999, 45_000_000, 45_000_001, 62_000_000, 99_999_999, 100_000_000,
              100_000_001, 300_000_000]:
        out["earned"].append({"gross": g, "deduction": earned_deduction(g)})
    for b in [0, 13_999_999, 14_000_000, 14_000_001, 49_999_999, 50_000_000, 50_000_001,
              87_999_999, 88_000_000, 149_999_999, 150_000_000, 299_999_999, 300_000_000,
              499_999_999, 500_000_000, 999_999_999, 1_000_000_000, 2_000_000_000]:
        out["tax"].append({"base": b, "tax": calc_tax(b)})

    # 카드: 경계 + 무작위
    cases = [(62_000_000, 12_000_000, 6_000_000, 1_500_000, 1_200_000, 900_000, 600_000),
             (36_000_000, 9_000_000, 0, 0, 0, 0, 0),
             (80_000_000, 20_000_000, 0, 0, 0, 0, 0),
             (30_000_000, 0, 7_500_000, 0, 0, 0, 0),
             (100_000_000, 25_000_000, 5_000_000, 0, 2_000_000, 0, 0)]
    for g, cr, ck, ca, mk, tr, cu in cases:
        v = [g, cr, ck, ca, mk, tr, cu, 0]
        out["card"].append({"inp": v, "want": card(*v[:7], children=0)})
    for _ in range(40):
        g = random.randrange(15_000_000, 150_000_000, 100_000)
        kids = random.choice([0, 1, 2])
        v = [g] + [random.randrange(0, 20_000_000, 10_000) for _ in range(6)] + [kids]
        out["card"].append({"inp": v, "want": card(*v[:7], children=kids)})

    # 의료비
    for g, total, nl, inf, pre, reimb, gl in [(62_000_000, 5_900_000, 0, 0, 0, 420_000, 0),
                                              (62_000_000, 5_900_000, 0, 0, 0, 0, 0),
                                              (30_000_000, 900_000, 0, 0, 0, 0, 0),
                                              (30_000_000, 15_000_000, 0, 0, 0, 0, 0),
                                              (40_000_000, 20_000_000, 12_000_000, 1_000_000, 0, 0, 500_000),
                                              (80_000_000, 3_000_000, 1_000_000, 0, 500_000, 0, 0)]:
        out["medical"].append({"inp": [g, total, nl, inf, pre, reimb, gl],
                               "want": medical(g, total, nl, inf, pre, reimb, gl)})
    for _ in range(40):
        g = random.randrange(20_000_000, 120_000_000, 100_000)
        total = random.randrange(0, 30_000_000, 50_000)
        nl = random.randrange(0, total + 1, 50_000) if total else 0
        v = [g, total, nl, 0, 0, random.randrange(0, 1_000_000, 10_000), 0]
        out["medical"].append({"inp": v, "want": medical(*v)})

    # 월세
    for g, inc, paid in [(62_000_000, 49_150_000, 9_600_000), (55_000_000, 40_000_000, 9_600_000),
                         (55_000_001, 40_000_000, 9_600_000), (50_000_000, 45_000_001, 12_000_000),
                         (80_000_001, 40_000_000, 9_600_000), (30_000_000, 20_000_000, 6_600_000),
                         (90_000_000, 50_000_000, 12_000_000)]:
        out["rent"].append({"inp": [g, inc, paid], "want": rent(g, inc, paid)})

    # 고향사랑 (책 4개 + 전 구간 경계)
    for a in [0, 1, 100_000, 100_001, 150_000, 200_000, 200_001, 300_000, 500_000, 1_000_000, 2_000_000]:
        out["hometownAll"].append({"inp": a, "want": hometown(a)})

    # 자녀세액공제
    for c in [0, 1, 2, 3, 4, 5]:
        out["child"].append({"inp": c, "want": child_credit(c)})

    # 연말정산 전체 (경계 + 무작위)
    fixed = [
        {"grossSalary": 62_000_000, "dependents": 2, "nationalPension": 2_790_000,
         "card": {"credit": 12_000_000, "check": 6_000_000, "cash": 1_500_000, "market": 1_200_000,
                  "transit": 900_000, "culture": 600_000},
         "pensionSaving": 9_000_000, "insurancePremium": 1_000_000,
         "medical": {"total": 5_900_000, "reimbursed": 420_000},
         "rentMonthly": 550_000, "children": [{"birthYear": 2014}, {"birthYear": 2018}],
         "prepaidTax": 1_020_000},
        {"grossSalary": 42_000_000, "dependents": 1, "nationalPension": 1_890_000,
         "pensionSaving": 0, "insurancePremium": 0, "prepaidTax": 900_000},
        {"grossSalary": 33_000_000, "dependents": 0, "nationalPension": 1_485_000,
         "pensionSaving": 3_000_000, "prepaidTax": 0},
        {"grossSalary": 70_000_000, "dependents": 3, "nationalPension": 3_150_000,
         "pensionSaving": 6_000_000, "irp": 3_000_000, "insurancePremium": 1_500_000,
         "medical": {"total": 9_000_000, "noLimit": 0, "reimbursed": 500_000},
         "rentAmount": 12_000_000, "children": [{"birthYear": 2010}, {"birthYear": 2012}],
         "prepaidTax": 2_000_000},
    ]
    for f in fixed:
        out["compute"].append({"inp": f, "want": compute(f)})
    for _ in range(60):
        g = random.randrange(20_000_000, 120_000_000, 500_000)
        kids = [{"birthYear": random.randrange(2004, 2021)} for _ in range(random.choice([0, 0, 1, 2, 3]))]
        inp = {
            "grossSalary": g,
            "dependents": random.randrange(0, 4),
            "nationalPension": r0(g * 0.045),
            "card": {"credit": random.randrange(0, 25_000_000, 100_000),
                     "check": random.randrange(0, 15_000_000, 100_000),
                     "cash": random.randrange(0, 3_000_000, 50_000),
                     "market": random.randrange(0, 3_000_000, 50_000),
                     "transit": random.randrange(0, 2_000_000, 50_000),
                     "culture": random.randrange(0, 1_500_000, 50_000)},
            "pensionSaving": random.choice([0, 3_000_000, 6_000_000, 7_500_000]),
            "irp": random.choice([0, 1_500_000, 3_000_000]),
            "insurancePremium": random.choice([0, 500_000, 1_000_000, 1_500_000]),
            "medical": {"total": random.randrange(0, 12_000_000, 100_000),
                        "noLimit": 0,
                        "reimbursed": random.randrange(0, 500_000, 50_000)},
            "rentAmount": random.choice([0, 4_800_000, 7_200_000, 9_600_000, 12_000_000]),
            "children": kids,
            "prepaidTax": random.randrange(0, 3_000_000, 100_000)
        }
        out["compute"].append({"inp": inp, "want": compute(inp)})

    path = os.path.join(HERE, "vectors.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print("wrote", path,
          {k: len(v) for k, v in out.items()})


if __name__ == "__main__":
    main()
