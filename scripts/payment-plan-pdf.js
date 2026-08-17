const PaymentPlanPdfExport = {
    generatePDF(data, lang = 'de') {
        const { jsPDF } = window.jspdf || window;
        const doc = new jsPDF({ orientation: 'landscape' });
        const fr = lang === 'fr';
        const title = fr ? 'Paiements partiels et plan de mensualités' : 'Teilzahlungen und Ratenplan';
        const blue = [19, 117, 188];
        doc.setFillColor(...blue); doc.rect(0, 0, 297, 28, 'F');
        doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(title, 14, 13);
        doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.text(`verzugszinsrechner.ch | ${new Date().toLocaleDateString(fr ? 'fr-CH' : 'de-CH')}`, 283, 13, { align: 'right' });
        let y = 38;
        const isPlan = data.type === 'installment-plan';
        const summary = isPlan ? [
            [fr ? 'Mensualité' : 'Monatsrate', this.chf(data.paymentAmount)], [fr ? 'Nombre de mensualités' : 'Anzahl Raten', String(data.installmentCount)],
            [fr ? 'Dernier paiement' : 'Letzte Zahlung', this.date(data.finalDate, lang)], [fr ? 'Intérêts courus' : 'Aufgelaufene Zinsen', this.chf(data.totalInterestAccrued)]
        ] : [[fr ? 'Solde total' : 'Offener Gesamtbetrag', this.chf(data.outstandingTotal)], [fr ? 'Capital restant' : 'Offenes Kapital', this.chf(data.outstandingPrincipal)], [fr ? 'Intérêts restants' : 'Offene Zinsen', this.chf(data.outstandingInterest)], [fr ? 'Frais restants' : 'Offene Kosten', this.chf(data.outstandingCosts)]];
        summary.forEach(([label, value], i) => { const x = 14 + (i % 4) * 70; doc.setTextColor(70); doc.setFontSize(8); doc.text(label, x, y); doc.setTextColor(...blue); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(value, x, y + 6); doc.setFont('helvetica', 'normal'); });
        y += 20;
        const heads = ['#', fr ? 'Période' : 'Periode', fr ? 'Jours' : 'Tage', fr ? 'Capital début' : 'Kapital Beginn', fr ? 'Nouvel intérêt' : 'Neuer Zins', fr ? 'Paiement' : 'Zahlung', fr ? 'Frais' : 'Kosten', fr ? 'Intérêts' : 'Zinsen', fr ? 'Capital' : 'Kapital', fr ? 'Solde' : 'Saldo'];
        const xs = [12, 22, 92, 125, 155, 183, 207, 230, 255, 285];
        const header = () => { doc.setFillColor(235, 242, 247); doc.rect(9, y - 5, 279, 8, 'F'); doc.setTextColor(25); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); heads.forEach((h,i) => doc.text(h, xs[i], y, i > 1 ? { align: 'right' } : undefined)); y += 7; doc.setFont('helvetica', 'normal'); };
        header();
        data.entries.forEach(entry => {
            if (y > 190) { doc.addPage(); y = 18; header(); }
            const cells = [entry.number, `${this.date(entry.periodStart, lang)}-${this.date(entry.paymentDate, lang)}`, entry.days, this.chf(entry.openingPrincipal), this.chf(entry.periodInterest), this.chf(entry.payment), this.chf(entry.allocatedCosts), this.chf(entry.allocatedInterest), this.chf(entry.allocatedPrincipal), this.chf(entry.closingBalance)];
            doc.setFontSize(6.5); doc.setTextColor(45); cells.forEach((cell,i) => doc.text(String(cell), xs[i], y, i > 1 ? { align: 'right' } : undefined)); y += 6;
        });
        if (y > 168) { doc.addPage(); y = 18; }
        doc.setFillColor(247, 248, 249); doc.rect(9, y, 279, 25, 'F'); doc.setTextColor(45); doc.setFontSize(7.5);
        const rule = data.allocationMode === 'principal-first' ? (fr ? 'Convention choisie: capital, puis frais, puis intérêts.' : 'Gewählte Vereinbarung: Kapital, dann Kosten, dann Zinsen.') : (fr ? 'Hypothèse standard: frais, intérêts échus, puis capital.' : 'Standardannahme: Kosten, fällige Zinsen, dann Kapital.');
        doc.text(rule, 14, y + 8); doc.text(fr ? 'Actual/Actual; capital restant; aucun intérêt composé; arrondi au centime par période.' : 'Actual/Actual; offenes Kapital; kein Zinseszins; Rundung je Periode auf Rappen.', 14, y + 15);
        doc.text(fr ? 'Bases: art. 85-87 CO; ATF 133 III 598; estimation sans conseil juridique.' : 'Grundlagen: OR Art. 85-87; BGE 133 III 598; unverbindliche Schätzung, keine Rechtsberatung.', 14, y + 21);
        const pages = doc.getNumberOfPages(); for (let p = 1; p <= pages; p++) { doc.setPage(p); doc.setFontSize(6.5); doc.setTextColor(100); doc.text(`${p}/${pages}`, 286, 205, { align: 'right' }); }
        doc.save(`${fr ? 'Paiements_partiels' : 'Teilzahlungen'}_${new Date().toISOString().slice(0,10)}.pdf`);
    },
    chf(value) { return `CHF ${Number(value).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; },
    date(value, lang) { return value.toLocaleDateString(lang === 'fr' ? 'fr-CH' : 'de-CH'); }
};
