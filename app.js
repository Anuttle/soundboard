'use strict';

/*
 * Classroom Soundboard
 * - Built-in sound effects are generated live with the Web Audio API,
 *   so there are no audio files to download and nothing to license.
 * - "Class sounds" are audio files listed in sounds.json (stored in the repo).
 * - "My sounds" are uploads/recordings saved in this browser (IndexedDB).
 */

const $ = (s) => document.querySelector(s);
const KEYS = '1234567890qwertyuiopasdfghjklzxcvbnm'.split('');
const COLORS = ['#ff8fa3', '#ffb385', '#ffd166', '#7ee0b5', '#7cc6fe',
                '#b8a4ff', '#ff9ee5', '#a3e66a', '#ffc46b', '#8ee8f0'];

/* =====================================================================
 * Audio engine
 * ===================================================================== */

let ctx, master, noiseBuf;
const active = new Set(); // everything currently playing

function getVolume() {
  const v = parseFloat(localStorage.getItem('soundboard-volume'));
  return Number.isFinite(v) ? v : 0.8;
}

function getCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const limiter = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.gain.value = getVolume();
    master.connect(limiter).connect(ctx.destination);

    // Two seconds of white noise, reused by every noisy effect.
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Attack / hold / release volume envelope.
function envelope(g, t, dur, vol, attack, release) {
  vol = Math.max(vol, 0.0002);
  attack = Math.min(attack, dur / 2);
  release = Math.min(release, dur - attack);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + dur - release);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function tone(out, t, { type = 'sine', freq, to, dur, vol = 0.3, attack = 0.01, release = dur * 0.3 }) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  envelope(g, t, dur, vol, attack, release);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
  return osc;
}

function noise(out, t, { type = 'bandpass', freq = 1000, to, q = 1, dur, vol = 0.3, attack = 0.005, release = dur * 0.5 }) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const g = ctx.createGain();
  src.buffer = noiseBuf;
  src.loop = true;
  filter.type = type;
  filter.frequency.setValueAtTime(freq, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  filter.Q.value = q;
  envelope(g, t, dur, vol, attack, release);
  src.connect(filter).connect(g).connect(out);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.05);
}

// Adds vibrato to an oscillator.
function wobble(osc, t, dur, rate, depth, endDepth = depth) {
  const lfo = ctx.createOscillator();
  const g = ctx.createGain();
  lfo.frequency.value = rate;
  g.gain.setValueAtTime(depth, t);
  if (endDepth !== depth) g.gain.exponentialRampToValueAtTime(endDepth, t + dur);
  lfo.connect(g).connect(osc.frequency);
  lfo.start(t);
  lfo.stop(t + dur + 0.05);
}

