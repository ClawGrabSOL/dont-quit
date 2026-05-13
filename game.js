// ====================== Don't Quit — pickaxe clicker ======================
// Click the wall → miner swings pickaxe → dirt chunks fly → wall progress
// fills → cracks form → diamonds revealed → break through, reward, reset.

const $ = (s, r = document) => r.querySelector(s);

// ---------- $QUIT config ----------
const QUIT_MINT = 'F7LundxxgSDX8BFqLr6Ab4TUFJyQq64Vq9zsqV3TNrQ6';
const SOL_MINT  = 'So11111111111111111111111111111111111111112';
const BUYBACK_SOL = 1; // 1 SOL per purple gem
// Webhook endpoint that signs + sends the actual swap. Leave empty to run in
// "demo mode" (UI only, no real transaction). Override at runtime by setting
// localStorage.QUIT_WEBHOOK to your URL.
const BUYBACK_WEBHOOK = '';

// ---------- State ----------
const state = load() || {
  hits: 0,
  diamonds: 0,
  best: 0,
  wallHits: 0,
  wallTarget: 30,
  level: 1,
  upgrades: { power: 0, crit: 0, auto: 0 },
  buybacks: 0,
  buybackSol: 0,
  buybackLog: [], // [{ ts, sig, ok }]
};
// Backfill for older save files
state.buybacks ??= 0;
state.buybackSol ??= 0;
state.buybackLog ??= [];

function save() {
  try { localStorage.setItem('dontquit_v1', JSON.stringify(state)); } catch {}
}
function load() {
  try { return JSON.parse(localStorage.getItem('dontquit_v1')); } catch { return null; }
}

// ---------- DOM refs ----------
const game = $('#game');
const miner = $('#miner');
const wall = $('#wall');
const dirtFace = $('#dirt-face');
const diamondsLayer = $('#diamonds-layer');
const purpleLayer = $('#purple-gems');
const cracksSVG = $('#cracks');
const fxLayer = $('#fx-layer');
const hint = $('#hint');
const bt = $('#breakthrough');
const po = $('#purple-overlay');

// ---------- Stat derivation ----------
function stats() {
  return {
    dmg: 1 + state.upgrades.power,
    crit: state.upgrades.crit * 0.05,
    auto: state.upgrades.auto,
  };
}

// ---------- HUD ----------
function refreshHUD() {
  $('#hits').textContent = state.hits.toLocaleString();
  $('#diamonds').textContent = state.diamonds.toLocaleString();
  $('#best').textContent = state.best.toLocaleString();

  const pct = Math.min(100, Math.round((state.wallHits / state.wallTarget) * 100));
  $('#progress-fill').style.width = pct + '%';
  $('#wall-pct').textContent = pct + '%';

  // Diamond layer becomes visible behind the dirt as you dig
  diamondsLayer.style.opacity = String(Math.max(0, (pct - 30) / 70 * 0.85));

  // Dirt face shrinks from the LEFT (revealing what's behind)
  const reveal = pct / 100;
  // Carve a jagged hole that grows from left edge
  const innerL = Math.round(reveal * 70); // 0..70% leftward intrusion
  dirtFace.style.setProperty('--dirt-clip', innerL <= 0 ? 'none' : `polygon(
    ${innerL - 4}% 0,
    100% 0,
    100% 100%,
    ${innerL - 2}% 100%,
    ${innerL + 6}% 80%,
    ${innerL - 1}% 60%,
    ${innerL + 8}% 40%,
    ${innerL}% 20%
  )`);

  // Upgrade buttons
  $('#up-power-lvl').textContent = state.upgrades.power;
  $('#up-crit-lvl').textContent = state.upgrades.crit;
  $('#up-auto-lvl').textContent = state.upgrades.auto;
  $('#up-power-cost').textContent = costFor('power');
  $('#up-crit-cost').textContent = costFor('crit');
  $('#up-auto-cost').textContent = costFor('auto');

  $('#up-power').disabled = state.diamonds < costFor('power');
  $('#up-crit').disabled = state.diamonds < costFor('crit') || state.upgrades.crit >= 10;
  $('#up-auto').disabled = state.diamonds < costFor('auto');

  // Buyback stats
  $('#buyback-count').textContent = state.buybacks.toLocaleString();
  $('#buyback-sol').textContent = state.buybackSol.toFixed(0);
  renderBuybackFeed();
}

