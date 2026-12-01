import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { BookItem } from '../types/reader';

/**
 * Generates a 6-page Concert Sheet Music PDF with staves, notes, dynamics, and measure numbers
 * so users can test 2-Page Spread, Cover Page Alignment, and Musician Half-Turns right away.
 */
export function createSampleSheetMusicPdf(): BookItem {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const drawStaffSystem = (yStart: number, systemIndex: number, pageNum: number) => {
    const leftMargin = 52;
    const rightMargin = pageWidth - 45;

    // Measure number
    const measureNum = (pageNum - 1) * 12 + systemIndex * 3 + 1;
    doc.setFont('times', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(`${measureNum}`, leftMargin - 4, yStart - 6);

    // Draw Treble & Bass 5-line staves
    doc.setDrawColor(40, 40, 40);
    doc.setLineWidth(0.75);
    const trebleY = yStart;
    const bassY = yStart + 52;

    for (let i = 0; i < 5; i++) {
      doc.line(leftMargin, trebleY + i * 6, rightMargin, trebleY + i * 6);
      doc.line(leftMargin, bassY + i * 6, rightMargin, bassY + i * 6);
    }

    // Grand staff brace & barlines
    doc.setLineWidth(1.5);
    doc.line(leftMargin, trebleY, leftMargin, bassY + 24);
    doc.setLineWidth(0.8);
    const measureWidth = (rightMargin - leftMargin) / 3;
    for (let m = 1; m <= 3; m++) {
      const barX = leftMargin + m * measureWidth;
      doc.line(barX, trebleY, barX, bassY + 24);
    }

    // Clef symbols & time signature
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(20, 20, 20);
    doc.text('G', leftMargin + 6, trebleY + 20);
    doc.setFontSize(18);
    doc.text('F:', leftMargin + 6, bassY + 18);

    if (systemIndex === 0 && pageNum === 1) {
      doc.setFontSize(13);
      doc.text('12', leftMargin + 28, trebleY + 11);
      doc.text('8', leftMargin + 31, trebleY + 23);
      doc.text('12', leftMargin + 28, bassY + 11);
      doc.text('8', leftMargin + 31, bassY + 23);
    }

    // Draw expressive notes & beams across the 3 measures
    doc.setFillColor(20, 20, 20);
    doc.setDrawColor(20, 20, 20);
    for (let m = 0; m < 3; m++) {
      const mStart = leftMargin + (m === 0 ? 48 : 14) + m * measureWidth;
      const usableW = measureWidth - (m === 0 ? 56 : 24);

      // Treble melody notes
      for (let n = 0; n < 4; n++) {
        const nx = mStart + (n * usableW) / 3.6;
        const pitchOffset = ((systemIndex * 3 + m * 5 + n * 2) % 7) * 3;
        const ny = trebleY + 6 + pitchOffset;
        doc.ellipse(nx, ny, 4.2, 3, 'F');
        // Stem
        doc.setLineWidth(0.9);
        doc.line(nx + 3.8, ny, nx + 3.8, ny - 20);
      }

      // Bass arpeggio triplets
      const beamStartX = mStart;
      const beamEndX = mStart + usableW * 0.82;
      doc.setLineWidth(2.0);
      doc.line(beamStartX + 3.8, bassY - 4, beamEndX + 3.8, bassY - 6);
      doc.setLineWidth(0.85);

      for (let b = 0; b < 6; b++) {
        const bx = mStart + (b * usableW * 0.82) / 5;
        const by = bassY + 24 - ((b + m) % 4) * 4.5;
        doc.ellipse(bx, by, 3.8, 2.7, 'F');
        doc.line(bx + 3.5, by, bx + 3.5, bassY - 5);
      }
    }

    // Dynamic markings
    const dynamics = ['p espressivo', 'cresc. poco a poco', 'mf dolce', 'dim. e ritenuto', 'pp leggiero'];
    const dynText = dynamics[(systemIndex + pageNum) % dynamics.length];
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(10);
    doc.setTextColor(45, 45, 45);
    doc.text(dynText, leftMargin + 52, trebleY + 39);
  };

  for (let p = 1; p <= 6; p++) {
    if (p > 1) doc.addPage();

    // Warm ivory score paper background
    doc.setFillColor(253, 251, 246);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');

    // Header
    if (p === 1) {
      doc.setFont('times', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(20, 20, 20);
      doc.text('NOCTURNE Op. 9, No. 2', pageWidth / 2, 54, { align: 'center' });

      doc.setFont('times', 'italic');
      doc.setFontSize(12);
      doc.setTextColor(80, 80, 80);
      doc.text('Andante (E-Flat Major) — Dual-Page Concert Edition', pageWidth / 2, 72, { align: 'center' });

      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text('Frédéric Chopin (1810–1849)', pageWidth - 48, 92, { align: 'right' });
      doc.text('Andante (d. = 50)', 52, 96);
    } else {
      doc.setFont('times', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text(`Chopin — Nocturne Op. 9, No. 2`, pageWidth / 2, 36, { align: 'center' });
    }

    // Page number at top corner
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(50, 50, 50);
    if (p % 2 === 1) {
      doc.text(`${p}`, pageWidth - 45, 36, { align: 'right' });
    } else {
      doc.text(`${p}`, 52, 36, { align: 'left' });
    }

    const startY = p === 1 ? 118 : 66;
    const systemsCount = p === 1 ? 5 : 6;
    const spacing = (pageHeight - startY - 55) / systemsCount;

    for (let s = 0; s < systemsCount; s++) {
      drawStaffSystem(startY + s * spacing, s, p);
    }

    // Footer tip
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(
      `Page ${p} of 6  •  Tip: Use 2-Page Spread + "Half-Turn (+1)" in Toolbar for seamless sight-reading`,
      pageWidth / 2,
      pageHeight - 20,
      { align: 'center' }
    );
  }

  const arrayBuffer = doc.output('arraybuffer');

  // Create SVG cover thumbnail
  const coverSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="440" viewBox="0 0 320 440">
    <rect width="320" height="440" fill="#fbf8f1"/>
    <rect x="18" y="18" width="284" height="404" fill="none" stroke="#b45309" stroke-width="2"/>
    <rect x="24" y="24" width="272" height="392" fill="none" stroke="#d97706" stroke-width="0.75"/>
    <text x="160" y="95" font-family="Georgia, serif" font-size="13" fill="#92400e" text-anchor="middle" letter-spacing="3">EDITION PETERS / FOLIO</text>
    <text x="160" y="160" font-family="Georgia, serif" font-size="28" font-weight="bold" fill="#1c1917" text-anchor="middle">CHOPIN</text>
    <text x="160" y="195" font-family="Georgia, serif" font-size="18" font-style="italic" fill="#44403c" text-anchor="middle">Nocturne Op. 9, No. 2</text>
    <line x1="85" y1="220" x2="235" y2="220" stroke="#d97706" stroke-width="1.5"/>
    <g stroke="#57534e" stroke-width="1" opacity="0.65">
      <line x1="50" y1="265" x2="270" y2="265"/><line x1="50" y1="273" x2="270" y2="273"/><line x1="50" y1="281" x2="270" y2="281"/><line x1="50" y1="289" x2="270" y2="289"/><line x1="50" y1="297" x2="270" y2="297"/>
      <circle cx="95" cy="285" r="4" fill="#1c1917"/><line x1="99" y1="285" x2="99" y2="262"/>
      <circle cx="135" cy="277" r="4" fill="#1c1917"/><line x1="139" y1="277" x2="139" y2="255"/>
      <circle cx="175" cy="273" r="4" fill="#1c1917"/><line x1="179" y1="273" x2="179" y2="250"/>
      <circle cx="215" cy="281" r="4" fill="#1c1917"/><line x1="219" y1="281" x2="219" y2="258"/>
    </g>
    <text x="160" y="375" font-family="sans-serif" font-size="11" fill="#78716c" text-anchor="middle">2-Page Sheet Music Score</text>
  </svg>`;

  return {
    id: 'sample-sheet-music-chopin',
    title: 'Chopin: Nocturne Op. 9 No. 2 (Concert Score)',
    author: 'Frédéric Chopin',
    format: 'pdf',
    category: 'Sheet Music',
    coverDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(coverSvg)}`,
    fileData: arrayBuffer,
    fileSize: arrayBuffer.byteLength,
    addedAt: Date.now() - 7200000,
    lastOpenedAt: Date.now() - 3600000,
    progress: 33,
    currentPage: 1,
    totalPages: 6,
    isFavorite: true,
    bookmarks: [
      { id: 'bm-1', label: 'Main Theme (Andante)', location: 1, createdAt: Date.now() },
      { id: 'bm-2', label: 'Cadenza & Stretto (Page 3–4 Spread)', location: 3, createdAt: Date.now() },
    ],
  };
}

/**
 * Generates a 4-page Quantitative Finance & STEM Textbook PDF with mathematical equations,
 * Consolidated Financial Statements, and yield curve charts so users can test Drag-to-Snip & Floating Pins.
 */
export function createSampleStemFinancePdf(): BookItem {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  // PAGE 1: Stochastic Calculus & Black-Scholes PDE
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pw, ph, 'F');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pw, 78, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(129, 140, 248);
  doc.text('CHAPTER 4  •  QUANTITATIVE DERIVATIVES & STOCHASTIC CALCULUS', 45, 32);
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('4.1  Black-Scholes-Merton PDE & Greeks Reference', 45, 56);

  // Formula Callout Box 1 (Great for Snipping & Pinning!)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(99, 102, 241);
  doc.setLineWidth(1.5);
  doc.roundedRect(45, 100, pw - 90, 125, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(67, 56, 202);
  doc.text('THEOREM 4.1 — Fundamental Black-Scholes-Merton Differential Equation (Snip & Pin Me!)', 60, 122);

  doc.setFont('times', 'italic');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('dV/dt  +  (1/2) σ² S² (d²V / dS²)  +  r S (dV / dS)  -  r V  =  0', pw / 2, 155, { align: 'center' });

  doc.setFont('times', 'normal');
  doc.setFontSize(12);
  doc.text(
    'Call Option Closed-Form:   C(S, t) = S · N(d₁) - K · e^(-r(T - t)) · N(d₂)',
    pw / 2,
    182,
    { align: 'center' }
  );
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'where   d₁ = [ ln(S / K) + (r + σ²/2)(T - t) ] / (σ √(T - t)) ,     d₂ = d₁ - σ √(T - t)',
    pw / 2,
    205,
    { align: 'center' }
  );

  // Body Text
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(30, 41, 59);
  const bodyLines = [
    'Under the risk-neutral measure Q, the underlying asset price S(t) follows a geometric Brownian motion:',
    'dS(t) = (r - q) S(t) dt + σ S(t) dW(t), where W(t) is a standard Wiener process. By applying Ito\'s Lemma',
    'to a twice-differentiable payoff function V(S, t) and constructing a delta-hedged self-financing portfolio',
    'Π = V(S, t) - Δ S(t), the stochastic term dW(t) is eliminated entirely when Δ = ∂V/∂S.',
  ];
  bodyLines.forEach((line, idx) => doc.text(line, 45, 255 + idx * 18));

  // Table 4.1: Option Greeks Matrix
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Table 4.1 — Analytical Option Sensitivities (The Greeks)', 45, 350);

  const greeks = [
    ['Greek', 'Symbol', 'Mathematical Definition', 'Call Option Formula', 'Portfolio Interpretation'],
    ['Delta', 'Δ', '∂V / ∂S', 'e^(-qτ) N(d₁)', 'Directional spot sensitivity'],
    ['Gamma', 'Γ', '∂²V / ∂S²', 'e^(-qτ) φ(d₁) / (S σ √τ)', 'Convexity / hedging curvature'],
    ['Vega', 'ν', '∂V / ∂σ', 'S e^(-qτ) φ(d₁) √τ', 'Implied volatility exposure'],
    ['Theta', 'Θ', '∂V / ∂t', '-(S σ e^(-qτ) φ(d₁))/(2√τ) - rKe^(-rτ)N(d₂)', 'Time decay per calendar day'],
    ['Rho', 'ρ', '∂V / ∂r', 'K τ e^(-rτ) N(d₂)', 'Interest rate discount sensitivity'],
  ];

  let ty = 365;
  greeks.forEach((row, rIdx) => {
    if (rIdx === 0) {
      doc.setFillColor(30, 41, 59);
      doc.rect(45, ty, pw - 90, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setFillColor(rIdx % 2 === 0 ? 241 : 248, rIdx % 2 === 0 ? 245 : 250, rIdx % 2 === 0 ? 249 : 252);
      doc.rect(45, ty, pw - 90, 24, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFont(rIdx === 0 ? 'helvetica' : 'times', 'normal');
    }
    doc.setFontSize(9.5);
    const colX = [54, 105, 150, 245, 395];
    row.forEach((cell, cIdx) => {
      doc.text(cell, colX[cIdx], ty + 15);
    });
    ty += 24;
  });

  // Volatility Smile Diagram on Page 1
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Figure 4.1 — Implied Volatility Surface Skew across Strike Moneyness (K / S₀)', 45, 545);

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(45, 558, pw - 90, 195, 6, 6, 'FD');

  // Axes
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(1.2);
  doc.line(95, 580, 95, 720); // Y axis
  doc.line(95, 720, pw - 75, 720); // X axis

  // Plot curves
  const pts30d = [
    [110, 610], [165, 645], [220, 675], [275, 690], [330, 692], [385, 680], [440, 658], [495, 630],
  ];
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(2.2);
  for (let i = 0; i < pts30d.length - 1; i++) {
    doc.line(pts30d[i][0], pts30d[i][1], pts30d[i + 1][0], pts30d[i + 1][1]);
    doc.setFillColor(79, 70, 229);
    doc.circle(pts30d[i][0], pts30d[i][1], 3, 'F');
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Implied Vol (σ)', 52, 650);
  doc.text('Moneyness K / S₀  (0.80  →  1.00 ATM  →  1.20)', pw / 2, 740, { align: 'center' });
  doc.text('Page 1 of 2  •  Use the Snip button in the top bar to capture & pin Table 4.1 while reading Page 2', pw / 2, ph - 20, { align: 'center' });

  // PAGE 2: Consolidated Financial Statements & DCF Valuation
  doc.addPage();
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pw, ph, 'F');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pw, 78, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(52, 211, 153);
  doc.text('CHAPTER 4  •  CORPORATE VALUATION & FINANCIAL STATEMENT MODELING', 45, 32);
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('4.2  Consolidated Income, Cash Flow & ROIC Bridge ($ Millions)', 45, 56);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Table 4.2 — Multi-Year Financial Summary & Free Cash Flow Model ($M)', 45, 108);

  const finRows = [
    ['Line Item ($ Millions)', 'FY2023A', 'FY2024A', 'FY2025A', 'FY2026E', 'FY2027E', 'CAGR'],
    ['Total Revenue', '$14,820.4', '$16,940.8', '$19,512.0', '$22,634.0', '$26,142.3', '+15.2%'],
    ['Cost of Goods Sold (COGS)', '(5,631.8)', '(6,268.1)', '(7,024.3)', '(7,921.9)', '(8,888.4)', '+12.1%'],
    ['Gross Profit', '$9,188.6', '$10,672.7', '$12,487.7', '$14,712.1', '$17,253.9', '+17.1%'],
    ['Gross Margin (%)', '62.0%', '63.0%', '64.0%', '65.0%', '66.0%', '+400 bps'],
    ['R&D Expense', '(2,371.3)', '(2,625.8)', '(2,926.8)', '(3,281.9)', '(3,659.9)', '+11.5%'],
    ['SG&A Expense', '(1,926.7)', '(2,032.9)', '(2,146.3)', '(2,263.4)', '(2,352.8)', '+5.1%'],
    ['Operating Income (EBIT)', '$4,890.6', '$6,014.0', '$7,414.6', '$9,166.8', '$11,241.2', '+23.1%'],
    ['EBIT Margin (%)', '33.0%', '35.5%', '38.0%', '40.5%', '43.0%', '+1000 bps'],
    ['Less: Cash Taxes (21.0%)', '(1,027.0)', '(1,262.9)', '(1,557.1)', '(1,925.0)', '(2,360.7)', '+23.1%'],
    ['NOPAT', '$3,863.6', '$4,751.1', '$5,857.5', '$7,241.8', '$8,880.5', '+23.1%'],
    ['Plus: D&A', '612.4', '685.0', '760.2', '845.0', '930.4', '+11.0%'],
    ['Less: CapEx & Net WC', '(890.2)', '(980.5)', '(1,110.0)', '(1,240.0)', '(1,385.0)', '+11.7%'],
    ['Unlevered Free Cash Flow', '$3,585.8', '$4,455.6', '$5,507.7', '$6,846.8', '$8,425.9', '+23.8%'],
  ];

  let fy = 122;
  finRows.forEach((row, rIdx) => {
    const isHeader = rIdx === 0;
    const isBoldRow = [3, 7, 10, 13].includes(rIdx);
    if (isHeader) {
      doc.setFillColor(15, 23, 42);
      doc.rect(45, fy, pw - 90, 22, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
    } else if (isBoldRow) {
      doc.setFillColor(226, 232, 240);
      doc.rect(45, fy, pw - 90, 20, 'F');
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setFillColor(rIdx % 2 === 0 ? 248 : 255, rIdx % 2 === 0 ? 250 : 255, rIdx % 2 === 0 ? 252 : 255);
      doc.rect(45, fy, pw - 90, 20, 'F');
      doc.setTextColor(51, 65, 85);
      doc.setFont('courier', 'normal');
    }

    doc.setFontSize(9.5);
    const colPos = [52, 225, 285, 345, 405, 465, 515];
    row.forEach((val, cIdx) => {
      if (cIdx === 0 && !isHeader) {
        doc.setFont('helvetica', isBoldRow ? 'bold' : 'normal');
      } else if (!isHeader && !isBoldRow) {
        doc.setFont('courier', 'normal');
      }
      doc.text(val, colPos[cIdx], fy + 14);
    });
    fy += isHeader ? 22 : 20;
  });

  // WACC & Terminal Value Formula Box
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(1.5);
  doc.roundedRect(45, 428, pw - 90, 110, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text('EQUATION 4.8 — Enterprise Valuation via Discounted Cash Flow (DCF) & Gordon Growth', 60, 450);

  doc.setFont('times', 'italic');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'EV₀  =  Σ [ UFCF_t / (1 + WACC)^t ]   +   [ UFCF_N · (1 + g) / (WACC - g) ] / (1 + WACC)^N',
    pw / 2,
    482,
    { align: 'center' }
  );
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.text(
    'WACC  =  (E / V) · R_e  +  (D / V) · R_d · (1 - τ_c) ,     where   R_e = R_f + β_L · (E[R_m] - R_f)',
    pw / 2,
    512,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Page 2 of 2  •  STEM & Quantitative Finance Reference Edition', pw / 2, ph - 20, { align: 'center' });

  const arrayBuffer = doc.output('arraybuffer');

  const coverSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="440" viewBox="0 0 320 440">
    <defs>
      <linearGradient id="stemGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e1b4b"/>
      </linearGradient>
    </defs>
    <rect width="320" height="440" fill="url(#stemGrad)"/>
    <rect x="20" y="20" width="280" height="400" fill="none" stroke="#6366f1" stroke-width="1.5" stroke-opacity="0.5"/>
    <text x="40" y="65" font-family="monospace" font-size="11" fill="#818cf8" letter-spacing="2">QUANTITATIVE SERIES</text>
    <text x="40" y="120" font-family="sans-serif" font-size="24" font-weight="bold" fill="#ffffff">Stochastic Calculus</text>
    <text x="40" y="150" font-family="sans-serif" font-size="24" font-weight="bold" fill="#ffffff">&amp; Financial Models</text>
    <text x="40" y="182" font-family="sans-serif" font-size="13" fill="#94a3b8">Derivatives, Greeks &amp; DCF Valuation</text>
    <rect x="40" y="215" width="240" height="85" rx="8" fill="#1e293b" stroke="#4f46e5" stroke-width="1"/>
    <text x="160" y="250" font-family="Georgia, serif" font-style="italic" font-size="14" fill="#e2e8f0" text-anchor="middle">dV/dt + ½σ²S²(∂²V/∂S²) = rV</text>
    <text x="160" y="280" font-family="monospace" font-size="11" fill="#34d399" text-anchor="middle">C(S,t) = S·N(d₁) - Ke⁻ʳᵀN(d₂)</text>
    <text x="40" y="385" font-family="sans-serif" font-size="12" fill="#cbd5e1">Dr. A. Markov &amp; E. Vance</text>
  </svg>`;

  return {
    id: 'sample-stem-finance-pdf',
    title: 'Stochastic Calculus & Financial Valuation Models',
    author: 'Dr. A. Markov & E. Vance',
    format: 'pdf',
    category: 'STEM & Finance',
    coverDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(coverSvg)}`,
    fileData: arrayBuffer,
    fileSize: arrayBuffer.byteLength,
    addedAt: Date.now() - 5400000,
    lastOpenedAt: Date.now() - 1800000,
    progress: 50,
    currentPage: 1,
    totalPages: 2,
    isFavorite: true,
    bookmarks: [
      { id: 'bm-bsm', label: 'Theorem 4.1: Black-Scholes PDE & Greeks', location: 1, createdAt: Date.now() },
      { id: 'bm-dcf', label: 'Table 4.2: Multi-Year FCF & DCF Valuation', location: 2, createdAt: Date.now() },
    ],
  };
}

/**
 * Dynamically builds a valid standard .epub file in memory containing STEM formulas (MathML),
 * wide financial tables, and chapters so the EPUB engine can be tested immediately.
 */
export async function createSampleEpubBook(): Promise<BookItem> {
  const zip = new JSZip();

  // 1. mimetype must be first and uncompressed
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  // 3. OEBPS/content.opf
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Algorithmic Finance &amp; Quantitative Systems</dc:title>
    <dc:creator>Elena Rostova, Ph.D.</dc:creator>
    <dc:language>en</dc:language>
    <dc:identifier id="BookId">urn:uuid:folio-sample-epub-2026</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`
  );

  // 4. OEBPS/toc.ncx
  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:folio-sample-epub-2026"/>
  </head>
  <docTitle><text>Algorithmic Finance &amp; Quantitative Systems</text></docTitle>
  <navMap>
    <navPoint id="navPoint-1" playOrder="1">
      <navLabel><text>1. Portfolio Optimization &amp; Sharpe Ratio</text></navLabel>
      <content src="chapter1.xhtml"/>
    </navPoint>
    <navPoint id="navPoint-2" playOrder="2">
      <navLabel><text>2. Fixed Income Yield Curves &amp; Balance Sheets</text></navLabel>
      <content src="chapter2.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`
  );

  // 5. Chapter 1 XHTML
  zip.file(
    'OEBPS/chapter1.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 1: Portfolio Optimization</title>
</head>
<body>
  <h1>Chapter 1: Modern Portfolio Theory &amp; Risk-Adjusted Returns</h1>
  <p>In quantitative asset management, an investor seeks to allocate capital weights <strong>w = (w₁, w₂, …, wₙ)ᵀ</strong> across <em>n</em> risky securities to maximize expected portfolio return for a given level of variance.</p>
  <div class="formula-box" style="padding: 14px; margin: 16px 0; border-left: 4px solid #4f46e5; background: rgba(79,70,229,0.06);">
    <p><strong>Definition 1.1 (Ex-Ante Sharpe Ratio):</strong></p>
    <p style="font-size: 1.15em; text-align: center; font-family: serif;">
      SR(w) = ( wᵀ μ − r_f ) / √( wᵀ Σ w )
    </p>
    <p style="font-size: 0.9em; opacity: 0.85;">where <strong>μ</strong> is the vector of expected returns, <strong>r_f</strong> is the risk-free rate, and <strong>Σ</strong> is the <em>n × n</em> covariance matrix of asset returns.</p>
  </div>
  <h2>1.2 Cross-Asset Allocation &amp; Correlation Matrix</h2>
  <p>Notice how Folio keeps wide financial tables aligned with <code>tabular-nums</code> so decimal columns never shift:</p>
  <table>
    <thead>
      <tr>
        <th>Asset Class</th>
        <th>Ticker</th>
        <th>Exp. Return E[R]</th>
        <th>Annual Vol (σ)</th>
        <th>Sharpe Ratio</th>
        <th>Max Drawdown</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>US Large Cap Equities</td>
        <td>SPY</td>
        <td>10.40%</td>
        <td>15.20%</td>
        <td>0.45</td>
        <td>-24.80%</td>
      </tr>
      <tr>
        <td>Global Quantitative Tech</td>
        <td>QQQ</td>
        <td>13.85%</td>
        <td>20.10%</td>
        <td>0.51</td>
        <td>-32.40%</td>
      </tr>
      <tr>
        <td>10-Year US Treasury</td>
        <td>IEF</td>
        <td>4.65%</td>
        <td>6.80%</td>
        <td>0.17</td>
        <td>-11.20%</td>
      </tr>
      <tr>
        <td>Gold &amp; Precious Metals</td>
        <td>GLD</td>
        <td>7.90%</td>
        <td>13.40%</td>
        <td>0.33</td>
        <td>-16.50%</td>
      </tr>
      <tr>
        <td>Multi-Strategy Alpha</td>
        <td>QMLP</td>
        <td>12.10%</td>
        <td>8.40%</td>
        <td>1.02</td>
        <td>-6.15%</td>
      </tr>
    </tbody>
  </table>
  <p>By combining uncorrelated return streams such as <em>Multi-Strategy Alpha</em> with core equities, the efficient frontier shifts upward and to the left, reducing tail risk during liquidity shocks.</p>
</body>
</html>`
  );

  // 6. Chapter 2 XHTML
  zip.file(
    'OEBPS/chapter2.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>Chapter 2: Fixed Income &amp; Duration</title>
</head>
<body>
  <h1>Chapter 2: Fixed Income Duration, Convexity &amp; Cash Flows</h1>
  <p>The price <em>P(y)</em> of a fixed-coupon bond with yield-to-maturity <em>y</em> and cash flows <em>C_t</em> at times <em>t = 1, …, T</em> is given by discounted present value summation:</p>
  <div class="formula-box" style="padding: 14px; margin: 16px 0; border-left: 4px solid #10b981; background: rgba(16,185,129,0.06);">
    <p style="font-size: 1.15em; text-align: center; font-family: serif;">
      ΔP / P  ≈  − D_mod · Δy  +  ½ · Convexity · (Δy)²
    </p>
  </div>
  <p>When interest rates experience large parallel shifts, first-order Modified Duration (<em>D_mod</em>) underestimates bond prices, whereas positive convexity provides an asymmetric cushion.</p>
  <pre style="padding: 12px; border-radius: 6px; background: rgba(15,23,42,0.08); overflow-x: auto; font-family: monospace; font-size: 0.88em;">
def bond_price_and_duration(cash_flows, times, ytm):
    pv_factors = [(1 + ytm) ** (-t) for t in times]
    price = sum(cf * df for cf, df in zip(cash_flows, pv_factors))
    macaulay_dur = sum(t * cf * df for t, cf, df in zip(times, cash_flows, pv_factors)) / price
    modified_dur = macaulay_dur / (1 + ytm)
    return price, modified_dur
  </pre>
</body>
</html>`
  );

  const arrayBuffer = await zip.generateAsync({ type: 'arraybuffer' });

  const coverSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="440" viewBox="0 0 320 440">
    <rect width="320" height="440" fill="#064e3b"/>
    <rect x="22" y="22" width="276" height="396" fill="none" stroke="#34d399" stroke-width="1.5" stroke-opacity="0.6"/>
    <text x="42" y="72" font-family="monospace" font-size="11" fill="#6ee7b7" letter-spacing="2">EPUB FLOWABLE EDITION</text>
    <text x="42" y="130" font-family="Georgia, serif" font-size="25" font-weight="bold" fill="#ffffff">Algorithmic</text>
    <text x="42" y="162" font-family="Georgia, serif" font-size="25" font-weight="bold" fill="#ffffff">Finance &amp; Risk</text>
    <text x="42" y="196" font-family="sans-serif" font-size="13" fill="#a7f3d0">Portfolio Optimization &amp; Fixed Income</text>
    <line x1="42" y1="225" x2="278" y2="225" stroke="#10b981" stroke-width="1"/>
    <text x="42" y="265" font-family="monospace" font-size="12" fill="#d1fae5">SR(w) = (wᵀμ - r_f) / √(wᵀΣw)</text>
    <text x="42" y="295" font-family="monospace" font-size="12" fill="#d1fae5">ΔP/P ≈ -D_mod·Δy + ½·C·(Δy)²</text>
    <text x="42" y="385" font-family="sans-serif" font-size="12" fill="#ecfdf5">Elena Rostova, Ph.D.</text>
  </svg>`;

  return {
    id: 'sample-epub-algo-finance',
    title: 'Algorithmic Finance & Quantitative Systems (EPUB)',
    author: 'Elena Rostova, Ph.D.',
    format: 'epub',
    category: 'STEM & Finance',
    coverDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(coverSvg)}`,
    fileData: arrayBuffer,
    fileSize: arrayBuffer.byteLength,
    addedAt: Date.now() - 3600000,
    lastOpenedAt: Date.now() - 900000,
    progress: 25,
    isFavorite: false,
    bookmarks: [],
  };
}
