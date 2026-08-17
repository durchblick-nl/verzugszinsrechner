const MeanDueDatePdfExport = {
    generatePDF(data, lang = 'de') {
        if (typeof jspdf === 'undefined' && typeof jsPDF === 'undefined') {
            console.error('jsPDF not loaded');
            return;
        }
        const { jsPDF } = window.jspdf || window;
        const doc = new jsPDF();
        const t = this.texts(lang);
        const primary = [63, 96, 111];
        const accent = [204, 92, 83];
        let y = 0;

        doc.setFillColor(...primary);
        doc.rect(0, 0, 210, 30, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.text(t.title, 15, 14);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(t.subtitle, 15, 21);
        doc.text(`${t.created}: ${this.date(new Date(), lang)}`, 195, 14, { align: 'right' });
        y = 40;

        y = this.heading(doc, t.result, y, primary);
        const summary = [
            [t.total, this.chf(data.totalPrincipal)],
            [t.meanDate, this.date(data.meanDate, lang)],
            [t.rate, `${data.interestRate}% p.a.`],
            [t.endDate, this.date(data.endDate, lang)],
            [t.exactInterest, this.chf(data.exactInterest)],
            [t.meanInterest, this.chf(data.meanInterest)],
            [t.difference, this.chf(data.difference)]
        ];
        summary.forEach(([label, value]) => {
            doc.setTextColor(40, 40, 40);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.text(label, 18, y);
            doc.setFont('helvetica', 'bold');
            doc.text(value, 192, y, { align: 'right' });
            y += 6;
        });

        y += 5;
        y = this.heading(doc, t.positions, y, primary);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'bold');
        doc.text('#', 18, y);
        doc.text(t.amount, 55, y, { align: 'right' });
        doc.text(t.start, 70, y);
        doc.text(t.days, 135, y, { align: 'right' });
        doc.text(t.interest, 192, y, { align: 'right' });
        y += 4;
        doc.setDrawColor(190, 200, 205);
        doc.line(18, y, 192, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        data.claims.forEach(item => {
            if (y > 270) {
                doc.addPage();
                y = 20;
            }
            doc.text(String(item.index), 18, y);
            doc.text(this.chf(item.amount), 55, y, { align: 'right' });
            doc.text(this.date(item.startDate, lang), 70, y);
            doc.text(String(item.days), 135, y, { align: 'right' });
            doc.text(this.chf(item.interest), 192, y, { align: 'right' });
            y += 6;
        });

        y += 4;
        if (y > 235) {
            doc.addPage();
            y = 20;
        }
        y = this.heading(doc, t.proof, y, primary);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(60, 60, 60);
        const weightedTerms = data.claims.map(item =>
            `${this.chf(item.amount)} x ${daysBetweenCalendarDates(data.referenceDate, item.startDate)}`
        ).join(' + ');
        const proof = `(${weightedTerms}) / ${this.chf(data.totalPrincipal)} = ${data.weightedDayOffset.toFixed(4)} ${t.dayUnit}`;
        const proofLines = doc.splitTextToSize(proof, 174);
        doc.text(proofLines, 18, y);
        y += proofLines.length * 4 + 3;
        doc.text(`${t.rounded}: ${data.roundedDayOffset} ${t.dayUnit} (${this.date(data.meanDate, lang)})`, 18, y);
        y += 6;
        const formulaLines = doc.splitTextToSize(t.formula, 174);
        doc.text(formulaLines, 18, y);
        y += formulaLines.length * 4 + 8;

        doc.setFillColor(245, 247, 248);
        doc.roundedRect(15, y, 180, 25, 2, 2, 'F');
        doc.setTextColor(...primary);
        doc.setFont('helvetica', 'bold');
        doc.text(`${t.exactInterest}: ${this.chf(data.exactInterest)}`, 20, y + 9);
        doc.setTextColor(...accent);
        doc.text(`${t.meanInterest}: ${this.chf(data.meanInterest)}`, 20, y + 17);
        y += 35;

        if (y > 245) {
            doc.addPage();
            y = 20;
        }
        y = this.heading(doc, t.sources, y, primary);
        doc.setTextColor(70, 70, 70);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        [
            'BGE 131 III 12 E. 9.5 - bundesgericht.ch',
            'OR/CO Art. 104-105 - fedlex.admin.ch',
            'ESTV/AFC: MWST-Kontrolle und mittlerer Verfall - estv.admin.ch'
        ].forEach(line => { doc.text(line, 18, y); y += 5; });

        const pageCount = doc.getNumberOfPages();
        for (let page = 1; page <= pageCount; page++) {
            doc.setPage(page);
            doc.setTextColor(90, 90, 90);
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(7);
            doc.text(t.disclaimer, 15, 287);
            doc.text(`verzugszinsrechner.ch | ${page}/${pageCount}`, 195, 287, { align: 'right' });
        }
        doc.save(`${lang === 'fr' ? 'Echeance_moyenne' : 'Mittlerer_Verfall'}_${this.fileDate(new Date())}.pdf`);
    },

    heading(doc, text, y, color) {
        doc.setFillColor(...color);
        doc.rect(15, y - 5, 3, 7, 'F');
        doc.setTextColor(20, 20, 20);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(text, 22, y);
        return y + 9;
    },

    chf(value) {
        return `CHF ${Number(value).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },

    date(value, lang) {
        return value.toLocaleDateString(lang === 'fr' ? 'fr-CH' : 'de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
    },

    fileDate(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    },

    texts(lang) {
        return lang === 'fr' ? {
            title: 'Échéance moyenne pondérée', subtitle: 'Calcul transparent de plusieurs créances', created: 'Créé le',
            result: 'Résultat', total: 'Capital total', meanDate: 'Échéance moyenne', rate: 'Taux', endDate: 'Date de calcul',
            exactInterest: 'Somme exacte des intérêts', meanInterest: 'Intérêts simplifiés', difference: 'Écart', positions: 'Créances individuelles',
            amount: 'Montant', start: 'Début des intérêts', days: 'Jours', dayUnit: 'jours', interest: 'Intérêt', proof: 'Calcul vérifiable',
            weighted: 'Écart pondéré', rounded: 'Écart arrondi', formula: 'Les intérêts individuels et simplifiés sont ensuite calculés selon Actual/Actual jusqu’à la date de calcul.',
            sources: 'Bases et sources', disclaimer: 'Estimation sans garantie. Ce document ne constitue pas un conseil juridique.'
        } : {
            title: 'Gewichteter mittlerer Verfall', subtitle: 'Transparente Berechnung mehrerer Forderungen', created: 'Erstellt am',
            result: 'Ergebnis', total: 'Gesamtkapital', meanDate: 'Mittlerer Verfall', rate: 'Zinssatz', endDate: 'Berechnungsdatum',
            exactInterest: 'Exakte Summe der Einzelzinsen', meanInterest: 'Vereinfachter Zins', difference: 'Differenz', positions: 'Einzelforderungen',
            amount: 'Betrag', start: 'Zinsbeginn', days: 'Tage', dayUnit: 'Tage', interest: 'Zins', proof: 'Nachvollziehbarer Rechenweg',
            weighted: 'Gewichteter Tagesabstand', rounded: 'Gerundeter Tagesabstand', formula: 'Einzelzins und vereinfachter Zins werden anschliessend mit Actual/Actual bis zum Berechnungsdatum ermittelt.',
            sources: 'Grundlagen und Quellen', disclaimer: 'Unverbindliche Schätzung. Dieses Dokument ist keine Rechtsberatung.'
        };
    }
};
