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

function roundCHF(amount) {
    return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function addMonthsClamped(date, months) {
    const targetYear = date.getFullYear();
    const targetMonth = date.getMonth() + months;
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    return new Date(targetYear, targetMonth, Math.min(date.getDate(), lastDay));
}

function allocatePayment(balance, paymentAmount, allocationMode = 'costs-interest-principal') {
    const order = allocationMode === 'principal-first'
        ? ['principal', 'costs', 'interest']
        : ['costs', 'interest', 'principal'];
    const allocated = { costs: 0, interest: 0, principal: 0 };
    let remainingPayment = roundCHF(paymentAmount);

    for (const bucket of order) {
        const amount = Math.min(remainingPayment, balance[bucket]);
        allocated[bucket] = roundCHF(amount);
        balance[bucket] = roundCHF(balance[bucket] - allocated[bucket]);
        remainingPayment = roundCHF(remainingPayment - allocated[bucket]);
    }

    return {
        allocatedCosts: allocated.costs,
        allocatedInterest: allocated.interest,
        allocatedPrincipal: allocated.principal,
        overpayment: remainingPayment
    };
}

function accrueInterest(principal, startDate, endDate, interestRate) {
    if (principal <= 0 || startDate >= endDate) return { days: 0, interest: 0 };
    const result = calculateDefaultInterest(principal, startDate, endDate, interestRate);
    return { days: result.days, interest: result.interest };
}

function validatePaymentCalculationInput(input) {
    if (!input || !Number.isFinite(input.principal) || input.principal <= 0) return 'Principal must be positive';
    if (!(input.startDate instanceof Date) || Number.isNaN(input.startDate.getTime())) return 'A valid start date is required';
    if (!Number.isFinite(input.interestRate) || input.interestRate < 0 || input.interestRate > 100) return 'Interest rate must be between 0 and 100';
    if (!Number.isFinite(input.costs) || input.costs < 0) return 'Costs must be zero or positive';
    if (!['costs-interest-principal', 'principal-first'].includes(input.allocationMode)) return 'Invalid allocation mode';
    return null;
}

/**
 * Book actual partial payments against costs, accrued interest and principal.
 * The default order models Art. 85 OR. The alternative capital-first model is
 * provided for an agreement or disputed ancillary claims (BGE 133 III 598).
 */
function calculatePaymentLedger(input) {
    const validationError = validatePaymentCalculationInput(input);
    if (validationError) return { error: validationError };
    if (!(input.endDate instanceof Date) || Number.isNaN(input.endDate.getTime()) || input.endDate < input.startDate) {
        return { error: 'Calculation date must be on or after the start date' };
    }
    if (!Array.isArray(input.payments)) return { error: 'Payments must be an array' };

    const payments = input.payments.map((payment, index) => ({
        index: index + 1,
        amount: Number(payment.amount),
        date: payment.date
    }));
    for (const payment of payments) {
        if (!Number.isFinite(payment.amount) || payment.amount <= 0) return { error: 'Every payment must be positive' };
        if (!(payment.date instanceof Date) || Number.isNaN(payment.date.getTime())) return { error: 'Every payment needs a valid date' };
        if (payment.date < input.startDate || payment.date > input.endDate) return { error: 'Payment dates must lie within the calculation period' };
    }
    payments.sort((a, b) => a.date - b.date || a.index - b.index);

    const balance = {
        principal: roundCHF(input.principal),
        interest: 0,
        costs: roundCHF(input.costs)
    };
    const entries = [];
    let cursor = input.startDate;
    let totalInterestAccrued = 0;
    let totalPayments = 0;
    let totalOverpayment = 0;

    for (const payment of payments) {
        const openingPrincipal = balance.principal;
        const period = accrueInterest(balance.principal, cursor, payment.date, input.interestRate);
        balance.interest = roundCHF(balance.interest + period.interest);
        totalInterestAccrued = roundCHF(totalInterestAccrued + period.interest);
        const dueBeforePayment = roundCHF(balance.principal + balance.interest + balance.costs);
        const allocation = allocatePayment(balance, payment.amount, input.allocationMode);
        totalPayments = roundCHF(totalPayments + payment.amount);
        totalOverpayment = roundCHF(totalOverpayment + allocation.overpayment);

        entries.push({
            number: entries.length + 1,
            periodStart: cursor,
            paymentDate: payment.date,
            days: period.days,
            openingPrincipal,
            periodInterest: period.interest,
            dueBeforePayment,
            payment: roundCHF(payment.amount),
            ...allocation,
            closingCosts: balance.costs,
            closingInterest: balance.interest,
            closingPrincipal: balance.principal,
            closingBalance: roundCHF(balance.costs + balance.interest + balance.principal)
        });
        cursor = payment.date;
    }

    const finalPeriod = accrueInterest(balance.principal, cursor, input.endDate, input.interestRate);
    balance.interest = roundCHF(balance.interest + finalPeriod.interest);
    totalInterestAccrued = roundCHF(totalInterestAccrued + finalPeriod.interest);

    return {
        type: 'payment-ledger',
        principal: roundCHF(input.principal),
        initialCosts: roundCHF(input.costs),
        startDate: input.startDate,
        endDate: input.endDate,
        interestRate: input.interestRate,
        allocationMode: input.allocationMode,
        entries,
        finalPeriod: {
            startDate: cursor,
            endDate: input.endDate,
            days: finalPeriod.days,
            openingPrincipal: balance.principal,
            interest: finalPeriod.interest
        },
        totalInterestAccrued,
        totalPayments,
        totalOverpayment,
        outstandingCosts: balance.costs,
        outstandingInterest: balance.interest,
        outstandingPrincipal: balance.principal,
        outstandingTotal: roundCHF(balance.costs + balance.interest + balance.principal),
        method: 'actual/actual-periodic-ledger'
    };
}

function simulateInstallments(input, paymentAmount, installmentLimit, stopWhenPaid) {
    const balance = {
        principal: roundCHF(input.principal),
        interest: 0,
        costs: roundCHF(input.costs)
    };
    const entries = [];
    let cursor = input.startDate;
    let totalInterestAccrued = 0;
    let totalPayments = 0;

    for (let index = 0; index < installmentLimit; index++) {
        const paymentDate = addMonthsClamped(input.firstPaymentDate, index);
        const openingPrincipal = balance.principal;
        const period = accrueInterest(balance.principal, cursor, paymentDate, input.interestRate);
        balance.interest = roundCHF(balance.interest + period.interest);
        totalInterestAccrued = roundCHF(totalInterestAccrued + period.interest);
        const dueBeforePayment = roundCHF(balance.principal + balance.interest + balance.costs);
        const actualPayment = roundCHF(Math.min(paymentAmount, dueBeforePayment));
        const allocation = allocatePayment(balance, actualPayment, input.allocationMode);
        totalPayments = roundCHF(totalPayments + actualPayment);

        entries.push({
            number: index + 1,
            periodStart: cursor,
            paymentDate,
            days: period.days,
            openingPrincipal,
            periodInterest: period.interest,
            dueBeforePayment,
            scheduledPayment: roundCHF(paymentAmount),
            payment: actualPayment,
            ...allocation,
            closingCosts: balance.costs,
            closingInterest: balance.interest,
            closingPrincipal: balance.principal,
            closingBalance: roundCHF(balance.costs + balance.interest + balance.principal)
        });
        cursor = paymentDate;

        if (entries[entries.length - 1].closingBalance <= 0) break;
        if (!stopWhenPaid && entries.length >= installmentLimit) break;
    }

    return {
        entries,
        balance,
        totalInterestAccrued,
        totalPayments,
        finalDate: entries.length ? entries[entries.length - 1].paymentDate : input.firstPaymentDate
    };
}

/**
 * Create a monthly installment forecast using the same allocation and
 * Actual/Actual rules as the payment ledger.
 */
function calculateInstallmentPlan(input) {
    const validationError = validatePaymentCalculationInput(input);
    if (validationError) return { error: validationError };
    if (!(input.firstPaymentDate instanceof Date) || Number.isNaN(input.firstPaymentDate.getTime()) || input.firstPaymentDate < input.startDate) {
        return { error: 'First installment date must be on or after the start date' };
    }
    if (!['payment', 'duration'].includes(input.planType)) return { error: 'Invalid plan type' };

    let paymentAmount;
    let installmentLimit;
    if (input.planType === 'payment') {
        paymentAmount = Number(input.paymentAmount);
        if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) return { error: 'Installment amount must be positive' };
        installmentLimit = 600;
    } else {
        installmentLimit = Number(input.installmentCount);
        if (!Number.isInteger(installmentLimit) || installmentLimit < 1 || installmentLimit > 600) {
            return { error: 'Installment count must be between 1 and 600' };
        }

        let low = 0;
        let high = roundCHF(input.principal + input.costs + input.principal * (input.interestRate / 100) * (installmentLimit / 12 + 2) + 100);
        while (simulateInstallments(input, high, installmentLimit, false).entries.at(-1).closingBalance > 0 && high < 1e12) {
            high *= 2;
        }
        for (let iteration = 0; iteration < 60; iteration++) {
            const middle = (low + high) / 2;
            const simulation = simulateInstallments(input, middle, installmentLimit, false);
            if (simulation.entries.at(-1).closingBalance > 0) low = middle;
            else high = middle;
        }
        paymentAmount = Math.ceil(high * 100) / 100;
    }

    const simulation = simulateInstallments(input, paymentAmount, installmentLimit, input.planType === 'payment');
    const finalBalance = simulation.entries.length ? simulation.entries.at(-1).closingBalance : Infinity;
    if (finalBalance > 0) {
        return {
            error: input.planType === 'payment'
                ? 'Installment is too low to repay the debt within 600 months'
                : 'The selected duration cannot repay the debt'
        };
    }

    return {
        type: 'installment-plan',
        planType: input.planType,
        principal: roundCHF(input.principal),
        initialCosts: roundCHF(input.costs),
        startDate: input.startDate,
        firstPaymentDate: input.firstPaymentDate,
        interestRate: input.interestRate,
        allocationMode: input.allocationMode,
        paymentAmount: roundCHF(paymentAmount),
        entries: simulation.entries,
        installmentCount: simulation.entries.length,
        finalDate: simulation.finalDate,
        totalInterestAccrued: simulation.totalInterestAccrued,
        totalPayments: simulation.totalPayments,
        outstandingTotal: finalBalance,
        method: 'monthly-actual/actual-installment-forecast'
    };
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
        addMonthsClamped,
        allocatePayment,
        calculatePaymentLedger,
        calculateInstallmentPlan,
        calculateMeanDueDate,
        formatCHF,
        formatNumber,
        parseSwissNumber
    };
}