function renderBuybackFeed(){
  const el = $('#buyback-feed'); if (!el) return;
  if (!state.buybackLog.length){
    el.innerHTML = '<div class="empty">No buybacks yet. Find a purple gem.</div>';
    return;
  }
  el.innerHTML = state.buybackLog.slice(-6).reverse().map((b) => {
    const when = new Date(b.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const sigShort = b.sig ? `${b.sig.slice(0,4)}…${b.sig.slice(-4)}` : '—';
    const link = b.sig ? `<a href="https://solscan.io/tx/${b.sig}" target="_blank" rel="noopener">${sigShort}</a>` : `<span>${b.ok ? 'sent' : 'pending'}</span>`;
    return `<div class="bb-row"><span>${when} · 1 SOL</span>${link}</div>`;
  }).join('');
}

function costFor(kind) {
  const base = { power: 3, crit: 8, auto: 25 }[kind];
  const lvl = state.upgrades[kind];
  return Math.round(base * Math.pow(1.6, lvl));
}

// ---------- FX ----------
function rect() { return game.getBoundingClientRect(); }
function wallRect() { return wall.getBoundingClientRect(); }

function spawnSpark(x, y) {
  const s = document.createElement('div');
  s.className = 'spark';
  s.style.left = (x - 16) + 'px';
  s.style.top = (y - 16) + 'px';
  fxLayer.appendChild(s);
  setTimeout(() => s.remove(), 400);
}

function spawnChunks(x, y, count, kind = 'dirt') {
  for (let i = 0; i < count; i++) {
    const c = document.createElement('div');
    c.className = 'chunk' + (kind === 'gem' ? ' gem' : (Math.random() < 0.5 ? '' : ' dark'));
    const size = 8 + Math.random() * 10;
    c.style.width = c.style.height = size + 'px';
    c.style.left = (x - size / 2) + 'px';
    c.style.top = (y - size / 2) + 'px';
    const dx = -(60 + Math.random() * 220);
    const dy = -(40 + Math.random() * 80) + Math.random() * 200;
    const rot = (Math.random() * 720 - 360) + 'deg';
    c.style.setProperty('--dx', dx + 'px');
    c.style.setProperty('--dy', dy + 'px');
    c.style.setProperty('--rot', rot);
    fxLayer.appendChild(c);
    setTimeout(() => c.remove(), 850);
  }
}

function spawnPopup(text, x, y, cls = '') {
  const p = document.createElement('div');
  p.className = 'popup ' + cls;
  p.textContent = text;
  p.style.left = (x - 20) + 'px';
  p.style.top = (y - 24) + 'px';
  fxLayer.appendChild(p);
  setTimeout(() => p.remove(), 950);
}

// ---------- Purple gems ----------
const purpleGems = []; // [{ x, y, el }]

function maybeSpawnPurple(){
  // Only available once the wall is at least 35% dug
  const pct = state.wallHits / state.wallTarget;
  if (pct < 0.35) return;
  if (purpleGems.length >= 2) return; // cap on screen at once

  // Higher chance the further you've dug; rarer overall
  const chance = 0.03 + pct * 0.05; // ~3% → ~8% per swing once close
  if (Math.random() > chance) return;

  // Place inside the visible (un-dirt) zone of the wall
  const reveal = pct; // 0..1
  // Wall is positioned with dirt clipped from the left; spawn in the carved area
  const leftPct = 4 + Math.random() * Math.max(8, reveal * 60);
  const topPct = 8 + Math.random() * 80;

  const el = document.createElement('div');
  el.className = 'purple-gem';
  el.style.left = leftPct + '%';
  el.style.top = topPct + '%';
  el.setAttribute('role','button');
  el.setAttribute('aria-label','Purple gem — click to trigger $QUIT buyback');
  el.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (el.dataset.popped) return;
    el.dataset.popped = '1';
    el.classList.add('popping');
    setTimeout(() => el.remove(), 360);
    const idx = purpleGems.findIndex((g) => g.el === el);
    if (idx >= 0) purpleGems.splice(idx, 1);
    triggerBuyback(el.getBoundingClientRect());
  });
  purpleLayer.appendChild(el);
  purpleGems.push({ el });

  // Auto-despawn after a few seconds if not clicked
  setTimeout(() => {
    if (el.isConnected && !el.dataset.popped){
      el.style.transition = 'opacity .4s';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 420);
      const idx = purpleGems.findIndex((g) => g.el === el);
      if (idx >= 0) purpleGems.splice(idx, 1);
    }
  }, 6500);
}

