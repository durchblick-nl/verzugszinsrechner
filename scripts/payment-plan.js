let paymentCalculatorLastResult = null;
let paymentRowCounter = 0;

const paymentTexts = {
    de: {
        payment: 'Teilzahlung', amount: 'Betrag', date: 'Zahlungsdatum', remove: 'Teilzahlung entfernen',
        invalid: 'Bitte prüfen Sie Beträge und Daten. Zahlungen müssen zwischen Zinsbeginn und Berechnungsdatum liegen.',
        outstanding: 'Offener Gesamtbetrag', principal: 'Offenes Kapital', interest: 'Offene Zinsen', costs: 'Offene Kosten',
        paid: 'Erfasste Zahlungen', accrued: 'Aufgelaufene Zinsen', overpayment: 'Nicht angerechneter Überschuss',
        installment: 'Monatsrate', installments: 'Anzahl Raten', finalDate: 'Voraussichtlich bezahlt am',
        details: 'Vollständiges Buchungsjournal', period: 'Zinsperiode', days: 'Tage', opening: 'Kapital zu Periodenbeginn',
        periodInterest: 'Neuer Zins', appliedCosts: 'auf Kosten', appliedInterest: 'auf Zinsen', appliedPrincipal: 'auf Kapital', balance: 'Restsaldo',
        finalPeriod: 'Schlussperiode ohne Zahlung', actual: 'Tatsächliche Teilzahlungen', plan: 'Ratenprognose', calculateFirst: 'Bitte zuerst berechnen.',
        method: 'Actual/Actual, kein Zinseszins', formula: 'Periodenzins = offenes Kapital × Zinssatz × tatsächlicher Jahresbruchteil'
    },
    fr: {
        payment: 'Paiement partiel', amount: 'Montant', date: 'Date du paiement', remove: 'Supprimer le paiement',
        invalid: 'Veuillez vérifier les montants et les dates. Les paiements doivent se situer entre le début des intérêts et la date de calcul.',
        outstanding: 'Solde total', principal: 'Capital restant', interest: 'Intérêts restants', costs: 'Frais restants',
        paid: 'Paiements saisis', accrued: 'Intérêts courus', overpayment: 'Excédent non imputé',
        installment: 'Mensualité', installments: 'Nombre de mensualités', finalDate: 'Paiement prévu le',
        details: 'Journal complet des imputations', period: 'Période d’intérêts', days: 'Jours', opening: 'Capital au début',
        periodInterest: 'Nouvel intérêt', appliedCosts: 'sur frais', appliedInterest: 'sur intérêts', appliedPrincipal: 'sur capital', balance: 'Solde',
        finalPeriod: 'Période finale sans paiement', actual: 'Paiements effectifs', plan: 'Prévision de mensualités', calculateFirst: 'Veuillez d’abord calculer.',
        method: 'Actual/Actual, aucun intérêt composé', formula: 'Intérêt de période = capital restant × taux × fraction annuelle réelle'
    }
};

const pcLang = () => document.documentElement.lang === 'fr' ? 'fr' : 'de';
function pcDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}
function pcDateText(date) { return date.toLocaleDateString(pcLang() === 'fr' ? 'fr-CH' : 'de-CH'); }
function pcInputDate(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }

