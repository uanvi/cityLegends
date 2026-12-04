// Скрол-реактивний аудіо-рушій (за замовчуванням вимкнений, 0 байт до кліку користувача).
// Якщо згенеровано треки Lyria (public/audio/manifest.json), плавно міксує їх за глибиною історії;
// за відсутності файлів — безшовно вмикає процедурний Web Audio ембієнт + SFX без жодних 404.

const ACT_MAP = {
  '': 'surface',
  descent: 'surface',
  caves: 'caves',
  silence: 'caves',
  hum: 'caves',
  finds: 'caves',
  eye: 'caves',
  whisper: 'sea',
  wall: 'sea',
  sea: 'sea',
  vault: 'vault',
  quiet: 'vault',
  listen: 'vault',
  last: 'vault',
};

export function createAudioEngine({ manifestUrl = './audio/manifest.json' } = {}) {
  let ctx = null;
  let master = null;
  let filter = null;
  let enabled = false;
  let loading = false;
  let loaded = false;
  let activeAct = 'surface';
  let currentVel = 0;

  const stems = {}; // { surface, caves, sea, vault } -> { gain, source? }
  const fallbackNodes = {};

  const ensureContext = async () => {
    if (ctx) {
      if (ctx.state === 'suspended') await ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.6;
    filter.connect(master);
    master.connect(ctx.destination);
    return true;
  };

  const startProceduralFallback = () => {
    if (fallbackNodes.ready || !ctx) return;
    fallbackNodes.ready = true;

    // Глибокий підземний гул (D1 + A1)
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.08;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(droneGain);
    droneGain.connect(filter);
    osc1.start();
    osc2.start();

    // Шум прибою (рожевий фільтрований шум для моря)
    const bufSize = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const out = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      out[i] = (b0 + b1 + b2) * 0.28;
    }
    const surf = ctx.createBufferSource();
    surf.buffer = noiseBuf;
    surf.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'bandpass';
    surfFilter.frequency.value = 260;
    surfFilter.Q.value = 0.7;
    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.06;
    surf.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(filter);
    surf.start();

    stems.surface = { gain: droneGain };
    stems.caves = { gain: droneGain };
    stems.sea = { gain: surfGain, filter: surfFilter };
    stems.vault = { gain: droneGain };
  };

  const loadTracks = async () => {
    if (loaded || loading) return;
    loading = true;
    try {
      const res = await fetch(manifestUrl);
      if (!res.ok) throw new Error('no manifest');
      const data = await res.json();
      const entries = Object.entries(data?.tracks || {});
      if (!entries.length) {
        startProceduralFallback();
        loaded = true;
        return;
      }
      await Promise.all(entries.map(async ([name, file]) => {
        const audioRes = await fetch(`./audio/${file}`);
        if (!audioRes.ok) return;
        const arr = await audioRes.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gain = ctx.createGain();
        gain.gain.value = name === activeAct ? 0.55 : 0;
        src.connect(gain);
        gain.connect(filter);
        src.start(0);
        stems[name] = { gain, src };
      }));
      if (!Object.keys(stems).length) startProceduralFallback();
      loaded = true;
    } catch {
      startProceduralFallback();
      loaded = true;
    } finally {
      loading = false;
    }
  };

  const toggle = async () => {
    if (!enabled) {
      const ok = await ensureContext();
      if (!ok) return false;
      enabled = true;
      await loadTracks();
      master.gain.setTargetAtTime(0.65, ctx.currentTime, 0.35);
    } else {
      enabled = false;
      if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    }
    return enabled;
  };

  const update = ({ sectionId = '', depth = 0, velocity = 0 } = {}) => {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    currentVel = velocity;
    const nextAct = ACT_MAP[sectionId] || 'caves';
    const now = ctx.currentTime;

    if (nextAct !== activeAct) {
      activeAct = nextAct;
      for (const [k, st] of Object.entries(stems)) {
        if (st.gain) st.gain.gain.setTargetAtTime(k === activeAct ? 0.55 : 0.04, now, 0.5);
      }
    }

    // У глибині й при швидкій прокрутці моря фільтр трохи відкривається
    const cutoff = 680 + (1 - depth) * 1400 + Math.min(900, Math.abs(currentVel) * 900);
    filter?.frequency.setTargetAtTime(cutoff, now, 0.15);
    if (stems.sea?.filter) {
      stems.sea.filter.frequency.setTargetAtTime(220 + Math.abs(currentVel) * 320, now, 0.18);
    }
  };

  /** Короткі сценічні звуки (здриг, удар лопати, обвал, далекий дзвін, крапля). */
  const sfx = (type) => {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (type === 'shudder' || type === 'strike' || type === 'collapse') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const f0 = type === 'strike' ? 92 : 52;
      const f1 = type === 'collapse' ? 24 : 30;
      const dur = type === 'collapse' ? 0.95 : 0.34;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
      g.gain.setValueAtTime(type === 'collapse' ? 0.38 : 0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    } else if (type === 'bell') {
      [220, 440, 528, 660].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420; // приглушений крізь товщу землі
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.11 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 3.2 - i * 0.4);
        osc.connect(lp);
        lp.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 3.3);
      });
    } else if (type === 'drop') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  };

  const onVisibility = () => {
    if (!ctx) return;
    if (document.hidden && ctx.state === 'running') ctx.suspend();
    else if (!document.hidden && enabled && ctx.state === 'suspended') ctx.resume();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    get enabled() { return enabled; },
    toggle,
    update,
    sfx,
    destroy() {
      document.removeEventListener('visibilitychange', onVisibility);
      ctx?.close().catch(() => {});
      ctx = null;
    },
  };
}