function clearPurples(){
  purpleGems.forEach((g) => g.el.remove());
  purpleGems.length = 0;
}

// ---------- Buyback flow ----------
async function triggerBuyback(gemRect){
  // FX: purple chunk burst from the gem position
  const gr = rect();
  const cx = gemRect ? (gemRect.left + gemRect.width/2 - gr.left) : gr.width * 0.7;
  const cy = gemRect ? (gemRect.top + gemRect.height/2 - gr.top) : gr.height * 0.5;
  for (let i = 0; i < 16; i++){
    const c = document.createElement('div');
    c.className = 'chunk purple';
    const size = 10 + Math.random() * 12;
    c.style.width = c.style.height = size + 'px';
    c.style.left = (cx - size/2) + 'px';
    c.style.top  = (cy - size/2) + 'px';
    c.style.setProperty('--dx', (Math.random()*440 - 220) + 'px');
    c.style.setProperty('--dy', (Math.random()*-260 + 60) + 'px');
    c.style.setProperty('--rot', (Math.random()*720 - 360) + 'deg');
    fxLayer.appendChild(c);
    setTimeout(() => c.remove(), 900);
  }
  spawnPopup('+ BUYBACK!', cx, cy - 20, 'purple');

  // State bump
  state.buybacks += 1;
  state.buybackSol += BUYBACK_SOL;
  refreshHUD();
  save();

  // Show overlay
  po.hidden = false;
  $('#po-status').textContent = 'Triggering buyback…';
  $('#po-status').className = 'po-status';

  // Live quote: 1 SOL → ? $QUIT
  const q = await quoteSolToQuit(BUYBACK_SOL).catch(() => null);
  if (q && q.outAmount){
    const tokens = q.outAmount; // already decimal-formatted
    $('#po-quote').textContent = `≈ ${tokens.toLocaleString('en-US', { maximumFractionDigits: 0 })} $QUIT for 1 SOL`;
  } else {
    $('#po-quote').textContent = '1 SOL → $QUIT (quote unavailable)';
  }

  // Optional: POST to a real backend that signs + sends the swap
  const url = localStorage.getItem('QUIT_WEBHOOK') || BUYBACK_WEBHOOK;
  const entry = { ts: Date.now(), sig: null, ok: false };
  if (url){
    try{
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'buyback',
          inputMint: SOL_MINT,
          outputMint: QUIT_MINT,
          inputAmount: BUYBACK_SOL, // in SOL
          source: 'pickaxe-game',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok){
        entry.ok = true;
        entry.sig = data.signature || data.txid || null;
        $('#po-status').textContent = entry.sig
          ? `Confirmed · ${entry.sig.slice(0,6)}…${entry.sig.slice(-6)}`
          : 'Buyback submitted to dev wallet.';
        $('#po-status').classList.add('success');
      } else {
        $('#po-status').textContent = `Webhook error: ${data.error || res.status}`;
        $('#po-status').classList.add('error');
      }
    } catch (err) {
      $('#po-status').textContent = `Network error: ${err.message}`;
      $('#po-status').classList.add('error');
    }
  } else {
    // Demo mode — no backend wired yet
    entry.ok = true;
    $('#po-status').textContent = 'Demo mode: no webhook configured. Set localStorage.QUIT_WEBHOOK to enable real swaps.';
  }

  state.buybackLog.push(entry);
  if (state.buybackLog.length > 50) state.buybackLog.shift();
  save();
  refreshHUD();
}

