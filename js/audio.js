// Audio Layer: Reused BGM/SE + Procedural Physical Tabletop Roulette & Toy Bill SFX
window.PBJAudio = (() => {
  let ctx = null;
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
    fail: 'se/se_sad_fail.mp3',
    surprise: 'se/se_emotion_surprise.mp3',
    heart: 'se/se_emotion_heart.mp3'
  };

  let currentBgmKey = null;
  let bgmAudio = null;
  let pendingBgmKey = null;
  const seCache = {};

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlockAudio() {
    ensure();
    if (pendingBgmKey && !muted) {
      const k = pendingBgmKey;
      pendingBgmKey = null;
      playBgm(k);
    } else if (bgmAudio && bgmAudio.paused && !muted && currentBgmKey) {
      bgmAudio.play().catch(() => {});
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
  }

  function playBgm(key) {
    if (!BGM_TRACKS[key]) return;
    if (currentBgmKey === key && bgmAudio) {
      if (!muted && bgmAudio.paused) {
        bgmAudio.play().catch(() => { pendingBgmKey = key; });
      }
      return;
    }
    stopBgm();
    currentBgmKey = key;
    const audio = new Audio(BGM_TRACKS[key]);
    audio.loop = true;
    audio.volume = 0.24;
    bgmAudio = audio;
    if (!muted) {
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => { pendingBgmKey = key; });
      }
    }
  }

  function stopBgm() {
    if (bgmAudio) {
      try {
        bgmAudio.pause();
        bgmAudio.currentTime = 0;
      } catch (_) {}
      bgmAudio = null;
    }
    currentBgmKey = null;
  }

  function playSe(key, vol = 0.5) {
    if (muted || !SE_TRACKS[key]) return;
    try {
      if (!seCache[key]) {
        const base = new Audio(SE_TRACKS[key]);
        base.preload = 'auto';
        seCache[key] = base;
      }
      const inst = seCache[key].cloneNode();
      inst.volume = vol;
      const p = inst.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  // Tactile physical plastic peg hitting red rubber flapper!
  function rouletteTick(speedNorm = 0.5) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    const clamped = Math.max(0.08, Math.min(1, speedNorm));

    // Short filtered noise click (rubber snap)
    const bufSize = Math.floor(c.sampleRate * 0.018);
    const buf = c.createBuffer(1, bufSize, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.22));
    }
    const noise = c.createBufferSource();
    noise.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600 + clamped * 900, t);
    filter.Q.setValueAtTime(2.8, t);

    const ng = c.createGain();
    ng.gain.setValueAtTime(0.16 + clamped * 0.14, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    noise.connect(filter);
    filter.connect(ng);
    ng.connect(c.destination);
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
    og.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  // Crisp toy paper bill rustle sound
  function billRustle() {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime;
    for (let k = 0; k < 2; k++) {
      const start = t + k * 0.055;
      const bufSize = Math.floor(c.sampleRate * 0.07);
      const buf = c.createBuffer(1, bufSize, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
      }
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
      g.connect(c.destination);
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
    g.connect(c.destination);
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
      if (bgmAudio) {
        if (muted) bgmAudio.pause();
        else bgmAudio.play().catch(() => {});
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
    partner: () => playSe('heart', 0.58),
    treasure: () => playSe('fanfare', 0.54),
    fanfare: () => playSe('fanfare', 0.62)
  };
})();
