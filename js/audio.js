// Audio Layer: Reused BGM/SE + Procedural Physical Tabletop Roulette & Toy Bill SFX
// iPad / iOS hardening:
//  - ONE persistent <audio> element for BGM (src swapped), so iOS keeps it "unlocked".
//  - SE are decoded once into Web Audio buffers (no cloneNode() spam that starves
//    iOS media slots and kills the BGM midway).
//  - Watchdog + visibility/pageshow/touch hooks resume AudioContext and BGM
//    whenever iOS silently suspends/pauses them.
//  - Procedural noise buffers are cached and roulette ticks are rate-limited.
window.PBJAudio = (() => {
  let ctx = null;
  let master = null;
  let muted = false;

  const BGM_TRACKS = {
    lobby: 'bgm/lobby.mp3',
    board1: 'bgm/map_sunny.mp3',
    board2: 'bgm/fun_march.mp3',
    board3: 'bgm/board1.mp3',
    board4: 'bgm/board2.mp3',
    victory: 'bgm/victory.mp3'
  };

  const SE_TRACKS = {
    decide: 'se/se_ui_decide.mp3',
    cancel: 'se/se_ui_cancel.mp3',
    cursor: 'se/se_ui_cursor.mp3',
    idea: 'se/se_emotion_idea.mp3',
    itemGet: 'se/se_happy_item_get.mp3',
    sparkle: 'se/se_happy_sparkle.mp3',
    levelup: 'se/se_happy_levelup.mp3',
    fanfare: 'se/se_happy_fanfare.mp3',
    gaan: 'se/se_shock_gaan.mp3',
    thunder: 'se/se_shock_thunder.mp3',
    fail: 'se/se_sad_fail.mp3',
    surprise: 'se/se_emotion_surprise.mp3',
    heart: 'se/se_emotion_heart.mp3'
  };

  let currentBgmKey = null;   // track the game WANTS to hear
  let bgmEl = null;           // single persistent element
  let bgmLoadedKey = null;    // track currently loaded into bgmEl
  let bgmErrorRetries = 0;    // guard against infinite reload loops on broken/offline URLs
  const seBuffers = {};       // key -> AudioBuffer
  const seLoading = {};       // key -> Promise
  const seFallback = {};      // key -> single HTMLAudio (only when no Web Audio)
  const seLastPlay = {};      // key -> ms timestamp (dedupe bursts)
  let noiseTickBuf = null;
  let noiseBillBuf = null;
  let lastTickAt = 0;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 1;
        master.connect(ctx.destination);
      } catch (_) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function out() {
    return master || (ctx && ctx.destination);
  }

  function getBgmEl() {
    if (!bgmEl) {
      bgmEl = new Audio();
      bgmEl.loop = true;
      bgmEl.preload = 'auto';
      bgmEl.volume = 0.24;
      bgmEl.setAttribute('playsinline', '');
      // If iOS pauses/stalls/ends the track on its own, try to bring it back.
      // Do not listen to 'suspend' because iOS Safari fires it on normal buffer completion.
      ['pause', 'stalled', 'ended', 'error'].forEach(ev => {
        bgmEl.addEventListener(ev, () => scheduleBgmRetry(ev === 'error' ? 1500 : 700));
      });
      bgmEl.addEventListener('playing', () => { bgmErrorRetries = 0; });
    }
    return bgmEl;
  }

  let retryTimer = null;
  function scheduleBgmRetry(delay) {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      kickBgm();
    }, delay);
  }

  function shouldBgmPlay() {
    return !muted && !!currentBgmKey && (typeof document === 'undefined' || !document.hidden);
  }

  function kickBgm() {
    if (!shouldBgmPlay()) return;
    const el = getBgmEl();
    if (bgmLoadedKey !== currentBgmKey) {
      bgmLoadedKey = currentBgmKey;
      el.src = BGM_TRACKS[currentBgmKey];
      try { el.load(); } catch (_) {}
    } else if (el.error) {
      // Media error (decoder reset under memory pressure) → reload same track up to 5 times
      if (bgmErrorRetries >= 5) return;
      bgmErrorRetries += 1;
      const t = el.currentTime || 0;
      el.src = BGM_TRACKS[currentBgmKey];
      try { el.load(); el.currentTime = t; } catch (_) {}
    }
    if (el.paused || el.ended) {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function unlockAudio() {
    bgmErrorRetries = 0;
    const c = ensure();
    if (c) preloadAllSe();
    kickBgm();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchend', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('pageshow', () => { ensure(); kickBgm(); });
    window.addEventListener('focus', () => { ensure(); kickBgm(); });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (bgmEl && !bgmEl.paused) { try { bgmEl.pause(); } catch (_) {} }
        } else {
          ensure();
          kickBgm();
        }
      });
    }
    // Watchdog: iPad can silently drop audio under load. Check every 3s.
    setInterval(() => {
      if (!shouldBgmPlay()) return;
      if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
        ctx.resume().catch(() => {});
      }
      if (bgmEl && (bgmEl.paused || bgmEl.ended || bgmEl.error)) kickBgm();
    }, 3000);
  }

  function playBgm(key) {
    if (!BGM_TRACKS[key]) return;
    bgmErrorRetries = 0;
    if (currentBgmKey === key && bgmEl && bgmLoadedKey === key) {
      kickBgm();
      return;
    }
    currentBgmKey = key;
    const el = getBgmEl();
    try { el.pause(); } catch (_) {}
    bgmLoadedKey = key;
    el.src = BGM_TRACKS[key];
    try { el.load(); } catch (_) {}
    kickBgm();
  }

  function stopBgm() {
    currentBgmKey = null;
    if (bgmEl) {
      try {
        bgmEl.pause();
        bgmEl.currentTime = 0;
      } catch (_) {}
    }
  }

  function loadSe(key) {
    if (seBuffers[key] || seLoading[key]) return seLoading[key] || Promise.resolve(seBuffers[key]);
    const c = ctx;
    if (!c || typeof fetch !== 'function') return Promise.resolve(null);
    seLoading[key] = fetch(SE_TRACKS[key])
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(ab => new Promise((res, rej) => {
        // Safari older versions only support callback form
        const pr = c.decodeAudioData(ab, res, rej);
        if (pr && typeof pr.then === 'function') pr.then(res, rej);
      }))
      .then(buf => { seBuffers[key] = buf; return buf; })
      .catch(() => { seLoading[key] = null; return null; });
    return seLoading[key];
  }

  let preloaded = false;
  function preloadAllSe() {
    if (preloaded || !ctx) return;
    preloaded = true;
    Object.keys(SE_TRACKS).forEach(k => loadSe(k));
  }

  function playBuffer(buf, vol) {
    const c = ctx;
    if (!c || !buf) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(out());
    src.onended = () => {
      try { src.disconnect(); g.disconnect(); } catch (_) {}
    };
    src.start();
  }

  function playSe(key, vol = 0.5) {
    if (muted || !SE_TRACKS[key]) return;
    const now = Date.now();
    if (seLastPlay[key] && now - seLastPlay[key] < 60) return; // burst dedupe
    seLastPlay[key] = now;
    try {
      const c = ensure();
      if (c) {
        if (seBuffers[key]) {
          playBuffer(seBuffers[key], vol);
        } else {
          loadSe(key).then(buf => {
            if (buf && Date.now() - now < 600) playBuffer(buf, vol);
          });
        }
        return;
      }
      // Fallback (no Web Audio): one reusable element per SE, never cloned
      if (!seFallback[key]) {
        const a = new Audio(SE_TRACKS[key]);
        a.preload = 'auto';
        seFallback[key] = a;
      }
      const a = seFallback[key];
      a.volume = vol;
      try { a.currentTime = 0; } catch (_) {}
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  function getTickNoise(c) {
    if (!noiseTickBuf || noiseTickBuf.sampleRate !== c.sampleRate) {
      const bufSize = Math.floor(c.sampleRate * 0.018);
      noiseTickBuf = c.createBuffer(1, bufSize, c.sampleRate);
      const data = noiseTickBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.22));
      }
    }
    return noiseTickBuf;
  }

  function getBillNoise(c) {
    if (!noiseBillBuf || noiseBillBuf.sampleRate !== c.sampleRate) {
      const bufSize = Math.floor(c.sampleRate * 0.07);
      noiseBillBuf = c.createBuffer(1, bufSize, c.sampleRate);
      const d = noiseBillBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
      }
    }
    return noiseBillBuf;
  }

  // Tactile physical plastic peg hitting red rubber flapper!
  function rouletteTick(speedNorm = 0.5) {
    const c = ensure();
    if (!c) return;
    const nowMs = performance.now();
    if (nowMs - lastTickAt < 28) return; // cap node creation rate on fast spins
    lastTickAt = nowMs;
    const t = c.currentTime;
    const clamped = Math.max(0.08, Math.min(1, speedNorm));

    // Short filtered noise click (rubber snap)
    const noise = c.createBufferSource();
    noise.buffer = getTickNoise(c);
    noise.playbackRate.value = 0.9 + Math.random() * 0.2;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600 + clamped * 900, t);
    filter.Q.setValueAtTime(2.8, t);

    const ng = c.createGain();
    ng.gain.setValueAtTime(0.16 + clamped * 0.14, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    noise.connect(filter);
    filter.connect(ng);
    ng.connect(out());
    noise.onended = () => {
      try { noise.disconnect(); filter.disconnect(); ng.disconnect(); } catch (_) {}
    };
    noise.start(t);

    // Woody/plastic resonant body knock
    const osc = c.createOscillator();
    const og = c.createGain();
    osc.type = 'triangle';
    const baseFreq = 780 + clamped * 320 + (Math.random() - 0.5) * 60;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.032);
    og.gain.setValueAtTime(0.11 + clamped * 0.08, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
    osc.connect(og);
    og.connect(out());
    osc.onended = () => {
      try { osc.disconnect(); og.disconnect(); } catch (_) {}
    };
    osc.start(t);
    osc.stop(t + 0.04);
  }

  // Crisp toy paper bill rustle sound
  function billRustle() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const buf = getBillNoise(c);
    for (let k = 0; k < 2; k++) {
      const start = t + k * 0.055;
      const src = c.createBufferSource();
      src.buffer = buf;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200 + k * 500, start);
      const g = c.createGain();
      g.gain.setValueAtTime(0.11, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.07);
      src.connect(hp);
      hp.connect(g);
      g.connect(out());
      src.onended = () => {
        try { src.disconnect(); hp.disconnect(); g.disconnect(); } catch (_) {}
      };
      src.start(start);
    }
  }

  // Plastic car token gentle hop tap on cardboard board
  function carStep(stepIdx = 0) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    const f = 320 + (stepIdx % 4) * 35;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(170, t + 0.055);
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc.connect(g);
    g.connect(out());
    osc.onended = () => {
      try { osc.disconnect(); g.disconnect(); } catch (_) {}
    };
    osc.start(t);
    osc.stop(t + 0.07);
  }

  function rouletteStop() {
    playSe('idea', 0.6);
  }

  return {
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      if (muted) {
        if (bgmEl) { try { bgmEl.pause(); } catch (_) {} }
      } else {
        ensure();
        kickBgm();
      }
      return muted;
    },
    playBgm,
    stopBgm,
    playSe,
    rouletteTick,
    rouletteStop,
    billRustle,
    carStep,
    click: () => playSe('decide', 0.45),
    cancel: () => playSe('cancel', 0.42),
    cursor: () => playSe('cursor', 0.35),
    coin: () => { billRustle(); playSe('itemGet', 0.48); },
    payday: () => { billRustle(); playSe('levelup', 0.56); },
    good: () => playSe('sparkle', 0.55),
    bad: () => playSe('gaan', 0.56),
    crash: () => playSe('thunder', 0.58),
    partner: () => playSe('heart', 0.58),
    treasure: () => playSe('fanfare', 0.54),
    fanfare: () => playSe('fanfare', 0.62)
  };
})();
