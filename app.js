(() => {
  const HAND_MAX = 12;
  const SUITS = [
    { s: '♠', red: false, o: 4 }, { s: '♥', red: true, o: 3 },
    { s: '♣', red: false, o: 2 }, { s: '♦', red: true, o: 1 },
  ];
  const $ = id => document.getElementById(id);
  const stage = $('stage'), handZone = $('handZone'), playArea = $('playArea');
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- 状态 ----------
  let deck = [], discard = [], hand = [], table = [];
  const selected = new Set();
  const views = new Set();
  let expanded = false, busy = false, drag = null;
  let cw = 80, ch = 112;
  const stats = { plays: 0, types: {} };
  const history = [];

  function makeDeck() {
    const d = [];
    for (let v = 3; v <= 15; v++) for (const su of SUITS) d.push({ v, suit: su.s, red: su.red, so: su.o });
    d.push({ v: 16, joker: true, red: false, so: 0 });
    d.push({ v: 17, joker: true, red: true, so: 0 });
    return d;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const cardCmp = (a, b) => b.v - a.v || b.so - a.so; // 大的在左
  const cardName = c => (c.joker ? (c.v === 17 ? '大王' : '小王') : c.suit + RANK_TXT[c.v]);

  // ---------- 卡牌视图 + 弹簧物理 ----------
  const SUIT_FILE = { '♠': 'spades', '♥': 'hearts', '♣': 'clubs', '♦': 'diamonds' };
  const RANK_FILE = { 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace', 15: '2' };
  function cardImg(c) {
    if (c.v === 17) return 'cards/red_joker.svg';
    if (c.v === 16) return 'cards/black_joker.svg';
    const r = RANK_FILE[c.v] || String(c.v);
    const s = SUIT_FILE[c.suit];
    const ver = (c.v >= 11 && c.v <= 13) || (c.v === 14 && s === 'spades') ? '2' : '';
    return `cards/${r}_of_${s}${ver}.svg`;
  }
  function frontHTML(c) {
    return `<div class="face front svg-face"><img src="${cardImg(c)}" alt="${cardName(c)}" draggable="false" /></div>`;
  }

  function createView(card, x, y, down) {
    const el = document.createElement('div');
    el.className = 'card' + (down ? ' down' : '');
    el.innerHTML = `<div class="lift"><div class="inner">${card ? frontHTML(card) : '<div class="face front"></div>'}<div class="face back"></div></div></div>`;
    stage.appendChild(el);
    const v = { el, card, x, y, r: 0, s: 1, vx: 0, vy: 0, vr: 0, vs: 0, tx: x, ty: y, tr: 0, ts: 1, k: 200, d: 24, z: 1, zw: -1, onArrive: null, flying: false };
    views.add(v);
    if (card) { card.view = v; el._card = card; el.addEventListener('pointerdown', onCardDown); }
    write(v);
    return v;
  }
  function removeView(v) {
    v.el.remove(); views.delete(v);
    if (v.card && v.card.view === v) v.card.view = null;
  }
  function flyAway(v, x, y, opts = {}) {
    v.el.classList.add('nopoint');
    v.el.classList.remove('inhand', 'sel');
    if (opts.down) v.el.classList.add('down');
    Object.assign(v, { tx: x, ty: y, tr: opts.r ?? 0, ts: opts.s ?? 1, k: opts.k ?? 90, d: opts.d ?? 13, z: opts.z ?? 150 });
    v.onArrive = () => removeView(v);
    setTimeout(() => views.has(v) && removeView(v), 1600);
  }
  function write(v) {
    v.el.style.transform = `translate3d(${v.x - cw / 2}px,${v.y - ch / 2}px,0) rotate(${v.r}deg) scale(${v.s})`;
    if (v.zw !== v.z) { v.el.style.zIndex = v.z; v.zw = v.z; }
  }

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.034, (now - last) / 1000); last = now;
    const steps = 3, h = dt / steps;
    for (const v of views) {
      const moving = Math.abs(v.tx - v.x) + Math.abs(v.ty - v.y) + Math.abs(v.tr - v.r) + Math.abs(v.ts - v.s) * 100 > 0.05 ||
        Math.abs(v.vx) + Math.abs(v.vy) + Math.abs(v.vr) + Math.abs(v.vs) * 100 > 0.5;
      if (!moving) {
        if (v.zw !== v.z) write(v);
        continue;
      }
      for (let i = 0; i < steps; i++) {
        v.vx += (v.k * (v.tx - v.x) - v.d * v.vx) * h; v.x += v.vx * h;
        v.vy += (v.k * (v.ty - v.y) - v.d * v.vy) * h; v.y += v.vy * h;
        v.vr += (v.k * (v.tr - v.r) - v.d * v.vr) * h; v.r += v.vr * h;
        v.vs += (v.k * (v.ts - v.s) - v.d * v.vs) * h; v.s += v.vs * h;
      }
      const fly = Math.hypot(v.vx, v.vy) > 350 || v.s > 1.04;
      if (fly !== v.flying) { v.flying = fly; v.el.classList.toggle('flying', fly); }
      write(v);
      if (v.onArrive && Math.hypot(v.tx - v.x, v.ty - v.y) < 10) { const f = v.onArrive; v.onArrive = null; f(); }
    }
    requestAnimationFrame(tick);
  }

  // ---------- 布局 ----------
  function metrics() {
    const W = innerWidth, H = innerHeight;
    cw = Math.round(Math.max(44, Math.min(94, W / 11, H / 7.4)));
    ch = Math.round(cw * 1.452);
    document.documentElement.style.setProperty('--cw', cw + 'px');
    document.documentElement.style.setProperty('--ch', ch + 'px');
  }
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const deckPos = () => center($('deckPile'));
  const discardPos = () => center($('discardPile'));

  function layoutHand() {
    const z = handZone.getBoundingClientRect();
    const n = hand.length;
    const avail = z.width - 28 - cw;
    const sp = n > 1 ? Math.min(expanded ? cw * 1.1 : cw * 0.5, avail / (n - 1)) : 0;
    const total = sp * (n - 1);
    const sx = z.left + z.width / 2 - total / 2;
    const mid = (n - 1) / 2;
    const baseY = z.bottom - ch / 2 - 12 - (expanded ? 0 : mid * mid * 0.9);
    hand.forEach((c, i) => {
      const v = c.view;
      if (!v || v.pending) return;
      const off = i - mid;
      const fan = expanded ? 0 : 1;
      v.tx = sx + i * sp;
      v.ty = baseY + fan * off * off * 0.9 - (selected.has(c) ? ch * 0.24 : 0);
      v.tr = fan * off * 1.3;
      v.ts = 1; v.k = 230; v.d = 25; v.z = 100 + i;
    });
  }
  function layoutTable() {
    const a = playArea.getBoundingClientRect();
    const n = table.length;
    const sp = n > 1 ? Math.min(cw * 0.62, (a.width - cw - 10) / (n - 1)) : 0;
    const sx = a.left + a.width / 2 - (sp * (n - 1)) / 2;
    const y = a.top + a.height * 0.6;
    table.forEach((c, i) => {
      const v = c.view; if (!v) return;
      v.tx = sx + i * sp; v.ty = y + v.seedY; v.tr = v.seedR; v.ts = 1; v.z = 200 + i;
    });
  }
  function relayout() { metrics(); layoutHand(); layoutTable(); }

  function setExpanded(b) {
    if (b === expanded) return;
    expanded = b;
    stage.classList.toggle('expanded', b);
    sfx.fan(b);
    layoutHand();
  }
  function inZone(x, y) {
    const r = handZone.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  // ---------- 选择 ----------
  function selectable(c) { return c && hand.includes(c) && c.view && !c.view.pending; }
  function setSel(c, on) {
    on ? selected.add(c) : selected.delete(c);
    c.view.el.classList.toggle('sel', on);
    sfx.select();
    layoutHand(); refreshUI();
  }
  function clearSel() {
    for (const c of selected) c.view && c.view.el.classList.remove('sel');
    selected.clear(); layoutHand(); refreshUI();
  }
  function onCardDown(e) {
    const c = e.currentTarget._card;
    if (!selectable(c)) return;
    e.preventDefault();
    if (e.pointerType !== 'mouse' && !expanded) { setExpanded(true); return; }
    const mode = !selected.has(c);
    setSel(c, mode);
    drag = { mode };
  }
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') setExpanded(inZone(e.clientX, e.clientY));
    if (drag) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const c = el && el.closest('.card') && el.closest('.card')._card;
      if (selectable(c) && selected.has(c) !== drag.mode) setSel(c, drag.mode);
    }
  });
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' && !inZone(e.clientX, e.clientY)) setExpanded(false);
  });
  const endDrag = () => (drag = null);
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
  document.documentElement.addEventListener('mouseleave', () => setExpanded(false));
  document.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- UI ----------
  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
  }
  function updateCounts() {
    let pending = 0;
    for (const c of hand) if (c.view && c.view.pending) pending++;
    const dc = deck.length + pending;
    $('deckCount').textContent = dc;
    $('discardCount').textContent = discard.length;
    $('deckPile').classList.toggle('empty', dc === 0);
    $('discardPile').classList.toggle('empty', discard.length === 0);
  }
  function refreshUI() {
    const sel = hand.filter(c => selected.has(c));
    const info = $('selInfo');
    if (!sel.length) info.innerHTML = `手牌 ${hand.length}/${HAND_MAX} · 未选择`;
    else {
      const r = analyze(sel);
      info.innerHTML = `已选 ${sel.length} 张 · ` + (r ? `<span class="ok">${r.name}</span>` : `<span class="bad">不成牌型</span>`);
    }
    $('btnPlay').disabled = busy || !sel.length;
    $('btnReset').disabled = busy;
    $('statPlays').textContent = stats.plays;
    $('statDex').textContent = Object.keys(stats.types).length;
  }
  function showStamp(res) {
    const s = $('stamp');
    s.className = '';
    s.innerHTML = `<div class="name">${res.name}</div><div class="sub">${res.detail}</div>`;
    void s.offsetWidth;
    const boom = res.key === 'bomb' || res.key === 'rocket';
    s.className = 'show' + (boom ? ' boom' : '');
    if (boom) {
      const t = $('table'); t.classList.remove('quake'); void t.offsetWidth; t.classList.add('quake');
    }
  }
  function hideStamp() { $('stamp').className = ''; $('playHint').style.display = ''; }
  function pushHistory(res, cards) {
    history.unshift({ res, cards });
    history.length = Math.min(history.length, 8);
    $('history').classList.toggle('empty', !history.length);
    $('historyList').innerHTML = history.map(h =>
      `<li><b>${h.res.name}</b>${h.cards.map(c => `<span class="${c.red ? 'r' : ''}">${cardName(c)}</span>`).join(' ')}</li>`).join('');
  }

  // ---------- 发牌 / 出牌 / 重置 ----------
  function refillFromDiscard() {
    deck = shuffle(discard); discard = [];
    toast('牌堆用完，弃牌已洗回牌堆');
    sfx.shuffle();
    const from = discardPos(), to = deckPos();
    for (let i = 0; i < 6; i++) {
      const g = createView(null, from.x, from.y, true);
      g.z = 40 + i; g.vy = rand(-500, -200); g.vr = rand(-300, 300);
      flyAway(g, to.x, to.y, { down: true, k: 120, d: 16, z: 40 + i });
    }
    $('deckPile').classList.remove('wiggle'); void $('deckPile').offsetWidth; $('deckPile').classList.add('wiggle');
  }

  function drawUpTo(done) {
    const need = HAND_MAX - hand.length;
    const fresh = [];
    for (let i = 0; i < need; i++) {
      if (!deck.length) { if (!discard.length) break; refillFromDiscard(); }
      const c = deck.pop();
      const p = deckPos();
      const v = createView(c, p.x, p.y, true);
      v.pending = true; v.el.classList.add('pending');
      v.z = 60 + i; v.r = v.tr = rand(-3, 3);
      hand.push(c); fresh.push(c);
    }
    hand.sort(cardCmp);
    updateCounts(); layoutHand(); refreshUI();
    const gap = 95, start = 80;
    fresh.forEach((c, i) => setTimeout(() => {
      const v = c.view; if (!v) return;
      v.pending = false;
      v.el.classList.remove('pending'); v.el.classList.add('inhand');
      v.vy = rand(-750, -500); v.vx = rand(-150, 150); v.vr = rand(-500, 500); v.vs = 2.6;
      sfx.deal();
      layoutHand(); updateCounts();
      setTimeout(() => v.el.classList.remove('down'), 130);
    }, start + i * gap));
    setTimeout(() => { busy = false; refreshUI(); done && done(); }, start + fresh.length * gap + 300);
  }

  function play() {
    if (busy) return;
    const sel = hand.filter(c => selected.has(c));
    if (!sel.length) { toast('请先选择要打出的牌'); return; }
    const res = analyze(sel);
    if (!res) {
      toast('这不是有效的斗地主牌型');
      sfx.invalid();
      sel.forEach(c => { const el = c.view.el; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 450); });
      return;
    }
    busy = true;
    sfx.play(sel.length, res.key === 'bomb' || res.key === 'rocket');
    // 旧的出牌扫进弃牌堆
    const dp = discardPos();
    table.forEach((c, i) => c.view && flyAway(c.view, dp.x + rand(-4, 4), dp.y + rand(-4, 4), { down: true, r: rand(-20, 20), s: 0.9, z: 150 + i }));
    discard.push(...table);

    hand = hand.filter(c => !selected.has(c));
    selected.clear();
    // 主体在前：按张数多→少，再按点数小→大
    const cnt = {}; sel.forEach(c => (cnt[c.v] = (cnt[c.v] || 0) + 1));
    table = sel.slice().sort((a, b) => cnt[b.v] - cnt[a.v] || a.v - b.v || b.so - a.so);
    table.forEach((c, i) => {
      const v = c.view;
      v.el.classList.remove('sel', 'inhand'); v.el.classList.add('nopoint');
      v.vy -= rand(950, 1250); v.vx += rand(-250, 250); v.vr += rand(-800, 800); v.vs += 3.5;
      v.k = 85; v.d = 12; v.seedR = rand(-5, 5); v.seedY = rand(-4, 4);
    });
    layoutTable();
    table.forEach((c, i) => (c.view.z = 500 + i));
    setTimeout(() => table.forEach((c, i) => c.view && (c.view.z = 200 + i)), 600);
    layoutHand();
    $('playHint').style.display = 'none';

    stats.plays++;
    stats.types[res.key] = (stats.types[res.key] || 0) + 1;
    setTimeout(() => { showStamp(res); pushHistory(res, table); }, 380);
    updateCounts(); refreshUI();
    setTimeout(() => drawUpTo(), 520);
  }

  function resetHand() {
    if (busy) return;
    busy = true;
    selected.clear(); hideStamp();
    sfx.gather();
    const p = deckPos();
    [...hand, ...table].forEach((c, i) => {
      const v = c.view; if (!v) return;
      v.vy -= rand(200, 500); v.vr += rand(-400, 400);
      flyAway(v, p.x, p.y, { down: true, k: 110, d: 17, z: 300 + i });
    });
    hand = []; table = [];
    refreshUI();
    setTimeout(() => {
      deck = shuffle(makeDeck()); discard = [];
      updateCounts();
      $('deckPile').classList.remove('wiggle'); void $('deckPile').offsetWidth; $('deckPile').classList.add('wiggle');
      sfx.shuffle();
      setTimeout(() => drawUpTo(), 350);
    }, 600);
  }

  // ---------- 牌型概览 ----------
  function parseEx(s) {
    return s.split(' ').map(t => {
      if (t === 'BJ') return { v: 17, joker: true, red: true };
      if (t === 'SJ') return { v: 16, joker: true, red: false };
      const suit = t.slice(-1);
      return { v: TXT2V[t.slice(0, -1)], suit, red: suit === '♥' || suit === '♦' };
    });
  }
  const miniHTML = c => `<span class="mini ${c.red ? 'red' : ''} ${c.joker ? 'jk' : ''}">${
    c.joker ? (c.v === 17 ? '大<br>王' : '小<br>王') : `<b>${RANK_TXT[c.v]}</b><i>${c.suit}</i>`}</span>`;

  function renderGuide() {
    const order = [];
    for (let v = 3; v <= 15; v++) order.push({ v, suit: '♠', red: false });
    order.push({ v: 16, joker: true }, { v: 17, joker: true, red: true });
    $('rankOrder').innerHTML = order.map(miniHTML).join('<span class="lt">&lt;</span>');
    $('typeGrid').innerHTML = TYPES.map(t => {
      const n = stats.types[t.key] || 0;
      return `<div class="tcard ${n ? 'done' : ''}">
        <div class="hd"><span class="nm">${t.name}</span><span class="badge">${n ? '已打出 ×' + n : '未打出'}</span></div>
        <div class="rl">${t.rule}</div>
        <div class="ex">${parseEx(t.ex).map(miniHTML).join('')}</div></div>`;
    }).join('');
  }
  const guide = $('guide');
  const openGuide = () => { $('toast').classList.remove('show'); renderGuide(); guide.classList.remove('hidden'); };
  const closeGuide = () => guide.classList.add('hidden');

  // ---------- 事件 ----------
  const bgm = $('bgm');
  let bgmOn = true;
  if (bgm) bgm.volume = 0.35;
  function tryPlayBgm() {
    if (bgm && bgmOn && bgm.paused) bgm.play().catch(() => {});
  }
  function toggleBgm() {
    bgmOn = !bgmOn;
    $('btnBgm').textContent = bgmOn ? '🎵 音乐' : '🔇 音乐';
    if (!bgm) return;
    if (bgmOn) bgm.play().catch(() => {});
    else bgm.pause();
  }
  window.addEventListener('pointerdown', tryPlayBgm, { passive: true });
  window.addEventListener('keydown', tryPlayBgm, { passive: true });

  function toggleSound() {
    const on = sfx.toggle();
    $('btnSound').textContent = on ? '🔊 音效' : '🔇 静音';
  }
  $('btnBgm').addEventListener('click', toggleBgm);
  $('btnSound').addEventListener('click', toggleSound);
  $('btnPlay').addEventListener('click', play);
  $('btnClear').addEventListener('click', clearSel);
  $('btnReset').addEventListener('click', resetHand);
  $('btnGuide').addEventListener('click', openGuide);
  $('btnCloseGuide').addEventListener('click', closeGuide);
  guide.addEventListener('click', e => e.target === guide && closeGuide());
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { guide.classList.contains('hidden') ? clearSel() : closeGuide(); return; }
    if (!guide.classList.contains('hidden')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); }
    else if (e.key === 'r' || e.key === 'R') resetHand();
    else if (e.key === 'h' || e.key === 'H') openGuide();
    else if (e.key === 'm' || e.key === 'M') toggleSound();
    else if (e.key === 'b' || e.key === 'B') toggleBgm();
  });
  window.addEventListener('resize', relayout);

  // ---------- 启动 ----------
  metrics();
  $('history').classList.add('empty');
  deck = shuffle(makeDeck());
  deck.forEach(c => { const img = new Image(); img.src = cardImg(c); });
  busy = true;
  updateCounts(); refreshUI();
  requestAnimationFrame(t => { last = t; requestAnimationFrame(tick); });
  setTimeout(() => drawUpTo(), 300);
})();
