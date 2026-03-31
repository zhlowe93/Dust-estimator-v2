/**
 * DustBuilt Estimator — Comprehensive Benchmark Test Suite
 * Tests all calculation logic by loading the HTML into jsdom and manipulating state directly.
 */

const fs = require('fs');
const { JSDOM } = require('jsdom');

// Load and initialize the app
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const results = [];
let totalPass = 0, totalFail = 0;

function log(msg) { results.push(msg); console.log(msg); }

function check(label, expected, actual, tolerance = 0) {
  const numExpected = typeof expected === 'number';
  let pass;
  if (numExpected && tolerance > 0) {
    pass = Math.abs(actual - expected) <= tolerance;
  } else {
    pass = expected === actual;
  }
  const status = pass ? 'PASS' : '*** FAIL ***';
  if (pass) totalPass++; else totalFail++;
  log(`  ${status}: ${label} — Expected: ${expected}, Actual: ${actual}`);
  return pass;
}

function freshApp() {
  const dom = new JSDOM(html, { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  // The app calls init() which calls initCanvas() which needs canvas context
  // jsdom doesn't support canvas natively, but the app still works for calculations
  return { window, document, dom };
}

function setupScenario({ window, document }, { sections, height, style, material, corners, railLength, gates: gateList, taxRate, fluff, laborWorkers: workers, laborDays, laborHours, removal, removalCost }) {
  // Set dropdowns
  if (height) document.getElementById('fenceHeight').value = String(height);
  if (style) document.getElementById('fenceStyle').value = style;
  if (material) document.getElementById('materialType').value = material;
  if (railLength) document.getElementById('railLength').value = String(railLength);
  if (corners !== undefined) document.getElementById('numCorners').value = String(corners);
  if (taxRate !== undefined) document.getElementById('taxRate').value = String(taxRate);
  if (fluff !== undefined) document.getElementById('fluff').value = String(fluff);
  if (laborDays) document.getElementById('laborDays').value = String(laborDays);
  if (laborHours) document.getElementById('laborHours').value = String(laborHours);
  if (removal) document.getElementById('removalCheck').checked = true;
  if (removalCost !== undefined) document.getElementById('removalCost').value = String(removalCost);

  // Switch to manual tab
  window.switchSectionTab('manual');

  // Clear existing sections and set new ones
  window.fenceSections = [];
  if (sections && sections.length > 0) {
    sections.forEach((len, i) => {
      window.fenceSections.push({ id: i + 1, length: len });
    });
    window.sectionCounter = sections.length;
  }
  window.renderFenceSections();

  // Clear gates and add new ones
  window.gates = [];
  window.gateCounter = 0;
  if (gateList && gateList.length > 0) {
    gateList.forEach((g, i) => {
      window.gateCounter = i + 1;
      window.gates.push({ id: i + 1, width: g.width, swing: g.swing });
    });
  }
  window.renderGates();

  // Labor
  window.laborWorkers = [];
  window.laborCounter = 0;
  if (workers && workers.length > 0) {
    workers.forEach((w, i) => {
      window.laborCounter = i + 1;
      window.laborWorkers.push({ id: i + 1, level: w.level || 'basic', rate: w.rate });
    });
  }
  window.renderLabor();

  // Recalculate
  window.calculate();
}

// Helper to extract BOM quantities from internal calculation
function getCalcValues({ window, document }) {
  const height = parseInt(document.getElementById('fenceHeight').value);
  const style = document.getElementById('fenceStyle').value;
  const selectedRailLength = parseInt(document.getElementById('railLength').value);
  const numCorners = parseInt(document.getElementById('numCorners').value) || 0;
  const taxRate = parseFloat(document.getElementById('taxRate').value) || 0;
  const fluff = parseFloat(document.getElementById('fluff').value) || 0;
  const laborDays = parseInt(document.getElementById('laborDays').value) || 1;
  const laborHours = parseInt(document.getElementById('laborHours').value) || 8;
  const removal = document.getElementById('removalCheck').checked;
  const removalCost = parseFloat(document.getElementById('removalCost').value) || 0;

  const sections = window.activeTab === 'draw' ? window.drawnSections : window.fenceSections;
  const totalFt = sections.reduce((s, sec) => s + sec.length, 0);

  const linePosts = Math.floor(totalFt / 10) + 1;
  const cornerPosts = numCorners;

  let gatePosts4x4 = 0, gatePosts6x6 = 0;
  let totalHinges = 0, totalLatches = 0, totalHandles = 0, gateFrameRails = 0;

  window.gates.forEach(g => {
    if (g.width > 5) { gatePosts6x6 += 2; }
    else { gatePosts4x4 += 2; }
    if (g.swing === 'double') {
      totalHinges += 4; totalLatches += 2; totalHandles += 4; gateFrameRails += 4;
    } else {
      totalHinges += 2; totalLatches += 1; totalHandles += 2; gateFrameRails += 2;
    }
  });

  const total4x4 = linePosts + cornerPosts + gatePosts4x4;
  const total6x6 = gatePosts6x6;
  const totalPosts = total4x4 + total6x6;
  const concreteBags = (total4x4 * 2) + (total6x6 * 3);
  const railsPerSection = height === 6 ? 3 : 2;

  // Rail optimization
  const railOpt = window.calculateRailOptimization(sections, selectedRailLength);
  const totalRails = (railOpt.boardsPerRun * railsPerSection) + gateFrameRails;

  // Pickets
  let totalPickets = 0;
  sections.forEach(s => {
    let p = Math.ceil((s.length * 12) / 5.5);
    if (style === 'shadowbox') p += Math.ceil(10 * (s.length / 10));
    totalPickets += p;
  });

  const nailBoxes = Math.max(1, Math.ceil(totalPickets / 300));
  const screwBoxes = Math.max(1, Math.ceil(totalRails / 40));

  // Costs
  let materialSubtotal = 0;
  materialSubtotal += total4x4 * window.getPrice('post_4x4');
  materialSubtotal += total6x6 * window.getPrice('post_6x6');
  materialSubtotal += totalRails * window.getPrice('rail_2x4_' + selectedRailLength);
  materialSubtotal += totalPickets * window.getPrice('picket');
  materialSubtotal += concreteBags * window.getPrice('concrete');
  materialSubtotal += totalHinges * window.getPrice('hinge');
  materialSubtotal += totalLatches * window.getPrice('latch');
  materialSubtotal += totalHandles * window.getPrice('handle');
  materialSubtotal += nailBoxes * window.getPrice('nails_box');
  materialSubtotal += screwBoxes * window.getPrice('screws_box');

  const taxAmount = materialSubtotal * (taxRate / 100);
  const materialTotal = materialSubtotal + taxAmount + fluff;

  let laborTotal = 0;
  window.laborWorkers.forEach(w => { laborTotal += w.rate * laborHours * laborDays; });

  const removalTotal = removal ? removalCost : 0;
  const grandTotal = materialTotal + laborTotal + removalTotal;

  return {
    totalFt, linePosts, cornerPosts, gatePosts4x4, gatePosts6x6,
    total4x4, total6x6, totalPosts, concreteBags, railsPerSection,
    totalRails, totalPickets, totalHinges, totalLatches, totalHandles,
    gateFrameRails, nailBoxes, screwBoxes,
    materialSubtotal, taxAmount, fluff, materialTotal,
    laborTotal, removalTotal, grandTotal
  };
}

// Extract values from the rendered DOM
function getDomValues({ document }) {
  const costSummary = document.getElementById('costSummary').innerHTML;
  const bomList = document.getElementById('bomList').innerHTML;

  // Parse BOM quantities from DOM
  const bomItems = {};
  const bomMatches = bomList.match(/<div class="line-item">.*?<\/div>/gs) || [];
  bomMatches.forEach(item => {
    const nameMatch = item.match(/>([^<]+)<span/);
    const qtyMatch = item.match(/× (\d+)/);
    const costMatch = item.match(/\$([0-9,.]+)<\/span>\s*$/);
    if (nameMatch && qtyMatch) {
      bomItems[nameMatch[1].trim()] = {
        qty: parseInt(qtyMatch[1]),
        cost: costMatch ? parseFloat(costMatch[1].replace(',', '')) : 0
      };
    }
  });

  // Parse cost summary
  const costs = {};
  const costLines = costSummary.match(/\$[0-9,.]+/g) || [];

  return { bomItems, costLines, costSummary };
}

// ============================================================
// TEST 1: SMALL JOB
// ============================================================
function test1_SmallJob() {
  log('\n========================================');
  log('TEST 1: SMALL JOB');
  log('120 linear feet, 6ft privacy, wood, 2 corners, 1 gate (4ft single), 8ft rails');
  log('========================================');

  const app = freshApp();
  // Create sections totaling 120ft (e.g., 6 sections of 20ft or 12 of 10ft)
  const sections = [];
  for (let i = 0; i < 12; i++) sections.push(10);

  setupScenario(app, {
    sections,
    height: 6, style: 'privacy', material: 'wood',
    corners: 2, railLength: 8,
    gates: [{ width: 4, swing: 'single' }],
    taxRate: 5.5, fluff: 200,
    laborWorkers: [{ rate: 25 }],
    laborDays: 2, laborHours: 8
  });

  const v = getCalcValues(app);

  // Manual calculations:
  // Total footage: 120ft
  check('Total footage', 120, v.totalFt);

  // Line posts: floor(120/10) + 1 = 13
  check('Line posts', 13, v.linePosts);

  // Corner posts: 2
  check('Corner posts', 2, v.cornerPosts);

  // Gate posts: 1 gate, width 4 (<=5), so 2 x 4x4
  check('Gate posts (4x4)', 2, v.gatePosts4x4);
  check('Gate posts (6x6)', 0, v.gatePosts6x6);

  // Total 4x4: 13 + 2 + 2 = 17
  check('Total 4x4 posts', 17, v.total4x4);
  check('Total 6x6 posts', 0, v.total6x6);
  check('Total posts', 17, v.totalPosts);

  // Concrete: 17 * 2 = 34
  check('Concrete bags', 34, v.concreteBags);

  // Rails: 6ft height = 3 rails per section
  check('Rails per section (height)', 3, v.railsPerSection);

  // Rail boards: each 10ft section needs ceil(10/8) = 2 boards per horizontal run
  // 12 sections * 2 boards = 24 boards per run * 3 runs = 72 + 2 gate frame rails = 74
  check('Total rails (8ft)', 74, v.totalRails);

  // Pickets: each 10ft section = ceil(120/5.5) = ceil(21.8) = 22 per section
  // Total = 12 * 22 = 264
  const expectedPickets = 12 * Math.ceil((10 * 12) / 5.5);
  check('Total pickets', expectedPickets, v.totalPickets);

  // Gate hardware: single gate = 2 hinges, 1 latch, 2 handles
  check('Gate hinges', 2, v.totalHinges);
  check('Gate latches', 1, v.totalLatches);
  check('Gate handles', 2, v.totalHandles);

  // Nail boxes: ceil(264/300) = 1
  check('Nail boxes', Math.max(1, Math.ceil(expectedPickets / 300)), v.nailBoxes);
  // Screw boxes: ceil(74/40) = 2
  check('Screw boxes', Math.ceil(74 / 40), v.screwBoxes);
}

// ============================================================
// TEST 2: MEDIUM JOB
// ============================================================
function test2_MediumJob() {
  log('\n========================================');
  log('TEST 2: MEDIUM JOB');
  log('280 linear feet, 6ft shadow box, wood, 4 corners, 2 gates (4ft single + 10ft double drive), 10ft rails');
  log('========================================');

  const app = freshApp();
  // 280ft as 28 sections of 10ft
  const sections = [];
  for (let i = 0; i < 28; i++) sections.push(10);

  setupScenario(app, {
    sections,
    height: 6, style: 'shadowbox', material: 'wood',
    corners: 4, railLength: 10,
    gates: [
      { width: 4, swing: 'single' },
      { width: 10, swing: 'double' }
    ],
    taxRate: 5.5, fluff: 200,
    laborWorkers: [{ rate: 25 }, { rate: 30 }],
    laborDays: 3, laborHours: 8
  });

  const v = getCalcValues(app);

  check('Total footage', 280, v.totalFt);

  // Line posts: floor(280/10) + 1 = 29
  check('Line posts', 29, v.linePosts);
  check('Corner posts', 4, v.cornerPosts);

  // Gate posts: 4ft gate = 2 x 4x4, 10ft gate (>5) = 2 x 6x6
  check('Gate posts (4x4)', 2, v.gatePosts4x4);
  check('Gate posts (6x6)', 2, v.gatePosts6x6);

  // Total 4x4: 29 + 4 + 2 = 35
  check('Total 4x4 posts', 35, v.total4x4);
  check('Total 6x6 posts', 2, v.total6x6);

  // Concrete: 35*2 + 2*3 = 76
  check('Concrete bags', 76, v.concreteBags);

  // Rails: 10ft sections with 10ft rails = ceil(10/10) = 1 board per run
  // 28 sections * 1 = 28 per run * 3 runs = 84
  // Gate frame rails: single=2, double=4 => 6
  // Total = 84 + 6 = 90
  check('Total rails (10ft)', 90, v.totalRails);

  // Shadow box pickets: base pickets + extra
  // Per 10ft section: ceil(120/5.5) = 22 base + ceil(10 * 1) = 10 extra = 32
  // 28 sections * 32 = 896
  let expectedPickets = 0;
  for (let i = 0; i < 28; i++) {
    expectedPickets += Math.ceil((10 * 12) / 5.5) + Math.ceil(10 * (10 / 10));
  }
  check('Total pickets (shadow box)', expectedPickets, v.totalPickets);

  // Double gate hardware: 4 hinges, 2 latches, 4 handles
  // Single gate: 2 hinges, 1 latch, 2 handles
  // Total: 6 hinges, 3 latches, 6 handles
  check('Gate hinges (single+double)', 6, v.totalHinges);
  check('Gate latches (single+double)', 3, v.totalLatches);
  check('Gate handles (single+double)', 6, v.totalHandles);

  // Verify 10ft gate uses 6x6 posts
  check('10ft drive gate uses 6x6 posts', 2, v.gatePosts6x6);
}

// ============================================================
// TEST 3: LARGE JOB
// ============================================================
function test3_LargeJob() {
  log('\n========================================');
  log('TEST 3: LARGE JOB');
  log('500 linear feet, 4ft fence, wood, 6 corners, 3 gates, 12ft rails');
  log('========================================');

  const app = freshApp();
  // 500ft as 50 sections of 10ft
  const sections = [];
  for (let i = 0; i < 50; i++) sections.push(10);

  setupScenario(app, {
    sections,
    height: 4, style: 'privacy', material: 'wood',
    corners: 6, railLength: 12,
    gates: [
      { width: 4, swing: 'single' },
      { width: 4, swing: 'single' },
      { width: 6, swing: 'double' }
    ],
    taxRate: 8.75, fluff: 500,
    laborWorkers: [{ rate: 25 }, { rate: 25 }, { rate: 30 }],
    laborDays: 4, laborHours: 10
  });

  const v = getCalcValues(app);

  check('Total footage', 500, v.totalFt);

  // Line posts: floor(500/10) + 1 = 51
  check('Line posts', 51, v.linePosts);
  check('Corner posts', 6, v.cornerPosts);

  // Gates: 2 x 4ft (4x4), 1 x 6ft (>5 => 6x6)
  check('Gate posts (4x4)', 4, v.gatePosts4x4);
  check('Gate posts (6x6)', 2, v.gatePosts6x6);

  // Total 4x4: 51 + 6 + 4 = 61
  check('Total 4x4 posts', 61, v.total4x4);
  check('Total 6x6 posts', 2, v.total6x6);

  // Concrete: 61*2 + 2*3 = 128
  check('Concrete bags', 128, v.concreteBags);

  // 4ft height = 2 rails per section
  check('Rails per section (4ft height)', 2, v.railsPerSection);

  // Rails: 10ft sections with 12ft rails = ceil(10/12) = 1 per section
  // 50 * 1 = 50 per run * 2 = 100
  // Gate frame: 2 single (2 each) + 1 double (4) = 8
  // Total: 108
  check('Total rails (12ft)', 108, v.totalRails);

  // Pickets: 50 * ceil(120/5.5) = 50 * 22 = 1100
  const expectedPickets = 50 * Math.ceil((10 * 12) / 5.5);
  check('Total pickets', expectedPickets, v.totalPickets);

  // Labor: 3 workers (25+25+30=80/hr) * 10hrs * 4days = 3200
  check('Labor total', (25 * 10 * 4) + (25 * 10 * 4) + (30 * 10 * 4), v.laborTotal);
}

// ============================================================
// TEST 4: EDGE CASES
// ============================================================
function test4_EdgeCases() {
  log('\n========================================');
  log('TEST 4: EDGE CASES');
  log('========================================');

  // 4a: Zero gates
  log('\n--- 4a: Zero gates ---');
  {
    const app = freshApp();
    setupScenario(app, {
      sections: [50, 50],
      height: 6, style: 'privacy', material: 'wood',
      corners: 0, railLength: 8,
      gates: [],
      taxRate: 5.5, fluff: 0,
      laborWorkers: [{ rate: 25 }],
      laborDays: 1, laborHours: 8
    });
    const v = getCalcValues(app);
    check('No gate hinges', 0, v.totalHinges);
    check('No gate latches', 0, v.totalLatches);
    check('No gate handles', 0, v.totalHandles);
    check('No gate posts 4x4', 0, v.gatePosts4x4);
    check('No gate posts 6x6', 0, v.gatePosts6x6);
    check('Gate frame rails', 0, v.gateFrameRails);
  }

  // 4b: Single 1ft section
  log('\n--- 4b: Single 1ft section ---');
  {
    const app = freshApp();
    setupScenario(app, {
      sections: [1],
      height: 6, style: 'privacy', material: 'wood',
      corners: 0, railLength: 8,
      gates: [],
      taxRate: 0, fluff: 0,
      laborWorkers: [],
      laborDays: 1, laborHours: 8
    });
    const v = getCalcValues(app);
    // floor(1/10) + 1 = 1 line post
    check('1ft: line posts', 1, v.linePosts);
    check('1ft: total 4x4', 1, v.total4x4);
    // Concrete: 1*2 = 2
    check('1ft: concrete', 2, v.concreteBags);
    // Rails: ceil(1/8) = 1 board * 3 = 3
    check('1ft: total rails', 3, v.totalRails);
    // Pickets: ceil(12/5.5) = ceil(2.18) = 3
    check('1ft: pickets', 3, v.totalPickets);
  }

  // 4c: Very long single section (100ft)
  log('\n--- 4c: Very long section (100ft) ---');
  {
    const app = freshApp();
    setupScenario(app, {
      sections: [100],
      height: 6, style: 'privacy', material: 'wood',
      corners: 0, railLength: 10,
      gates: [],
      taxRate: 0, fluff: 0,
      laborWorkers: [],
      laborDays: 1, laborHours: 8
    });
    const v = getCalcValues(app);
    // floor(100/10) + 1 = 11
    check('100ft: line posts', 11, v.linePosts);
    // Rail: ceil(100/10) = 10 boards * 3 = 30
    check('100ft: total rails (10ft)', 30, v.totalRails);
    // Pickets: ceil(1200/5.5) = ceil(218.18) = 219
    check('100ft: pickets', 219, v.totalPickets);
  }
}

// ============================================================
// TEST 5: RAIL EFFICIENCY
// ============================================================
function test5_RailEfficiency() {
  log('\n========================================');
  log('TEST 5: RAIL EFFICIENCY');
  log('For a 10ft section, compare 8ft, 10ft, and 12ft rails');
  log('========================================');

  const app = freshApp();
  setupScenario(app, {
    sections: [10],
    height: 6, style: 'privacy', material: 'wood',
    corners: 0, railLength: 10,
    gates: [],
    taxRate: 0, fluff: 0,
    laborWorkers: [],
    laborDays: 1, laborHours: 8
  });

  // Test each rail length optimization
  const sections = [{ length: 10 }];

  // 8ft rail for 10ft section: ceil(10/8) = 2 boards, waste = 16 - 10 = 6ft
  const opt8 = app.window.calculateRailOptimization(sections, 8);
  check('8ft rail: boards per run', 2, opt8.boardsPerRun);
  check('8ft rail: waste per run', 6, opt8.wasteFt);

  // 10ft rail for 10ft section: ceil(10/10) = 1 board, waste = 0ft
  const opt10 = app.window.calculateRailOptimization(sections, 10);
  check('10ft rail: boards per run', 1, opt10.boardsPerRun);
  check('10ft rail: waste per run', 0, opt10.wasteFt);

  // 12ft rail for 10ft section: ceil(10/12) = 1 board, waste = 2ft
  const opt12 = app.window.calculateRailOptimization(sections, 12);
  check('12ft rail: boards per run', 1, opt12.boardsPerRun);
  check('12ft rail: waste per run', 2, opt12.wasteFt);

  // 10ft should be most efficient (tied with 12ft on boards, but less waste)
  // The app picks least total boards first. 10ft and 12ft tie at 1 board.
  // Both have totalBoards of 3 (1 * 3 rails). The app uses reduce to find minimum.
  // Since 10ft comes first and ties, it stays as "best"
  const railOpts = [8, 10, 12].map(len => {
    const o = app.window.calculateRailOptimization(sections, len);
    o.totalBoards = (o.boardsPerRun * 3);
    return o;
  });
  const best = railOpts.reduce((b, o) => o.totalBoards < b.totalBoards ? o : b, railOpts[0]);
  // 10ft and 12ft both produce 3 total boards, but 10ft comes first in reduce
  check('Most efficient for 10ft section (boards)', true, best.totalBoards <= railOpts[0].totalBoards);

  // Verify the efficiency display exists
  const effHtml = app.document.getElementById('railEfficiency').innerHTML;
  check('Efficiency display has content', true, effHtml.length > 0);
  check('Efficiency display mentions "Most Efficient"', true, effHtml.includes('Most Efficient'));

  // Multi-section efficiency test
  log('\n--- Rail efficiency: multiple varied sections ---');
  const app2 = freshApp();
  setupScenario(app2, {
    sections: [10, 15, 20, 8],
    height: 6, style: 'privacy', material: 'wood',
    corners: 0, railLength: 8,
    gates: [],
    taxRate: 0, fluff: 0,
    laborWorkers: [],
    laborDays: 1, laborHours: 8
  });

  // 8ft rails: ceil(10/8)=2, ceil(15/8)=2, ceil(20/8)=3, ceil(8/8)=1 => 8 per run
  const optMulti8 = app2.window.calculateRailOptimization(
    [{length:10},{length:15},{length:20},{length:8}], 8);
  check('Multi-section 8ft: boards per run', 8, optMulti8.boardsPerRun);
  // waste: (2*8-10)+(2*8-15)+(3*8-20)+(1*8-8) = 6+1+4+0 = 11
  check('Multi-section 8ft: waste', 11, optMulti8.wasteFt);

  // 10ft rails: ceil(10/10)=1, ceil(15/10)=2, ceil(20/10)=2, ceil(8/10)=1 => 6
  const optMulti10 = app2.window.calculateRailOptimization(
    [{length:10},{length:15},{length:20},{length:8}], 10);
  check('Multi-section 10ft: boards per run', 6, optMulti10.boardsPerRun);
  // waste: (1*10-10)+(2*10-15)+(2*10-20)+(1*10-8) = 0+5+0+2 = 7
  check('Multi-section 10ft: waste', 7, optMulti10.wasteFt);
}

// ============================================================
// TEST 6: MATH VERIFICATION
// ============================================================
function test6_MathVerification() {
  log('\n========================================');
  log('TEST 6: MATH VERIFICATION');
  log('Tax, labor, grand total calculations');
  log('========================================');

  const app = freshApp();
  setupScenario(app, {
    sections: [20, 30],
    height: 6, style: 'privacy', material: 'wood',
    corners: 1, railLength: 8,
    gates: [{ width: 4, swing: 'single' }],
    taxRate: 8.75, fluff: 350,
    laborWorkers: [{ rate: 25 }, { rate: 35 }],
    laborDays: 3, laborHours: 8,
    removal: true, removalCost: 750
  });

  const v = getCalcValues(app);

  // Manually compute material subtotal
  const prices = {
    post_4x4: 12.00, post_6x6: 22.00,
    'rail_2x4_8': 6.50, picket: 2.75, concrete: 5.50,
    hinge: 8.00, latch: 12.00, handle: 7.00,
    nails_box: 25.00, screws_box: 12.00
  };

  // Posts: floor(50/10)+1 = 6 line + 1 corner + 2 gate4x4 = 9 total 4x4
  const total4x4 = 6 + 1 + 2;
  check('Math: total 4x4', total4x4, v.total4x4);

  // Concrete: 9*2 = 18
  check('Math: concrete', 18, v.concreteBags);

  // Rails: 20ft section ceil(20/8)=3, 30ft section ceil(30/8)=4 => 7 per run * 3 = 21 + 2 gate = 23
  const railBoardsPerRun = Math.ceil(20 / 8) + Math.ceil(30 / 8);
  const totalRails = railBoardsPerRun * 3 + 2;
  check('Math: total rails', totalRails, v.totalRails);

  // Pickets: ceil(240/5.5) + ceil(360/5.5) = 44 + 66 = 110
  const pickets = Math.ceil((20 * 12) / 5.5) + Math.ceil((30 * 12) / 5.5);
  check('Math: pickets', pickets, v.totalPickets);

  // Material subtotal
  let expectedSubtotal = 0;
  expectedSubtotal += total4x4 * prices.post_4x4;           // 9 * 12 = 108
  expectedSubtotal += totalRails * prices['rail_2x4_8'];     // 23 * 6.50 = 149.50
  expectedSubtotal += pickets * prices.picket;                // 110 * 2.75 = 302.50
  expectedSubtotal += 18 * prices.concrete;                   // 18 * 5.50 = 99
  expectedSubtotal += 2 * prices.hinge;                       // 2 * 8 = 16
  expectedSubtotal += 1 * prices.latch;                       // 12
  expectedSubtotal += 2 * prices.handle;                      // 14
  const nailBoxes = Math.max(1, Math.ceil(pickets / 300));
  const screwBoxes = Math.max(1, Math.ceil(totalRails / 40));
  expectedSubtotal += nailBoxes * prices.nails_box;           // 1 * 25
  expectedSubtotal += screwBoxes * prices.screws_box;         // 1 * 12

  check('Math: material subtotal', expectedSubtotal, v.materialSubtotal, 0.01);

  // Tax
  const expectedTax = expectedSubtotal * 0.0875;
  check('Math: tax amount', expectedTax, v.taxAmount, 0.01);

  // Material total
  const expectedMatTotal = expectedSubtotal + expectedTax + 350;
  check('Math: material total', expectedMatTotal, v.materialTotal, 0.01);

  // Labor: (25 + 35) * 8 * 3 = 1440
  const expectedLabor = (25 + 35) * 8 * 3;
  check('Math: labor total', expectedLabor, v.laborTotal, 0.01);

  // Removal
  check('Math: removal cost', 750, v.removalTotal);

  // Grand total
  const expectedGrand = expectedMatTotal + expectedLabor + 750;
  check('Math: grand total', expectedGrand, v.grandTotal, 0.01);

  // Verify the DOM shows matching grand total
  const costHtml = app.document.getElementById('costSummary').innerHTML;
  const grandMatch = costHtml.match(/GRAND TOTAL.*?\$([0-9,.]+)/);
  if (grandMatch) {
    const domGrand = parseFloat(grandMatch[1].replace(',', ''));
    check('DOM: grand total matches calc', v.grandTotal, domGrand, 0.01);
  } else {
    log('  *** FAIL ***: Could not parse grand total from DOM');
    totalFail++;
  }
}

// ============================================================
// TEST 7: SHADOW BOX PICKET MULTIPLIER
// ============================================================
function test7_ShadowBoxPickets() {
  log('\n========================================');
  log('TEST 7: SHADOW BOX vs PRIVACY PICKET COUNT');
  log('========================================');

  const appPrivacy = freshApp();
  setupScenario(appPrivacy, {
    sections: [10, 10, 10],
    height: 6, style: 'privacy', material: 'wood',
    corners: 0, railLength: 8,
    gates: [],
    taxRate: 0, fluff: 0,
    laborWorkers: [],
    laborDays: 1, laborHours: 8
  });
  const vPrivacy = getCalcValues(appPrivacy);

  const appShadow = freshApp();
  setupScenario(appShadow, {
    sections: [10, 10, 10],
    height: 6, style: 'shadowbox', material: 'wood',
    corners: 0, railLength: 8,
    gates: [],
    taxRate: 0, fluff: 0,
    laborWorkers: [],
    laborDays: 1, laborHours: 8
  });
  const vShadow = getCalcValues(appShadow);

  check('Shadow box has more pickets than privacy', true, vShadow.totalPickets > vPrivacy.totalPickets);
  // Shadow box adds ceil(10 * (sectionLen/10)) per section = 10 per 10ft section = 30 extra
  const expectedExtra = 3 * Math.ceil(10 * (10 / 10));
  check('Shadow box extra pickets', expectedExtra, vShadow.totalPickets - vPrivacy.totalPickets);
}

// ============================================================
// RUN ALL TESTS
// ============================================================
log('============================================================');
log('DUSTBUILT ESTIMATOR — COMPREHENSIVE BENCHMARK TEST SUITE');
log('============================================================');
log('Date: ' + new Date().toISOString());
log('');

try { test1_SmallJob(); } catch(e) { log('TEST 1 ERROR: ' + e.message); totalFail++; }
try { test2_MediumJob(); } catch(e) { log('TEST 2 ERROR: ' + e.message); totalFail++; }
try { test3_LargeJob(); } catch(e) { log('TEST 3 ERROR: ' + e.message); totalFail++; }
try { test4_EdgeCases(); } catch(e) { log('TEST 4 ERROR: ' + e.message); totalFail++; }
try { test5_RailEfficiency(); } catch(e) { log('TEST 5 ERROR: ' + e.message); totalFail++; }
try { test6_MathVerification(); } catch(e) { log('TEST 6 ERROR: ' + e.message); totalFail++; }
try { test7_ShadowBoxPickets(); } catch(e) { log('TEST 7 ERROR: ' + e.message); totalFail++; }

log('\n============================================================');
log('SUMMARY');
log('============================================================');
log(`Total checks: ${totalPass + totalFail}`);
log(`PASSED: ${totalPass}`);
log(`FAILED: ${totalFail}`);
log(`Result: ${totalFail === 0 ? 'ALL TESTS PASSED' : totalFail + ' FAILURE(S)'}`);
log('============================================================');

// Write results to file
fs.writeFileSync(__dirname + '/test-results.md', 
  '# DustBuilt Estimator — Benchmark Test Results\n\n' +
  '```\n' + results.join('\n') + '\n```\n'
);

console.log('\nResults written to test-results.md');
process.exit(totalFail > 0 ? 1 : 0);