async function quoteSolToQuit(solAmount){
  // Jupiter Quote API — free, no auth. Returns the route + outAmount.
  // amount must be in lamports (1 SOL = 1_000_000_000).
  const lamports = Math.round(solAmount * 1_000_000_000);
  const url = `https://quote-api.jup.ag/v6/quote?inputMint=${SOL_MINT}&outputMint=${QUIT_MINT}&amount=${lamports}&slippageBps=200`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('quote failed');
  const data = await res.json();
  if (!data?.outAmount) return null;
  // We don't know $QUIT decimals from the quote response alone, but for a
  // memecoin it's typically 6 — try common values, fall back to raw.
  const decimals = data?.outputDecimals ?? 6;
  return { outAmount: Number(data.outAmount) / Math.pow(10, decimals), raw: data };
}

async function updateLiveRate(){
  try{
    const q = await quoteSolToQuit(1);
    if (q?.outAmount){
      $('#quit-rate').textContent = `1 SOL ≈ ${q.outAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })} $QUIT`;
    } else {
      $('#quit-rate').textContent = 'live rate unavailable';
    }
  } catch {
    $('#quit-rate').textContent = 'live rate unavailable';
  }
}

$('#po-close')?.addEventListener('click', () => { po.hidden = true; });
po?.addEventListener('click', (e) => { if (e.target === po) po.hidden = true; });

