// Web Audio API 扑克牌摩擦音效合成（零外部音频依赖）
const sfx = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let noiseBuf = null;
  let enabled = true;

  function ensure() {
    if (!enabled || !AC) return null;
    if (!ctx) {
      ctx = new AC();
      const len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      // 轻微粉红化白噪，听感更接近纸张摩擦
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.52) * 0.6;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  // 在任意用户交互时预热解锁音频上下文
  const unlock = () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });

  // 单次纸张摩擦声片断
  function noiseBurst(c, { t = c.currentTime, dur = 0.06, f0 = 1800, f1 = 2600, q = 1.4, gain = 0.18, atk = 0.006 } = {}) {
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, t);
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter).connect(g).connect(c.destination);
    const offset = Math.random() * Math.max(0.1, noiseBuf.duration - dur - 0.05);
    src.start(t, offset, dur + 0.02);
  }

  // 牌面落桌闷响
  function thud(c, t, gain = 0.14, heavy = false) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 110 : 145, t);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 52, t + (heavy ? 0.18 : 0.08));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.2 : 0.09));
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + (heavy ? 0.22 : 0.1));

    noiseBurst(c, { t, dur: heavy ? 0.18 : 0.06, f0: heavy ? 900 : 1200, f1: 350, q: 0.9, gain: heavy ? 0.25 : 0.12 });
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      if (enabled) ensure();
      return enabled;
    },

    // 选牌/取消选牌：轻微纸张擦动
    select() {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      noiseBurst(c, { dur: 0.032, f0: 2200, f1: 3100, q: 1.8, gain: 0.08, atk: 0.003 });
    },

    // 展开/收拢手牌：柔顺扇形摩擦
    fan(open) {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      noiseBurst(c, {
        t: now, dur: 0.11,
        f0: open ? 1300 : 2100, f1: open ? 2500 : 1200,
        q: 1.2, gain: 0.075, atk: 0.015,
      });
    },

    // 发牌/补牌：单张快速抽牌摩擦
    deal() {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      noiseBurst(c, { dur: 0.055, f0: 1600, f1: 2900, q: 1.5, gain: 0.14, atk: 0.005 });
    },

    // 出牌：牌张摩擦抽离 + 落桌轻拍（多张牌有连续交错摩擦）
    play(count = 1, heavy = false) {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      const flicks = Math.min(5, Math.max(1, count));
      for (let i = 0; i < flicks; i++) {
        const dt = i * 0.022;
        noiseBurst(c, {
          t: now + dt, dur: 0.065,
          f0: 1500 + i * 160, f1: 3200 + i * 150,
          q: 1.3, gain: 0.16 / Math.sqrt(flicks * 0.7), atk: 0.004,
        });
      }
      // 落桌瞬间摩擦与闷响
      const land = now + 0.28;
      thud(c, land, heavy ? 0.26 : 0.14, heavy);
    },

    // 切牌/洗牌：连续搓牌拨片摩擦声
    shuffle() {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      // 底层连续搓牌声
      noiseBurst(c, { t: now, dur: 0.34, f0: 1100, f1: 1800, q: 0.8, gain: 0.11, atk: 0.03 });
      // 叠拍拨牌颗粒感（切牌刷刷声）
      const steps = 11;
      for (let i = 0; i < steps; i++) {
        const t = now + i * 0.026 + Math.random() * 0.008;
        noiseBurst(c, {
          t, dur: 0.034,
          f0: 1900 + (i % 3) * 300, f1: 3200,
          q: 1.9, gain: 0.13, atk: 0.002,
        });
      }
    },

    // 收牌回牌堆
    gather() {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      noiseBurst(c, { t: now, dur: 0.18, f0: 2000, f1: 950, q: 1.1, gain: 0.13, atk: 0.02 });
    },

    // 无效牌型提示音
    invalid() {
      const c = ensure();
      if (!c || c.state !== 'running') return;
      const now = c.currentTime;
      thud(c, now, 0.1, false);
      thud(c, now + 0.09, 0.08, false);
    },
  };
})();
