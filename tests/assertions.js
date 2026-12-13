/* 2026 연말정산 엔진 검증 스크립트
 * 1) 책(2026년 귀속 연말정산·N잡러 절세 가이드) 검산 100여 항목을 그대로 옮겨 확인
 * 2) tests/vectors.json (파이썬 독립 구현 기준값) 과 대조
 * 브라우저(tests/engine-test.html)와 파이썬(dukpy, tests/run_tests.py) 양쪽에서 실행된다. */
(function (root) {
  'use strict';

  function run(TE, V) {
    var results = [];
    function chk(label, got, want, tol) {
      tol = tol == null ? 1 : tol;
      var ok;
      if (typeof want === 'string' || typeof want === 'boolean' || typeof got === 'string' || typeof got === 'boolean') {
        ok = String(got) === String(want);
      } else {
        ok = Math.abs(got - want) <= tol;
      }
      results.push({ label: label, got: got, want: want, ok: ok });
    }
    function eq(label, got, want) { chk(label, got, want, 0); }

    /* ---------- [1] 근로소득공제·누진세액 (책 p7·p11) ---------- */
    eq('근로소득공제 62,000,000', TE.earnedIncomeDeduction(62000000), 12850000);
    eq('근로소득공제 42,000,000', TE.earnedIncomeDeduction(42000000), 11550000);
    eq('근로소득금액 62,000,000', TE.earnedIncome(62000000), 49150000);
    eq('근로소득금액 42,000,000', TE.earnedIncome(42000000), 30450000);
    eq('산출세액 32,730,000', TE.progressiveTax(32730000), 3649500);
    eq('산출세액 49,530,000', TE.progressiveTax(49530000), 6169500);
    eq('산출세액 23,850,000', TE.progressiveTax(23850000), 2317500);
    eq('산출세액 10,000,000', TE.progressiveTax(10000000), 600000);
    eq('근로소득공제 한도 20,000,000', TE.earnedIncomeDeduction(500000000), 20000000);

    /* ---------- [2] 62,000,000 사례 ---------- */
    eq('근로소득세액공제(3,649,500 / 6,200만)', TE.earnedIncomeTaxCredit(3649500, 62000000), 660000);
    eq('근로소득세액공제(2,317,500 / 4,200만)', TE.earnedIncomeTaxCredit(2317500, 42000000), 660000);
    eq('근로소득세액공제 한도 74만(3,300만)', TE.earnedIncomeTaxCredit(3000000, 33000000), 740000);
    eq('근로소득세액공제 한도 50만(1.2억)', TE.earnedIncomeTaxCredit(9000000, 120000000), 500000);
    eq('근로소득세액공제 한도 20만(1.2억 초과)', TE.earnedIncomeTaxCredit(9000000, 130000000), 200000);
    var 세액공제 = TE.earnedIncomeTaxCredit(3649500, 62000000) + 900000 + 315000 + 900000;
    eq('세액공제 합계 2,775,000', 세액공제, 2775000);
    eq('결정세액 874,500', 3649500 - 세액공제, 874500);
    eq('차감징수(환급) -145,500', 874500 - 1020000, -145500);

    /* ---------- [4] 5월 정산 (p74·p130) ---------- */
    var settle5 = TE.njobSettlement({ gross: 62000000, businessIncome: 16800000,
      deductions: 16420000, credits: 2775000, prepaid: 1020000, withheldBiz: 792000 });
    eq('종합소득금액 65,950,000', settle5.totalIncome, 65950000);
    eq('과세표준 49,530,000', settle5.taxBase, 49530000);
    eq('산출세액 6,169,500', settle5.calcTax, 6169500);
    eq('결정세액 3,394,500', settle5.determined, 3394500);
    eq('부업이 만든 세금 2,520,000', settle5.determined - 874500, 2520000);
    eq('3.3% 기납부 792,000', TE.r0(24000000 * 0.033), 792000);
    eq('5월 추가납부 1,582,500', settle5.settle, 1582500);

    /* ---------- [5] 카드 공제 (p33·p35) ---------- */
    var card = TE.cardDeduction({ gross: 62000000, credit: 12000000, check: 6000000, cash: 1500000,
      market: 1200000, transit: 900000, culture: 600000 });
    eq('카드 문턱 15,500,000', card.threshold, 15500000);
    eq('카드 기본 공제 1,200,000', card.base, 1200000);
    eq('카드 추가 공제 1,020,000', card.additional, 1020000);
    eq('카드 공제 합계 2,220,000', card.deduction, 2220000);
    eq('카드 절세 효과 333,000', TE.r0(2220000 * 0.15), 333000);
    var thresholds = [[36000000, 9000000], [48000000, 12000000], [62000000, 15500000],
      [80000000, 20000000], [100000000, 25000000]];
    for (var i = 0; i < thresholds.length; i++) {
      eq('카드 25% 문턱 ' + thresholds[i][0], TE.cardDeduction({ gross: thresholds[i][0] }).threshold,
        thresholds[i][1]);
    }

    /* ---------- [6] 의료비 (p39) ---------- */
    eq('의료비 3% 문턱 1,860,000', TE.medicalCredit({ gross: 62000000 }).threshold, 1860000);
    var med = TE.medicalCredit({ gross: 62000000, total: 5900000, reimbursed: 420000 });
    eq('의료비 공제 대상 3,620,000', med.generalElig, 3620000);
    eq('의료비 세액공제 543,000', med.credit, 543000);
    var medThresholds = [[36000000, 1080000], [48000000, 1440000], [62000000, 1860000], [80000000, 2400000]];
    for (var j = 0; j < medThresholds.length; j++) {
      eq('의료비 3% 문턱 ' + medThresholds[j][0], TE.medicalCredit({ gross: medThresholds[j][0] }).threshold,
        medThresholds[j][1]);
    }
    eq('의료비 700만 한도', TE.medicalCredit({ gross: 30000000, total: 15000000 }).generalElig, 7000000);

    /* ---------- [7] 월세 (p48) ---------- */
    var rent = TE.rentCredit({ gross: 62000000, totalIncome: 49150000, monthly: 800000, months: 12 });
    eq('월세 연 9,600,000', rent.paid, 9600000);
    eq('월세 17% 1,632,000', TE.rentCredit({ gross: 50000000, totalIncome: 40000000,
      monthly: 800000, months: 12 }).credit, 1632000);
    eq('월세 15% 1,440,000', rent.credit, 1440000);
    eq('월세 한도 1,000만', TE.rentCredit({ gross: 50000000, totalIncome: 40000000,
      monthly: 1200000, months: 12 }).eligible, 10000000);
    eq('월세 660만 15% 990,000', TE.rentCredit({ gross: 62000000, totalIncome: 49150000,
      monthly: 550000, months: 12 }).credit, 990000);
    eq('월세 8,000만 초과 대상 아님', TE.rentCredit({ gross: 81000000, totalIncome: 60000000,
      monthly: 800000, months: 12 }).credit, 0);

    /* ---------- [8] 주택자금 (p51~p54) ---------- */
    eq('청약 300만의 40%', TE.housingDeduction({ savings: 3000000 }).savings, 1200000);
    eq('임차 800만의 40%', TE.housingDeduction({ rentLoan: 8000000 }).rentLoan, 3200000);
    eq('청약+임차 400만 한도', TE.housingDeduction({ savings: 3000000, rentLoan: 8000000 }).combined, 4000000);
    eq('주담대 600만(10년 고정)', TE.housingDeduction({ mortgage: 6000000,
      mortgageCondition: 'long10fixedOrNon' }).mortgage, 6000000);
    eq('주택자금 합계 1,000만', TE.housingDeduction({ savings: 3000000, rentLoan: 8000000,
      mortgage: 6000000, mortgageCondition: 'long10fixedOrNon' }).total, 10000000);

    /* ---------- [9] 기타소득 (p76) ---------- */
    var oi = TE.otherIncome({ revenue: 8000000 });
    eq('기타소득 필요경비 60%', oi.expense, 4800000);
    eq('기타소득금액 3,200,000', oi.income, 3200000);
    eq('22% 원천징수 704,000', oi.withheld, 704000);
    eq('강연 500만 소득금액 2,000,000', TE.otherIncome({ revenue: 5000000 }).income, 2000000);
    eq('강연 500만 원천징수 440,000', TE.otherIncome({ revenue: 5000000 }).withheld, 440000);

    /* ---------- [10] 장부·경비율 (p132·p133) ---------- */
    var biz = TE.businessIncome({ revenue: 24000000, expense: 2287000, simpleRate: 0.641,
      standardRate: 0.174, keyExpense: 2000000 });
    eq('장부 소득금액 21,713,000', biz.ledgerIncome, 21713000);
    eq('단순경비율 64.1% → 8,616,000', biz.simpleIncome, 8616000);
    eq('기준경비율 → 17,824,000', biz.standardIncome, 17824000);
    eq('배율 한도 2.8배 24,124,800', biz.simpleCeiling, 24124800);
    eq('적용 소득금액 8,616,000', Math.min(biz.standardApplied, biz.simpleIncome), 8616000);

    /* ---------- [12] 고향사랑기부금 (p60) ---------- */
    eq('고향사랑 10만', TE.hometownCredit(100000), 100000);
    eq('고향사랑 20만', TE.hometownCredit(200000), 144000);
    eq('고향사랑 50만', TE.hometownCredit(500000), 193500);
    eq('고향사랑 100만', TE.hometownCredit(1000000), 276000);

    /* ---------- [13] 노란우산 4구간 (p118) ---------- */
    var yl = [[30000000, 6000000], [40000000, 6000000], [50000000, 5000000], [60000000, 5000000],
      [80000000, 4000000], [100000000, 4000000], [150000000, 2000000]];
    for (var k = 0; k < yl.length; k++) {
      eq('노란우산 ' + yl[k][0], TE.yellowUmbrellaCap(yl[k][0]), yl[k][1]);
    }

    /* ---------- [14] 연금·보험·표준 ---------- */
    eq('연금 900만 15% 1,350,000', TE.pensionCredit({ gross: 50000000, pension: 6000000,
      irp: 3000000 }).credit, 1350000);
    eq('연금 900만 12% 1,080,000', TE.pensionCredit({ gross: 62000000, totalIncome: 49150000,
      pension: 6000000, irp: 3000000 }).credit, 1080000);
    eq('보장성 100만 12% 120,000', TE.insuranceCredit({ premium: 1000000 }).credit, 120000);
    eq('표준세액공제 130,000', TE.RULES.standardCredit, 130000);

    /* ---------- [15] 자녀세액공제 (p62) ---------- */
    eq('자녀 1명 250,000', TE.childTaxCredit(1), 250000);
    eq('자녀 2명 550,000', TE.childTaxCredit(2), 550000);
    eq('자녀 3명 950,000', TE.childTaxCredit(3), 950000);
    eq('자녀 4명 1,350,000', TE.childTaxCredit(4), 1350000);
    eq('2026년 2016년생 대상', TE.isChildCreditEligible(2016, 2026), true);
    eq('2026년 2017년생 제외', TE.isChildCreditEligible(2017, 2026), false);
    eq('2026년 2006년생 대상(만20세)', TE.isChildCreditEligible(2006, 2026), true);
    eq('2026년 2005년생 제외(만21세)', TE.isChildCreditEligible(2005, 2026), false);
    eq('초2 이하 예체능 대상', TE.isArtsEducationEligible(2019, 2, 2026), true);

    /* ---------- [16] 건보료·피부양자 ---------- */
    eq('보수외소득 2,000만 이하 추가부과 0', TE.healthInsuranceRisk({ otherIncome: 20000000 }).annualPremium, 0);
    eq('보수외소득 3,000만 초과분 1,000만', TE.healthInsuranceRisk({ otherIncome: 30000000 }).excess, 10000000);
    eq('피부양자 2,000만 초과 위험', TE.healthInsuranceRisk({ isDependent: true,
      householdIncome: 21000000 }).level, 'danger');
    eq('피부양자 1,000만 안전', TE.healthInsuranceRisk({ isDependent: true,
      householdIncome: 10000000 }).level, 'safe');

    /* ---------- [17] 절세 시뮬레이터 (p112·p135) ---------- */
    var simBase = { grossSalary: 62000000, dependents: 0, nationalPension: 0, prepaidTax: 1020000,
      medical: { total: 5900000, reimbursed: 420000 } };
    var simA = TE.simulateExtraCommon(simBase, {});
    eq('A안 세금 감소 0', simA.decrease, 0);
    var simB = TE.simulateExtraCommon(simBase, { pension: 9000000 });
    eq('B안 납입 9,000,000', simB.paid, 9000000);
    eq('B안 연금 900만 12% 감소 1,080,000', simB.decrease, 1080000);
    eq('B안 실질 부담 7,920,000', simB.actualBurden, 7920000);
    var simC = TE.simulateExtraCommon(simBase, { pension: 9000000, rent: 6600000, donation: 1000000 });
    eq('C안 납입 16,600,000', simC.paid, 16600000);
    eq('C안 세금 감소 2,220,000', simC.decrease, 2220000);
    eq('C안 실질 부담 14,380,000', simC.actualBurden, 14380000);
    eq('월세 660만 세액공제 990,000', TE.rentCredit({ gross: 62000000, totalIncome: 49150000,
      amount: 6600000 }).credit, 990000);
    eq('연금 900만 세액공제 1,350,000 (5,500만 이하)', TE.pensionCredit({ gross: 50000000,
      totalIncome: 37750000, pension: 6000000, irp: 3000000 }).credit, 1350000);
    eq('연금저축만 900만 → 600만 한도', TE.pensionCredit({ gross: 50000000, totalIncome: 37750000,
      pension: 9000000 }).amount, 6000000);
    eq('기부 100만 세액공제 150,000', TE.donationCredit({ totalIncome: 49150000,
      designated: 1000000 }).credit, 150000);

    /* ---------- [18] 부부 배분 최적화 ---------- */
    var couple = TE.coupleOptimize(
      { grossSalary: 62000000, dependents: 2, card: { credit: 12000000, check: 2000000 },
        medical: { total: 3000000 }, rentAmount: 9600000, children: [{ birthYear: 2014 }] },
      { grossSalary: 42000000, dependents: 0, card: { credit: 3000000, check: 5000000 },
        medical: { total: 1000000 } });
    eq('부부 최적해 존재', couple.options.length, 4);
    eq('부부 최적해 절감액 >= 0', couple.saving >= 0, true);

    /* ---------- [18b] 맞춤 절세 처방전 (2026-12-13 고도화) ---------- */
    var sp1 = TE.pensionSplit({ pensionSaving: 3000000, irp: 0 }, 6000000);
    eq('연금 분배 연금저축 3,000,000', sp1.addP, 3000000);
    eq('연금 분배 IRP 3,000,000', sp1.addI, 3000000);
    eq('연금 분배 합계 9,000,000', sp1.pensionSaving + sp1.irp, 9000000);
    var sp2 = TE.pensionSplit({ pensionSaving: 7000000, irp: 0 }, 3000000);
    eq('연금저축 600만 초과 → 연금저축 추가 0', sp2.addP, 0);
    eq('연금저축 600만 초과 → IRP 3,000,000', sp2.addI, 3000000);
    var sp3 = TE.pensionSplit({ pensionSaving: 6000000, irp: 3000000 }, 1000000);
    eq('연금계좌 한도 소진 → 추가 0', sp3.addP + sp3.addI, 0);

    var presA = TE.buildPrescription({ grossSalary: 50000000, dependents: 0 });
    eq('처방 전체 절세 1,220,000', presA.totalSaving, 1220000);
    eq('처방 납입 합계 9,100,000', presA.totalAmount, 9100000);
    eq('처방 실질 부담 7,880,000', presA.totalBurden, 7880000);
    var presPension = presA.items.filter(function (i) { return i.id === 'pension'; })[0];
    eq('처방 연금 절세 1,220,000 (표준공제 대체 반영)', presPension.saving, 1220000);
    var presDep = presA.items.filter(function (i) { return i.id === 'dependents'; })[0];
    eq('처방 부양가족 150만의 15% 225,000', presDep.saving, 225000);

    var presCard = TE.buildPrescription({ grossSalary: 50000000, dependents: 0,
      card: { credit: 10000000, check: 0, cash: 0, market: 0, transit: 0, culture: 0 } })
      .items.filter(function (i) { return i.id === 'cardThreshold'; })[0];
    eq('카드 문턱 필요액 2,500,000', presCard.amount, 2500000);
    eq('카드 문턱만 넘기면 공제 0', presCard.saving, 0);
    eq('카드 문턱은 처방 합계에서 제외', presCard.type, 'info');

    var presSample = TE.buildPrescription({
      grossSalary: 62000000, dependents: 2, prepaidTax: 1020000,
      card: { credit: 12000000, check: 6000000, cash: 1500000, market: 1200000, transit: 900000, culture: 600000 },
      medical: { total: 5900000, reimbursed: 420000 }, rentMonthly: 550000, rentMonths: 12,
      pensionSaving: 3000000, insurancePremium: 800000, educationChild: 1200000,
      children: [{ birthYear: 2014 }, { birthYear: 2018 }]
    });
    eq('예시 처방 절세 820,000', presSample.totalSaving, 820000);

    /* ---------- [18c] N잡러 신고 시나리오 ---------- */
    var ncBase = { gross: 62000000, revenue: 24000000, simpleRate: 0.641, standardRate: 0.174,
      keyExpense: 2000000, deductions: 16420000, credits: 2775000, prepaid: 1020000, withheldBiz: 792000 };
    var nc = TE.njobCompare(ncBase);
    eq('단순경비율 5월 추가납부 354,900', nc.rows[0].settle, 354900);
    eq('기준경비율 5월 추가납부 1,785,960', nc.rows[1].settle, 1785960);
    eq('경비율 최적·최악 차이 1,431,060', nc.spread, 1431060);
    eq('최적 신고 방식 단순경비율', nc.best.key, 'simple');
    eq('단순경비율 소득금액 8,616,000', nc.rows[0].income, 8616000);
    var nc2 = TE.njobCompare({ gross: 62000000, revenue: 24000000, simpleRate: 0.641,
      standardRate: 0.174, keyExpense: 2000000, deductions: 16420000, otherCredits: 2115000,
      prepaid: 1020000, withheldBiz: 792000 });
    eq('근로소득세액공제 재계산 경로도 354,900', nc2.rows[0].settle, 354900);
    var ss = TE.spouseSpreadSaving({ businessIncome: 16800000, myRate: 0.24, spouseRate: 0.15 });
    eq('배우자 분산 절세 추정 1,663,200', ss.saving, 1663200);
    eq('배우자 분산 세율차 9%p', Math.round(ss.rateGap * 100), 9);

    /* ---------- [19] 파이썬 기준값 대조 ---------- */
    var v, x;
    for (v = 0; v < V.earned.length; v++) {
      x = V.earned[v];
      eq('PY 근로소득공제 ' + x.gross, TE.earnedIncomeDeduction(x.gross), x.deduction);
    }
    for (v = 0; v < V.tax.length; v++) {
      x = V.tax[v];
      eq('PY 산출세액 ' + x.base, TE.progressiveTax(x.base), x.tax);
    }
    for (v = 0; v < V.card.length; v++) {
      x = V.card[v];
      var cg = x.inp[0];
      var cr = TE.cardDeduction({ gross: cg, credit: x.inp[1], check: x.inp[2], cash: x.inp[3],
        market: x.inp[4], transit: x.inp[5], culture: x.inp[6], children: x.inp[7] || 0 });
      eq('PY 카드 #' + v + ' 공제', cr.deduction, x.want.deduction);
      eq('PY 카드 #' + v + ' 기본', cr.base, x.want.base);
      eq('PY 카드 #' + v + ' 추가', cr.additional, x.want.additional);
    }
    for (v = 0; v < V.medical.length; v++) {
      x = V.medical[v];
      var mr = TE.medicalCredit({ gross: x.inp[0], total: x.inp[1], noLimit: x.inp[2],
        infertility: x.inp[3], premature: x.inp[4], reimbursed: x.inp[5], glasses: x.inp[6] });
      eq('PY 의료비 #' + v + ' 공제', mr.credit, x.want.credit);
      eq('PY 의료비 #' + v + ' 대상', mr.generalElig, x.want.generalElig);
    }
    for (v = 0; v < V.rent.length; v++) {
      x = V.rent[v];
      var rr = TE.rentCredit({ gross: x.inp[0], totalIncome: x.inp[1], amount: x.inp[2] });
      eq('PY 월세 #' + v + ' 공제', rr.credit, x.want.credit);
    }
    for (v = 0; v < V.hometownAll.length; v++) {
      x = V.hometownAll[v];
      eq('PY 고향사랑 ' + x.inp, TE.hometownCredit(x.inp), x.want);
    }
    for (v = 0; v < V.child.length; v++) {
      x = V.child[v];
      eq('PY 자녀 ' + x.inp + '명', TE.childTaxCredit(x.inp), x.want);
    }
    for (v = 0; v < V.compute.length; v++) {
      x = V.compute[v];
      var res = TE.computeYearEnd(x.inp);
      var tag = 'PY 연말정산 #' + v;
      eq(tag + ' 과세표준', res.taxBase, x.want.taxBase);
      eq(tag + ' 산출세액', res.calcTax, x.want.calcTax);
      eq(tag + ' 세액공제', res.totalCredit, x.want.totalCredit);
      eq(tag + ' 결정세액', res.determined, x.want.determined);
      eq(tag + ' 정산', res.settle, x.want.settle);
      eq(tag + ' 카드공제', res.detail.card.deduction, x.want.cardDeduction);
      eq(tag + ' 자녀수', res.detail.childCount, x.want.childCount);
    }

    var passed = results.filter(function (r) { return r.ok; }).length;
    var failures = results.filter(function (r) { return !r.ok; });
    return { total: results.length, passed: passed, failed: failures.length,
      failures: failures.slice(0, 40), results: results };
  }

  root.runEngineTests = run;
})(typeof globalThis !== 'undefined' ? globalThis : this);