/* Each effect schedules its notes starting at time t and returns its length in seconds. */
const EFFECTS = [
  {
    name: 'Correct!', emoji: '✅',
    play(out, t) {
      tone(out, t, { freq: 880, dur: 0.3, vol: 0.35, release: 0.25 });
      tone(out, t + 0.13, { freq: 1318.5, dur: 0.75, vol: 0.35, release: 0.65 });
      tone(out, t + 0.13, { type: 'triangle', freq: 2637, dur: 0.4, vol: 0.05, release: 0.35 });
      return 0.9;
    },
  },
  {
    name: 'Wrong', emoji: '❌',
    play(out, t) {
      tone(out, t, { type: 'sawtooth', freq: 98, dur: 0.8, vol: 0.22, release: 0.1 });
      tone(out, t, { type: 'square', freq: 104, dur: 0.8, vol: 0.12, release: 0.1 });
      return 0.9;
    },
  },
  {
    name: 'Ta-da!', emoji: '🎉',
    play(out, t) {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        tone(out, t + i * 0.09, { type: 'triangle', freq: f, dur: 0.12, vol: 0.25 });
        tone(out, t + i * 0.09, { type: 'square', freq: f, dur: 0.12, vol: 0.04 });
      });
      [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
        tone(out, t + 0.3, { type: 'triangle', freq: f, dur: 1.3, vol: 0.18, release: 1 });
        tone(out, t + 0.3, { type: 'square', freq: f, dur: 1.3, vol: 0.025, release: 1 });
      });
      return 1.7;
    },
  },
  {
    name: 'Drumroll', emoji: '🥁',
    play(out, t) {
      const len = 2;
      for (let x = 0; x < len; x += 0.05) {
        const p = x / len;
        noise(out, t + x + Math.random() * 0.008, { freq: 1800, q: 0.7, dur: 0.06, vol: 0.08 + 0.25 * p, attack: 0.002, release: 0.05 });
        tone(out, t + x, { type: 'triangle', freq: 190, to: 160, dur: 0.05, vol: 0.05 + 0.15 * p, attack: 0.002, release: 0.04 });
      }
      const hit = t + len + 0.05;
      tone(out, hit, { freq: 150, to: 45, dur: 0.4, vol: 0.7, attack: 0.003, release: 0.35 });
      noise(out, hit, { type: 'highpass', freq: 4000, dur: 1.6, vol: 0.35, attack: 0.003, release: 1.5 });
      return len + 1.8;
    },
  },
  {
    name: 'Applause', emoji: '👏',
    play(out, t) {
      const len = 3;
      for (let i = 0; i < 180; i++) {
        const x = Math.random() * len;
        const shape = Math.min(1, x / 0.3) * Math.min(1, (len - x) / 1.2); // swell in, fade out
        noise(out, t + x, {
          freq: 1200 + Math.random() * 2500, q: 1.2,
          dur: 0.02 + Math.random() * 0.03,
          vol: (0.15 + Math.random() * 0.2) * shape,
          attack: 0.001, release: 0.02,
        });
      }
      return len + 0.1;
    },
  },
  {
    name: 'Attention', emoji: '🔔',
    play(out, t) {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        tone(out, t + i * 0.4, { freq: f, dur: 1.4, vol: 0.3, attack: 0.005, release: 1.3 });
        tone(out, t + i * 0.4, { freq: f * 2.756, dur: 0.3, vol: 0.05, attack: 0.005, release: 0.28 });
      });
      return 2.3;
    },
  },
  {
    name: "Time's up", emoji: '⏰',
    play(out, t) {
      for (let g = 0; g < 3; g++) {
        for (let b = 0; b < 4; b++) {
          tone(out, t + g * 0.6 + b * 0.1, { type: 'square', freq: 2000, dur: 0.07, vol: 0.12, attack: 0.003, release: 0.02 });
        }
      }
      return 1.7;
    },
  },
  {
    name: '3, 2, 1, Go!', emoji: '🚀',
    play(out, t) {
      for (let i = 0; i < 3; i++) tone(out, t + i, { freq: 880, dur: 0.25, vol: 0.35, release: 0.15 });
      tone(out, t + 3, { freq: 1760, dur: 0.8, vol: 0.35, release: 0.5 });
      tone(out, t + 3, { type: 'triangle', freq: 880, dur: 0.8, vol: 0.15, release: 0.5 });
      return 3.9;
    },
  },
  {
    name: 'Level up', emoji: '⭐',
    play(out, t) {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
      notes.forEach((f, i) => {
        const last = i === notes.length - 1;
        tone(out, t + i * 0.07, { type: 'square', freq: f, dur: last ? 0.45 : 0.09, vol: 0.08, release: last ? 0.35 : 0.03 });
      });
      return 0.9;
    },
  },
  {
    name: 'Sad trombone', emoji: '🎺',
    play(out, t) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      lp.connect(out);
      [392, 370, 349.2].forEach((f, i) => {
        tone(lp, t + i * 0.5, { type: 'sawtooth', freq: f, dur: 0.45, vol: 0.25, attack: 0.04, release: 0.15 });
      });
      const last = tone(lp, t + 1.5, { type: 'sawtooth', freq: 329.6, to: 311, dur: 1.3, vol: 0.25, attack: 0.04, release: 0.5 });
      wobble(last, t + 1.5, 1.3, 6, 10);
      return 2.9;
    },
  },
  {
    name: 'Whoosh', emoji: '💨',
    play(out, t) {
      noise(out, t, { freq: 250, to: 2500, q: 3, dur: 0.7, vol: 0.6, attack: 0.35, release: 0.35 });
      return 0.8;
    },
  },
  {
    name: 'Boing', emoji: '🦘',
    play(out, t) {
      const osc = tone(out, t, { freq: 200, to: 330, dur: 0.8, vol: 0.4, attack: 0.005, release: 0.6 });
      wobble(osc, t, 0.8, 14, 90, 1);
      return 0.9;
    },
  },
  {
    name: 'Crickets', emoji: '🦗',
    play(out, t) {
      for (let c = 0; c < 4; c++) {
        for (let p = 0; p < 3; p++) {
          tone(out, t + c * 0.55 + p * 0.045, { freq: 4400, dur: 0.03, vol: 0.12, attack: 0.003, release: 0.02 });
          tone(out, t + c * 0.55 + 0.27 + p * 0.05, { freq: 4100, dur: 0.03, vol: 0.07, attack: 0.003, release: 0.02 });
        }
      }
      return 2.3;
    },
  },
  {
    name: 'Shh', emoji: '🤫',
    play(out, t) {
      noise(out, t, { type: 'highpass', freq: 2500, q: 0.7, dur: 1.4, vol: 0.3, attack: 0.25, release: 0.7 });
      return 1.5;
    },
  },
  {
    name: 'Pop', emoji: '🎈',
    play(out, t) {
      tone(out, t, { freq: 900, to: 200, dur: 0.09, vol: 0.5, attack: 0.002, release: 0.07 });
      noise(out, t, { type: 'highpass', freq: 3000, dur: 0.03, vol: 0.1, attack: 0.001, release: 0.02 });
      return 0.2;
    },
  },
];

