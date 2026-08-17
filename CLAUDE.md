# CLAUDE.md - Verzugszinsrechner

## Projektübersicht

Schweizer Verzugszinsrechner nach OR Art. 104-106. Bilingual (DE/FR), keine Backend-Abhängigkeit.

**Live:** https://verzugszinsrechner.ch

## Verfügbare Tools

| Tool | Beschreibung | Link |
|------|--------------|------|
| **Verzugszinsrechner** | Verzugszinsen nach OR Art. 104 | [verzugszinsrechner.ch/de/](https://verzugszinsrechner.ch/de/) |
| **Mittlerer Verfall** | Gewichteter Zinsbeginn für mehrere Forderungen | [verzugszinsrechner.ch/de/mittlerer-verfall.html](https://verzugszinsrechner.ch/de/mittlerer-verfall.html) |
| **Teilzahlungen & Ratenplan** | Zahlungsanrechnung nach OR Art. 85–87 und Monatsraten | [verzugszinsrechner.ch/de/teilzahlungen.html](https://verzugszinsrechner.ch/de/teilzahlungen.html) |
| **Mahnrechner** | Mahnkosten und Inkassogebühren | [verzugszinsrechner.ch/de/mahnrechner.html](https://verzugszinsrechner.ch/de/mahnrechner.html) |

## Projektstruktur

```
verzugszinsrechner/
├── index.html              # Spracherkennung → Redirect zu /de/ oder /fr/
├── de/
│   ├── index.html          # Verzugszinsrechner (DE)
│   ├── mahnrechner.html    # Mahnrechner (DE)
│   ├── mittlerer-verfall.html # Mehrere Forderungen (DE)
│   └── teilzahlungen.html # Teilzahlungen und Ratenplan (DE)
├── fr/
│   ├── index.html          # Intérêts moratoires (FR)
│   ├── mahnrechner.html    # Calculateur de rappel (FR)
│   ├── echeance-moyenne.html # Échéance moyenne (FR)
│   └── paiements-partiels.html # Paiements partiels (FR)
├── css/
│   └── styles.css          # Gemeinsame Styles
├── scripts/
│   ├── calculations.js     # Berechnungslogik
│   ├── app.js              # UI-Logik
│   ├── utils.js            # Hilfsfunktionen (Dark Mode, etc.)
│   ├── pdf-export.js       # PDF-Export (jsPDF)
│   ├── mean-due-date.js    # UI mittlerer Verfall
│   ├── mean-due-date-pdf.js # PDF-Nachweis
│   ├── payment-plan.js      # UI Teilzahlungen und Ratenplan
│   └── payment-plan-pdf.js  # PDF-Buchungsjournal
├── downloads/              # Offline-Bundles (ZIP-Dateien)
├── offline-bundle/         # Build-Tools für Offline-Versionen
│   ├── build-all-offline.js  # Build-Script
│   └── *.ttf, *.min.js     # Eingebettete Assets
├── images/
│   ├── og-zins-de.png      # OG-Bild Deutsch (1200x630)
│   └── og-zins-fr.png      # OG-Bild Französisch (1200x630)
└── test.js                 # Tests (node test.js)
```

## Offline-Bundles

Jedes Tool ist als standalone HTML-Datei verfügbar, die ohne Internet funktioniert.

### Build-Befehl

```bash
cd offline-bundle && node build-all-offline.js
```

### Verfügbare Bundles

| Tool | DE | FR |
|------|----|----|
| Verzugszinsrechner | `verzugszinsrechner-offline-de.zip` | `verzugszinsrechner-offline-fr.zip` |
| Mahnrechner | `mahnrechner-offline-de.zip` | `mahnrechner-offline-fr.zip` |
| Mittlerer Verfall | `mittlerer-verfall-offline-de.zip` | `mittlerer-verfall-offline-fr.zip` |
| Teilzahlungen & Ratenplan | `teilzahlungen-offline-de.zip` | `teilzahlungen-offline-fr.zip` |

## Berechnungslogik

### Gesetzliche Grundlage

- **OR Art. 104**: Verzugszins 5% pro Jahr (gesetzlicher Satz)
- **OR Art. 105**: Weiterer Schaden
- **OR Art. 102**: Verzug des Schuldners
- **OR Art. 85–87**: Anrechnung von Zahlungen

### Berechnungsmethode

Der Rechner verwendet die **Actual/Actual-Methode**:

```
Verzugszins = Kapital × Zinssatz × Actual/Actual-Jahresbruchteil
```

### Zinseszinsverbot (Anatocismus)

Gemäss **OR Art. 105 Abs. 3** dürfen auf Verzugszinsen keine weiteren Verzugszinsen berechnet werden.

### Mahnrechner

Berechnet zulässige Mahnkosten und zeigt rechtliche Grundlagen:

**Mahnkosten in der Schweiz:**
- **1. Mahnung**: Grundsätzlich kostenlos (Ingangsetzung des Verzugs)
- **2./3. Mahnung**: CHF 10-20 pro Mahnung als angemessen (BGer)
- **Inkassogebühren**: Nur zulässig wenn vertraglich vereinbart oder als Schadenersatz

**Rechtliche Grundlagen:**
- Mahnung als Verzugsbeginn (OR Art. 102)
- Schadenersatz bei Verzug (OR Art. 103)
- Ersatz von Inkassokosten nur bei nachgewiesenem Schaden

### Beispielrechnungen

| Kapital | Zinssatz | Tage | Verzugszins |
|---------|----------|------|-------------|
| CHF 10'000 | 5% | 30 (2024) | CHF 40.98 |
| CHF 10'000 | 5% | 90 (2024) | CHF 122.95 |
| CHF 10'000 | 5% | volles Jahr 2024 | CHF 500.00 |

## Wichtige Funktionen

### scripts/calculations.js

| Funktion | Beschreibung |
|----------|--------------|
| `calculateDefaultInterest()` | Hauptberechnung: Verzugszins nach Actual/Actual |
| `calculateMeanDueDate()` | Gewichteter Verfalltag plus exakte Einzelzins-Kontrolle |
| `calculatePaymentLedger()` | Teilzahlungen periodisch auf Kosten, Zinsen und Kapital anrechnen |
| `calculateInstallmentPlan()` | Monatsrate oder Laufzeit bis zur vollständigen Tilgung berechnen |
| `calculateCompoundInterest()` | Zinseszins (nur für Spezialfälle, da meist verboten) |
| `formatCHF()` | Formatiert Betrag als CHF |
| `formatNumber()` | Schweizer Zahlenformatierung |
| `parseSwissNumber()` | Parst Schweizer Zahlenformat |

### scripts/app.js

UI-Logik:
- Formularverarbeitung
- Datumsauswahl
- Ergebnisanzeige
- Disclaimer-Modal

### scripts/pdf-export.js

PDF-Export-Funktionalität (jsPDF):
- **VerzugszinsPdfExport**: Export für Verzugszinsberechnung
- **MahnrechnerPdfExport**: Export für Mahnkostenberechnung inkl. aller Mahnungen, Zinsen und Gesamtforderung
- Alle PDFs werden lokal im Browser erstellt (keine Serverübertragung)

## Tests

```bash
node test.js
```

Testet Verzugszins, gewichteten mittleren Verfall, Teilzahlungen und Ratenpläne.

Testet:
- Grundlegende Zinsberechnung
- Actual/Actual-Methode
- Gewichtung gleicher und unterschiedlicher Forderungen
- Validierung (negative Beträge, ungültige Daten)
- Formatierungsfunktionen
- Rundung auf Rappen

## Rechtliche Hinweise

### Verzugsbeginn

Der Schuldner gerät in Verzug:
1. **Bei Verfalltag**: Am Tag nach dem vereinbarten Zahlungstermin
2. **Bei Mahnung**: Am Tag nach Zugang der Mahnung (OR Art. 102)
3. **Bei Klage**: Am Tag nach Zustellung der Betreibung oder Klage

### Fedlex-Links

- [Art. 104 OR (DE)](https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_104)
- [Art. 104 CO (FR)](https://www.fedlex.admin.ch/eli/cc/27/317_321_377/fr#art_104)

## Deployment

Statische Seite, gehostet via Coolify.

Kein Build-Prozess nötig - direkt HTML/CSS/JS.

## Zusammengehörige Projekte

Dieses Projekt ist Teil einer Suite von Schweizer Rechtstools:

| Projekt | Beschreibung | URL |
|---------|--------------|-----|
| **gerichtskostenrechner** | Gerichtskosten für Zivilverfahren | [github.com/durchblick-nl/gerichtskostenrechner](https://github.com/durchblick-nl/gerichtskostenrechner) |
| **verzugszinsrechner** | Verzugszinsen nach OR 104 | [github.com/durchblick-nl/verzugszinsrechner](https://github.com/durchblick-nl/verzugszinsrechner) |
| **frist** | Fristenrechner (ZPO, OR, etc.) | [github.com/durchblick-nl/frist](https://github.com/durchblick-nl/frist) |

Alle drei Projekte:
- Bilingual (DE/FR)
- Vanilla HTML/CSS/JS (kein Framework)
- Client-side Berechnungen (kein Backend)
- Open Source

## Kontakt

[Durchblick Consultancy BV](https://durchblick.nl)
