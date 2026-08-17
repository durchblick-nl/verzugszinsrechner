/**
 * Verzugszinsrechner - Calculation Functions
 * Swiss default interest calculations according to OR Art. 104-106
 */

/**
 * Calculate default interest (Verzugszins)
 * @param {number} principal - The principal amount (Kapital)
 * @param {Date} startDate - Start date of default (Verzugsbeginn)
 * @param {Date} endDate - End date for calculation
 * @param {number} interestRate - Annual interest rate (default 5% per OR Art. 104)
 * @returns {Object} Calculation result with details
 */
function calculateDefaultInterest(principal, startDate, endDate, interestRate = 5) {
    // Validate inputs
    if (principal <= 0) {
        return { error: 'Principal must be positive' };
    }
    if (startDate >= endDate) {
        return { error: 'End date must be after start date' };
    }

    // Calculate days
    const totalDays = daysBetweenCalendarDates(startDate, endDate);

    // Calculate interest using actual/actual day count:
    // each day accrues 1 / days-in-that-calendar-year of the annual rate.
    const interest = principal * (interestRate / 100) * calculateActualActualYearFraction(startDate, endDate);

    // Round to 2 decimal places (Rappen)
    const roundedInterest = Math.round(interest * 100) / 100;
    const total = Math.round((principal + roundedInterest) * 100) / 100;

    return {
        principal: principal,
        startDate: startDate,
        endDate: endDate,
        days: totalDays,
        interestRate: interestRate,
        interest: roundedInterest,
        total: total,
        method: 'actual/actual'
    };
}

function calculateActualActualYearFraction(startDate, endDate) {
    let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    let yearFraction = 0;

    while (cursor < end) {
        const nextYear = new Date(cursor.getFullYear() + 1, 0, 1);
        const periodEnd = nextYear < end ? nextYear : end;
        const days = daysBetweenCalendarDates(cursor, periodEnd);
        yearFraction += days / daysInYear(cursor.getFullYear());
        cursor = periodEnd;
    }

    return yearFraction;
}

function daysInYear(year) {
    return new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
}

function daysBetweenCalendarDates(startDate, endDate) {
    const startUtc = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const endUtc = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    return Math.floor((endUtc - startUtc) / (24 * 60 * 60 * 1000));
}

function addCalendarDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Calculate a weighted mean due date and compare it with the exact interest
 * obtained by calculating every claim separately.
 *
 * The date is weighted by claim amount. This matches the approach described
 * by the Federal Supreme Court for varying periodic losses (BGE 131 III 12,
 * E. 9.5). The interest comparison uses this calculator's Actual/Actual method.
 */
function calculateMeanDueDate(claims, endDate, interestRate = 5) {
    if (!Array.isArray(claims) || claims.length < 2) {
        return { error: 'At least two claims are required' };
    }
    if (!(endDate instanceof Date) || Number.isNaN(endDate.getTime())) {
        return { error: 'A valid calculation date is required' };
    }
    if (!Number.isFinite(interestRate) || interestRate < 0) {
        return { error: 'Interest rate must be zero or positive' };
    }

    const normalizedClaims = [];
    for (const claim of claims) {
        const amount = Number(claim.amount);
        const startDate = claim.startDate;
        if (!Number.isFinite(amount) || amount <= 0) {
            return { error: 'Every claim amount must be positive' };
        }
        if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) {
            return { error: 'Every claim needs a valid start date' };
        }
        if (startDate >= endDate) {
            return { error: 'Every claim start date must be before the calculation date' };
        }
        normalizedClaims.push({ amount, startDate });
    }

    const referenceDate = normalizedClaims.reduce((earliest, claim) =>
        claim.startDate < earliest ? claim.startDate : earliest,
    normalizedClaims[0].startDate);
    const totalPrincipal = normalizedClaims.reduce((sum, claim) => sum + claim.amount, 0);
    const weightedDayOffset = normalizedClaims.reduce((sum, claim) =>
        sum + claim.amount * daysBetweenCalendarDates(referenceDate, claim.startDate), 0
    ) / totalPrincipal;
    const roundedDayOffset = Math.round(weightedDayOffset);
    const meanDate = addCalendarDays(referenceDate, roundedDayOffset);

    const items = normalizedClaims.map((claim, index) => {
        const calculation = calculateDefaultInterest(
            claim.amount,
            claim.startDate,
            endDate,
            interestRate
        );
        return {
            index: index + 1,
            amount: claim.amount,
            startDate: claim.startDate,
            days: calculation.days,
            interest: calculation.interest
        };
    });

    const exactInterest = Math.round(items.reduce((sum, item) => sum + item.interest, 0) * 100) / 100;
    const meanCalculation = calculateDefaultInterest(totalPrincipal, meanDate, endDate, interestRate);
    const difference = Math.round((meanCalculation.interest - exactInterest) * 100) / 100;

    return {
        claims: items,
        totalPrincipal: Math.round(totalPrincipal * 100) / 100,
        referenceDate,
        weightedDayOffset,
        roundedDayOffset,
        meanDate,
        endDate,
        interestRate,
        exactInterest,
        meanInterest: meanCalculation.interest,
        difference,
        exactTotal: Math.round((totalPrincipal + exactInterest) * 100) / 100,
        meanTotal: meanCalculation.total,
        method: 'amount-weighted-calendar-days/actual-actual-interest'
    };
}

/**
 * Calculate compound interest with annual compounding
 * For cases where interest on interest is claimed (Zinseszins)
 * Note: In Swiss law, compound interest is generally not allowed (OR Art. 105 Abs. 3)
 * except in specific cases (e.g., current account agreements)
 */
function calculateCompoundInterest(principal, startDate, endDate, interestRate = 5) {
    if (principal <= 0) {
        return { error: 'Principal must be positive' };
    }
    if (startDate >= endDate) {
        return { error: 'End date must be after start date' };
    }

    const totalDays = daysBetweenCalendarDates(startDate, endDate);
    const years = totalDays / 365;

    // Compound interest formula: A = P(1 + r)^t
    const total = principal * Math.pow(1 + interestRate / 100, years);
    const interest = total - principal;

    return {
        principal: principal,
        startDate: startDate,
        endDate: endDate,
        days: totalDays,
        years: Math.round(years * 100) / 100,
        interestRate: interestRate,
        interest: Math.round(interest * 100) / 100,
        total: Math.round(total * 100) / 100,
        method: 'compound (annual)'
    };
}

/**
 * Format currency in Swiss Francs
 */
function formatCHF(amount) {
    return new Intl.NumberFormat('de-CH', {
        style: 'currency',
        currency: 'CHF',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
}

/**
 * Format number with Swiss formatting
 */
function formatNumber(num, decimals = 2) {
    return new Intl.NumberFormat('de-CH', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    }).format(num);
}

/**
 * Parse Swiss formatted number string to number
 * Handles various apostrophe characters used as thousands separators
 */
function parseSwissNumber(str) {
    if (typeof str !== 'string') return str;
    // Remove all types of apostrophes, quotes, and spaces used as thousands separators
    // Then replace comma with dot for decimal
    return parseFloat(str.replace(/[''\u2019\u2018\u02BC\s]/g, '').replace(',', '.'));
}

// Export for Node.js testing
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        calculateDefaultInterest,
        calculateCompoundInterest,
        calculateActualActualYearFraction,
        daysBetweenCalendarDates,
        addCalendarDays,
        calculateMeanDueDate,
        formatCHF,
        formatNumber,
        parseSwissNumber
    };
}
