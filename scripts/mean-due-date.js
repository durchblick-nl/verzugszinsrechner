/**
 * UI controller for the weighted mean due date calculator.
 */

let meanDueDateLastResult = null;
let claimRowCounter = 0;

const meanDueDateTexts = {
    de: {
        claim: 'Forderung', amount: 'Betrag', startDate: 'Zinsbeginn', remove: 'Forderung entfernen',
        minClaims: 'Bitte erfassen Sie mindestens zwei vollständige Forderungen.',
        invalidAmount: 'Alle Beträge müssen grösser als null sein.',
        invalidDate: 'Bitte geben Sie für jede Forderung einen gültigen Zinsbeginn ein.',
        invalidEnd: 'Der Zinsbeginn jeder Forderung muss vor dem Berechnungsdatum liegen.',
        invalidRate: 'Der Zinssatz muss zwischen 0 und 100% liegen.',
        totalPrincipal: 'Gesamtkapital', meanDate: 'Gewichteter mittlerer Verfall',
        exactInterest: 'Exakte Summe der Einzelzinsen', meanInterest: 'Zins ab mittlerem Verfall',
        difference: 'Differenz durch Vereinfachung und Rundung', exactTotal: 'Gesamtforderung (exakt)',
        details: 'Nachvollziehbarer Rechenweg', position: 'Pos.', days: 'Tage', dayUnit: 'Tage', interest: 'Einzelzins',
        weightedFormula: 'Gewichteter Tagesabstand', rounded: 'auf den nächsten Kalendertag gerundet',
        comparisonExact: 'Kontrollrechnung', comparisonMean: 'Vereinfachte Rechnung',
        formulaExact: 'Summe der separat mit Actual/Actual berechneten Einzelzinsen',
        formulaMean: 'Gesamtkapital × Zinssatz × Actual/Actual-Jahresbruchteil ab mittlerem Verfall',
        calculateFirst: 'Bitte führen Sie zuerst eine Berechnung durch.'
    },
    fr: {
        claim: 'Créance', amount: 'Montant', startDate: 'Début des intérêts', remove: 'Supprimer la créance',
        minClaims: 'Veuillez saisir au moins deux créances complètes.',
        invalidAmount: 'Tous les montants doivent être supérieurs à zéro.',
        invalidDate: 'Veuillez indiquer un début des intérêts valable pour chaque créance.',
        invalidEnd: 'Le début des intérêts de chaque créance doit précéder la date de calcul.',
        invalidRate: 'Le taux doit être compris entre 0 et 100%.',
        totalPrincipal: 'Capital total', meanDate: 'Échéance moyenne pondérée',
        exactInterest: 'Somme exacte des intérêts individuels', meanInterest: 'Intérêts dès l’échéance moyenne',
        difference: 'Écart dû à la simplification et à l’arrondi', exactTotal: 'Créance totale (exacte)',
        details: 'Calcul vérifiable', position: 'Pos.', days: 'Jours', dayUnit: 'jours', interest: 'Intérêt individuel',
        weightedFormula: 'Écart pondéré en jours', rounded: 'arrondi au jour civil le plus proche',
        comparisonExact: 'Calcul de contrôle', comparisonMean: 'Calcul simplifié',
        formulaExact: 'Somme des intérêts individuels calculés séparément selon Actual/Actual',
        formulaMean: 'Capital total × taux × fraction annuelle Actual/Actual dès l’échéance moyenne',
        calculateFirst: 'Veuillez d’abord effectuer un calcul.'
    }
};

function meanDueDateLang() {
    return document.documentElement.lang === 'fr' ? 'fr' : 'de';
}

function parseLocalDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return date;
}

function formatLocalDate(date, lang = meanDueDateLang()) {
    return date.toLocaleDateString(lang === 'fr' ? 'fr-CH' : 'de-CH', {
        day: '2-digit', month: '2-digit', year: 'numeric'
    });
}

function formatInputDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createClaimRow(values = {}) {
    const lang = meanDueDateLang();
    const texts = meanDueDateTexts[lang];
    const rowId = ++claimRowCounter;
    const row = document.createElement('div');
    row.className = 'claim-row';
    row.dataset.rowId = rowId;
    row.innerHTML = `
        <div class="claim-index" aria-hidden="true">${rowId}</div>
        <div class="claim-field claim-amount-field">
            <label for="claimAmount${rowId}">${texts.amount} (CHF)</label>
            <div class="currency-input-wrapper compact">
                <input type="text" id="claimAmount${rowId}" class="claim-amount" inputmode="decimal"
                       placeholder="1'000.00" value="${values.amount || ''}" required>
            </div>
        </div>
        <div class="claim-field">
            <label for="claimDate${rowId}">${texts.startDate}</label>
            <input type="date" id="claimDate${rowId}" class="claim-date" value="${values.date || ''}" required>
        </div>
        <button type="button" class="remove-claim" aria-label="${texts.remove}" title="${texts.remove}">
            <i class="fas fa-trash" aria-hidden="true"></i>
        </button>`;
    row.querySelector('.remove-claim').addEventListener('click', () => {
        if (document.querySelectorAll('.claim-row').length > 2) {
            row.remove();
            renumberClaimRows();
        }
    });
    document.getElementById('claimRows').appendChild(row);
    renumberClaimRows();
}

function renumberClaimRows() {
    document.querySelectorAll('.claim-row').forEach((row, index) => {
        row.querySelector('.claim-index').textContent = index + 1;
    });
    updateRemoveButtons();
}

function updateRemoveButtons() {
    const rows = document.querySelectorAll('.claim-row');
    rows.forEach(row => {
        row.querySelector('.remove-claim').disabled = rows.length <= 2;
    });
}

function toggleMeanCustomRate() {
    const custom = document.getElementById('meanRateType').value === 'custom';
    document.getElementById('meanCustomRateGroup').hidden = !custom;
    document.getElementById('meanCustomRate').required = custom;
}

function collectMeanDueDateInput() {
    const texts = meanDueDateTexts[meanDueDateLang()];
    const endDate = parseLocalDate(document.getElementById('meanEndDate').value);
    const rows = [...document.querySelectorAll('.claim-row')];
    if (!endDate || rows.length < 2) throw new Error(texts.minClaims);

    const claims = rows.map(row => ({
        amount: parseSwissNumber(row.querySelector('.claim-amount').value),
        startDate: parseLocalDate(row.querySelector('.claim-date').value)
    }));
    if (claims.some(claim => !Number.isFinite(claim.amount) || claim.amount <= 0)) throw new Error(texts.invalidAmount);
    if (claims.some(claim => !claim.startDate)) throw new Error(texts.invalidDate);
    if (claims.some(claim => claim.startDate >= endDate)) throw new Error(texts.invalidEnd);

    const rateType = document.getElementById('meanRateType').value;
    const interestRate = rateType === 'custom'
        ? Number(document.getElementById('meanCustomRate').value)
        : 5;
    if (!Number.isFinite(interestRate) || interestRate < 0 || interestRate > 100) throw new Error(texts.invalidRate);
    return { claims, endDate, interestRate };
}