// ---------- Cracks ----------
function regenCracks() {
  const pct = state.wallHits / state.wallTarget;
  const target = Math.floor(pct * 8); // up to 8 cracks
  const existing = cracksSVG.querySelectorAll('path').length;
  if (existing >= target) return;
  for (let i = existing; i < target; i++) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', randomCrack());
    path.setAttribute('opacity', '0');
    cracksSVG.appendChild(path);
    requestAnimationFrame(() => path.setAttribute('opacity', '0.9'));
  }
}
function randomCrack() {
  // Start from somewhere left-ish on the wall, branch outward
  const startX = 5 + Math.random() * 60;
  const startY = 30 + Math.random() * 340;
  let d = `M${startX} ${startY}`;
  let x = startX, y = startY;
  const segs = 3 + Math.floor(Math.random() * 4);
  for (let i = 0; i < segs; i++) {
    x += (Math.random() * 40 + 10) * (Math.random() < 0.7 ? 1 : -1);
    y += (Math.random() * 60 - 30);
    d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    // small branch
    if (Math.random() < 0.5) {
      const bx = x + (Math.random() * 20 - 10);
      const by = y + (Math.random() * 30 - 15);
      d += ` M${x.toFixed(1)} ${y.toFixed(1)} L${bx.toFixed(1)} ${by.toFixed(1)} M${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  return d;
}
function clearCracks() {
  cracksSVG.innerHTML = '';
}

// ---------- The swing ----------
let swinging = false;
function swing(srcX, srcY, fromAuto = false) {
  // Hide hint after first manual swing
  if (!fromAuto) hint.classList.add('gone');

  if (swinging && !fromAuto) return; // ignore mid-swing manual spam
  swinging = true;
  miner.classList.add('swinging');

  // Impact lands ~165ms into the 360ms swing
  setTimeout(() => onImpact(srcX, srcY), 165);

  setTimeout(() => {
    miner.classList.remove('swinging');
    swinging = false;
  }, 360);
}

function onImpact(srcX, srcY) {
  const wr = wallRect();
  const gr = rect();
  // Impact point: at the wall's left edge, vertically near the miner's pickaxe arc
  const impactX = wr.left - gr.left + 12;
  const minerRect = miner.getBoundingClientRect();
  const impactY = (srcY != null && !isNaN(srcY))
    ? Math.min(wr.bottom - gr.top - 20, Math.max(wr.top - gr.top + 20, srcY - gr.top))
    : minerRect.top - gr.top + 100;

  // Damage calc
  const s = stats();
  const isCrit = Math.random() < s.crit;
  const dmg = s.dmg * (isCrit ? 3 : 1);

  state.hits += 1;
  state.wallHits += dmg;

  // FX
  game.classList.add('shake');
  setTimeout(() => game.classList.remove('shake'), 220);
  miner.classList.add('impact');
  setTimeout(() => miner.classList.remove('impact'), 240);

  spawnSpark(impactX, impactY);
  const pct = state.wallHits / state.wallTarget;
  const gem = pct > 0.7;
  spawnChunks(impactX, impactY, isCrit ? 9 : 5, gem ? 'gem' : 'dirt');

  if (isCrit) spawnPopup('CRIT!', impactX, impactY - 20, 'crit');
  else if (gem && Math.random() < 0.3) spawnPopup('+1 💎', impactX, impactY - 10, 'gem');

  regenCracks();

  // Trickle diamonds as you get close (incentivize finishing)
  if (gem && Math.random() < 0.18) {
    state.diamonds += 1;
  }

  // Maybe spawn a rare purple gem on this swing
  maybeSpawnPurple();

  if (state.wallHits >= state.wallTarget) {
    breakthrough();
  } else {
    refreshHUD();
    save();
  }
}

// ---------- Breakthrough ----------
function breakthrough() {
  // Reward
  const reward = 5 + state.level * 3 + Math.floor(Math.random() * 4);
  state.diamonds += reward;
  state.best = Math.max(state.best, state.diamonds);
  state.level += 1;
  state.wallHits = 0;
  state.wallTarget = Math.round(state.wallTarget * 1.35 + 10);

  // Confetti gem chunks across the wall area
  const wr = wallRect();
  const gr = rect();
  const cx = wr.left - gr.left + wr.width / 2;
  const cy = wr.top - gr.top + wr.height / 2;
  for (let i = 0; i < 26; i++) spawnChunks(cx + (Math.random() - 0.5) * 120, cy + (Math.random() - 0.5) * 200, 1, 'gem');

  // Clear cracks, reset clip-path, clear purples
  clearCracks();
  clearPurples();
  diamondsLayer.style.opacity = '0';
  dirtFace.style.setProperty('--dirt-clip', 'none');

  // Show overlay
  $('#bt-reward').textContent = `+${reward} 💎 · Wall ${state.level} unlocked`;
  bt.hidden = false;

  refreshHUD();
  save();
}

$('#bt-continue').addEventListener('click', () => { bt.hidden = true; });

// ---------- Input ----------
game.addEventListener('mousedown', (e) => {
  // Ignore clicks on UI overlays
  if (e.target.closest('.hint')) return;
  swing(e.clientX, e.clientY);
});
game.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  swing(t.clientX, t.clientY);
}, { passive: false });

document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    const gr = rect();
    swing(gr.left + gr.width * 0.6, gr.top + gr.height * 0.5);
  }
});

// ---------- Upgrades ----------
function buy(kind) {
  const cost = costFor(kind);
  if (state.diamonds < cost) return;
  if (kind === 'crit' && state.upgrades.crit >= 10) return;
  state.diamonds -= cost;
  state.upgrades[kind] += 1;
  refreshHUD();
  save();
}
$('#up-power').addEventListener('click', () => buy('power'));
$('#up-crit').addEventListener('click', () => buy('crit'));
$('#up-auto').addEventListener('click', () => buy('auto'));

// ---------- Auto-hits ----------
let autoTimer = 0;
function autoLoop(t) {
  if (!autoLoop.last) autoLoop.last = t;
  const dt = t - autoLoop.last;
  autoLoop.last = t;
  const rate = state.upgrades.auto;
  if (rate > 0 && !bt.hidden === false) {
    autoTimer += dt;
    const interval = 1000 / rate;
    if (autoTimer >= interval) {
      autoTimer = 0;
      if (!swinging && bt.hidden) {
        const gr = rect();
        swing(gr.left + gr.width * 0.65, gr.top + gr.height * 0.5, true);
      }
    }
  }
  requestAnimationFrame(autoLoop);
}
requestAnimationFrame(autoLoop);

// ---------- Reset ----------
$('#reset').addEventListener('click', () => {
  if (!confirm('Reset all progress? Your Best score will be kept.')) return;
  const best = state.best;
  Object.assign(state, {
    hits: 0, diamonds: 0, best, wallHits: 0, wallTarget: 30, level: 1,
    upgrades: { power: 0, crit: 0, auto: 0 },
  });
  clearCracks();
  clearPurples();
  diamondsLayer.style.opacity = '0';
  dirtFace.style.setProperty('--dirt-clip', 'none');
  refreshHUD();
  save();
});

// ---------- Init ----------
refreshHUD();
regenCracks();
updateLiveRate();
setInterval(updateLiveRate, 60_000);
