/* ==========================================================================
   절세 리포트 2026 — 화면 동작 (app.js)
   ==========================================================================*/
(function () {
  'use strict';

  var TE = window.TaxEngine;
  var BRL = 'ko-KR';
  var state = {
    grossSalary: 0, dependents: 0, children: [], marriedYear: 0, prepaidTax: null,
    card: { credit: 0, check: 0, cash: 0, market: 0, transit: 0, culture: 0 },
    medical: { total: 0, noLimit: 0, reimbursed: 0, infertility: 0, glasses: 0 },
    rentMonthly: 0, rentMonths: 12, noHouse: true,
    pensionSaving: 0, irp: 0, insurancePremium: 0,
    designatedDonation: 0, hometownDonation: 0, politicalDonation: 0, legalDonation: 0,
    housingSavings: 0, housingRentLoan: 0, mortgage: 0, mortgageCondition: '',
    educationSelf: 0, educationChild: 0,
    sideType: 'none', sideRevenue: 0, sideExpense: 0, sideTrade: 'service', isDependent: false,
    couple: { grossSalary: 0, dependents: 0, card: { credit: 0, check: 0 }, medical: { total: 0 }, rentAmount: 0 }
  };
  var step = 1;
  var unlocked = false;
  var lastResult = null;
  var lastDiag = null;
  var lastPres = null;
  var rxChoice = {};

  var TRADES = {
    service: { label: '서비스업', simple: 0.641, standard: 0.174 },
    retail: { label: '도소매업', simple: 0.822, standard: 0.156 },
    food: { label: '음식점업', simple: 0.791, standard: 0.204 },
    construction: { label: '건설업', simple: 0.743, standard: 0.182 }
  };
  var REVENUE_BANDS = [
    { to: 3000000, label: '300만 원 이하', text: '기타소득은 300만 원까지 분리과세(22%)로 종합소득 합산을 피할 수 있습니다. 강연·원고료가 여기라면 신고 부담이 가장 적습니다.' },
    { to: 10000000, label: '300~1,000만 원', text: '단순경비율(업종별 64~82%)로 경비를 인정받는 편이 유리합니다. 3.3% 원천징수는 5월 정산에서 차감됩니다.' },
    { to: 20000000, label: '1,000~2,000만 원', text: '기준경비율과 단순경비율을 반드시 비교해야 합니다. 이 구간부터는 홈택스 장부 기록을 시작하세요.' },
    { to: 50000000, label: '2,000~5,000만 원', text: '건강보험 피부양자 자격이 흔들리는 구간입니다. 소득 시기 분산과 경비 증빙을 함께 준비하세요.' },
    { to: Infinity, label: '5,000만 원 이상', text: '간편장부·복식부기 기장이 사실상 필요합니다. 세무사 상담과 성실신고 대상 여부를 함께 확인하세요.' }
  ];

  /* ------------------------------------------------------------- helpers */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function won(v) { return (Math.round(Number(v) || 0)).toLocaleString(BRL) + '원'; }
  function wonShort(v) {
    var a = Math.abs(v);
    if (a >= 100000000) return (v / 100000000).toFixed(a % 100000000 === 0 ? 0 : 1) + '억 원';
    if (a >= 10000) return Math.round(v / 10000).toLocaleString(BRL) + '만 원';
    return won(v);
  }
  function digits(s) { return String(s == null ? '' : s).replace(/[^0-9]/g, ''); }
  function num(s) { var d = digits(s); return d ? Number(d) : 0; }
  function comma(v) { return v ? Number(v).toLocaleString(BRL) : ''; }
  function setPath(obj, path, value) {
    var parts = path.split('.'), o = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      if (!o[parts[i]]) o[parts[i]] = {};
      o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = value;
  }
  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* -------------------------------------------------------------- 입력값 */
  function engineInput() {
    return {
      grossSalary: state.grossSalary,
      dependents: state.dependents,
      card: state.card,
      medical: state.medical,
      rentMonthly: state.noHouse ? state.rentMonthly : 0,
      rentMonths: state.noHouse ? (state.rentMonths || 12) : 0,
      pensionSaving: state.pensionSaving,
      irp: state.irp,
      insurancePremium: state.insurancePremium,
      designatedDonation: state.designatedDonation,
      hometownDonation: state.hometownDonation,
      politicalDonation: state.politicalDonation,
      legalDonation: state.legalDonation,
      housingSavings: state.housingSavings,
      housingRentLoan: state.housingRentLoan,
      mortgage: state.mortgage,
      mortgageCondition: state.mortgageCondition,
      educationSelf: state.educationSelf,
      educationChild: state.educationChild,
      children: state.children.filter(function (y) { return y > 1900; })
        .map(function (y) { return { birthYear: y }; }),
      marriedYear: state.marriedYear,
      prepaidTax: state.prepaidTax == null ? undefined : state.prepaidTax,
      sideIncome: sideIncomeTotal()
    };
  }

  function businessResult() {
    if (state.sideType !== 'freelance' && state.sideType !== 'business') return null;
    var t = TRADES[state.sideTrade] || TRADES.service;
    return TE.businessIncome({
      revenue: state.sideRevenue, expense: state.sideExpense,
      simpleRate: t.simple, standardRate: t.standard,
      keyExpense: state.sideType === 'business' ? Math.round(state.sideRevenue * 0.10) : 0
    });
  }
  function otherIncomeResult() {
    if (state.sideType !== 'other') return null;
    return TE.otherIncome({ revenue: state.sideRevenue });
  }
  function sideIncomeTotal() {
    var b = businessResult();
    if (b) return state.sideExpense > 0 ? b.ledgerIncome : b.simpleIncome;
    var o = otherIncomeResult();
    if (o) return o.income;
    return 0;
  }
  function sideWithheld() {
    if (state.sideType === 'freelance' || state.sideType === 'business') {
      return Math.round(state.sideRevenue * 0.033);
    }
    var o = otherIncomeResult();
    return o ? o.withheld : 0;
  }

  function njobResult(res) {
    if (state.sideType === 'none' || !state.sideRevenue) return null;
    var otherCredits = res.totalCredit - res.detail.earnedCredit;
    var first = TE.njobSettlement({
      gross: state.grossSalary,
      businessIncome: sideIncomeTotal(),
      deductions: res.totalDeduction,
      credits: otherCredits,
      prepaid: res.prepaid,
      withheldBiz: sideWithheld()
    });
    var recalcEarned = TE.earnedIncomeTaxCredit(first.calcTax, state.grossSalary);
    return TE.njobSettlement({
      gross: state.grossSalary,
      businessIncome: sideIncomeTotal(),
      deductions: res.totalDeduction,
      credits: otherCredits + recalcEarned,
      prepaid: res.prepaid,
      withheldBiz: sideWithheld()
    });
  }

  function healthResult() {
    if (state.sideType === 'none' || !state.sideRevenue) return null;
    var other = sideIncomeTotal();
    return TE.healthInsuranceRisk({
      otherIncome: other,
      householdIncome: other,
      isDependent: state.isDependent
    });
  }

  function spouseComputed() {
    if (!state.couple.grossSalary) return null;
    return TE.computeYearEnd({
      grossSalary: state.couple.grossSalary,
      dependents: state.couple.dependents,
      card: { credit: state.couple.card.credit, check: state.couple.card.check },
      medical: { total: state.couple.medical.total },
      rentAmount: state.couple.rentAmount
    });
  }

  function daysLeft() {
    var now = new Date();
    var end = new Date(2026, 11, 31, 23, 59, 59);
    var diff = Math.ceil((end - now) / 86400000);
    return diff;
  }

  /* ------------------------------------------------------------ 입력 바인딩 */
  function bindInputs() {
    $$('[data-field]').forEach(function (el) {
      var path = el.getAttribute('data-field');
      var isMoney = el.hasAttribute('data-money');
      el.addEventListener('input', function () {
        var v;
        if (isMoney) {
          v = num(el.value);
          el.value = comma(v);
        } else {
          v = el.value === '' ? 0 : num(el.value);
          if (v) el.value = String(v);
        }
        setPath(state, path, v);
        scheduleLive();
      });
      el.addEventListener('blur', function () {
        if (isMoney && el.value !== '') el.value = comma(num(el.value));
      });
    });

    $$('[data-couple]').forEach(function (el) {
      var path = el.getAttribute('data-couple');
      var isMoney = el.hasAttribute('data-money');
      el.addEventListener('input', function () {
        var v;
        if (isMoney) { v = num(el.value); el.value = comma(v); }
        else { v = num(el.value); if (v) el.value = String(v); }
        setPath(state.couple, path, v);
      });
    });

    var noHouse = $('#f-nohouse');
    noHouse.addEventListener('change', function () {
      state.noHouse = noHouse.checked;
      scheduleLive();
    });
    var dep = $('#f-dependent');
    dep.addEventListener('change', function () { state.isDependent = dep.checked; scheduleLive(); });
  }

  /* 자녀 출생연도 */
  function renderChildren() {
    var box = $('#children-list');
    $$('.child-pill', box).forEach(function (n) { n.remove(); });
    state.children.forEach(function (year, i) {
      var pill = document.createElement('span');
      pill.className = 'chip on child-pill';
      pill.style.display = 'inline-flex';
      pill.style.alignItems = 'center';
      pill.style.gap = '8px';
      pill.style.padding = '6px 8px 6px 14px';
      pill.innerHTML = '<input inputmode="numeric" maxlength="4" value="' + (year || '') +
        '" placeholder="출생연도" aria-label="자녀 출생연도" style="width:74px;border:0;background:transparent;color:inherit;font-size:14px;font-weight:700;outline:none;">' +
        '<button type="button" aria-label="삭제" style="border:0;background:rgba(255,255,255,.2);color:inherit;width:22px;height:22px;border-radius:50%;font-size:14px;line-height:1;">×</button>';
      var input = $('input', pill);
      input.addEventListener('input', function () {
        var v = num(input.value);
        state.children[i] = v;
        scheduleLive();
      });
      $('button', pill).addEventListener('click', function () {
        state.children.splice(i, 1);
        renderChildren();
        scheduleLive();
      });
      box.insertBefore(pill, $('#btn-add-child'));
    });
  }

  /* ------------------------------------------------------------ 단계 이동 */
  function goStep(n, opts) {
    opts = opts || {};
    if (n > 1 && !(state.grossSalary > 0)) {
      showStepError('총급여를 먼저 입력해 주세요.');
      return;
    }
    step = Math.max(1, Math.min(4, n));
    $$('.step').forEach(function (s) {
      s.hidden = Number(s.getAttribute('data-step')) !== step;
    });
    $$('.diag-step').forEach(function (s) {
      var k = Number(s.getAttribute('data-step'));
      s.classList.toggle('on', k === step);
      s.classList.toggle('done', k < step);
    });
    $('#btn-prev').disabled = step === 1;
    $('#btn-next').textContent = step === 4 ? '진단서 보기' : '다음 단계';
    $('#step-error').classList.remove('show');
    if (opts.scroll !== false && window.innerWidth < 780) {
      var shell = $('.diag-shell');
      if (shell) window.scrollTo({ top: shell.offsetTop - 80, behavior: 'smooth' });
    }
  }
  function showStepError(msg) {
    var e = $('#step-error');
    e.textContent = msg;
    e.classList.add('show');
  }

  /* ------------------------------------------------------------- 라이브 계산 */
  var liveTimer = null;
  function scheduleLive() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(live, 160);
  }
  function live() {
    var res = TE.computeYearEnd(engineInput());
    var settle = res.settle;
    var amount = $('#side-amount');
    amount.textContent = won(Math.abs(settle));
    $('#side-label').textContent = state.grossSalary > 0
      ? (settle < 0 ? '예상 환급액' : settle > 0 ? '예상 추가납부' : '정산 금액 0원')
      : '금액을 입력하면 바로 계산됩니다';
    $('#side-calctax').textContent = state.grossSalary > 0 ? won(res.calcTax) : '–';
    $('#side-credit').textContent = state.grossSalary > 0 ? won(res.totalCredit) : '–';
    var diag = TE.diagnose(engineInput());
    $('#side-missed').textContent = state.grossSalary > 0 ? diag.missedCount + '건' : '–';
  }

  /* ------------------------------------------------------------- 결과 렌더 */
  function render() {
    var input = engineInput();
    var res = TE.computeYearEnd(input);
    var diag = TE.diagnose(input);
    var pres = TE.buildPrescription(input);
    lastResult = res; lastDiag = diag; lastPres = pres;
    rxChoice = {};

    /* 상단 */
    var refund = res.settle < 0;
    var amtEl = $('#res-amount');
    amtEl.textContent = won(Math.abs(res.settle));
    amtEl.className = 'rt-amount num ' + (refund ? 'refund' : 'due');
    $('#res-headline').textContent = refund
      ? '돌려받을 세금이 남아 있습니다'
      : (res.settle > 0 ? '내야 할 세금이 남아 있습니다' : '정산 금액이 없습니다');
    $('#res-sub').textContent = refund
      ? '지금 신고 방식 기준 예상 환급액입니다. 아래 처방전에서 더 줄일 수 있는 금액과 실행 순서를 확인하세요.'
      : '지금 신고 방식 기준 예상 추가납부액입니다. 공제를 채우면 이 금액이 줄어듭니다.';
    $('#res-gross').textContent = won(res.gross);
    $('#res-base').textContent = won(res.taxBase);
    $('#res-calc').textContent = won(res.calcTax);
    $('#res-credit').textContent = won(res.totalCredit);

    renderVerdict(res, pres);
    renderKpis(res, diag);
    renderUrgent(res, pres);
    renderDeductionTable(res);
    renderBars(res);
    renderPlan(input, pres);
    renderNjob(res);
    renderHealth();
    renderCouple();
    renderWhatIf();
    render2026();

    applyLock();
    $('#result').hidden = false;
  }

  function renderVerdict(res, pres) {
    var pot = pres.totalSaving;
    $('#res-saving-amount').textContent = pot > 0 ? won(pot) : '0원';
    var pickedCount = pres.items.filter(function (i) {
      return (i.type === 'deposit' || i.type === 'move') ? rxChoice[i.id] !== false : !!rxChoice[i.id];
    }).length;
    $('#res-saving-note').textContent = pot > 0
      ? '지금 체크한 처방 ' + pickedCount + '건을 실행했을 때 줄어드는 세금입니다.'
      : '지금 입력값에서는 추가로 채울 공제가 없습니다. 한도를 모두 채웠습니다.';
    var base = Math.max(res.determined, pot, 1);
    $('#res-saving-bar').style.width = Math.min(100, Math.round(pot / base * 100)) + '%';
    $('#res-saving-cap').textContent = '결정세액 ' + won(res.determined);

    /* 환급·추가납부 비교 */
    var after = res.settle - pot;
    var max = Math.max(Math.abs(res.settle), Math.abs(after), 1);
    function row(label, value, cls) {
      var refundNow = value <= 0;
      var abs = Math.abs(value);
      var w = Math.max(2, Math.round(abs / max * 100));
      return '<div class="cmp-row"><div class="cmp-head"><span>' + label + '</span>' +
        '<b class="' + (abs === 0 ? 'zero' : refundNow ? 'refund' : 'due') + '">' +
        (abs === 0 ? '0원' : (refundNow ? '환급 ' : '추가납부 ') + won(abs)) + '</b></div>' +
        '<div class="cmp-track"><span class="cmp-fill ' + (abs === 0 ? '' : refundNow ? '' : 'due') + '" style="width:' + w + '%"></span></div></div>';
    }
    $('#res-compare').innerHTML =
      row('지금 신고 방식', res.settle) +
      row('처방을 모두 실행하면', after) +
      '<p class="cmp-note">처방 후 금액은 처방전의 절세액을 모두 반영한 예상치입니다. 실제 환급액은 회사 정산 방식과 증빙에 따라 달라집니다.</p>';
  }

  function renderKpis(res, diag) {
    $('#kpi-potential').textContent = diag.potential > 0 ? won(diag.potential) : '0원';
    $('#kpi-missed').textContent = diag.missedCount + '건';
    var njob = njobResult(res);
    $('#kpi-side').textContent = njob ? (njob.settle < 0 ? '환급 ' + won(-njob.settle) : won(njob.settle)) : '–';
    $('#kpi-side').className = 'num ' + (njob && njob.settle < 0 ? 'up' : 'down');
    $('#kpi-side-sub').textContent = njob
      ? (njob.settle < 0
        ? '원천징수로 더 낸 세금을 5월에 돌려받습니다 · 기납부 ' + won(njob.prepaid)
        : '5월 종합소득세 기준 · 기납부 ' + won(njob.prepaid) + ' 차감')
      : '부업 소득이 없으면 발생하지 않습니다';
  }

  function renderUrgent(res, pres) {
    var d = daysLeft();
    $('#res-dday').textContent = d > 0
      ? '오늘부터 ' + d + '일 남았습니다 · 2026년 귀속 마감'
      : (d === 0 ? '오늘이 마감일입니다 · 2026년 귀속' : '2026년 귀속 마감이 지났습니다');
    var items = pres.urgent.slice();
    var box = $('#res-urgent');
    if (!items.length) {
      box.innerHTML = '<p class="urgent-empty">지금 입력값에서는 12월 31일 마감으로 급한 항목이 없습니다. 1월 회사 제출 서류(부양가족·월세 요건)만 확인하세요.</p>';
      return;
    }
    box.innerHTML = items.map(function (it, i) {
      return '<div class="urgent-item"><span class="u-no">' + (i + 1) + '</span>' +
        '<span class="u-t">' + esc(it.title) + '<br><span style="font-size:12px;color:rgba(247,240,227,.5)">' + esc(it.where) + '</span></span>' +
        '<span class="u-s">−' + won(it.saving) + '<small>세금 감소</small></span></div>';
    }).join('');
  }

  function renderDeductionTable(res) {
    var d = res.detail;
    var rows = [];
    rows.push('<tr><th>구분</th><th class="r">금액</th></tr>');
    rows.push('<tr><td>총급여</td><td class="r">' + won(res.gross) + '</td></tr>');
    rows.push('<tr><td class="muted">근로소득공제</td><td class="r muted">− ' + won(res.earnedDeduction) + '</td></tr>');
    rows.push('<tr><td>근로소득금액</td><td class="r">' + won(res.earnedIncome) + '</td></tr>');
    res.deductions.forEach(function (l) {
      rows.push('<tr><td class="muted">' + l.label + '</td><td class="r muted">− ' + won(l.amount) + '</td></tr>');
    });
    rows.push('<tr class="total"><td>과세표준</td><td class="r">' + won(res.taxBase) + '</td></tr>');
    rows.push('<tr><td>산출세액 <span class="muted">(한계세율 ' + (res.marginalRate * 100) + '%)</span></td><td class="r">' + won(res.calcTax) + '</td></tr>');
    res.specialCreditLines.forEach(function (l) {
      rows.push('<tr><td class="muted">' + l.label + ' 세액공제</td><td class="r muted">− ' + won(l.amount) + '</td></tr>');
    });
    if (d.useStandard) {
      rows.push('<tr><td class="muted">표준세액공제 <span class="muted">(특별세액공제보다 큼)</span></td><td class="r muted">− ' + won(d.taxCreditBase) + '</td></tr>');
    } else {
      rows.push('<tr><td class="muted">특별세액공제 합계</td><td class="r muted">− ' + won(d.taxCreditBase) + '</td></tr>');
    }
    if (d.childCredit) rows.push('<tr><td class="muted">자녀세액공제</td><td class="r muted">− ' + won(d.childCredit) + '</td></tr>');
    if (d.birthCredit) rows.push('<tr><td class="muted">출산·입양세액공제</td><td class="r muted">− ' + won(d.birthCredit) + '</td></tr>');
    if (d.marriageCredit) rows.push('<tr><td class="muted">혼인세액공제</td><td class="r muted">− ' + won(d.marriageCredit) + '</td></tr>');
    rows.push('<tr class="total"><td>결정세액</td><td class="r">' + won(res.determined) + '</td></tr>');
    rows.push('<tr><td class="muted">기납부세액</td><td class="r muted">' + won(res.prepaid) + '</td></tr>');
    rows.push('<tr class="total"><td>' + (res.settle <= 0 ? '환급 예상' : '추가납부 예상') + '</td><td class="r">' +
      won(Math.abs(res.settle)) + '</td></tr>');
    var note = state.prepaidTax == null
      ? '<p class="hint" style="margin-top:12px;font-size:12.5px;color:var(--muted-light);line-height:1.7;">기납부세액을 비워 두어 산출세액의 90%를 이미 낸 것으로 가정했습니다. 원천징수영수증의 기납부세액을 넣으면 정산 금액이 정확해집니다.</p>'
      : '';
    $('#res-deductions').innerHTML = '<table class="table">' + rows.join('') + '</table>' + note;
  }

  function renderBars(res) {
    var items = res.specialCreditLines.concat([
      { label: '근로소득세액공제', amount: res.detail.earnedCredit },
      { label: '자녀·혼인', amount: res.detail.childCredit + res.detail.birthCredit + res.detail.marriageCredit }
    ]).filter(function (i) { return i.amount > 0; });
    var total = items.reduce(function (s, i) { return s + i.amount; }, 0) || 1;
    var cls = ['', 'gold', 'navy'];
    var html = '<p style="font-size:13px;font-weight:700;color:var(--muted);margin-bottom:8px;letter-spacing:.02em;">세액공제 구성</p>';
    items.forEach(function (i, k) {
      var pct = (i.amount / total) * 100;
      html += '<div class="bar-row"><span class="lbl">' + i.label + '</span>' +
        '<span class="bar-track"><span class="bar-fill ' + cls[k % 3] + '" style="width:' + pct.toFixed(1) + '%"></span></span>' +
        '<b>' + won(i.amount) + '</b></div>';
    });
    $('#res-bars').innerHTML = html;
  }

  /* ------------------------------------------------------------- 처방전 */
  function rxFigure(label, value, cls) {
    return '<div><span>' + label + '</span><b class="' + (cls || '') + '">' + value + '</b></div>';
  }
  function rxItemHtml(it) {
    var checked = it.type === 'deposit' || it.type === 'move' ? (rxChoice[it.id] !== false) : !!rxChoice[it.id];
    var figs = '';
    if (it.type === 'deposit') {
      figs = rxFigure('넣을 돈', won(it.amount)) +
        rxFigure('세금 감소', '−' + won(it.saving), 'pos') +
        rxFigure('실질 부담', won(it.burden));
    } else if (it.type === 'move') {
      figs = rxFigure('옮길 결제액', won(it.amount)) +
        rxFigure('세금 감소', '−' + won(it.saving), 'pos') +
        rxFigure('새 지출', '0원');
    } else if (it.type === 'optional') {
      figs = rxFigure('더 쓸 돈', won(it.amount)) +
        rxFigure('세금 감소', '−' + won(it.saving), 'pos') +
        rxFigure('실질 부담', won(it.burden));
    } else if (it.type === 'claim') {
      figs = rxFigure('공제 대상', won(it.amount)) +
        rxFigure('세금 감소', it.saving > 0 ? '−' + won(it.saving) : '요건 확인', 'pos');
    } else {
      figs = rxFigure('필요 금액', won(it.amount)) + rxFigure('세금 감소', it.saving > 0 ? '−' + won(it.saving) : '문턱 미달', 'pos');
    }
    return '<div class="rx-item' + (checked ? '' : ' done') + '" data-rx="' + it.id + '">' +
      '<label class="rx-check"><input type="checkbox" data-rx-check="' + it.id + '"' + (checked ? ' checked' : '') + ' aria-label="' + esc(it.title) + '"><span></span></label>' +
      '<div class="rx-body">' +
        '<div class="rx-top"><span class="rx-cat">' + esc(it.cat) + '</span><span class="rx-badge">' + esc(it.badge) + '</span>' +
          (it.deadline ? '<span class="rx-deadline">' + esc(it.deadline) + '</span>' : '') + '</div>' +
        '<h5>' + esc(it.title) + '</h5>' +
        '<p class="rx-how">' + esc(it.action) + ' <span style="color:var(--muted-light)">·</span> ' + esc(it.where) + '</p>' +
        '<div class="rx-figures">' + figs + '</div>' +
        '<p class="rx-note">' + esc(it.note) + '</p>' +
      '</div></div>';
  }

  function rxSummaryHtml(pres) {
    var sel = pres.items.filter(function (i) {
      return (i.type === 'deposit' || i.type === 'move') ? rxChoice[i.id] !== false : !!rxChoice[i.id];
    });
    var saving = sel.reduce(function (s, i) { return s + i.saving; }, 0);
    var burden = sel.filter(function (i) { return i.type === 'deposit'; })
      .reduce(function (s, i) { return s + i.burden; }, 0);
    return '<div class="rx-summary">' +
      '<div><span>선택한 처방</span><b>' + sel.length + '건</b></div>' +
      '<div><span>예상 절세</span><b class="pos">−' + won(saving) + '</b></div>' +
      '<div><span>실제 현금 부담</span><b>' + won(burden) + '</b></div>' +
      '</div>';
  }

  function renderPlan(input, pres) {
    pres = pres || TE.buildPrescription(input);
    var box = $('#res-plan');
    var core = pres.items.filter(function (i) { return i.type === 'deposit' || i.type === 'move' || i.type === 'claim' || i.type === 'info'; });
    var opt = pres.items.filter(function (i) { return i.type === 'optional'; });
    if (!pres.items.length) {
      box.innerHTML = '<p class="rx-intro">지금 입력값에서는 추가로 채울 공제가 없습니다. 연금계좌 한도를 모두 채웠고 카드 문턱도 넘겼습니다.</p>';
      return;
    }
    var html = '<p class="rx-intro">우선순위대로 정리했습니다. 체크한 항목의 절세액이 위 합계에 바로 더해집니다. 금액은 같은 엔진으로 넣기 전·후 결정세액을 다시 계산해 구했습니다.</p>';
    html += rxSummaryHtml(pres) + core.map(rxItemHtml).join('');
    if (opt.length) {
      html += '<p class="rx-group-title">선택 사항 · 소비를 늘리는 항목</p>';
      html += opt.map(rxItemHtml).join('');
    }
    box.innerHTML = html;
    bindRx();
  }

  function bindRx() {
    var box = $('#res-plan');
    $$('[data-rx-check]', box).forEach(function (cb) {
      cb.addEventListener('change', function () {
        rxChoice[cb.getAttribute('data-rx-check')] = cb.checked;
        var item = cb.closest('.rx-item');
        if (item) item.classList.toggle('done', !cb.checked);
        var summary = $('.rx-summary', box);
        if (summary && lastPres) summary.outerHTML = rxSummaryHtml(lastPres);
        bindRxSummaryKeep();
        if (lastResult && lastPres) renderVerdict(lastResult, selectedPres(lastPres));
      });
    });
  }
  function bindRxSummaryKeep() {
    // 체크 후 합계 DOM이 교체되므로 이벤트는 위임 방식으로 유지
  }
  function selectedPres(pres) {
    var saving = pres.items.filter(function (i) {
      return (i.type === 'deposit' || i.type === 'move') ? rxChoice[i.id] !== false : !!rxChoice[i.id];
    }).reduce(function (s, i) { return s + i.saving; }, 0);
    return { totalSaving: saving, items: pres.items, urgent: pres.urgent };
  }

  /* -------------------------------------------------------- 5월 신고 전략 */
  function renderNjob(res) {
    var box = $('#res-njob');
    if (state.sideType === 'none' || !state.sideRevenue) {
      box.innerHTML = '<p class="rx-intro">부업 유형과 수입을 넣으면 단순경비율·기준경비율·간편장부를 같은 조건으로 비교해 5월 종합소득세가 가장 낮은 신고 방식을 찾아 드립니다.</p>';
      return;
    }
    var t = TRADES[state.sideTrade] || TRADES.service;
    var otherCredits = res.totalCredit - res.detail.earnedCredit;

    /* 기타소득(강연·원고료)은 경비율 비교 대신 분리과세·합산 판단 */
    if (state.sideType === 'other') {
      var oi = otherIncomeResult();
      var njobO = njobResult(res);
      var htmlO = '<p class="sc-lead">강연·원고료 <b>' + won(state.sideRevenue) + '</b>은 필요경비 60%를 인정받아 소득금액 <b>' + won(oi.income) +
        '</b>으로 계산됩니다. 원천징수 ' + won(oi.withheld) + '(22%)은 5월에 차감됩니다.</p>';
      htmlO += '<table class="table sc-table"><tr><th>구분</th><th class="r">금액</th></tr>' +
        '<tr><td>수입금액</td><td class="r">' + won(oi.revenue) + '</td></tr>' +
        '<tr><td>필요경비 60%</td><td class="r">− ' + won(oi.expense) + '</td></tr>' +
        '<tr class="total"><td>기타소득금액</td><td class="r">' + won(oi.income) + '</td></tr>' +
        '<tr><td>원천징수 22%</td><td class="r">− ' + won(oi.withheld) + '</td></tr>' +
        '<tr class="total"><td>' + (njobO && njobO.settle < 0 ? '5월 예상 환급' : '5월 추가납부') + '</td><td class="r">' +
        (njobO && njobO.settle < 0 ? '<span style="color:var(--emerald)">' + won(-njobO.settle) + '</span>' : won(njobO ? Math.max(0, njobO.settle) : 0)) + '</td></tr></table>';
      htmlO += '<p class="rx-note" style="margin-top:10px;">' + (oi.separate
        ? '소득금액이 300만 원 이하라 <b>분리과세</b>를 선택할 수 있습니다. 종합소득에 합산하지 않아 근로소득 세율이 올라가지 않습니다.'
        : '소득금액이 300만 원을 넘어 종합소득에 합산됩니다. 다른 부업 소득과 합쳐 5월에 신고해야 합니다.') +
        '</p>';
      htmlO += '<div class="sc-cards"><div class="sc-card"><h5>12월 말 긴급 행동 카드</h5><ul>' +
        '<li>올해 지급분의 원천징수영수증(3.3% 또는 22%)을 받아 두기</li>' +
        '<li>원고료·강연료 계약서와 지급일을 확인해 귀속 연도 확정</li>' +
        '<li>내년 5월 신고 전까지 다른 소득과 합산해 미리 계산</li></ul></div>' +
        '<div class="sc-card"><h5>건강보험 연결</h5><p>기타소득도 보수외소득에 포함됩니다. 소득금액이 2,000만 원을 넘으면 피부양자 자격이 흔들립니다.</p></div></div>';
      box.innerHTML = htmlO;
      return;
    }

    var cmp = TE.njobCompare({
      gross: state.grossSalary, revenue: state.sideRevenue, expense: state.sideExpense,
      simpleRate: t.simple, standardRate: t.standard,
      keyExpense: state.sideType === 'business' ? Math.round(state.sideRevenue * 0.10) : 0,
      deductions: res.totalDeduction, otherCredits: otherCredits,
      prepaid: res.prepaid, withheldBiz: sideWithheld()
    });

    var html = '<p class="sc-lead">부업 수입 <b>' + won(state.sideRevenue) + '</b> 기준입니다. 경비율에 따라 5월 추가납부가 ' +
      (cmp.spread > 0 ? '<b>' + won(cmp.spread) + '</b>까지' : '') + ' 달라집니다.</p>';

    html += '<table class="table sc-table"><tr><th>신고 방식</th><th class="r">소득금액</th><th class="r">5월 추가납부</th></tr>';
    cmp.rows.forEach(function (row) {
      var best = cmp.best && row.key === cmp.best.key;
      html += '<tr class="' + (best ? 'best' : '') + '"><td>' + esc(row.label) + (row.capped ? ' <span class="muted">(배율 한도)</span>' : '') + '</td>' +
        '<td class="r">' + won(row.income) + '</td><td class="r">' + won(Math.max(0, row.settle)) + (best ? ' <span style="color:var(--emerald);font-size:11px">최적</span>' : '') + '</td></tr>';
    });
    html += '</table>';
    html += '<p class="rx-note" style="margin-top:10px;">3.3%로 이미 낸 세금 ' + won(sideWithheld()) + '을 뺀 금액입니다. 업종별 단순·기준경비율과 2.8배 배율 한도를 그대로 적용했습니다.' +
      (state.sideType === 'business' ? ' 기준경비율의 주요경비는 수입의 10%로 가정했습니다.' : '') +
      (state.sideExpense > 0 ? '' : ' 필요경비를 넣으면 간편장부 방식도 함께 비교합니다.') + '</p>';

    /* 배우자 분산 */
    var spouse = spouseComputed();
    var spSaving = spouse ? TE.spouseSpreadSaving({
      businessIncome: sideIncomeTotal(), myRate: res.marginalRate, spouseRate: spouse.marginalRate
    }) : null;
    html += '<div class="sc-cards">';
    html += '<div class="sc-card"><h5>배우자 분산</h5>';
    if (!spouse) {
      html += '<p>아래 부부 배분에 배우자 총급여를 넣으면, 부업 소득을 배우자 명의로 돌릴 때의 절세 추정을 계산합니다.</p>';
    } else if (spSaving.rateGap <= 0) {
      html += '<p>배우자 한계세율(' + (spouse.marginalRate * 100) + '%)이 내 한계세율(' + (res.marginalRate * 100) + '%)보다 낮지 않아 분산 효과가 없습니다. 이 경우에는 본인 명의로 두는 편이 낫습니다.</p>';
    } else {
      html += '<p>내 한계세율 ' + (res.marginalRate * 100) + '% · 배우자 ' + (spouse.marginalRate * 100) + '% → 차이 ' +
        (spSaving.rateGap * 100).toFixed(1) + '%p.</p>' +
        '<b class="big">약 ' + won(spSaving.saving) + ' 절세 추정</b>' +
        '<p style="font-size:11.5px">추정치입니다. 실제 사업자 명의·계약 주체·증빙에 따라 달라지므로 세무사 확인이 필요합니다. 명의만 바꾸는 것은 인정되지 않습니다.</p>';
    }
    html += '</div>';

    /* 12월 긴급 행동 */
    html += '<div class="sc-card"><h5>12월 말 긴급 행동 카드</h5><ul>' +
      '<li>올해 지급분과 내년 지급분의 귀속 시기를 계약서·세금계산서로 확정</li>' +
      '<li>12월까지 쓴 사업 경비(교통·통신·도서·장비) 영수증과 세금계산서 정리</li>' +
      '<li>1~2월 원천징수영수증과 지급명세서 금액 대조, 5월 31일 신고 전 준비</li>' +
      '</ul></div></div>';

    /* 수입 구간별 전략 */
    var income = sideIncomeTotal();
    html += '<div class="sc-bands"><p class="rx-group-title" style="margin-top:0">부업 소득 구간별 최적 전략</p>';
    REVENUE_BANDS.forEach(function (b, i) {
      var from = i === 0 ? 0 : REVENUE_BANDS[i - 1].to;
      var now = income >= from && income < b.to;
      html += '<div class="sc-band' + (now ? ' now' : '') + '"><span>' + esc(b.label) + '</span><p>' + esc(b.text) + '</p></div>';
    });
    html += '</div>';

    box.innerHTML = html;
  }

  /* --------------------------------------------------------- 건강보험 */
  function renderHealth() {
    var h = healthResult();
    var wrap = $('#gauge-wrap');
    var ratio = h ? Math.max(0.02, Math.min(1, h.ratio)) : 0.02;
    var color = !h ? '#c9d1da' : h.level === 'danger' ? '#a8402c' : h.level === 'warn' ? '#a9822f' : '#0b6f5c';
    var R = 78, CIRC = Math.PI * R;
    wrap.innerHTML =
      '<svg viewBox="0 0 190 105" aria-hidden="true">' +
      '<path d="M 17 95 A 78 78 0 0 1 173 95" fill="none" stroke="#efe9dc" stroke-width="14" stroke-linecap="round"/>' +
      '<path d="M 17 95 A 78 78 0 0 1 173 95" fill="none" stroke="' + color + '" stroke-width="14" stroke-linecap="round" ' +
      'stroke-dasharray="' + (CIRC * ratio).toFixed(1) + ' ' + CIRC.toFixed(1) + '"/></svg>';

    var band = $('#res-health-band');
    var assess = h ? h.otherIncome : 0;
    var pct = Math.max(0, Math.min(100, assess / 25000000 * 100));
    band.innerHTML = '<div class="hb-track"><span class="hb-safe"></span><span class="hb-warn"></span><span class="hb-danger"></span></div>' +
      '<span class="hb-marker" style="left:' + pct + '%"></span>' +
      '<div class="hb-labels"><span>0</span><span>1,500만 주의</span><span>2,000만 탈락</span></div>';

    if (!h) {
      $('#gauge-label').textContent = '부업 소득 없음';
      $('#gauge-label').className = 'gauge-label safe';
      $('#gauge-sub').textContent = '4단계에서 부업 수입을 넣으면 위험도를 계산합니다';
      $('#res-health').innerHTML = '<tr><td class="muted">보수외소득 2,000만 원 이하</td><td class="r">추가부과 없음</td></tr>';
      return;
    }
    $('#gauge-label').textContent = h.label;
    $('#gauge-label').className = 'gauge-label ' + h.level;
    $('#gauge-sub').textContent = state.isDependent
      ? '피부양자 판정 소득 ' + wonShort(h.otherIncome) + ' / 기준 2,000만 원'
      : '보수외소득 ' + wonShort(h.otherIncome) + ' / 기준 2,000만 원';
    var rows = [];
    rows.push('<tr><td class="muted">보수외소득</td><td class="r">' + won(h.otherIncome) + '</td></tr>');
    rows.push('<tr><td class="muted">기준 초과분</td><td class="r">' + won(h.excess) + '</td></tr>');
    rows.push('<tr><td class="muted">추가 건강보험료(월)</td><td class="r">' + won(h.monthlyPremium) + '</td></tr>');
    rows.push('<tr><td class="muted">연간 부담</td><td class="r">' + won(h.annualPremium) + '</td></tr>');
    rows.push('<tr><td class="muted">피부양자 상태</td><td class="r">' + (state.isDependent ? '가족 피부양자' : '지역·직장가입자') + '</td></tr>');
    if (state.isDependent && h.otherIncome > 15000000) {
      rows.push('<tr><td class="muted">대비할 일</td><td class="r">' + (h.otherIncome > 20000000 ? '지역가입자 전환 보험료 확인' : '소득 1,500만 초과 주의') + '</td></tr>');
    }
    $('#res-health').innerHTML = rows.join('');
  }

  /* --------------------------------------------------------- 부부 배분 */
  function coupleA() {
    return {
      grossSalary: state.grossSalary, dependents: state.dependents,
      card: state.card, medical: { total: state.medical.total, noLimit: state.medical.noLimit },
      rentAmount: state.noHouse ? state.rentMonthly * (state.rentMonths || 12) : 0,
      children: state.children.filter(function (y) { return y > 1900; }).map(function (y) { return { birthYear: y }; }),
      marriedYear: state.marriedYear, prepaidTax: state.prepaidTax == null ? undefined : state.prepaidTax
    };
  }
  function coupleB() {
    return {
      grossSalary: state.couple.grossSalary, dependents: state.couple.dependents,
      card: { credit: state.couple.card.credit, check: state.couple.card.check },
      medical: { total: state.couple.medical.total },
      rentAmount: state.couple.rentAmount
    };
  }

  function renderCouple() {
    var box = $('#res-couple');
    if (!state.couple.grossSalary) {
      box.innerHTML = '<p style="font-size:14px;color:var(--muted);line-height:1.7;">배우자 총급여를 넣으면 카드·의료비·월세를 어느 쪽으로 몰아야 유리한지 네 가지 조합을 비교합니다.</p>';
      return;
    }
    var opt = TE.coupleOptimize(coupleA(), coupleB());
    var best = opt.best;
    box.innerHTML =
      '<p style="font-size:14px;color:var(--muted);margin-bottom:14px;line-height:1.7;">최적 조합: 카드 <b style="color:var(--ink)">' + (best.cardOwner === 'A' ? '본인' : '배우자') +
      '</b> · 월세·의료비 <b style="color:var(--ink)">' + (best.creditOwner === 'A' ? '본인' : '배우자') + '</b></p>' +
      '<table class="table"><tr><th>카드</th><th>월세·의료비</th><th class="r">합산 결정세액</th><th class="r">차이</th></tr>' +
      opt.options.map(function (o) {
        var isBest = o === best;
        return '<tr' + (isBest ? ' class="best"' : '') + '><td>' + (o.cardOwner === 'A' ? '본인' : '배우자') +
          '</td><td>' + (o.creditOwner === 'A' ? '본인' : '배우자') + '</td><td class="r">' + won(o.household) +
          '</td><td class="r">' + (isBest ? '최적' : '+' + won(o.household - best.household)) + '</td></tr>';
      }).join('') + '</table>' +
      '<p style="margin-top:16px;font-size:16px;font-weight:700;color:var(--emerald);">최적 배분으로 ' + won(opt.saving) + ' 절감</p>' +
      '<p class="rx-note">월세는 부부 합산 1,000만 원 한도, 카드는 25% 문턱이 있어 한쪽에 몰아야 유리한 경우가 많습니다.</p>';
  }

  function render2026() {
    var rows = [];
    var kids = state.children.filter(function (y) { return y > 1900; });
    var eligible = TE.eligibleChildCount(kids.map(function (y) { return { birthYear: y }; }), 2026);
    var youngArts = kids.some(function (y) { return TE.isArtsEducationEligible(y, null, 2026); });

    if (kids.length) {
      rows.push({ on: eligible > 0, k: '자녀세액공제 (만 9세 기준)',
        v: eligible > 0 ? eligible + '명 대상 · ' + won(TE.childTaxCredit(eligible)) + ' 공제'
          : '대상 아님 · 2017년생 이후는 아동수당으로 전환' });
    } else {
      rows.push({ on: false, k: '자녀세액공제 (만 9세 기준)', v: '자녀 없음' });
    }

    if (state.noHouse && state.rentMonthly > 0) {
      var rc = TE.rentCredit({ gross: state.grossSalary, totalIncome: TE.earnedIncome(state.grossSalary),
        amount: state.rentMonthly * (state.rentMonths || 12) });
      rows.push({ on: rc.credit > 0, k: '월세 공제 (총급여 8,000만 상향)',
        v: rc.credit > 0 ? (rc.rate * 100) + '% 적용 · ' + won(rc.credit) + ' 공제'
          : '총급여 8,000만 원 초과로 대상 아님' });
    } else {
      rows.push({ on: false, k: '월세 공제 (총급여 8,000만 상향)', v: '월세 없음 · 대상 아님' });
    }

    var ht = state.hometownDonation;
    rows.push({ on: ht > 0, k: '고향사랑기부 40% 구간',
      v: ht === 0 ? '10만 원까지 세액공제로 전액 회수'
        : ht <= 100000 ? '10만 원 이하 · 전액 회수 (' + won(TE.hometownCredit(ht)) + ')'
          : ht <= 200000 ? '10~20만 원 · 40% 구간 적용 (' + won(TE.hometownCredit(ht)) + ')'
            : '20만 원 초과 · 15% 구간 적용 (' + won(TE.hometownCredit(ht)) + ')' });

    var pc = TE.pensionCredit({ gross: state.grossSalary, totalIncome: TE.earnedIncome(state.grossSalary),
      pension: state.pensionSaving, irp: state.irp });
    rows.push({ on: pc.remaining > 0, k: '연금계좌 900만 원 한도',
      v: pc.remaining > 0 ? '여력 ' + won(pc.remaining) + ' · ' + (pc.rate * 100) + '% 구간'
        : '한도 소진 · 추가 공제 없음' });

    rows.push({ on: youngArts, k: '예체능 학원비 (초2 이하)',
      v: youngArts ? '만 9세 미만 자녀 있음 · 예체능 학원비 공제 대상' : '해당 자녀 없음' });

    $('#res-2026').innerHTML = rows.map(function (r) {
      return '<div class="check-item' + (r.on ? '' : ' off') + '"><span class="dot2">' + (r.on ? '✓' : '–') + '</span>' +
        '<div><div class="k">' + r.k + '</div><div class="v">' + r.v + '</div></div></div>';
    }).join('');
  }

  function renderWhatIf() {
    var pension = Number($('#wf-pension').value);
    var hometown = Number($('#wf-hometown').value);
    $('#wf-pension-val').textContent = won(pension);
    $('#wf-hometown-val').textContent = won(hometown);
    var sim = TE.simulateExtraCommon(engineInput(), { pension: pension, hometown: hometown });
    var rows = '<tr><th>항목</th><th class="r">금액</th></tr>' +
      '<tr><td>추가 납입</td><td class="r">' + won(sim.paid) + '</td></tr>' +
      '<tr><td>세금 감소</td><td class="r" style="color:var(--emerald);font-weight:700;">− ' + won(sim.decrease) + '</td></tr>' +
      '<tr class="total"><td>실질 현금 부담</td><td class="r">' + won(sim.actualBurden) + '</td></tr>' +
      '<tr><td class="muted">납입 대비 세금 감소율</td><td class="r muted">' + (sim.rate * 100).toFixed(1) + '%</td></tr>' +
      '<tr><td class="muted">정산 후 예상</td><td class="r muted">' + (sim.after.settle <= 0 ? '환급 ' : '추납 ') + won(Math.abs(sim.after.settle)) + '</td></tr>';
    $('#wf-table').innerHTML = rows;
  }

  /* ------------------------------------------------------------ 결제 잠금 */
  function applyLock() {
    $$('.locked').forEach(function (p) {
      p.classList.toggle('unlocked', unlocked);
      var ov = $('.lock-overlay', p);
      if (ov) ov.style.display = unlocked ? 'none' : 'grid';
      var inner = $('.lock-inner', p);
      if (inner) { inner.style.filter = unlocked ? 'none' : ''; inner.style.opacity = unlocked ? '1' : ''; }
    });
  }
  function setUnlocked(v) {
    unlocked = v;
    try { localStorage.setItem('tp26_unlocked', v ? '1' : ''); } catch (e) {}
    applyLock();
    if (v && lastResult) { renderPlan(engineInput(), lastPres); renderNjob(lastResult); renderCouple(); }
  }

  /* ------------------------------------------------------------- 인쇄 리포트 */
  function buildPrint() {
    if (!lastResult) return;
    var res = lastResult, diag = lastDiag;
    var refund = res.settle <= 0;
    $('#pr-headline').textContent = $('#res-headline').textContent;
    $('#pr-amount').textContent = won(Math.abs(res.settle));
    $('#pr-amount').className = 'rt-amount num ' + (refund ? 'refund' : 'due');
    $('#pr-sub').textContent = '2026년 귀속 기준 · ' + (refund ? '예상 환급액' : '예상 추가납부액');
    $('#pr-gross').textContent = won(res.gross);
    $('#pr-base').textContent = won(res.taxBase);
    $('#pr-calc').textContent = won(res.calcTax);
    $('#pr-det').textContent = won(res.determined);

    function tableOf(rowsHtml) {
      return '<table class="table">' + rowsHtml + '</table>';
    }
    var html = '';
    html += '<h3 class="pr-h">1. 진단 요약</h3>' +
      '<table class="table"><tr><th>항목</th><th class="r">금액</th></tr>' +
      '<tr><td>지금 더 줄일 수 있는 세금</td><td class="r">' + $('#res-saving-amount').textContent + '</td></tr>' +
      '<tr><td>5월 예상 추가납부</td><td class="r">' + $('#kpi-side').textContent + '</td></tr>' +
      '<tr><td>건강보험 위험도</td><td class="r">' + $('#gauge-label').textContent + '</td></tr></table>';
    html += '<h3 class="pr-h">2. 공제 내역</h3>' + $('#res-deductions').innerHTML;
    html += '<h3 class="pr-h">3. 맞춤 절세 처방전</h3>' + ($('#res-plan').innerHTML || '');
    html += '<h3 class="pr-h">4. 5월 종합소득세·신고 전략</h3>' + ($('#res-njob').innerHTML || '');
    html += '<h3 class="pr-h">5. 부부 배분 비교</h3>' + ($('#res-couple').innerHTML || '');
    html += '<h3 class="pr-h">6. 건강보험 리스크</h3>' + tableOf($('#res-health').innerHTML);
    if (diag && diag.missed.length) {
      html += '<h3 class="pr-h">7. 놓친 공제 점검</h3><ul style="font-size:10pt;line-height:1.7;">';
      diag.missed.forEach(function (m) { html += '<li><b>' + m.title + '</b> — ' + m.detail + '</li>'; });
      html += '</ul>';
    }
    html += '<h3 class="pr-h">8. 2026 개정 세법 판정</h3>' + $('#res-2026').innerHTML;
    $('#pr-body').innerHTML = html;
  }

  /* ------------------------------------------------------------- 결제 모달 */
  var payPlan = 'single';
  function openPay(plan) {
    payPlan = plan || 'single';
    $$('.plan-opt').forEach(function (o) { o.classList.toggle('on', o.getAttribute('data-plan') === payPlan); });
    updatePayButton();
    $('#pay-modal').classList.add('show');
    document.body.style.overflow = 'hidden';
  }
  function closePay() {
    $('#pay-modal').classList.remove('show');
    document.body.style.overflow = '';
  }
  function updatePayButton() {
    var b = $('#pay-submit');
    b.textContent = payPlan === 'monthly' ? '월 4,900원 구독 시작하고 열기' : '3,900원 결제하고 리포트 열기';
  }

  /* --------------------------------------------------------------- 예시값 */
  function fillSample() {
    state.grossSalary = 62000000; state.dependents = 2; state.children = [2014, 2018];
    state.marriedYear = 0; state.prepaidTax = 1020000;
    state.card = { credit: 12000000, check: 6000000, cash: 1500000, market: 1200000, transit: 900000, culture: 600000 };
    state.medical = { total: 5900000, noLimit: 0, reimbursed: 420000, infertility: 0, glasses: 0 };
    state.rentMonthly = 550000; state.rentMonths = 12; state.noHouse = true;
    state.pensionSaving = 3000000; state.irp = 0; state.insurancePremium = 800000;
    state.designatedDonation = 0; state.hometownDonation = 0;
    state.housingSavings = 0; state.housingRentLoan = 0; state.mortgage = 0; state.mortgageCondition = '';
    state.educationSelf = 0; state.educationChild = 1200000;
    state.sideType = 'freelance'; state.sideRevenue = 24000000; state.sideExpense = 0; state.sideTrade = 'service';
    state.isDependent = false;
    state.couple = { grossSalary: 42000000, dependents: 0, card: { credit: 3000000, check: 5000000 },
      medical: { total: 1000000 }, rentAmount: 0 };
    syncInputsFromState();
    renderChildren();
    render();
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function syncInputsFromState() {
    $$('[data-field]').forEach(function (el) {
      var v = getPath(state, el.getAttribute('data-field'));
      if (el.hasAttribute('data-money')) el.value = comma(v);
      else el.value = v == null || v === 0 ? '' : String(v);
    });
    $$('[data-couple]').forEach(function (el) {
      var v = getPath(state.couple, el.getAttribute('data-couple'));
      el.value = el.hasAttribute('data-money') ? comma(v) : (v || '');
    });
    $('#f-nohouse').checked = state.noHouse;
    $('#f-dependent').checked = state.isDependent;
    $$('#side-types .chip').forEach(function (c) {
      c.classList.toggle('on', c.getAttribute('data-side') === state.sideType);
    });
    toggleSideFields();
  }
  function toggleSideFields() {
    var on = state.sideType !== 'none';
    $$('.side-field').forEach(function (f) { f.hidden = !on; });
    $('#field-side-expense').hidden = !(on && state.sideType !== 'other');
    $('#field-side-trade').hidden = !(on && state.sideType !== 'other');
  }

  /* ----------------------------------------------------------------- 초기화 */
  document.addEventListener('DOMContentLoaded', function () {
    bindInputs();
    renderChildren();
    goStep(1, { scroll: false });
    live();

    try { unlocked = localStorage.getItem('tp26_unlocked') === '1'; } catch (e) {}

    $('#btn-add-child').addEventListener('click', function () {
      if (state.children.length >= 6) { toast('자녀는 6명까지 넣을 수 있습니다.'); return; }
      state.children.push(0);
      renderChildren();
    });
    $('#btn-prev').addEventListener('click', function () { goStep(step - 1); });
    $('#btn-next').addEventListener('click', function () {
      if (step < 4) { goStep(step + 1); return; }
      render();
      $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (!unlocked) toast('무료 진단이 끝났습니다. 처방전은 결제 후 열립니다.');
    });
    $$('.diag-step').forEach(function (s) {
      s.addEventListener('click', function () { goStep(Number(s.getAttribute('data-step'))); });
    });

    $$('#side-types .chip').forEach(function (c) {
      c.addEventListener('click', function () {
        state.sideType = c.getAttribute('data-side');
        $$('#side-types .chip').forEach(function (x) { x.classList.toggle('on', x === c); });
        toggleSideFields();
        scheduleLive();
      });
    });

    $$('[data-open-pay]').forEach(function (b) {
      b.addEventListener('click', function () { openPay(b.getAttribute('data-open-pay')); });
    });
    $$('[data-scroll]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-scroll') === 'couple') {
          var el = $('#couple');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else { openPay('single'); }
      });
    });
    $$('.plan-opt').forEach(function (o) {
      o.addEventListener('click', function () {
        payPlan = o.getAttribute('data-plan');
        $$('.plan-opt').forEach(function (x) { x.classList.toggle('on', x === o); });
        updatePayButton();
      });
    });
    $$('.pay-method').forEach(function (m) {
      m.addEventListener('click', function () {
        $$('.pay-method').forEach(function (x) { x.classList.toggle('on', x === m); });
      });
    });
    $('#pay-close').addEventListener('click', closePay);
    $('#pay-modal').addEventListener('click', function (e) { if (e.target === $('#pay-modal')) closePay(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('#pay-modal').classList.contains('show')) closePay();
    });

    $('#pay-submit').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      var label = btn.textContent;
      btn.textContent = '승인 중…';
      setTimeout(function () {
        btn.disabled = false;
        btn.textContent = label;
        setUnlocked(true);
        closePay();
        toast(payPlan === 'monthly' ? '구독이 시작되었습니다. (시험 결제 · 실제 청구 없음)' : '리포트가 열렸습니다. (시험 결제 · 실제 청구 없음)');
        buildPrint();
      }, 900);
    });

    $('#btn-sample').addEventListener('click', fillSample);
    $('#wf-pension').addEventListener('input', renderWhatIf);
    $('#wf-hometown').addEventListener('input', renderWhatIf);
    $('#btn-print').addEventListener('click', function () {
      buildPrint();
      setTimeout(function () { window.print(); }, 120);
    });
    $('#btn-couple-run').addEventListener('click', function () {
      if (!state.couple.grossSalary) { toast('배우자 총급여를 먼저 넣어 주세요.'); return; }
      renderCouple();
      render();
      toast('배분 비교를 마쳤습니다. 결과 카드에서 확인하세요.');
    });

    $$('.faq-q').forEach(function (q) {
      q.addEventListener('click', function () {
        var item = q.parentElement;
        var ans = $('.faq-a', item);
        var open = item.classList.toggle('open');
        ans.style.maxHeight = open ? ans.scrollHeight + 'px' : '0px';
      });
    });

    live();
    if (/[?&]sample=1/.test(location.search)) { fillSample(); }
  });
})();