function addPaymentRow() {
    const t = paymentTexts[pcLang()];
    const id = ++paymentRowCounter;
    const row = document.createElement('div');
    row.className = 'payment-row';
    row.innerHTML = `<span class="payment-index">${id}</span>
        <div class="form-group"><label for="paymentAmount${id}">${t.amount} (CHF)</label><input id="paymentAmount${id}" class="payment-amount" inputmode="decimal" placeholder="500.00" required></div>
        <div class="form-group"><label for="paymentDate${id}">${t.date}</label><input id="paymentDate${id}" class="payment-date" type="date" required></div>
        <button type="button" class="remove-payment" title="${t.remove}" aria-label="${t.remove}"><i class="fas fa-trash"></i></button>`;
    row.querySelector('button').addEventListener('click', () => { row.remove(); renumberPayments(); });
    document.getElementById('paymentRows').appendChild(row);
    renumberPayments();
}
function renumberPayments() {
    document.querySelectorAll('.payment-row').forEach((row, index) => row.querySelector('.payment-index').textContent = index + 1);
}
function setPaymentMode(mode) {
    document.getElementById('paymentMode').value = mode;
    document.querySelectorAll('.mode-button').forEach(button => {
        const active = button.dataset.mode === mode;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    document.getElementById('actualFields').hidden = mode !== 'actual';
    document.getElementById('planFields').hidden = mode !== 'plan';
    document.querySelectorAll('#actualFields input, #actualFields select, #actualFields button').forEach(control => {
        control.disabled = mode !== 'actual';
    });
    document.querySelectorAll('#planFields input, #planFields select, #planFields button').forEach(control => {
        control.disabled = mode !== 'plan';
    });
}
function setPlanType() {
    const type = document.getElementById('planType').value;
    document.getElementById('paymentAmountGroup').hidden = type !== 'payment';
    document.getElementById('installmentCountGroup').hidden = type !== 'duration';
}
function baseInput() {
    const principal = parseSwissNumber(document.getElementById('paymentPrincipal').value);
    const costs = parseSwissNumber(document.getElementById('paymentCosts').value || '0');
    const interestRate = Number(document.getElementById('paymentRate').value);
    const startDate = pcDate(document.getElementById('paymentStartDate').value);
    if (!Number.isFinite(principal) || principal <= 0 || !Number.isFinite(costs) || costs < 0 || !startDate || !Number.isFinite(interestRate)) throw new Error(paymentTexts[pcLang()].invalid);
    return { principal, costs, interestRate, startDate, allocationMode: document.getElementById('allocationMode').value };
}
function calculatePayments() {
    const mode = document.getElementById('paymentMode').value;
    const base = baseInput();
    let result;
    if (mode === 'actual') {
        const endDate = pcDate(document.getElementById('paymentEndDate').value);
        const payments = [...document.querySelectorAll('.payment-row')].map(row => ({
            amount: parseSwissNumber(row.querySelector('.payment-amount').value), date: pcDate(row.querySelector('.payment-date').value)
        }));
        if (!endDate || !payments.length) throw new Error(paymentTexts[pcLang()].invalid);
        result = calculatePaymentLedger({ ...base, endDate, payments });
    } else {
        const firstPaymentDate = pcDate(document.getElementById('firstPaymentDate').value);
        const planType = document.getElementById('planType').value;
        result = calculateInstallmentPlan({ ...base, firstPaymentDate, planType,
            paymentAmount: parseSwissNumber(document.getElementById('monthlyPayment').value),
            installmentCount: Number(document.getElementById('installmentCount').value) });
    }
    if (result.error) throw new Error(result.error);
    paymentCalculatorLastResult = result;
    showPaymentResult(result);
}
function showPaymentResult(result) {
    const t = paymentTexts[pcLang()];
    const isPlan = result.type === 'installment-plan';
    const outstandingPrincipal = isPlan ? 0 : result.outstandingPrincipal;
    const outstandingInterest = isPlan ? 0 : result.outstandingInterest;
    const outstandingCosts = isPlan ? 0 : result.outstandingCosts;
    const summary = isPlan
        ? [[t.installment, formatCHF(result.paymentAmount)], [t.installments, result.installmentCount], [t.finalDate, pcDateText(result.finalDate)], [t.accrued, formatCHF(result.totalInterestAccrued)], [t.paid, formatCHF(result.totalPayments)]]
        : [[t.outstanding, formatCHF(result.outstandingTotal)], [t.principal, formatCHF(outstandingPrincipal)], [t.interest, formatCHF(outstandingInterest)], [t.costs, formatCHF(outstandingCosts)], [t.accrued, formatCHF(result.totalInterestAccrued)], [t.paid, formatCHF(result.totalPayments)], [t.overpayment, formatCHF(result.totalOverpayment)]];
    document.getElementById('paymentResultSummary').innerHTML = `<h2>${isPlan ? t.plan : t.actual}</h2><div class="result-grid">${summary.map(([a,b], i) => `<div class="result-row ${i === 0 ? 'total' : ''}"><span class="result-label">${a}</span><span class="result-value">${b}</span></div>`).join('')}</div>`;
    const rows = result.entries.map(entry => `<tr><td>${entry.number}</td><td>${pcDateText(entry.periodStart)} – ${pcDateText(entry.paymentDate)}</td><td>${entry.days}</td><td>${formatCHF(entry.openingPrincipal)}</td><td>${formatCHF(entry.periodInterest)}</td><td>${formatCHF(entry.payment)}</td><td>${formatCHF(entry.allocatedCosts)}</td><td>${formatCHF(entry.allocatedInterest)}</td><td>${formatCHF(entry.allocatedPrincipal)}</td><td>${formatCHF(entry.closingBalance)}</td></tr>`).join('');
    const final = !isPlan && result.finalPeriod.days ? `<p class="final-period"><strong>${t.finalPeriod}:</strong> ${pcDateText(result.finalPeriod.startDate)} – ${pcDateText(result.finalPeriod.endDate)}, ${result.finalPeriod.days} ${t.days.toLowerCase()}, ${formatCHF(result.finalPeriod.openingPrincipal)} × ${result.interestRate}% × Actual/Actual = ${formatCHF(result.finalPeriod.interest)}</p>` : '';
    const rounding = pcLang() === 'fr' ? 'Chaque intérêt de période et chaque imputation sont arrondis au centime.' : 'Jeder Periodenzins und jede Anrechnung wird auf Rappen gerundet.';
    document.getElementById('paymentLedger').innerHTML = `<h3>${t.details}</h3><div class="formula-box"><strong>${t.method}</strong><code>${t.formula.replace('Zinssatz', `${result.interestRate}%`).replace('taux', `${result.interestRate}%`)}</code><span>${rounding}</span><span>${result.allocationMode === 'principal-first' ? `${t.appliedPrincipal} → ${t.appliedCosts} → ${t.appliedInterest}` : `${t.appliedCosts} → ${t.appliedInterest} → ${t.appliedPrincipal}`}</span></div><div class="table-scroll"><table class="payment-ledger-table"><thead><tr><th>#</th><th>${t.period}</th><th>${t.days}</th><th>${t.opening}</th><th>${t.periodInterest}</th><th>${t.payment}</th><th>${t.appliedCosts}</th><th>${t.appliedInterest}</th><th>${t.appliedPrincipal}</th><th>${t.balance}</th></tr></thead><tbody>${rows}</tbody></table></div>${final}`;
    const resultBox = document.getElementById('paymentResult');
    resultBox.hidden = false;
    resultBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function exportPaymentPDF() {
    if (!paymentCalculatorLastResult) return alert(paymentTexts[pcLang()].calculateFirst);
    PaymentPlanPdfExport.generatePDF(paymentCalculatorLastResult, pcLang());
}
document.addEventListener('DOMContentLoaded', () => {
    const today = new Date();
    document.getElementById('paymentEndDate').value = pcInputDate(today);
    document.getElementById('firstPaymentDate').value = pcInputDate(addMonthsClamped(today, 1));
    addPaymentRow();
    document.getElementById('addPayment').addEventListener('click', addPaymentRow);
    document.querySelectorAll('.mode-button').forEach(button => button.addEventListener('click', () => setPaymentMode(button.dataset.mode)));
    document.getElementById('planType').addEventListener('change', setPlanType);
    document.getElementById('paymentCalculatorForm').addEventListener('submit', event => {
        event.preventDefault();
        try { calculatePayments(); } catch (error) { alert(paymentTexts[pcLang()].invalid + '\n\n' + error.message); }
    });
    setPaymentMode('actual');
    setPlanType();
});