/* ---------- starting & stopping ---------- */

function begin(item, ms) {
  active.add(item);
  item.tile.classList.add('playing');
  if (ms) item.timer = setTimeout(() => finish(item), ms);
}

function finish(item) {
  if (!active.delete(item)) return;
  clearTimeout(item.timer);
  item.stop();
  if (![...active].some((i) => i.tile === item.tile)) item.tile.classList.remove('playing');
}

function stopAll() {
  [...active].forEach(finish);
}

function playEffect(effect, tile) {
  const c = getCtx();
  const out = c.createGain();
  out.connect(master);
  const dur = effect.play(out, c.currentTime + 0.03);
  begin({ tile, stop: () => out.disconnect() }, dur * 1000 + 100);
}

function playFile(url, tile) {
  const audio = new Audio(url);
  audio.volume = getVolume();
  const item = { tile, audio, stop: () => audio.pause() };
  const fail = () => { finish(item); toast("Couldn't play that sound file."); };
  begin(item, 0);
  audio.addEventListener('ended', () => finish(item));
  audio.addEventListener('error', fail);
  audio.play().catch(fail);
}

/* =====================================================================
 * Saved sounds (IndexedDB — stays in this browser on this computer)
 * ===================================================================== */

const DB = {
  conn: null,
  open() {
    this.conn ||= new Promise((resolve, reject) => {
      const req = indexedDB.open('classroom-soundboard', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('sounds', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.conn;
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sounds', mode);
      const req = fn(tx.objectStore('sounds'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },
  all() { return this.run('readonly', (s) => s.getAll()); },
  put(rec) { return this.run('readwrite', (s) => s.put(rec)); },
  remove(id) { return this.run('readwrite', (s) => s.delete(id)); },
};

let mine = [];
const urls = new Map(); // sound id -> object URL

/* =====================================================================
 * Rendering
 * ===================================================================== */

function makeTile({ name, emoji, color }, onPlay) {
  const b = document.createElement('button');
  b.className = 'tile';
  b.dataset.playable = '';
  b.style.setProperty('--c', color);
  b.innerHTML = '<kbd></kbd><span class="emoji"></span><span class="name"></span>';
  b.querySelector('.emoji').textContent = emoji || '🔊';
  b.querySelector('.name').textContent = name;
  b.addEventListener('click', () => onPlay(b));
  return b;
}

const keyMap = new Map();
function assignKeys() {
  keyMap.clear();
  document.querySelectorAll('.tile[data-playable]').forEach((tile, i) => {
    const k = KEYS[i];
    tile.querySelector('kbd').textContent = k ? k.toUpperCase() : '';
    if (k) {
      keyMap.set(k, tile);
      tile.setAttribute('aria-keyshortcuts', k.toUpperCase());
    }
  });
}

function renderEffects() {
  const grid = $('#builtin');
  EFFECTS.forEach((fx, i) => {
    grid.append(makeTile({ ...fx, color: COLORS[i % COLORS.length] }, (tile) => playEffect(fx, tile)));
  });
}

async function loadClassSounds() {
  let list;
  try {
    const res = await fetch('sounds.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const data = await res.json();
    list = (Array.isArray(data) ? data : data.sounds || []).filter((s) => s && s.file);
  } catch {
    return; // e.g. the page was opened straight from a file, or sounds.json has a typo
  }
  if (!list.length) return;
  const grid = $('#class');
  list.forEach((s, i) => {
    const url = 'sounds/' + s.file.split('/').map(encodeURIComponent).join('/');
    const name = s.name || s.file.replace(/\.[^.]+$/, '');
    grid.append(makeTile({ name, emoji: s.emoji, color: COLORS[(i + 3) % COLORS.length] }, (tile) => playFile(url, tile)));
  });
  $('#class-section').hidden = false;
  assignKeys();
}

async function loadMine() {
  try {
    mine = (await DB.all()).sort((a, b) => a.created - b.created);
  } catch {
    mine = [];
    toast("This browser can't save sounds (private browsing?).");
  }
  renderMine();
}

function renderMine() {
  const grid = $('#mine');
  grid.replaceChildren();
  mine.forEach((s, i) => {
    if (!urls.has(s.id)) urls.set(s.id, URL.createObjectURL(s.blob));
    const wrap = document.createElement('div');
    wrap.className = 'tile-wrap';
    const tile = makeTile({ ...s, color: COLORS[(i + 6) % COLORS.length] }, (t) => playFile(urls.get(s.id), t));
    const edit = document.createElement('button');
    edit.className = 'edit';
    edit.textContent = '✏️';
    edit.title = `Edit "${s.name}"`;
    edit.setAttribute('aria-label', `Edit ${s.name}`);
    edit.addEventListener('click', () => openDialog(s));
    wrap.append(tile, edit);
    grid.append(wrap);
  });
  const add = document.createElement('button');
  add.className = 'tile add';
  add.innerHTML = '<span class="emoji">➕</span><span class="name">Add a sound</span>';
  add.addEventListener('click', () => openDialog());
  grid.append(add);
  assignKeys();
}

/* =====================================================================
 * Add / edit dialog
 * ===================================================================== */

const dialog = $('#dialog');
let editing = null;     // the saved sound being edited, if any
let pendingBlob = null; // a newly chosen file or recording
let recorder = null;
let recTimer = null;
let preview = null;

const setStatus = (msg) => { $('#f-status').textContent = msg; };
const currentBlob = () => pendingBlob || editing?.blob || null;

function openDialog(sound = null) {
  editing = sound;
  pendingBlob = null;
  $('#dialog-title').textContent = sound ? 'Edit sound' : 'Add a sound';
  $('#f-name').value = sound?.name || '';
  $('#f-emoji').value = sound?.emoji || '';
  $('#f-file').value = '';
  $('#f-delete').hidden = !sound;
  $('#f-preview').disabled = !sound;
  $('#f-record').textContent = '🎙️ Record';
  setStatus(sound ? 'Using the saved sound. Choose a file or record to replace it.' : 'No sound chosen yet.');
  dialog.showModal();
}

function stopPreview() {
  if (preview) {
    preview.audio.pause();
    URL.revokeObjectURL(preview.url);
    preview = null;
  }
}

function stopRecording(discard) {
  if (!recorder) return;
  recorder.discard = discard;
  if (recorder.state === 'recording') recorder.stop();
}

dialog.addEventListener('close', () => {
  stopPreview();
  stopRecording(true);
  editing = null;
  pendingBlob = null;
});

$('#f-cancel').addEventListener('click', () => dialog.close());

$('#f-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|aac|webm|flac)$/i.test(file.name)) {
    toast("That doesn't look like a sound file.");
    return;
  }
  if (file.size > 25 * 1024 * 1024) toast('Heads up: that file is big. Short clips work best.');
  stopRecording(true);
  pendingBlob = file;
  if (!$('#f-name').value.trim()) {
    const base = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    $('#f-name').value = (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 30);
  }
  setStatus(`📁 ${file.name}`);
  $('#f-preview').disabled = false;
});

$('#f-record').addEventListener('click', async () => {
  if (recorder) return stopRecording(false);
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    toast("This browser can't record audio.");
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    toast('Microphone access was blocked.');
    return;
  }
  stopPreview();
  const chunks = [];
  const rec = new MediaRecorder(stream);
  recorder = rec;
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    clearInterval(recTimer);
    recorder = null;
    $('#f-record').classList.remove('recording');
    if (rec.discard || !chunks.length) {
      $('#f-record').textContent = '🎙️ Record';
      return;
    }
    pendingBlob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
    $('#f-record').textContent = '🎙️ Record again';
    setStatus('🎙️ Recording ready. Press Preview to hear it.');
    $('#f-preview').disabled = false;
  };
  rec.start();
  let secs = 0;
  $('#f-record').textContent = '⏹ Stop recording';
  $('#f-record').classList.add('recording');
  setStatus('Recording… 0s');
  recTimer = setInterval(() => setStatus(`Recording… ${++secs}s`), 1000);
});

$('#f-preview').addEventListener('click', () => {
  const blob = currentBlob();
  if (!blob) return;
  stopPreview();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.volume = getVolume();
  preview = { audio, url };
  audio.play().catch(() => toast("Couldn't play that sound file."));
});

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (recorder) {
    toast('Stop the recording first.');
    return;
  }
  const blob = currentBlob();
  if (!blob) {
    toast('Choose a file or record a sound first.');
    return;
  }
  const name = $('#f-name').value.trim();
  if (!name) return;
  const rec = {
    id: editing?.id || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
    name,
    emoji: $('#f-emoji').value.trim() || '🔊',
    blob,
    created: editing?.created || Date.now(),
  };
  try {
    await DB.put(rec);
  } catch {
    toast("Couldn't save. The browser may be out of storage.");
    return;
  }
  if (editing && pendingBlob && urls.has(rec.id)) {
    URL.revokeObjectURL(urls.get(rec.id));
    urls.delete(rec.id);
  }
  const i = mine.findIndex((s) => s.id === rec.id);
  if (i >= 0) mine[i] = rec; else mine.push(rec);
  dialog.close();
  renderMine();
  toast(`Saved “${name}”`);
});

$('#f-delete').addEventListener('click', async () => {
  const sound = editing;
  if (!sound || !confirm(`Delete “${sound.name}”? This can't be undone.`)) return;
  try {
    await DB.remove(sound.id);
  } catch {
    toast("Couldn't delete that sound.");
    return;
  }
  if (urls.has(sound.id)) {
    URL.revokeObjectURL(urls.get(sound.id));
    urls.delete(sound.id);
  }
  mine = mine.filter((s) => s.id !== sound.id);
  dialog.close();
  renderMine();
  toast(`Deleted “${sound.name}”`);
});

/* =====================================================================
 * Controls, keyboard, toast
 * ===================================================================== */

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

const volumeInput = $('#volume');
volumeInput.value = getVolume();
volumeInput.addEventListener('input', () => {
  const v = parseFloat(volumeInput.value);
  localStorage.setItem('soundboard-volume', v);
  if (master) master.gain.value = v;
  active.forEach((item) => { if (item.audio) item.audio.volume = v; });
});

$('#stop').addEventListener('click', stopAll);

document.addEventListener('keydown', (e) => {
  if (dialog.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'Escape') {
    stopAll();
    return;
  }
  const tile = keyMap.get(e.key.toLowerCase());
  if (tile) {
    e.preventDefault();
    tile.click();
  }
});

/* =====================================================================
 * Start
 * ===================================================================== */

renderEffects();
assignKeys();
loadClassSounds();
loadMine();
navigator.storage?.persist?.(); // ask the browser not to clear saved sounds
