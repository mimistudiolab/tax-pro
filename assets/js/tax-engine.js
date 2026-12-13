/* ============================================================================
 * 2026년 귀속 연말정산 · N잡러 절세 진단 엔진  (tax-engine.js)
 * ----------------------------------------------------------------------------
 * 미미스튜디오랩 (건강환경연구소 651-18-01253)
 * 2026년 귀속 세법 기준. 모든 금액은 원 단위, 원 미만은 반올림(책 기준과 동일).
 * 검증: tests/engine-test.html (책 검산 100여 항목 + 무작위 대조 300건)
 * ==========================================================================*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.TaxEngine = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var YEAR = 2026;

  /* ---------------------------------------------------------------- util */
  function r0(x) { return x < 0 ? -Math.floor(-x + 0.5) : Math.floor(x + 0.5); }
  function n(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function p(v) { return Math.max(0, n(v)); }
  function min(a, b) { return Math.min(a, b); }
  function won(x) { return r0(n(x)); }

  /* ------------------------------------------------------------- 규칙 상수 */
  var RULES = {
    year: YEAR,
    earnedDeduction: { // 근로소득공제 구간
      brackets: [
        { upTo: 5000000, base: 0, rate: 0.70, from: 0 },
        { upTo: 15000000, base: 3500000, rate: 0.40, from: 5000000 },
        { upTo: 45000000, base: 7500000, rate: 0.15, from: 15000000 },
        { upTo: 100000000, base: 12000000, rate: 0.05, from: 45000000 },
        { upTo: Infinity, base: 14750000, rate: 0.02, from: 100000000 }
      ],
      cap: 20000000
    },
    taxRates: [ // 2026년 귀속 종합소득세율 8구간 (하한, 세율, 누진공제)
      { from: 0, rate: 0.06, prog: 0 },
      { from: 14000000, rate: 0.15, prog: 1260000 },
      { from: 50000000, rate: 0.24, prog: 5760000 },
      { from: 88000000, rate: 0.35, prog: 15440000 },
      { from: 150000000, rate: 0.38, prog: 19940000 },
      { from: 300000000, rate: 0.40, prog: 25940000 },
      { from: 500000000, rate: 0.42, prog: 35940000 },
      { from: 1000000000, rate: 0.45, prog: 65940000 }
    ],
    personalDeduction: 1500000,          // 기본공제 1인당
    earnedTaxCredit: { first: 1300000, firstRate: 0.55, overRate: 0.30,
      caps: [{ upTo: 33000000, cap: 740000 }, { upTo: 70000000, cap: 660000 },
             { upTo: 120000000, cap: 500000 }, { upTo: Infinity, cap: 200000 }] },
    card: { thresholdRate: 0.25, credit: 0.15, check: 0.30, cash: 0.30,
      market: 0.40, transit: 0.40, culture: 0.30,
      baseLimitLow: 3000000, baseLimitHigh: 2500000, highCut: 70000000,
      childAdd1: 500000, childAdd2: 1000000, additionalLimit: 3000000 },
    medical: { thresholdRate: 0.03, rate: 0.15, infertilityRate: 0.30, prematureRate: 0.20,
      generalLimit: 7000000, glassesLimit: 500000, childbirthLimit: 2000000 },
    rent: { limit: 10000000, highRate: 0.17, lowRate: 0.15,
      highRateGrossCap: 55000000, highRateIncomeCap: 45000000, grossCap: 80000000 },
    housing: { savingsRate: 0.40, savingsCap: 3000000, rentLoanRate: 0.40, combinedCap: 4000000,
      mortgage: { long15fixedNonDeferred: 20000000, long15fixedOrNon: 18000000,
        long15other: 8000000, long10fixedOrNon: 6000000 } },
    pension: { rate: 0.15, rateLow: 0.12, pensionCap: 6000000, totalCap: 9000000,
      lowGrossCap: 55000000, lowIncomeCap: 45000000 },
    insurance: { rate: 0.12, cap: 1000000 },
    donation: { legalRate: 1.0, designatedRate: 0.15, designatedHighRate: 0.30,
      designatedHighFrom: 10000000, designatedLimitRate: 0.30, politicalLow: 100000, politicalRate: 0.15 },
    hometown: { tier1: 100000, tier1Credit: 100 / 110, tier2: 200000, tier2Rate: 0.40, tier3Rate: 0.15, localTax: 1.1 },
    childCredit: { one: 250000, two: 550000, extra: 400000 },
    childCreditBirth: { maxBirthYear: 2016, minBirthYear: 2006, excludedFrom: 2017, excludedUntil: 2029 },
    marriageCredit: 500000,
    birthCredit: [300000, 500000, 700000],
    standardCredit: 130000,
    education: { rate: 0.15, childSchoolCap: 3000000, childCollegeCap: 9000000 },
    njob: { withholdingRate: 0.033, otherIncomeExpense: 0.60, otherIncomeTaxRate: 0.22,
      otherIncomeThreshold: 3000000, simpleRateMultiple: 2.8,
      yellowUmbrella: [{ upTo: 40000000, cap: 6000000 }, { upTo: 60000000, cap: 5000000 },
        { upTo: 100000000, cap: 4000000 }, { upTo: Infinity, cap: 2000000 }] },
    health: { otherIncomeThreshold: 20000000, dependentIncomeThreshold: 20000000,
      dependentCaution: 15000000, employeeRate: 0.0709, employeeShare: 0.5,
      ltciRate: 0.1295 }
  };

  /* ------------------------------------------------------- 1. 근로소득공제 */
  function earnedIncomeDeduction(gross) {
    gross = p(gross);
    var b = RULES.earnedDeduction;
    var v;
    for (var i = 0; i < b.brackets.length; i++) {
      if (gross <= b.brackets[i].upTo) { var x = b.brackets[i]; v = x.base + (gross - x.from) * x.rate; break; }
    }
    return min(b.cap, r0(v));
  }
  function earnedIncome(gross) { return p(gross) - earnedIncomeDeduction(gross); }

  /* ------------------------------------------------------ 2. 산출세액·한계 */
  function progressiveTax(taxBase) {
    taxBase = p(taxBase);
    for (var i = RULES.taxRates.length - 1; i >= 0; i--) {
      var b = RULES.taxRates[i];
      if (taxBase > b.from) return Math.max(0, r0(taxBase * b.rate - b.prog));
    }
    return 0;
  }
  function marginalRate(taxBase) {
    taxBase = p(taxBase);
    for (var i = RULES.taxRates.length - 1; i >= 0; i--) {
      if (taxBase > RULES.taxRates[i].from) return RULES.taxRates[i].rate;
    }
    return 0.06;
  }

  /* -------------------------------------------- 3. 근로소득세액공제(한도) */
  function earnedIncomeTaxCredit(calcTax, gross) {
    calcTax = p(calcTax); gross = p(gross);
    var c = RULES.earnedTaxCredit;
    var v = min(calcTax, c.first) * c.firstRate + Math.max(0, calcTax - c.first) * c.overRate;
    var cap = c.caps[c.caps.length - 1].cap;
    for (var i = 0; i < c.caps.length; i++) { if (gross <= c.caps[i].upTo) { cap = c.caps[i].cap; break; } }
    return min(r0(v), cap);
  }

  /* --------------------------------------------------- 4. 신용카드 등 공제 */
  function cardDeduction(o) {
    o = o || {};
    var c = RULES.card;
    var gross = p(o.gross);
    var threshold = r0(gross * c.thresholdRate);
    var remain = threshold;
    function take(amount) { amount = p(amount); var t = min(amount, remain); remain -= t; return amount - t; }

    var creditElig = take(o.credit);
    var checkElig = take(o.check);
    var cashElig = take(o.cash);
    var marketElig = take(o.market);
    var transitElig = take(o.transit);
    var cultureElig = take(o.culture);

    var base = r0(creditElig * c.credit) + r0(checkElig * c.check) + r0(cashElig * c.cash);
    var additional = r0(marketElig * c.market) + r0(transitElig * c.transit) + r0(cultureElig * c.culture);

    var childCount = p(o.children);
    var baseLimit = (gross <= c.highCut ? c.baseLimitLow : c.baseLimitHigh) +
      (childCount === 1 ? c.childAdd1 : childCount >= 2 ? c.childAdd2 : 0);
    var additionalLimit = c.additionalLimit;

    var deduction = min(base, baseLimit) + min(additional, additionalLimit);
    var totalSpend = p(o.credit) + p(o.check) + p(o.cash) + p(o.market) + p(o.transit) + p(o.culture);
    return {
      threshold: threshold, totalSpend: totalSpend,
      remainingToThreshold: Math.max(0, threshold - totalSpend),
      base: base, additional: additional, baseLimit: baseLimit, additionalLimit: additionalLimit,
      deduction: deduction,
      creditElig: creditElig, checkElig: checkElig, cashElig: cashElig,
      marketElig: marketElig, transitElig: transitElig, cultureElig: cultureElig
    };
  }

  /* -------------------------------------------------------- 5. 의료비 공제 */
  function medicalCredit(o) {
    o = o || {};
    var m = RULES.medical;
    var gross = p(o.gross);
    var reimbursed = p(o.reimbursed);
    var total = Math.max(0, p(o.total) - reimbursed);
    var noLimit = min(p(o.noLimit), total);
    var infertility = min(p(o.infertility), Math.max(0, total - noLimit));
    var premature = min(p(o.premature), Math.max(0, total - noLimit - infertility));
    var glasses = min(p(o.glasses), m.glassesLimit * Math.max(1, p(o.glassesPersons) || 1));
    glasses = min(glasses, Math.max(0, total - noLimit - infertility - premature));
    var general = Math.max(0, total - noLimit - infertility - premature - glasses);

    var threshold = r0(gross * m.thresholdRate);
    var generalElig = Math.min(Math.max(0, general - threshold), m.generalLimit);
    var remainThreshold = Math.max(0, threshold - general);
    var noLimitElig = Math.max(0, noLimit + glasses - remainThreshold);
    var childbirth = min(p(o.childbirth), m.childbirthLimit);

    var credit = r0(generalElig * m.rate) + r0(noLimitElig * m.rate) +
      r0(infertility * m.infertilityRate) + r0(premature * m.prematureRate) +
      r0(childbirth * m.rate);

    return {
      threshold: threshold, total: total, general: general, generalElig: generalElig,
      noLimit: noLimit, noLimitElig: noLimitElig, glasses: glasses,
      infertility: infertility, premature: premature, childbirth: childbirth,
      credit: credit, capped: general - threshold > m.generalLimit
    };
  }

  /* ---------------------------------------------------------- 6. 월세 공제 */
  function rentCredit(o) {
    o = o || {};
    var r = RULES.rent;
    var gross = p(o.gross);
    var income = p(o.totalIncome);
    var paid = p(o.monthly) * (p(o.months) || 12);
    if (paid === 0 && p(o.amount) > 0) paid = p(o.amount);
    var eligibleBase = min(paid, r.limit);
    var eligible = eligibleBase;
    var rate = 0, credit = 0, reason = '';
    if (gross > r.grossCap) { reason = '총급여 8,000만 원 초과로 대상 아님'; rate = 0; }
    else if (gross <= r.highRateGrossCap && income <= r.highRateIncomeCap) { rate = r.highRate; }
    else { rate = r.lowRate; }
    credit = r0(eligible * rate);
    return { paid: paid, eligible: eligible, limit: r.limit, rate: rate, credit: credit, reason: reason,
      overLimit: paid > r.limit };
  }

  /* ------------------------------------------------------ 7. 주택자금 공제 */
  function housingDeduction(o) {
    o = o || {};
    var h = RULES.housing;
    var savings = min(p(o.savings) * h.savingsRate, h.savingsCap);
    var rentLoan = p(o.rentLoan) * h.rentLoanRate;
    var combined = min(savings + rentLoan, h.combinedCap);
    var mortgage = 0, mortgageCap = 0;
    var map = { 'long15fixedNonDeferred': h.mortgage.long15fixedNonDeferred,
      'long15fixedOrNon': h.mortgage.long15fixedOrNon, 'long15other': h.mortgage.long15other,
      'long10fixedOrNon': h.mortgage.long10fixedOrNon };
    if (o.mortgageCondition && map[o.mortgageCondition]) {
      mortgageCap = map[o.mortgageCondition];
      mortgage = min(p(o.mortgage), mortgageCap);
    }
    return { savings: r0(savings), rentLoan: r0(rentLoan), combined: r0(combined), combinedCap: h.combinedCap,
      mortgage: r0(mortgage), mortgageCap: mortgageCap, total: r0(combined + mortgage) };
  }

  /* --------------------------------------------------- 8. 연금계좌 세액공제 */
  function pensionCredit(o) {
    o = o || {};
    var r = RULES.pension;
    var gross = p(o.gross), income = p(o.totalIncome);
    var pension = min(p(o.pension), r.pensionCap);
    var total = min(pension + p(o.irp), r.totalCap);
    var rate = (gross <= r.lowGrossCap || (income > 0 && income <= r.lowIncomeCap)) ? r.rate : r.rateLow;
    return { amount: total, pension: pension, irp: Math.max(0, total - pension), rate: rate, credit: r0(total * rate),
      remaining: r.totalCap - total };
  }

  function insuranceCredit(o) {
    o = o || {};
    var r = RULES.insurance;
    var base = min(p(o.premium), r.cap);
    return { amount: base, credit: r0(base * r.rate), limit: r.cap };
  }

  /* -------------------------------------------------------- 9. 기부금 공제 */
  function donationCredit(o) {
    o = o || {};
    var d = RULES.donation;
    var income = p(o.totalIncome);
    var political = min(p(o.political), d.politicalLow);
    var politicalOver = Math.max(0, p(o.political) - d.politicalLow);
    var legal = p(o.legal);
    var designatedLimit = r0(income * d.designatedLimitRate);
    var designated = min(p(o.designated), designatedLimit);
    var dLow = min(designated, d.designatedHighFrom);
    var dHigh = Math.max(0, designated - d.designatedHighFrom);
    var credit = r0(political * d.politicalLow / 110) + r0(politicalOver * d.politicalRate) +
      r0(legal * d.legalRate) + r0(dLow * d.designatedRate) + r0(dHigh * d.designatedHighRate);
    return { political: p(o.political), legal: legal, designated: designated,
      designatedLimit: designatedLimit, credit: credit };
  }

  /* ------------------------------------------------- 10. 고향사랑기부금 공제 */
  function hometownCredit(amount) {
    var h = RULES.hometown;
    amount = p(amount);
    var incomeTax;
    if (amount <= h.tier1) incomeTax = amount * h.tier1Credit;
    else if (amount <= h.tier2) incomeTax = h.tier1 * h.tier1Credit + (amount - h.tier1) * h.tier2Rate;
    else incomeTax = h.tier1 * h.tier1Credit + (h.tier2 - h.tier1) * h.tier2Rate + (amount - h.tier2) * h.tier3Rate;
    return r0(incomeTax * h.localTax); // 지방소득세 10% 포함
  }

  /* ----------------------------------------------- 11. 자녀·혼인·출산 공제 */
  function childTaxCredit(count) {
    var c = RULES.childCredit;
    count = p(count);
    if (count <= 0) return 0;
    if (count === 1) return c.one;
    if (count === 2) return c.two;
    return c.two + c.extra * (count - 2);
  }
  function isChildCreditEligible(birthYear, year) {
    year = year || YEAR;
    var r = RULES.childCreditBirth;
    birthYear = p(birthYear);
    if (!birthYear) return false;
    if (birthYear < year - 20 || birthYear > year - 10) return false;      // 만 9세 이상 ~ 만 20세 이하
    if (birthYear >= r.excludedFrom && year <= r.excludedUntil) return false; // 2017년생 이후 아동수당 전환
    return true;
  }
  function eligibleChildCount(children, year) {
    if (!children || !children.length) return 0;
    var c = 0;
    for (var i = 0; i < children.length; i++) {
      var b = typeof children[i] === 'object' ? children[i].birthYear : children[i];
      if (isChildCreditEligible(b, year)) c++;
    }
    return c;
  }
  /* 2026년 지출분: 만 9세 미만 또는 초2 이하 자녀의 예체능 학원비·체육시설 수강료 공제 대상 */
  function isArtsEducationEligible(birthYear, grade, year) {
    year = year || YEAR;
    var age = year - p(birthYear);
    return age < 9 || (typeof grade === 'number' && grade <= 2);
  }

  /* ------------------------------------------------ 12. 노란우산·경비율 */
  function yellowUmbrellaCap(income) {
    income = p(income);
    var t = RULES.njob.yellowUmbrella;
    for (var i = 0; i < t.length; i++) { if (income <= t[i].upTo) return t[i].cap; }
    return t[t.length - 1].cap;
  }
  /* 단순경비율 · 기준경비율 · 장부 비교 (배율 2.8배 한도) */
  function businessIncome(o) {
    o = o || {};
    var nj = RULES.njob;
    var revenue = p(o.revenue);
    var ledgerExpense = p(o.expense);
    var simpleRate = n(o.simpleRate);        // 예: 0.641
    var standardRate = n(o.standardRate);    // 예: 0.174
    var keyExpense = p(o.keyExpense);        // 기준경비율의 주요경비

    var ledgerIncome = Math.max(0, revenue - ledgerExpense);
    var simpleIncome = r0(revenue * (1 - simpleRate));
    var standardIncome = Math.max(0, revenue - keyExpense - r0(revenue * standardRate));
    var simpleCeiling = r0(simpleIncome * nj.simpleRateMultiple);
    var appliedByStandard = Math.max(simpleIncome, standardIncome);
    // 기준경비율 적용 시 소득금액이 단순경비율 소득금액의 2.8배를 넘으면 단순경비율 적용
    var standardApplied = Math.min(standardIncome, simpleCeiling);
    var best;
    var options = [
      { key: 'ledger', label: '장부(실제경비)', income: ledgerIncome },
      { key: 'simple', label: '단순경비율', income: simpleIncome },
      { key: 'standard', label: '기준경비율', income: standardIncome > simpleCeiling
        ? { capped: true, value: simpleCeiling } : { capped: false, value: standardIncome } }
    ];
    var standardIncomeApplied = standardIncome > simpleCeiling ? simpleCeiling : standardIncome;
    options[2].income = standardIncomeApplied;
    options[2].capped = standardIncome > simpleCeiling;
    best = options.reduce(function (a, b) { return b.income < a.income ? b : a; });
    return {
      revenue: revenue, ledgerIncome: ledgerIncome, simpleIncome: simpleIncome,
      standardIncome: standardIncome, standardApplied: standardIncomeApplied,
      simpleCeiling: simpleCeiling, options: options, best: best,
      marginalGap: Math.abs(ledgerIncome - simpleIncome)
    };
  }

  /* ------------------------------------------- 13. 종합소득세(5월) · N잡러 */
  function otherIncome(o) {
    o = o || {};
    var nj = RULES.njob;
    var revenue = p(o.revenue);
    var expense = o.expense != null ? p(o.expense) : r0(revenue * nj.otherIncomeExpense);
    var income = Math.max(0, revenue - expense);
    var withheld = r0(income * nj.otherIncomeTaxRate);
    var separate = income <= nj.otherIncomeThreshold;
    return { revenue: revenue, expense: expense, income: income, withheld: withheld, separate: separate };
  }

  /* 직장인 + 부업 종합소득세와 5월 추가납부 */
  function njobSettlement(o) {
    o = o || {};
    var gross = p(o.gross);
    var base = o.base; // computeYearEnd 결과(근로만) — 없으면 계산
    var grossEarnedIncome = earnedIncome(gross);
    var bizIncome = p(o.businessIncome);
    var otherInc = p(o.otherIncome);
    var withheldBiz = p(o.withheldBiz);
    var withheldOther = p(o.withheldOther);
    var deductions = o.deductions != null ? p(o.deductions) : 0; // 종합소득공제(근로와 동일 공제)

    var totalIncome = grossEarnedIncome + bizIncome + otherInc;
    var taxBase = Math.max(0, totalIncome - deductions);
    var calcTax = progressiveTax(taxBase);
    var credits = p(o.credits);
    var determined = Math.max(0, calcTax - credits);
    var prepaid = p(o.prepaid) + withheldBiz + withheldOther;
    return {
      grossEarnedIncome: grossEarnedIncome, businessIncome: bizIncome, otherIncome: otherInc,
      totalIncome: totalIncome, deductions: deductions, taxBase: taxBase,
      calcTax: calcTax, credits: credits, determined: determined, prepaid: prepaid,
      settle: determined - prepaid, marginalRate: marginalRate(taxBase)
    };
  }

  /* -------------------------------------------- 14. 건강보험료·피부양자 리스크 */
  function healthInsuranceRisk(o) {
    o = o || {};
    var h = RULES.health;
    var otherIncome = p(o.otherIncome);           // 보수외소득(사업·기타·이자배당 등)
    var householdIncome = p(o.householdIncome);   // 피부양자 판정용 연간소득 합산
    var isDependent = !!o.isDependent;
    var excess = Math.max(0, otherIncome - h.otherIncomeThreshold);
    var monthlyBase = excess / 12;
    var monthlyPremium = r0(monthlyBase * h.employeeRate * h.employeeShare *
      (1 + h.ltciRate));
    var annualPremium = monthlyPremium * 12;

    var level = 'safe', label = '안전', message = '';
    var assessIncome = isDependent ? (householdIncome || otherIncome) : otherIncome;
    if (isDependent) {
      if (assessIncome > h.dependentIncomeThreshold) { level = 'danger'; label = '탈락 위험'; }
      else if (assessIncome > h.dependentCaution) { level = 'warn'; label = '주의'; }
      else { level = 'safe'; label = '안전'; }
    } else {
      if (excess > 0) { level = otherIncome > 30000000 ? 'warn' : 'safe'; label = excess > 0 ? '추가부과' : '안전'; }
      if (otherIncome > 30000000) { level = 'warn'; label = '부담 확대'; }
    }
    var ratio = isDependent
      ? Math.min(1, assessIncome / h.dependentIncomeThreshold)
      : Math.min(1, otherIncome / h.otherIncomeThreshold);
    return {
      otherIncome: otherIncome, excess: excess, monthlyPremium: monthlyPremium,
      annualPremium: annualPremium, level: level, label: label, ratio: ratio,
      threshold: h.dependentIncomeThreshold, isDependent: isDependent
    };
  }

  /* ================================================================
   * 15. 연말정산 통합 계산
   * ==============================================================*/
  function computeYearEnd(input) {
    input = input || {};
    var gross = p(input.grossSalary);
    var dep = p(input.dependents);                    // 본인 제외 부양가족 수
    var rules = RULES;

    var earnedDed = earnedIncomeDeduction(gross);
    var earned = gross - earnedDed;

    /* 소득공제 */
    var personal = rules.personalDeduction * (1 + dep);
    var nationalPension = input.nationalPension != null ? p(input.nationalPension) : r0(gross * 0.045);
    var housing = housingDeduction({ savings: input.housingSavings, rentLoan: input.housingRentLoan,
      mortgage: input.mortgage, mortgageCondition: input.mortgageCondition });
    var childrenForCard = input.children ? input.children.length : p(input.childCount);
    var card = cardDeduction(Object.assign({ gross: gross, children: childrenForCard }, input.card || {}));

    var deductionLines = [
      { key: 'personal', label: '기본공제', amount: personal, note: '본인 + 부양가족 ' + dep + '명' },
      { key: 'pension', label: '국민연금(연금보험료)', amount: nationalPension, note: '직장 납부액 기준' },
      { key: 'housing', label: '주택자금', amount: housing.total, note: '청약·임차차입금·주담대' },
      { key: 'card', label: '신용카드 등', amount: card.deduction, note: '총급여 25% 초과분' }
    ].filter(function (l) { return l.amount > 0; });

    var totalDeduction = deductionLines.reduce(function (s, l) { return s + l.amount; }, 0);
    var taxBase = Math.max(0, earned - totalDeduction);
    var calcTax = progressiveTax(taxBase);
    var mRate = marginalRate(taxBase);

    /* 세액공제 */
    var childCount = eligibleChildCount(input.children, YEAR);
    var childCredit = childTaxCredit(childCount);
    var birthCreditTotal = 0;
    var births = input.births || [];
    for (var i = 0; i < births.length; i++) {
      var order = p(births[i].order) || i + 1;
      birthCreditTotal += rules.birthCredit[Math.min(order, 3) - 1];
    }
    var marriageCredit = input.marriedYear && input.marriedYear >= 2024 && input.marriedYear <= 2026
      ? rules.marriageCredit : 0;

    var pensionAcc = pensionCredit({ gross: gross, totalIncome: earned, pension: input.pensionSaving,
      irp: input.irp });
    var insurance = insuranceCredit({ premium: input.insurancePremium });
    var medical = medicalCredit(Object.assign({ gross: gross }, input.medical || {}));
    var rent = rentCredit({ gross: gross, totalIncome: earned, monthly: input.rentMonthly,
      months: input.rentMonths, amount: input.rentAmount });
    var educationCredit = r0(min(p(input.educationSelf), p(input.educationSelf)) * rules.education.rate) +
      r0(min(p(input.educationChild), rules.education.childSchoolCap * childrenForCard) * rules.education.rate);
    var donation = donationCredit({ totalIncome: earned, political: input.politicalDonation,
      legal: input.legalDonation, designated: input.designatedDonation });
    var hometown = hometownCredit(input.hometownDonation);

    var specialCredits = pensionAcc.credit + insurance.credit + medical.credit + rent.credit +
      educationCredit + donation.credit + hometown;

    var creditLines = [
      { key: 'pensionAcc', label: '연금계좌', amount: pensionAcc.credit },
      { key: 'insurance', label: '보장성보험', amount: insurance.credit },
      { key: 'medical', label: '의료비', amount: medical.credit },
      { key: 'education', label: '교육비', amount: educationCredit },
      { key: 'rent', label: '월세', amount: rent.credit },
      { key: 'donation', label: '기부금', amount: donation.credit + hometown }
    ].filter(function (l) { return l.amount > 0; });
    var specialSum = creditLines.reduce(function (s, l) { return s + l.amount; }, 0);

    var useStandard = specialSum < rules.standardCredit;
    var taxCreditBase = useStandard ? rules.standardCredit : specialSum;
    var earnedCredit = earnedIncomeTaxCredit(calcTax, gross);

    var totalCredit = earnedCredit + taxCreditBase + childCredit + birthCreditTotal + marriageCredit;
    var determined = Math.max(0, calcTax - totalCredit);
    var prepaid = input.prepaidTax != null ? p(input.prepaidTax) : r0(calcTax * 0.9);
    var settle = determined - prepaid;

    return {
      year: YEAR,
      gross: gross, earnedDeduction: earnedDed, earnedIncome: earned,
      deductions: deductionLines, totalDeduction: totalDeduction,
      taxBase: taxBase, calcTax: calcTax, marginalRate: mRate,
      detail: { personal: personal, nationalPension: nationalPension, housing: housing, card: card,
        medical: medical, rent: rent, pensionAcc: pensionAcc, insurance: insurance, donation: donation,
        hometown: hometown, educationCredit: educationCredit, childCount: childCount,
        childCredit: childCredit, birthCredit: birthCreditTotal, marriageCredit: marriageCredit,
        earnedCredit: earnedCredit, specialSum: specialSum, useStandard: useStandard,
        taxCreditBase: taxCreditBase },
      credits: [
        { key: 'earned', label: '근로소득세액공제', amount: earnedCredit },
        { key: 'standard', label: useStandard ? '표준세액공제' : '특별세액공제', amount: taxCreditBase },
        { key: 'child', label: '자녀세액공제', amount: childCredit },
        { key: 'birth', label: '출산·입양세액공제', amount: birthCreditTotal },
        { key: 'marriage', label: '혼인세액공제', amount: marriageCredit }
      ].filter(function (l) { return l.amount > 0; }),
      specialCreditLines: creditLines,
      totalCredit: totalCredit, determined: determined, prepaid: prepaid, settle: settle
    };
  }

  /* ================================================================
   * 16. 절세 여력 시뮬레이터 (What-If)
   * ==============================================================*/
  function simulateExtraCommon(input, opts) {
    var base = computeYearEnd(input);
    var extra = { pension: p(opts.pension), irp: p(opts.irp), hometown: p(opts.hometown),
      donation: p(opts.donation), insurance: p(opts.insurance), rent: p(opts.rent) };
    var alt = Object.assign({}, input);

    /* 연금계좌: 연금저축 600만 한도 → IRP 300만 순서로 채운다 */
    var curP = Math.min(p(input.pensionSaving), RULES.pension.pensionCap);
    var curI = Math.min(p(input.irp), Math.max(0, RULES.pension.totalCap - curP));
    var pool = extra.pension + extra.irp;
    var addP = Math.min(pool, Math.max(0, RULES.pension.pensionCap - curP));
    var addI = Math.min(pool - addP, Math.max(0, RULES.pension.totalCap - curP - curI - addP));
    alt.pensionSaving = curP + addP;
    alt.irp = curI + addI;

    alt.hometownDonation = p(input.hometownDonation) + extra.hometown;
    alt.designatedDonation = p(input.designatedDonation) + extra.donation;
    alt.insurancePremium = p(input.insurancePremium) + extra.insurance;
    alt.rentAmount = p(input.rentAmount) + extra.rent;
    if (p(input.rentMonthly) > 0) {
      alt.rentAmount += p(input.rentMonthly) * (p(input.rentMonths) || 12);
      alt.rentMonthly = 0;
      alt.rentMonths = 0;
    }
    var after = computeYearEnd(alt);
    var paid = extra.pension + extra.irp + extra.hometown + extra.donation + extra.insurance + extra.rent;
    var decrease = base.determined - after.determined;
    return {
      before: base, after: after, paid: paid, decrease: decrease,
      actualBurden: paid - decrease, rate: paid > 0 ? decrease / paid : 0
    };
  }

  /* 노란우산(사업소득자) 추가 납입 시 절세 — 소득공제(한계세율) 방식 */
  function simulateYellowUmbrella(o) {
    var current = p(o.current), add = p(o.add);
    var income = p(o.businessIncome);
    var taxBase = p(o.taxBase);
    var cap = yellowUmbrellaCap(income);
    var usableNow = Math.max(0, cap - current);
    var usableAdd = Math.min(add, usableNow);
    var rate = p(o.rate) || marginalRate(taxBase);
    var saving = r0(usableAdd * rate * 1.1); // 지방소득세 포함
    return { cap: cap, usableNow: usableNow, usableAdd: usableAdd, rate: rate, saving: saving,
      burden: add - saving, blocked: add > usableAdd };
  }

  /* ================================================================
   * 17. 부부 배분 최적화기
   * ==============================================================*/
  function coupleOptimize(spouseA, spouseB, options) {
    options = options || {};
    var cardOwners = options.cardOwners || ['A', 'B'];
    var creditOwners = options.creditOwners || ['A', 'B'];
    var results = [];

    function clone(o) { return JSON.parse(JSON.stringify(o)); }

    cardOwners.forEach(function (cardOwner) {
      creditOwners.forEach(function (creditOwner) {
        var a = clone(spouseA), b = clone(spouseB);
        // 카드: 선택한 배우자에게 카드 사용액 귀속
        var cardTotal = {
          credit: p((spouseA.card || {}).credit) + p((spouseB.card || {}).credit),
          check: p((spouseA.card || {}).check) + p((spouseB.card || {}).check),
          cash: p((spouseA.card || {}).cash) + p((spouseB.card || {}).cash),
          market: p((spouseA.card || {}).market) + p((spouseB.card || {}).market),
          transit: p((spouseA.card || {}).transit) + p((spouseB.card || {}).transit),
          culture: p((spouseA.card || {}).culture) + p((spouseB.card || {}).culture)
        };
        var empty = { credit: 0, check: 0, cash: 0, market: 0, transit: 0, culture: 0 };
        a.card = cardOwner === 'A' ? cardTotal : empty;
        b.card = cardOwner === 'B' ? cardTotal : empty;

        // 월세: 합산 1,000만 한도 → 선택 배우자에게 귀속
        var rentTotal = p(spouseA.rentAmount) + p(spouseB.rentAmount) ||
          p(spouseA.rentMonthly) * 12 + p(spouseB.rentMonthly) * 12;
        a.rentAmount = creditOwner === 'A' ? rentTotal : 0; a.rentMonthly = 0;
        b.rentAmount = creditOwner === 'B' ? rentTotal : 0; b.rentMonthly = 0;

        // 의료비: 한쪽에서 합산 공제
        var medTotal = sumMedical(spouseA.medical) + sumMedical(spouseB.medical);
        var medObjA = clone(spouseA.medical || {}), medObjB = clone(spouseB.medical || {});
        var totalA = medTotalFor(medObjA), totalB = medTotalFor(medObjB);
        a.medical = creditOwner === 'A' ? { total: totalA + totalB, noLimit: p(medObjA.noLimit) + p(medObjB.noLimit) } : {};
        b.medical = creditOwner === 'B' ? { total: totalA + totalB, noLimit: p(medObjA.noLimit) + p(medObjB.noLimit) } : {};

        var ra = computeYearEnd(a), rb = computeYearEnd(b);
        var household = ra.determined + rb.determined;
        var refund = ra.settle + rb.settle;
        results.push({
          cardOwner: cardOwner, creditOwner: creditOwner,
          A: { determined: ra.determined, settle: ra.settle, earned: ra.earnedIncome, taxBase: ra.taxBase },
          B: { determined: rb.determined, settle: rb.settle, earned: rb.earnedIncome, taxBase: rb.taxBase },
          household: household, refund: refund
        });
      });
    });

    function totalOf(r) { return r.household; }
    results.sort(function (x, y) { return x.household - y.household; });
    var best = results[0];
    var worst = results[results.length - 1];
    return { options: results, best: best, worst: worst, saving: worst.household - best.household };
  }
  function sumMedical(m) { m = m || {}; return p(m.total); }
  function medTotalFor(m) { return p((m || {}).total); }

  /* ================================================================
   * 18. 진단 · 놓친 공제 추천 · 액션 플랜
   * ==============================================================*/
  function diagnose(input) {
    var r = computeYearEnd(input);
    var d = r.detail;
    var items = [];

    // 카드 문턱 (지출이 있는 사람에게만 의미가 있다)
    if (d.card.remainingToThreshold > 0 && d.card.totalSpend > 0) {
      items.push({ key: 'cardThreshold', weight: 90,
        title: '카드 공제 문턱 ' + won(d.card.remainingToThreshold).toLocaleString('ko-KR') + '원 남음',
        detail: '12월 31일까지 이 금액을 더 쓰면 총급여 25% 문턱을 넘어 공제가 시작됩니다. 쓰는 돈을 옮기는 것이지 더 쓰라는 뜻은 아닙니다.',
        value: 0 });
    }
    // 연금계좌 여력
    if (d.pensionAcc.remaining > 0) {
      var addable = d.pensionAcc.remaining;
      items.push({ key: 'pensionRoom', weight: 80,
        title: '연금계좌 ' + addable.toLocaleString('ko-KR') + '원 여력',
        detail: '연금저축·IRP 합산 900만 원 한도 중 남은 금액입니다. 12월 31일 입금분까지 인정됩니다.',
        value: r0(addable * d.pensionAcc.rate) });
    }
    // 의료비 문턱
    if (d.medical.general > 0 && d.medical.generalElig === 0) {
      var gap = d.medical.threshold - d.medical.general;
      items.push({ key: 'medicalThreshold', weight: 60,
        title: '의료비 3% 문턱 ' + gap.toLocaleString('ko-KR') + '원 부족',
        detail: '총급여 3%를 넘지 못해 의료비 공제가 0원입니다. 연말까지 지출 계획이 있으면 챙기세요.',
        value: 0 });
    }
    // 표준세액공제 비교
    if (d.useStandard) {
      items.push({ key: 'standard', weight: 40, title: '표준세액공제가 유리',
        detail: '특별세액공제 합계 ' + d.specialSum.toLocaleString('ko-KR') + '원 < 표준 13만 원', value: 0 });
    }
    // 월세 요건
    if (p(input.rentMonthly) > 0 && d.rent.reason) {
      items.push({ key: 'rentReq', weight: 70, title: '월세 공제 요건 확인 필요',
        detail: d.rent.reason + ' — 무주택·전입신고·계약자 명의를 확인하세요.', value: 0 });
    }
    // 자녀
    if (input.children && input.children.length > 0 && d.childCount === 0) {
      items.push({ key: 'childAge', weight: 50, title: '자녀세액공제 대상 아님',
        detail: '2026년 귀속은 2016년 이전 출생(만 9세 이상) 자녀부터 25만 원이 적용됩니다.',
        value: 0 });
    }
    // 기부금
    if (p(input.hometownDonation) === 0) {
      items.push({ key: 'hometown', weight: 45, title: '고향사랑기부 10만 원은 전액 혜택',
        detail: '10만 원까지는 세액공제로 전액 돌아오고, 10~20만 원 구간은 40%가 공제됩니다.',
        value: hometownCredit(100000) });
    }
    // 부업
    if (p(input.sideIncome) > 0) {
      items.push({ key: 'njob', weight: 85, title: '5월 종합소득세 신고 대상',
        detail: '부업 소득이 있으면 5월에 합산 신고해야 합니다. 추가납부와 건보료를 함께 보세요.',
        value: 0 });
    }

    items.sort(function (a, b) { return b.weight - a.weight; });
    return {
      summary: r,
      missed: items,
      missedCount: items.filter(function (i) { return i.value > 0 || i.weight >= 60; }).length,
      potential: items.reduce(function (s, i) { return s + i.value; }, 0)
    };
  }

  /* ================================================================
   * 19. 액션 플랜 (유료 리포트)
   * ==============================================================*/
  function buildActionPlan(input) {
    var r = computeYearEnd(input);
    var d = r.detail;
    var plan = [];

    if (d.pensionAcc.remaining > 0) {
      var rate = d.pensionAcc.rate;
      plan.push({
        priority: 1,
        title: '연금계좌 ' + d.pensionAcc.remaining.toLocaleString('ko-KR') + '원 추가 납입',
        effect: r0(d.pensionAcc.remaining * rate),
        action: '연금저축 ' + Math.min(6000000, d.pensionAcc.remaining).toLocaleString('ko-KR') +
          '원 + IRP ' + Math.max(0, d.pensionAcc.remaining - 6000000).toLocaleString('ko-KR') + '원',
        deadline: '12월 31일 입금분까지',
        note: '세액공제율 ' + (rate * 100).toFixed(0) + '% (지방세 포함 ' + (rate * 110).toFixed(1) + '%)'
      });
    }
    if (d.card.remainingToThreshold > 0 && d.card.totalSpend > 0) {
      plan.push({
        priority: 2,
        title: '카드 공제 문턱까지 ' + d.card.remainingToThreshold.toLocaleString('ko-KR') + '원',
        effect: 0,
        action: '이미 쓸 결제를 체크카드·현금영수증으로 모으기',
        deadline: '12월 31일',
        note: '문턱을 넘긴 금액은 체크 30%·신용 15%로 공제됩니다. 새 지출을 만들 필요는 없습니다.'
      });
    } else if (d.card.totalSpend > 0 && d.card.deduction < d.card.baseLimit) {
      plan.push({
        priority: 3,
        title: '카드 추가 사용 여력 ' + (d.card.baseLimit - d.card.deduction).toLocaleString('ko-KR') + '원',
        effect: r0((d.card.baseLimit - d.card.deduction) * r.marginalRate),
        action: '남은 기본 한도까지 체크카드 사용',
        deadline: '12월 31일',
        note: '기본 한도 ' + d.card.baseLimit.toLocaleString('ko-KR') + '원'
      });
    }
    if (d.medical.capped) {
      plan.push({ priority: 4, title: '의료비 700만 원 한도 도달', effect: 0,
        action: '65세 이상·6세 이하·장애인 가족 의료비는 한도 없는 항목으로 분리 입력',
        deadline: '1월 제출 전', note: '한도 없는 항목을 나눠야 공제가 늘어납니다.' });
    }
    if (p(input.hometownDonation) < 100000) {
      plan.push({ priority: 5, title: '고향사랑기부 10만 원', effect: hometownCredit(100000),
        action: '10만 원까지 세액공제로 전액 회수 (답례품 별도)', deadline: '12월 31일',
        note: '지방소득세 포함 계산' });
    }
    if (p(input.sideIncome) > 0) {
      plan.push({ priority: 6, title: '5월 종합소득세 대비', effect: 0,
        action: '부업 소득의 3.3% 기납부액과 합산 세액 차이를 미리 적립', deadline: '5월 31일',
        note: '건강보험 보수외소득 2,000만 원 기준도 함께 확인' });
    }
    plan.sort(function (a, b) { return a.priority - b.priority; });
    return plan;
  }

  /* ================================================================
   * 20. 맞춤 절세 처방전 (추가 납입·지출 이동·배분)
   *   각 항목의 절세액은 같은 엔진으로 '넣기 전/후 결정세액'을 계산해 구한다.
   * ==============================================================*/
  function fmtNum(v) {
    var s = String(r0(v));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function cloneInput(o) { return JSON.parse(JSON.stringify(o || {})); }

  /* 연금저축 600만 → IRP 300만 순서로 채우는 분배 */
  function pensionSplit(input, amount) {
    var curP = Math.min(p(input.pensionSaving), RULES.pension.pensionCap);
    var curI = Math.min(p(input.irp), Math.max(0, RULES.pension.totalCap - curP));
    var amountLeft = p(amount);
    var addP = Math.min(amountLeft, Math.max(0, RULES.pension.pensionCap - curP));
    var addI = Math.min(amountLeft - addP, Math.max(0, RULES.pension.totalCap - curP - curI - addP));
    return { addP: addP, addI: addI, pensionSaving: curP + addP, irp: curI + addI };
  }

  function buildPrescription(input) {
    input = input || {};
    var base = computeYearEnd(input);
    var d = base.detail;
    var items = [];
    function add(item) {
      item.type = item.type || 'deposit';
      item.saving = r0(item.saving || 0);
      items.push(item);
    }
    function delta(alt) { return Math.max(0, base.determined - computeYearEnd(alt).determined); }

    /* 1) 연금계좌 */
    if (d.pensionAcc.remaining > 0) {
      var room = d.pensionAcc.remaining;
      var sp = pensionSplit(input, room);
      var altP = cloneInput(input);
      altP.pensionSaving = sp.pensionSaving; altP.irp = sp.irp;
      var saveP = delta(altP);
      add({ id: 'pension', cat: '연금·노후', priority: 1, badge: '세액공제 ' + (d.pensionAcc.rate * 100) + '%',
        title: '연금계좌 ' + fmtNum(room) + '원 추가 납입', amount: room, saving: saveP, burden: room - saveP,
        deadline: '12월 31일 입금분까지', deadlineDate: YEAR + '-12-31',
        action: [sp.addP > 0 ? '연금저축 ' + fmtNum(sp.addP) + '원' : '',
          sp.addI > 0 ? 'IRP ' + fmtNum(sp.addI) + '원' : ''].filter(Boolean).join(' + ') + ' 입금',
        where: '연금저축펀드·IRP 계좌 이체',
        note: '납입액은 내 계좌에 그대로 남고 세금만 줄어듭니다. 12월 31일 입금분까지 2026년 귀속으로 인정됩니다.' });
    } else {
      add({ id: 'isa', cat: '연금·노후', priority: 9, badge: '비과세 계좌',
        title: '남는 돈은 ISA로 자리 옮기기', amount: 0, saving: 0, burden: 0,
        deadline: '상시', deadlineDate: '', type: 'info',
        action: '연금계좌 한도를 다 채웠다면 ISA로 운용', where: '증권사 ISA 계좌',
        note: 'ISA는 세액공제 대상이 아닙니다. 대신 비과세 한도(일반 200만·서민형 400만 원)와 손익통산으로 세금을 줄이고, 만기 자금을 연금계좌로 옮기면 과세이연이 이어집니다.' });
    }

    /* 2) 고향사랑기부 */
    var ht = p(input.hometownDonation);
    if (ht < 100000) {
      var addHt = 100000 - ht;
      var altH = cloneInput(input); altH.hometownDonation = ht + addHt;
      var saveH = delta(altH);
      add({ id: 'hometown', cat: '기부', priority: 2, badge: '전액 회수',
        title: '고향사랑기부 ' + fmtNum(addHt) + '원', amount: addHt, saving: saveH, burden: addHt - saveH,
        deadline: '12월 31일', deadlineDate: YEAR + '-12-31',
        action: '10만 원까지 세액공제로 전액 회수 (지방소득세 포함)', where: '위택스 · 고향사랑e음',
        note: '답례품은 별도로 받습니다. 10만~20만 원 구간은 40%(지방세 포함 44%)가 공제됩니다.' });
    }

    /* 3) 보장성보험 */
    var insRoom = Math.max(0, RULES.insurance.cap - p(input.insurancePremium));
    if (insRoom > 0) {
      var altI = cloneInput(input); altI.insurancePremium = p(input.insurancePremium) + insRoom;
      var saveI = delta(altI);
      add({ id: 'insurance', cat: '보험', priority: 5, badge: '세액공제 12%', type: 'optional',
        title: '보장성보험료 ' + fmtNum(insRoom) + '원 여력', amount: insRoom, saving: saveI, burden: insRoom - saveI,
        deadline: '12월 31일', deadlineDate: YEAR + '-12-31',
        action: '연 100만 원 한도까지 남은 금액 납입', where: '보험사 자동이체',
        note: '세금 때문에 보험을 새로 들지는 마세요. 이미 낼 보장성보험료가 남아 있을 때 12월에 몰아 내는 것이 유리합니다. 저축성·만기환급형은 공제되지 않습니다.' });
    }

    /* 4) 부양가족 기본공제 */
    var altD = cloneInput(input); altD.dependents = p(input.dependents) + 1;
    var saveD = delta(altD);
    add({ id: 'dependents', cat: '가족·배분', priority: 3, badge: '기본공제 150만', type: 'claim',
      title: '부양가족 1명당 기본공제 150만 원', amount: RULES.personalDeduction, saving: saveD, burden: 0,
      deadline: '1월 회사 제출 전', deadlineDate: (YEAR + 1) + '-01-20',
      action: '부모·자녀·형제 중 실제로 부양하는 가족을 기본공제에 넣기', where: '회사 연말정산 제출 서류',
      note: '연 소득 100만 원(총급여 500만 원) 이하 등 요건을 채워야 합니다. 부부라면 한계세율이 높은 쪽에서 공제받을 때 절세가 커집니다.' });

    /* 5) 카드 문턱 — 총사용액을 늘려야 넘는다(결제 수단 이동만으로는 안 됨) */
    var card = d.card;
    if (card.totalSpend > 0 && card.remainingToThreshold > 0) {
      var need = card.remainingToThreshold;
      var altC = cloneInput(input);
      altC.card = Object.assign({}, input.card, { check: p((input.card || {}).check) + need });
      var saveC = delta(altC);
      add({ id: 'cardThreshold', cat: '카드·지출', priority: 6, badge: '문턱 미달', type: 'info',
        title: '카드 문턱 ' + fmtNum(need) + '원 남음', amount: need, saving: saveC, burden: 0,
        deadline: '12월 31일', deadlineDate: YEAR + '-12-31',
        action: '어차피 낼 결제(내년 1월 관리비·보험료)를 12월로 당길 수 있는지 확인', where: '체크카드 · 현금영수증',
        note: '총급여 25%(' + fmtNum(card.threshold) + '원)를 넘긴 금액부터 공제가 시작됩니다. 문턱을 넘기려면 최소 ' +
          fmtNum(need) + '원을 더 써야 하고, 그 금액까지는 공제가 0입니다. 세금 때문에 지출을 늘리는 것은 손해이므로, 어차피 낼 돈의 시점을 당길 수 있을 때만 검토하세요.' });
    }

    /* 6) 의료비 문턱 */
    if (d.medical.general > 0 && d.medical.generalElig === 0) {
      var medGap = Math.max(0, d.medical.threshold - d.medical.general);
      add({ id: 'medicalThreshold', cat: '의료비', priority: 6, badge: '문턱 미달', type: 'info',
        title: '의료비 3% 문턱 ' + fmtNum(medGap) + '원 부족', amount: medGap, saving: 0, burden: 0,
        deadline: '12월 31일', deadlineDate: YEAR + '-12-31',
        action: '연말까지 예정된 병원·약국·안경 지출을 12월에 결제', where: '병원 · 약국',
        note: '문턱을 넘긴 금액의 15%가 세액공제됩니다. 본인·65세 이상·6세 이하·장애인 의료비는 문턱 없이 먼저 공제되니 항목을 나눠 입력하세요.' });
    }

    /* 7) 월세 요건 */
    if (p(input.rentMonthly) > 0 && d.rent.credit === 0) {
      add({ id: 'rentRequirement', cat: '주거', priority: 4, badge: '요건 확인', type: 'claim',
        title: '월세 세액공제 요건 점검', amount: 0, saving: 0, burden: 0,
        deadline: '1월 회사 제출 전', deadlineDate: (YEAR + 1) + '-01-20',
        action: '무주택 세대주 · 전입신고 · 계약자 명의 · 총급여 8,000만 원 이하 확인', where: '주민센터 · 홈택스',
        note: (d.rent.reason || '요건을 채우면 연 최대 1,000만 원의 15~17%를 돌려받습니다.') + ' 부부가 각자 월세를 내면 합산 1,000만 원 한도 안에서 나눠 공제받을 수 있습니다.' });
    }

    /* 8) 교육비 여력 */
    var eduCap = RULES.education.childSchoolCap * Math.max(1, (input.children || []).length);
    if (p(input.educationChild) > 0 && p(input.educationChild) < eduCap) {
      var eduRoom = eduCap - p(input.educationChild);
      var altE = cloneInput(input); altE.educationChild = p(input.educationChild) + eduRoom;
      var saveE = delta(altE);
      add({ id: 'education', cat: '교육', priority: 7, badge: '세액공제 15%', type: 'optional',
        title: '교육비 ' + fmtNum(eduRoom) + '원 여력', amount: eduRoom, saving: saveE, burden: eduRoom - saveE,
        deadline: '12월 31일', deadlineDate: YEAR + '-12-31',
        action: '자녀 1인 300만 원 한도까지 남은 학원·급식·교재비 납입', where: '학교 · 학원',
        note: '2026년 지출분부터 만 9세 미만·초2 이하 자녀의 예체능 학원비·체육시설 수강료도 포함됩니다.' });
    }

    /* 9) 지정기부금 여력 */
    if (p(input.designatedDonation) > 0) {
      var donLimit = r0(earnedIncome(p(input.grossSalary)) * RULES.donation.designatedLimitRate);
      var donRoom = Math.max(0, donLimit - p(input.designatedDonation));
      if (donRoom > 0) {
        var altDon = cloneInput(input); altDon.designatedDonation = p(input.designatedDonation) + donRoom;
        var saveDon = delta(altDon);
        add({ id: 'donation', cat: '기부', priority: 8, badge: '세액공제 15%', type: 'optional',
          title: '지정기부금 ' + fmtNum(donRoom) + '원 여력', amount: donRoom, saving: saveDon, burden: donRoom - saveDon,
          deadline: '12월 31일', deadlineDate: YEAR + '-12-31',
          action: '소득금액 30% 한도까지 남은 금액 기부', where: '후원단체 · 사회복지공동모금회',
          note: '1,000만 원 초과분은 30% 공제가 적용됩니다. 기부금영수증을 꼭 받아 두세요.' });
      }
    }

    items.sort(function (a, b) { return b.saving - a.saving || a.priority - b.priority; });
    var deposits = items.filter(function (i) { return i.type === 'deposit' && i.amount > 0; });
    var totalSaving = items.filter(function (i) { return i.type === 'deposit' || i.type === 'move'; })
      .reduce(function (s, i) { return s + i.saving; }, 0);
    var totalAmount = deposits.reduce(function (s, i) { return s + i.amount; }, 0);
    return {
      base: base, items: items, totalSaving: totalSaving, totalAmount: totalAmount,
      totalBurden: totalAmount - deposits.reduce(function (s, i) { return s + i.saving; }, 0),
      urgent: items.filter(function (i) {
        return i.deadlineDate === YEAR + '-12-31' && i.saving > 0 &&
          (i.type === 'deposit' || i.type === 'move');
      }).slice(0, 3), gapToZero: Math.max(0, base.determined - totalSaving)
    };
  }

  /* ================================================================
   * 21. N잡러 신고 시나리오 (경비율 3종 비교)
   * ==============================================================*/
  function njobCompare(o) {
    o = o || {};
    var revenue = p(o.revenue);
    var biz = businessIncome({
      revenue: revenue, expense: o.expense, simpleRate: o.simpleRate,
      standardRate: o.standardRate, keyExpense: o.keyExpense
    });
    var keys = ['simple', 'standard'].concat(p(o.expense) > 0 ? ['ledger'] : []);
    var rows = [];
    for (var i = 0; i < biz.options.length; i++) {
      var opt = biz.options[i];
      if (keys.indexOf(opt.key) < 0) continue;
      var st = njobSettlement({
        gross: o.gross, businessIncome: opt.income, deductions: o.deductions,
        credits: o.credits, prepaid: o.prepaid, withheldBiz: o.withheldBiz
      });
      if (o.otherCredits != null) {
        var gEarned = earnedIncome(p(o.gross));
        var tBase = Math.max(0, gEarned + r0(opt.income) - p(o.deductions));
        var cTax = progressiveTax(tBase);
        var credits = p(o.otherCredits) + earnedIncomeTaxCredit(cTax, p(o.gross));
        st = {
          calcTax: cTax, determined: Math.max(0, cTax - credits),
          prepaid: p(o.prepaid) + p(o.withheldBiz), settle: Math.max(0, cTax - credits) - (p(o.prepaid) + p(o.withheldBiz)),
          marginalRate: marginalRate(tBase)
        };
      }
      rows.push({
        key: opt.key, label: opt.label, income: r0(opt.income), capped: !!opt.capped,
        calcTax: st.calcTax, determined: st.determined, settle: st.settle,
        effectiveRate: opt.income > 0 ? st.marginalRate : 0
      });
    }
    rows.sort(function (a, b) { return a.settle - b.settle; });
    return { rows: rows, best: rows[0] || null, worst: rows[rows.length - 1] || null,
      spread: rows.length ? rows[rows.length - 1].settle - rows[0].settle : 0, revenue: revenue };
  }

  /* 부업 소득을 배우자 명의로 돌릴 때의 절세 추정 (한계세율 차이 기준) */
  function spouseSpreadSaving(o) {
    o = o || {};
    var income = p(o.businessIncome);
    var mine = n(o.myRate), spouse = n(o.spouseRate);
    var diff = Math.max(0, mine - spouse);
    return { income: income, rateGap: diff, saving: r0(income * diff * 1.1) };
  }

  return {
    YEAR: YEAR, RULES: RULES, r0: r0,
    buildPrescription: buildPrescription, pensionSplit: pensionSplit,
    njobCompare: njobCompare, spouseSpreadSaving: spouseSpreadSaving,
    earnedIncomeDeduction: earnedIncomeDeduction, earnedIncome: earnedIncome,
    progressiveTax: progressiveTax, marginalRate: marginalRate,
    earnedIncomeTaxCredit: earnedIncomeTaxCredit,
    cardDeduction: cardDeduction, medicalCredit: medicalCredit, rentCredit: rentCredit,
    housingDeduction: housingDeduction, pensionCredit: pensionCredit, insuranceCredit: insuranceCredit,
    donationCredit: donationCredit, hometownCredit: hometownCredit,
    childTaxCredit: childTaxCredit, isChildCreditEligible: isChildCreditEligible,
    eligibleChildCount: eligibleChildCount, isArtsEducationEligible: isArtsEducationEligible,
    yellowUmbrellaCap: yellowUmbrellaCap, businessIncome: businessIncome, otherIncome: otherIncome,
    njobSettlement: njobSettlement, healthInsuranceRisk: healthInsuranceRisk,
    computeYearEnd: computeYearEnd, simulateExtraCommon: simulateExtraCommon,
    simulateYellowUmbrella: simulateYellowUmbrella, coupleOptimize: coupleOptimize,
    diagnose: diagnose, buildActionPlan: buildActionPlan
  };
});