function displayMeanDueDateResult(result) {
    const lang = meanDueDateLang();
    const texts = meanDueDateTexts[lang];
    const resultDiv = document.getElementById('meanResult');
    const offset = formatNumber(result.weightedDayOffset, 4);
    const expression = result.claims.map(item =>
        `${formatCHF(item.amount)} × ${daysBetweenCalendarDates(result.referenceDate, item.startDate)}`
    ).join(' + ');

    resultDiv.querySelector('.result-summary').innerHTML = `
        <h2>${texts.meanDate}: ${formatLocalDate(result.meanDate, lang)}</h2>
        <div class="result-grid">
            <div class="result-row"><span class="result-label">${texts.totalPrincipal}</span><span class="result-value">${formatCHF(result.totalPrincipal)}</span></div>
            <div class="result-row"><span class="result-label">${texts.exactInterest}</span><span class="result-value">${formatCHF(result.exactInterest)}</span></div>
            <div class="result-row"><span class="result-label">${texts.meanInterest}</span><span class="result-value">${formatCHF(result.meanInterest)}</span></div>
            <div class="result-row highlight"><span class="result-label">${texts.difference}</span><span class="result-value">${formatCHF(result.difference)}</span></div>
            <div class="result-row total"><span class="result-label">${texts.exactTotal}</span><span class="result-value">${formatCHF(result.exactTotal)}</span></div>
        </div>`;

    resultDiv.querySelector('.calculation-proof').innerHTML = `
        <h3>${texts.details}</h3>
        <div class="formula-box">
            <strong>${texts.weightedFormula}</strong>
            <code>(${expression}) ÷ ${formatCHF(result.totalPrincipal)} = ${offset} ${texts.dayUnit}</code>
            <span>${formatNumber(result.weightedDayOffset, 4)} → ${result.roundedDayOffset} (${texts.rounded})</span>
        </div>
        <div class="table-scroll">
            <table class="claim-result-table">
                <thead><tr><th>${texts.position}</th><th>${texts.amount}</th><th>${texts.startDate}</th><th>${texts.days}</th><th>${texts.interest}</th></tr></thead>
                <tbody>${result.claims.map(item => `
                    <tr><td>${item.index}</td><td>${formatCHF(item.amount)}</td><td>${formatLocalDate(item.startDate, lang)}</td><td>${item.days}</td><td>${formatCHF(item.interest)}</td></tr>`).join('')}</tbody>
                <tfoot><tr><th colspan="4">${texts.comparisonExact}</th><th>${formatCHF(result.exactInterest)}</th></tr></tfoot>
            </table>
        </div>
        <div class="comparison-grid">
            <div><strong>${texts.comparisonExact}</strong><span>${texts.formulaExact}</span><b>${formatCHF(result.exactInterest)}</b></div>
            <div><strong>${texts.comparisonMean}</strong><span>${texts.formulaMean}</span><b>${formatCHF(result.meanInterest)}</b></div>
        </div>`;

    resultDiv.hidden = false;
    resultDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function continueWithMeanDate() {
    if (!meanDueDateLastResult) return;
    const result = meanDueDateLastResult;
    const formatDate = date => `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
    const lang = meanDueDateLang();
    const url = new URL(lang === 'fr' ? '../fr/' : '../de/', window.location.href);
    url.searchParams.set('p', result.totalPrincipal);
    url.searchParams.set('s', formatDate(result.meanDate));
    url.searchParams.set('e', formatDate(result.endDate));
    url.searchParams.set('r', result.interestRate);
    window.location.href = url.toString();
}

function exportMeanDueDatePDF() {
    if (!meanDueDateLastResult) {
        alert(meanDueDateTexts[meanDueDateLang()].calculateFirst);
        return;
    }
    MeanDueDatePdfExport.generatePDF(meanDueDateLastResult, meanDueDateLang());
}

document.addEventListener('DOMContentLoaded', () => {
    const today = new Date();
    document.getElementById('meanEndDate').value = formatInputDate(today);
    createClaimRow();
    createClaimRow();
    document.getElementById('addClaim').addEventListener('click', () => createClaimRow());
    document.getElementById('meanRateType').addEventListener('change', toggleMeanCustomRate);
    document.getElementById('meanDueDateForm').addEventListener('submit', event => {
        event.preventDefault();
        try {
            const input = collectMeanDueDateInput();
            const result = calculateMeanDueDate(input.claims, input.endDate, input.interestRate);
            if (result.error) throw new Error(result.error);
            meanDueDateLastResult = result;
            displayMeanDueDateResult(result);
        } catch (error) {
            alert(error.message);
        }
    });
});
