import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import QRCode from 'qrcode';

const ROOT = process.cwd();
const TMP = path.join(ROOT, '.tmp-video');
const OUT_DIR = path.join(ROOT, 'uploads');
const OUT_MP4 = path.join(OUT_DIR, 'medicheck-demo.mp4');

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const FONT_REG = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

// 1. Generate real scannable QR code PNG for VRF-PAR-2601A
const verifyUrl = 'https://ais-pre-ibiiyaa3hwh6jdgljeme5e-150201789137.asia-east1.run.app/verify/VRF-PAR-2601A';
const qrPngPath = path.join(TMP, 'qr_verify.png');
await QRCode.toFile(qrPngPath, verifyUrl, {
  width: 170,
  margin: 1,
  color: { dark: '#142B3B', light: '#FFFFFF' },
});

// Helper: safely escape MVG text
function esc(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// Helper: build dark clinical grid overlay MVG snippet
function gridLines(step = 44, color = 'rgba(255,255,255,0.045)') {
  const cmds = [`stroke ${color}`, 'stroke-width 1'];
  for (let x = 0; x <= 1280; x += step) cmds.push(`line ${x},0 ${x},720`);
  for (let y = 0; y <= 720; y += step) cmds.push(`line 0,${y} 1280,${y}`);
  cmds.push('stroke none');
  return cmds;
}

// Helper: clean circular stroke arc via MVG path M/L (avoids IM6 MVG arc chord artifacts)
function strokeArc(cx, cy, r, startDeg, endDeg, steps = 64) {
  const cmds = [];
  for (let i = 0; i <= steps; i++) {
    const rad = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180;
    const x = (cx + r * Math.cos(rad)).toFixed(1);
    const y = (cy + r * Math.sin(rad)).toFixed(1);
    cmds.push(`${i === 0 ? 'M' : 'L'} ${x},${y}`);
  }
  return `path '${cmds.join(' ')}'`;
}

// Helper: prepare background photo with dark left-heavy scrim
function makePhotoBg(relSrc, outPng, opacityRight = 0.58) {
  const src = path.join(ROOT, relSrc);
  const gradPng = path.join(TMP, `grad_${path.basename(outPng)}`);
  // Create horizontal gradient scrim from opaque dark navy (left) to semi-transparent (right)
  execFileSync('convert', [
    '-size', '720x1280',
    `gradient:rgba(14,31,43,0.97)-rgba(16,36,50,${opacityRight})`,
    '-rotate', '-90',
    gradPng,
  ]);
  execFileSync('convert', [
    src,
    '-resize', '1280x720^',
    '-gravity', 'center',
    '-extent', '1280x720',
    gradPng,
    '-composite',
    outPng,
  ]);
}

function renderMvg(baseArgs, mvgLines, outPng) {
  execFileSync('convert', [...baseArgs, '-draw', mvgLines.join('\n'), outPng]);
}

console.log('Generating high-resolution MediCheck walkthrough frames...');

// ─── Scene 0: Brand Intro Splash ───────────────────────────────────────────
{
  const out = path.join(TMP, 'scene_0.png');
  const bg = path.join(TMP, 'bg_0.png');
  execFileSync('convert', [
    '-size', '1280x720', 'xc:#102432',
    '(', '-size', '900x900', 'radial-gradient:rgba(8,127,130,0.42)-rgba(16,36,50,0)', ')',
    '-gravity', 'center', '-geometry', '+0-40', '-composite',
    bg,
  ]);
  renderMvg([bg], [
    ...gridLines(44, 'rgba(255,255,255,0.04)'),
    // Top step ribbon
    `font '${FONT_BOLD}'`, 'font-size 16', 'gravity North', 'fill #88B3C0',
    `text 0,56 '${esc('01. Welcome   ·   02. Sign In   ·   03. Quality Dashboard')}'`,

    // Calibration rings around shield badge
    'gravity NorthWest',
    'fill none', 'stroke rgba(88,210,212,0.28)', 'stroke-width 2',
    'circle 640,278 736,278',
    'stroke rgba(255,255,255,0.14)', 'stroke-width 1.5',
    'circle 640,278 716,278',
    // Teal rounded square emblem
    'fill #087F82', 'stroke rgba(255,255,255,0.28)', 'stroke-width 2',
    'roundrectangle 580,218 700,338 28,28',
    // Shield + checkmark icon inside
    'fill none', 'stroke #FFFFFF', 'stroke-width 5', 'stroke-linejoin round', 'stroke-linecap round',
    "path 'M 640,242 L 674,256 L 674,282 C 674,303 660,320 640,326 C 620,320 606,303 606,282 L 606,256 Z'",
    'stroke-width 6',
    "path 'M 624,282 L 636,294 L 658,270'",

    // Titles
    'stroke none', 'gravity North',
    `font '${FONT_BOLD}'`, 'font-size 78', 'fill #FFFFFF',
    `text 0,382 '${esc('MediCheck')}'`,
    `font '${FONT_REG}'`, 'font-size 26', 'fill #CBE0E8',
    `text 0,480 '${esc('Smarter Medicine Quality. Transparent Verification.')}'`,
    `font '${FONT_BOLD}'`, 'font-size 18', 'fill #74D2D4',
    `text 0,536 '${esc('AI-Assisted Medicine Quality Intelligence & Verification System')}'`,

    // Progress bar
    'gravity NorthWest',
    'fill rgba(255,255,255,0.16)', 'roundrectangle 500,606 780,612 3,3',
    'fill #58D2D4', 'roundrectangle 500,606 692,612 3,3',
  ], out);
  console.log('  Rendered scene_0.png');
}

// ─── Scene 1: Role-Based Sign In & Registration ────────────────────────────
{
  const out = path.join(TMP, 'scene_1.png');
  const bg = path.join(TMP, 'bg_1.png');
  makePhotoBg('src/assets/images/hero_medicheck_lab_1798648664673.jpg', bg, 0.56);

  renderMvg([bg], [
    'gravity NorthWest',
    `font '${FONT_BOLD}'`, 'font-size 18', 'fill #58D2D4',
    `text 72,62 '${esc('STEP 01  ·  SECURE ACCESS')}'`,

    `font '${FONT_BOLD}'`, 'font-size 52', 'fill #FFFFFF',
    `text 72,118 '${esc('Role-Based Sign In')}'`,
    `text 72,178 '${esc('& Registration')}'`,

    `font '${FONT_REG}'`, 'font-size 22', 'fill #CBDDE5',
    `text 72,260 '${esc('Salted password hashing, protected sessions, and clear')}'`,
    `text 72,292 '${esc('permissions tailored to every team member.')}'`,

    // 3 role cards
    'fill rgba(16,36,50,0.72)', 'stroke rgba(88,210,212,0.55)', 'stroke-width 1.5',
    'roundrectangle 72,366 580,438 14,14',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 19', 'fill #FFFFFF',
    `text 98,382 '${esc('Admin')}'`,
    `font '${FONT_REG}'`, 'font-size 15', 'fill #BFD2DC',
    `text 98,408 '${esc('Audit logs, deletions, recall closure & full governance')}'`,

    'fill rgba(16,36,50,0.68)', 'stroke rgba(255,255,255,0.22)', 'stroke-width 1.5',
    'roundrectangle 72,456 580,528 14,14',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 19', 'fill #FFFFFF',
    `text 98,472 '${esc('Laboratory Staff')}'`,
    `font '${FONT_REG}'`, 'font-size 15', 'fill #BFD2DC',
    `text 98,498 '${esc('Register medicines, log screening tests & issue PDF reports')}'`,

    'fill rgba(16,36,50,0.68)', 'stroke rgba(255,255,255,0.22)', 'stroke-width 1.5',
    'roundrectangle 72,546 580,618 14,14',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 19', 'fill #FFFFFF',
    `text 98,562 '${esc('Public Viewer')}'`,
    `font '${FONT_REG}'`, 'font-size 15', 'fill #BFD2DC',
    `text 98,588 '${esc('Read-only analytics & safe public QR verification')}'`,

    // Login card mockup on right
    'fill #FFFFFF', 'stroke #DCE6E8', 'stroke-width 2',
    'roundrectangle 736,124 1208,600 22,22',
    // Segmented switcher
    'stroke none', 'fill #F1F6F6', 'roundrectangle 774,166 1170,214 12,12',
    'fill #FFFFFF', 'roundrectangle 780,172 968,208 9,9',
    `font '${FONT_BOLD}'`, 'font-size 15', 'fill #142B3B',
    `text 848,182 '${esc('Sign In')}'`,
    `font '${FONT_REG}'`, 'font-size 15', 'fill #506676',
    `text 1014,182 '${esc('Create Account')}'`,

    `font '${FONT_BOLD}'`, 'font-size 28', 'fill #142B3B',
    `text 774,244 '${esc('Welcome back')}'`,
    `font '${FONT_REG}'`, 'font-size 15', 'fill #506676',
    `text 774,284 '${esc('Sign in to open your MediCheck workspace.')}'`,

    `font '${FONT_BOLD}'`, 'font-size 13', 'fill #142B3B',
    `text 774,332 '${esc('Email Address')}'`,
    'fill #F7FAFA', 'stroke #C1D1D5', 'stroke-width 1.5',
    'roundrectangle 774,354 1170,402 10,10',
    'stroke none', `font '${FONT_REG}'`, 'font-size 15', 'fill #465E6E',
    `text 794,369 '${esc('analyst@laboratory.org')}'`,

    `font '${FONT_BOLD}'`, 'font-size 13', 'fill #142B3B',
    `text 774,424 '${esc('Password')}'`,
    'fill #F7FAFA', 'stroke #C1D1D5', 'stroke-width 1.5',
    'roundrectangle 774,446 1170,494 10,10',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 18', 'fill #465E6E',
    `text 794,460 '${esc('••••••••••••')}'`,

    'fill #087F82', 'roundrectangle 774,520 1170,570 12,12',
    `font '${FONT_BOLD}'`, 'font-size 16', 'fill #FFFFFF',
    `text 882,535 '${esc('Sign In to Dashboard')}'`,
  ], out);
  console.log('  Rendered scene_1.png');
}

// ─── Scene 2: Quality Dashboard & Live Charts ──────────────────────────────
{
  const out = path.join(TMP, 'scene_2.png');
  renderMvg(['-size', '1280x720', 'xc:#F3F7F7'], [
    'gravity NorthWest',
    // Sidebar
    'fill #102432', 'rectangle 0,0 214,720',
    'fill #087F82', 'roundrectangle 22,26 54,58 8,8',
    'fill none', 'stroke #FFFFFF', 'stroke-width 2',
    "path 'M 38,32 L 46,35 L 46,42 C 46,48 42,51 38,53 C 34,51 30,48 30,42 L 30,35 Z'",
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 20', 'fill #FFFFFF',
    `text 64,31 '${esc('MediCheck')}'`,

    // Active nav item
    'fill #087F82', 'roundrectangle 16,96 198,136 10,10',
    `font '${FONT_BOLD}'`, 'font-size 14', 'fill #FFFFFF',
    `text 36,108 '${esc('Dashboard')}'`,
    `font '${FONT_REG}'`, 'font-size 14', 'fill #BDD0DA',
    `text 36,158 '${esc('Medicines & Batches')}'`,
    `text 36,202 '${esc('Quality Testing')}'`,
    `text 36,246 '${esc('AI Quality Analysis')}'`,
    `text 36,290 '${esc('Testing Reports')}'`,
    `text 36,334 '${esc('QR Verification')}'`,
    `text 36,378 '${esc('Expiry & Alerts')}'`,
    `text 36,422 '${esc('Analytics')}'`,

    // Top bar
    'fill #FFFFFF', 'rectangle 214,0 1280,68',
    'stroke #DCE6E8', 'stroke-width 1.5', 'line 214,68 1280,68',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 20', 'fill #142B3B',
    `text 248,22 '${esc('STEP 02  ·  Live Quality Dashboard')}'`,
    'fill #087F82', 'roundrectangle 1082,16 1244,52 10,10',
    `font '${FONT_BOLD}'`, 'font-size 14', 'fill #FFFFFF',
    `text 1110,25 '${esc('+ Record Test')}'`,

    // Hero banner
    'fill #102432', 'roundrectangle 248,92 1244,240 18,18',
    `font '${FONT_BOLD}'`, 'font-size 14', 'fill #69D1D3',
    `text 288,120 '${esc('REAL SQLITE RECORDS  ·  INSTANT OVERVIEW')}'`,
    `font '${FONT_BOLD}'`, 'font-size 34', 'fill #FFFFFF',
    `text 288,150 '${esc('Welcome to your Quality Workspace')}'`,
    `font '${FONT_REG}'`, 'font-size 16', 'fill #BDD0DA',
    `text 288,200 '${esc('6 medicines · 8 tracked batches · live Pass vs. Fail monitoring & alerts')}'`,

    // Pass rate ring (78% = 281 deg starting at -90)
    'push graphic-context',
    'fill transparent', 'stroke rgba(255,255,255,0.16)', 'stroke-width 9',
    'circle 1140,166 1188,166',
    'pop graphic-context',
    'push graphic-context',
    'fill transparent', 'stroke #58D2D4', 'stroke-width 9', 'stroke-linecap round',
    strokeArc(1140, 166, 48, -90, 191, 72),
    'pop graphic-context',
    'fill #102432', 'stroke none', 'circle 1140,166 1183,166',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 24', 'fill #FFFFFF',
    `text 1114,151 '${esc('78%')}'`,

    // 5 KPI cards
    ...[
      { x: 248, label: 'Total Medicines', val: '6', color: '#142B3B' },
      { x: 450, label: 'Registered Batches', val: '8', color: '#087F82' },
      { x: 652, label: 'Pending Tests', val: '1', color: '#B45309' },
      { x: 854, label: 'Failed Checks', val: '5', color: '#C94F4F' },
      { x: 1056, label: 'Reports Issued', val: '4', color: '#16845B' },
    ].flatMap((k) => [
      'fill #FFFFFF', 'stroke #DCE6E8', 'stroke-width 1.5',
      `roundrectangle ${k.x},266 ${k.x + 188},374 14,14`,
      'stroke none', `font '${FONT_BOLD}'`, 'font-size 14', 'fill #506676',
      `text ${k.x + 20},288 '${esc(k.label)}'`,
      `font '${FONT_BOLD}'`, 'font-size 40', `fill ${k.color}`,
      `text ${k.x + 20},318 '${k.val}'`,
    ]),

    // Stacked bar chart card
    'fill #FFFFFF', 'stroke #DCE6E8', 'stroke-width 1.5',
    'roundrectangle 248,402 912,684 16,16',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 19', 'fill #142B3B',
    `text 280,426 '${esc('Monthly Testing Activity')}'`,
    `font '${FONT_REG}'`, 'font-size 13', 'fill #506676',
    `text 280,454 '${esc('Stacked Pass (Green) vs. Fail (Red) evaluations from SQLite')}'`,
    'stroke #DCE6E8', 'stroke-width 1.5', 'line 288,634 872,634',
    'stroke none',
    'fill #16845B', 'roundrectangle 326,536 384,634 6,6',
    'fill #16845B', 'roundrectangle 436,556 494,634 6,6',
    'fill #16845B', 'roundrectangle 546,590 604,634 6,6',
    'fill #C94F4F', 'roundrectangle 546,534 604,586 6,6',
    'fill #16845B', 'roundrectangle 656,576 714,634 6,6',
    'fill #C94F4F', 'roundrectangle 656,512 714,572 6,6',
    'fill #16845B', 'roundrectangle 766,496 824,634 6,6',
    `font '${FONT_BOLD}'`, 'font-size 13', 'fill #506676',
    `text 342,646 'Aug'`, `text 452,646 'Sep'`, `text 562,646 'Oct'`,
    `text 672,646 'Nov'`, `text 782,646 'Dec'`,

    // Doughnut card (draw clean base pie/wedge rings, punch crisp white center circle!)
    'fill #FFFFFF', 'stroke #DCE6E8', 'stroke-width 1.5',
    'roundrectangle 938,402 1244,684 16,16',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 19', 'fill #142B3B',
    `text 968,426 '${esc('Pass vs. Fail')}'`,
    'push graphic-context',
    'fill transparent', 'stroke #16845B', 'stroke-width 24', 'stroke-linecap butt',
    strokeArc(1091, 562, 68, -12, 270, 96),
    'pop graphic-context',
    'push graphic-context',
    'fill transparent', 'stroke #C94F4F', 'stroke-width 24', 'stroke-linecap butt',
    strokeArc(1091, 562, 68, -90, -12, 48),
    'pop graphic-context',
    'fill #FFFFFF', 'stroke none', 'circle 1091,562 1147,562',
    'stroke none', 'gravity NorthWest',
    `font '${FONT_BOLD}'`, 'font-size 22', 'fill #142B3B',
    `text 1054,544 '${esc('18 / 23')}'`,
    `font '${FONT_REG}'`, 'font-size 12', 'fill #506676',
    `text 1058,574 '${esc('PASS RATE')}'`,
  ], out);
  console.log('  Rendered scene_2.png');
}

// ─── Scene 3: Quality Testing & AI-Assisted Analysis ───────────────────────
{
  const out = path.join(TMP, 'scene_3.png');
  const bg = path.join(TMP, 'bg_3.png');
  makePhotoBg('src/assets/images/medicheck_workflow_qc_1798648666287.jpg', bg, 0.56);

  renderMvg([bg], [
    'gravity NorthWest',
    `font '${FONT_BOLD}'`, 'font-size 18', 'fill #58D2D4',
    `text 72,60 '${esc('STEP 03  ·  SCREENING & AI ANALYSIS')}'`,

    `font '${FONT_BOLD}'`, 'font-size 52', 'fill #FFFFFF',
    `text 72,108 '${esc('Instant Reference-Limit')}'`,
    `text 72,168 '${esc('Checking & Insights')}'`,

    `font '${FONT_REG}'`, 'font-size 21', 'fill #CBDDE5',
    `text 72,248 '${esc('Compare screening values across pH, Assay, Dissolution,')}'`,
    `text 72,280 '${esc('Moisture Content, Weight Variation, and Visual Checks.')}'`,

    // White analysis card
    'fill #FFFFFF', 'stroke #DCE6E8', 'stroke-width 2',
    'roundrectangle 72,340 1208,658 20,20',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 22', 'fill #142B3B',
    `text 112,374 '${esc('Batch MC-AZM-2512  ·  Automated Decision-Support Review')}'`,
    `font '${FONT_REG}'`, 'font-size 14', 'fill #506676',
    `text 112,406 '${esc('AI-assisted insights with transparent rule-based fallback  ·  Not regulatory certification')}'`,

    // Row 1: Assay PASS
    `font '${FONT_BOLD}'`, 'font-size 17', 'fill #142B3B',
    `text 112,458 '${esc('Assay (Potency)')}'`,
    `fill #16845B`,
    `text 984,458 '${esc('96.40 %   ·   PASS')}'`,
    'fill #DAEBE9', 'roundrectangle 112,488 1168,504 8,8',
    'fill #B45309', 'stroke #FFFFFF', 'stroke-width 3', 'circle 310,496 322,496',

    // Row 2: Dissolution FAIL
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 17', 'fill #142B3B',
    `text 112,526 '${esc('Dissolution')}'`,
    `fill #C94F4F`,
    `text 782,526 '${esc('72.40 %   ·   FAIL (7.60% below min limit 80%)')}'`,
    'fill #FBECEC', 'roundrectangle 112,556 1168,572 8,8',
    'fill #C94F4F', 'stroke #FFFFFF', 'stroke-width 3', 'circle 136,564 148,564',

    // Row 3: Moisture FAIL
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 17', 'fill #142B3B',
    `text 112,594 '${esc('Moisture Content')}'`,
    `fill #C94F4F`,
    `text 782,594 '${esc('6.30 %   ·   FAIL (1.30% above max limit 5%)')}'`,
    'fill #FBECEC', 'roundrectangle 112,624 1168,640 8,8',
    'fill #C94F4F', 'stroke #FFFFFF', 'stroke-width 3', 'circle 1144,632 1156,632',
  ], out);
  console.log('  Rendered scene_3.png');
}

// ─── Scene 4: Branded PDF Reports & Real Scannable QR Code ─────────────────
{
  const out = path.join(TMP, 'scene_4.png');
  const bg = path.join(TMP, 'bg_4.png');
  makePhotoBg('src/assets/images/medicheck_tablet_assay_1798648667031.jpg', bg, 0.56);
  const preOut = path.join(TMP, 'scene_4_pre.png');

  renderMvg([bg], [
    'gravity NorthWest',
    `font '${FONT_BOLD}'`, 'font-size 18', 'fill #58D2D4',
    `text 72,62 '${esc('STEP 04  ·  VERIFICATION & REPORTING')}'`,

    `font '${FONT_BOLD}'`, 'font-size 44', 'fill #FFFFFF',
    `text 72,118 '${esc('Branded PDF Reports')}'`,
    `text 72,172 '${esc('& Scannable QR Codes')}'`,

    `font '${FONT_REG}'`, 'font-size 20', 'fill #CBDDE5',
    `text 72,250 '${esc('Generate downloadable A4 verification dossiers with')}'`,
    `text 72,280 '${esc('privacy-safe public batch verification pages.')}'`,

    // Highlight strips with crisp vector checkmarks
    'fill rgba(22,132,91,0.28)', 'stroke #16845B', 'stroke-width 1.5',
    'roundrectangle 72,368 564,428 12,12',
    'fill none', 'stroke #4FD1A5', 'stroke-width 3', 'stroke-linecap round', 'stroke-linejoin round',
    "path 'M 98,399 L 104,405 L 115,392'",
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 18', 'fill #E7F6EF',
    `text 130,387 '${esc('Scan QR to verify batch publicly')}'`,

    'fill rgba(8,127,130,0.28)', 'stroke #45C4C7', 'stroke-width 1.5',
    'roundrectangle 72,446 564,506 12,12',
    'fill none', 'stroke #68DFE2', 'stroke-width 3', 'stroke-linecap round', 'stroke-linejoin round',
    "path 'M 98,477 L 104,483 L 115,470'",
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 18', 'fill #E6F4F4',
    `text 130,465 '${esc('Zero private user emails exposed')}'`,

    // Right report preview card
    'fill #FFFFFF', 'stroke #DCE6E8', 'stroke-width 2',
    'roundrectangle 644,96 1208,624 22,22',
    // Dark navy header inside report card
    'stroke none', 'fill #142B3B',
    'roundrectangle 644,96 1208,192 22,22',
    'rectangle 644,158 1208,192',
    `font '${FONT_BOLD}'`, 'font-size 26', 'fill #FFFFFF',
    `text 684,120 '${esc('MediCheck')}'`,
    `font '${FONT_REG}'`, 'font-size 13', 'fill #9BB4C2',
    `text 684,156 '${esc('Verification Report')}'`,
    `font '${FONT_BOLD}'`, 'font-size 16', 'fill #FFFFFF',
    `text 1018,124 '${esc('MC-RPT-2026-0001')}'`,
    `font '${FONT_BOLD}'`, 'font-size 13', 'fill #58D2D4',
    `text 1052,150 '${esc('VRF-PAR-2601A')}'`,

    `font '${FONT_BOLD}'`, 'font-size 13', 'fill #506676',
    `text 684,222 '${esc('OVERALL SCREENING STATUS')}'`,
    `font '${FONT_BOLD}'`, 'font-size 40', 'fill #16845B',
    `text 684,244 '${esc('PASS')}'`,
    `font '${FONT_BOLD}'`, 'font-size 21', 'fill #142B3B',
    `text 684,300 '${esc('Paracetamol 500mg Tablets')}'`,
    `font '${FONT_REG}'`, 'font-size 14', 'fill #506676',
    `text 684,332 '${esc('Vertex Pharma Labs  ·  Batch MC-PAR-2601')}'`,

    'stroke #DCE6E8', 'stroke-width 1.5', 'line 684,366 1168,366',
    'stroke none',
    ...[
      ['Assay', '99.40 % · PASS', 392],
      ['Dissolution', '92.80 % · PASS', 426],
      ['Moisture', '2.10 % · PASS', 460],
      ['Visual Check', 'Conforms · PASS', 494],
    ].flatMap(([k, v, y]) => [
      `font '${FONT_REG}'`, 'font-size 15', 'fill #142B3B',
      `text 684,${y} '${esc(k)}'`,
      `font '${FONT_BOLD}'`, 'font-size 15', 'fill #16845B',
      `text 810,${y} '${esc(v)}'`,
    ]),

    // QR frame
    'fill #F3F7F7', 'stroke #DCE6E8', 'stroke-width 1.5',
    'roundrectangle 968,386 1170,602 14,14',
    'stroke none', `font '${FONT_BOLD}'`, 'font-size 12', 'fill #142B3B',
    `text 1012,576 '${esc('Scan to Verify Live')}'`,

    `font '${FONT_REG}'`, 'font-size 12', 'fill #506676',
    `text 684,562 '${esc('Software decision-support summary only.')}'`,
    `text 684,582 '${esc('Downloadable PDF + browser print ready.')}'`,
  ], preOut);

  // Composite real scannable QR PNG into the frame!
  execFileSync('convert', [
    preOut,
    qrPngPath,
    '-geometry', '170x170+984+399',
    '-composite',
    out,
  ]);
  console.log('  Rendered scene_4.png (with real scannable QR code)');
}

// ─── Scene 5: Closing Summary ──────────────────────────────────────────────
{
  const out = path.join(TMP, 'scene_5.png');
  const bg = path.join(TMP, 'bg_5.png');
  execFileSync('convert', [
    '-size', '1280x720', 'xc:#102432',
    '(', '-size', '960x960', 'radial-gradient:rgba(8,127,130,0.38)-rgba(16,36,50,0)', ')',
    '-gravity', 'center', '-geometry', '+0-30', '-composite',
    bg,
  ]);

  renderMvg([bg], [
    ...gridLines(44, 'rgba(255,255,255,0.04)'),
    'gravity North',
    `font '${FONT_BOLD}'`, 'font-size 18', 'fill #58D2D4',
    `text 0,104 '${esc('BUILT FOR REAL QUALITY WORKFLOWS')}'`,
    `font '${FONT_BOLD}'`, 'font-size 56', 'fill #FFFFFF',
    `text 0,152 '${esc('Trust Every Batch.')}'`,
    `text 0,218 '${esc('Verify the Evidence.')}'`,

    // 3 feature cards
    'gravity NorthWest',
    ...[
      { x: 124, num: '01  ·  Expiry & Recalls', title: 'Live Shelf-Life Watch', desc: '30-day, 60-day & recall alerts' },
      { x: 480, num: '02  ·  Admin Governance', title: 'Immutable Audit Log', desc: 'Full user & action traceability' },
      { x: 836, num: '03  ·  Full Source Export', title: 'Flask + SQLite ZIP', desc: 'ER, DFD, architecture & tests' },
    ].flatMap((c) => [
      'fill rgba(255,255,255,0.06)', 'stroke rgba(255,255,255,0.16)', 'stroke-width 1.5',
      `roundrectangle ${c.x},336 ${c.x + 320},486 18,18`,
      'stroke none', `font '${FONT_BOLD}'`, 'font-size 15', 'fill #58D2D4',
      `text ${c.x + 28},370 '${esc(c.num)}'`,
      `font '${FONT_BOLD}'`, 'font-size 20', 'fill #FFFFFF',
      `text ${c.x + 28},406 '${esc(c.title)}'`,
      `font '${FONT_REG}'`, 'font-size 14', 'fill #B8CCD6',
      `text ${c.x + 28},440 '${esc(c.desc)}'`,
    ]),

    'gravity North',
    `font '${FONT_BOLD}'`, 'font-size 30', 'fill #FFFFFF',
    `text 0,552 '${esc('MediCheck')}'`,
    `font '${FONT_REG}'`, 'font-size 16', 'fill #9BB4C2',
    `text 0,596 '${esc('Smarter Medicine Quality. Transparent Verification.')}'`,
    `font '${FONT_BOLD}'`, 'font-size 14', 'fill #74D2D4',
    `text 0,636 '${esc('Try Public Lookup:  VRF-PAR-2601A   ·   VRF-IBU-2604G')}'`,
  ], out);
  console.log('  Rendered scene_5.png');
}

// 2. Encode smooth H.264 yuv420p MP4 with crossfades
console.log('Encoding H.264 MP4 with smooth crossfades...');
const pngPaths = [0, 1, 2, 3, 4, 5].map((i) => path.join(TMP, `scene_${i}.png`));
const dur = 5.5;
const fade = 0.6;
const inputs = [];
for (const p of pngPaths) {
  inputs.push('-loop', '1', '-t', String(dur), '-i', p);
}

const filters = [];
for (let i = 0; i < pngPaths.length; i++) {
  filters.push(`[${i}:v]scale=1280:720,format=yuv420p,fps=30,setsar=1[v${i}]`);
}
let prev = 'v0';
for (let i = 1; i < pngPaths.length; i++) {
  const outLabel = i === pngPaths.length - 1 ? 'vout' : `xf${i}`;
  const offset = (i * (dur - fade)).toFixed(2);
  filters.push(`[${prev}][v${i}]xfade=transition=fade:duration=${fade}:offset=${offset}[${outLabel}]`);
  prev = outLabel;
}

execFileSync('ffmpeg', [
  '-y',
  '-loglevel', 'error',
  ...inputs,
  '-filter_complex', filters.join(';'),
  '-map', '[vout]',
  '-c:v', 'libx264',
  '-preset', 'medium',
  '-crf', '22',
  '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart',
  OUT_MP4,
], { stdio: 'inherit' });

fs.rmSync(TMP, { recursive: true, force: true });
const stat = fs.statSync(OUT_MP4);
console.log(`DONE! Saved ${OUT_MP4} (${(stat.size / 1024).toFixed(1)} KB)`);
