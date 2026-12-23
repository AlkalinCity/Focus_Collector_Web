/* Focusing Collector — Pomodoro Timer, Local Music & Ambient Mixer */

const RING_LEN = 2 * Math.PI * 112;

const state = {
  mode: "focus",
  running: false,
  intervalId: null,
  remaining: 25 * 60,
  total: 25 * 60,
  sessions: Number(localStorage.getItem("fc_sessions") || 0),
  tasks: JSON.parse(localStorage.getItem("fc_tasks") || "[]"),
  tracks: [],
  filtered: [],
  currentIndex: -1,
  shuffle: false,
  repeat: false,
};

const $ = (id) => document.getElementById(id);

const ui = {
  sessionCount: $("sessionCount"),
  zenBtn: $("zenBtn"),
  tabs: document.querySelectorAll(".tab"),
  ringProgress: $("ringProgress"),
  statusBadge: $("statusBadge"),
  clockDisplay: $("clockDisplay"),
  hintText: $("hintText"),
  toggleTimerBtn: $("toggleTimerBtn"),
  resetBtn: $("resetBtn"),
  skipBtn: $("skipBtn"),
  focusMin: $("focusMin"),
  shortMin: $("shortMin"),
  longMin: $("longMin"),
  taskForm: $("taskForm"),
  taskInput: $("taskInput"),
  taskList: $("taskList"),
  taskStats: $("taskStats"),
  filePicker: $("filePicker"),
  folderPicker: $("folderPicker"),
  dropZone: $("dropZone"),
  searchInput: $("searchInput"),
  songCounter: $("songCounter"),
  playlist: $("playlist"),
  audioEl: $("audioEl"),
  nowTitle: $("nowTitle"),
  nowSub: $("nowSub"),
  playBtn: $("playBtn"),
  playSvg: $("playSvg"),
  prevBtn: $("prevBtn"),
  nextBtn: $("nextBtn"),
  shuffleBtn: $("shuffleBtn"),
  repeatBtn: $("repeatBtn"),
  seekSlider: $("seekSlider"),
  curTime: $("curTime"),
  totTime: $("totTime"),
  volSlider: $("volSlider"),
  rainSlider: $("rainSlider"),
  rainLabel: $("rainLabel"),
  brownSlider: $("brownSlider"),
  brownLabel: $("brownLabel"),
};

ui.ringProgress.style.strokeDasharray = `${RING_LEN} ${RING_LEN}`;
ui.ringProgress.style.strokeDashoffset = 0;

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function fmtAudio(sec) {
  if (!Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// --- Timer ---
function modeDuration(mode) {
  if (mode === "short") return Math.max(1, Number(ui.shortMin.value) || 5) * 60;
  if (mode === "long") return Math.max(1, Number(ui.longMin.value) || 15) * 60;
  return Math.max(1, Number(ui.focusMin.value) || 25) * 60;
}

function renderTimer() {
  ui.clockDisplay.textContent = fmtClock(state.remaining);
  const pct = state.total > 0 ? 1 - state.remaining / state.total : 0;
  ui.ringProgress.style.strokeDashoffset = RING_LEN * pct;

  const labels = {
    focus: state.running ? "SEDANG FOKUS" : "SIAP FOKUS",
    short: "SHORT BREAK",
    long: "LONG BREAK",
  };
  ui.statusBadge.textContent = labels[state.mode];
  document.title = `${fmtClock(state.remaining)} • Focusing Collector`;
}

function setMode(mode) {
  pauseTimer();
  state.mode = mode;
  state.total = modeDuration(mode);
  state.remaining = state.total;
  ui.tabs.forEach((t) => {
    const active = t.dataset.mode === mode;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", String(active));
  });
  renderTimer();
}

function startTimer() {
  if (state.running) return;
  state.running = true;
  ui.toggleTimerBtn.textContent = "Jeda";
  ui.hintText.textContent = "Fokus pada satu tugas dulu";
  state.intervalId = setInterval(() => {
    if (state.remaining > 0) {
      state.remaining--;
      renderTimer();
    } else {
      finishSession();
    }
  }, 1000);
  renderTimer();
}

function pauseTimer() {
  state.running = false;
  clearInterval(state.intervalId);
  state.intervalId = null;
  ui.toggleTimerBtn.textContent = "Mulai Fokus";
  ui.hintText.textContent = "Spasi: mulai/jeda • R: reset";
  renderTimer();
}

function resetTimer() {
  pauseTimer();
  state.total = modeDuration(state.mode);
  state.remaining = state.total;
  renderTimer();
}

function finishSession() {
  pauseTimer();
  chime();
  if (state.mode === "focus") {
    state.sessions++;
    localStorage.setItem("fc_sessions", String(state.sessions));
    ui.sessionCount.textContent = String(state.sessions);
    setMode(state.sessions % 4 === 0 ? "long" : "short");
  } else {
    setMode("focus");
  }
}

// --- Tasks ---
function saveTasks() {
  localStorage.setItem("fc_tasks", JSON.stringify(state.tasks));
}

function renderTasks() {
  ui.taskList.innerHTML = "";
  const done = state.tasks.filter((t) => t.done).length;
  ui.taskStats.textContent = `${done}/${state.tasks.length} selesai`;

  state.tasks.forEach((task, idx) => {
    const li = document.createElement("li");
    li.className = `task-item ${task.done ? "done" : ""}`;
    li.innerHTML = `
      <label><input type="checkbox" ${task.done ? "checked" : ""} /><span></span></label>
      <button class="task-del" aria-label="Hapus">&times;</button>
    `;
    li.querySelector("span").textContent = task.text;
    li.querySelector("input").addEventListener("change", (e) => {
      state.tasks[idx].done = e.target.checked;
      saveTasks();
      renderTasks();
    });
    li.querySelector(".task-del").addEventListener("click", () => {
      state.tasks.splice(idx, 1);
      saveTasks();
      renderTasks();
    });
    ui.taskList.appendChild(li);
  });
}

// --- Local Music Library ---
function isAudio(file) {
  return file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name);
}

function addFiles(list) {
  const files = Array.from(list).filter(isAudio);
  if (!files.length) return;

  files.forEach((f) => {
    const rel = f.webkitRelativePath || "";
    const folder = rel.includes("/") ? rel.split("/").slice(0, -1).join("/") : "Folder Lokal";
    state.tracks.push({
      id: `${f.name}-${f.size}-${f.lastModified}`,
      title: f.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim(),
      folder,
      ext: (f.name.split(".").pop() || "AUDIO").toUpperCase(),
      url: URL.createObjectURL(f),
    });
  });

  const dedup = new Map();
  state.tracks.forEach((t) => dedup.set(t.id, t));
  state.tracks = Array.from(dedup.values());

  filterTracks();
  if (state.currentIndex === -1 && state.tracks.length) {
    loadTrack(0, false);
  }
}

function filterTracks() {
  const q = ui.searchInput.value.trim().toLowerCase();
  state.filtered = q
    ? state.tracks.filter(
        (t) => t.title.toLowerCase().includes(q) || t.folder.toLowerCase().includes(q)
      )
    : [...state.tracks];
  renderPlaylist();
}

function renderPlaylist() {
  ui.songCounter.textContent = `${state.filtered.length} lagu`;
  ui.playlist.innerHTML = "";

  if (!state.filtered.length) {
    ui.playlist.innerHTML = `
      <div class="empty">
        <p>${state.tracks.length ? "Lagu tidak ditemukan." : "Belum ada lagu di playlist."}</p>
        <span class="muted small">Klik <strong>Pilih Folder</strong> untuk menampilkan daftar lagu Anda seperti Spotify.</span>
      </div>
    `;
    return;
  }

  state.filtered.forEach((t, i) => {
    const idx = state.tracks.findIndex((x) => x.id === t.id);
    const active = idx === state.currentIndex;
    const row = document.createElement("div");
    row.className = `track ${active ? "active" : ""}`;
    row.innerHTML = `
      <div class="track-num">${active ? "▶" : i + 1}</div>
      <div style="min-width:0">
        <div class="track-name"></div>
        <div class="track-path"></div>
      </div>
      <span class="badge-ext"></span>
    `;
    row.querySelector(".track-name").textContent = t.title;
    row.querySelector(".track-path").textContent = t.folder;
    row.querySelector(".badge-ext").textContent = t.ext;
    row.addEventListener("click", () => loadTrack(idx, true));
    ui.playlist.appendChild(row);
  });
}

function loadTrack(idx, autoPlay = true) {
  if (idx < 0 || idx >= state.tracks.length) return;
  state.currentIndex = idx;
  const t = state.tracks[idx];
  ui.audioEl.src = t.url;
  ui.nowTitle.textContent = t.title;
  ui.nowSub.textContent = t.folder;
  renderPlaylist();
  if (autoPlay) ui.audioEl.play().catch(() => {});
}

function syncPlayIcon() {
  ui.playSvg.innerHTML = ui.audioEl.paused
    ? `<polygon points="6 4 20 12 6 20 6 4"></polygon>`
    : `<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>`;
}

function nextTrack() {
  if (!state.tracks.length) return;
  if (state.shuffle && state.tracks.length > 1) {
    let n = state.currentIndex;
    while (n === state.currentIndex) n = Math.floor(Math.random() * state.tracks.length);
    return loadTrack(n, true);
  }
  loadTrack((state.currentIndex + 1) % state.tracks.length, true);
}

function prevTrack() {
  if (!state.tracks.length) return;
  loadTrack((state.currentIndex - 1 + state.tracks.length) % state.tracks.length, true);
}

// --- Web Audio API (Chime & Ambient Noise) ---
let ctx = null;
const ambNodes = { rain: null, brown: null };

function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function chime() {
  try {
    const c = getCtx();
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, c.currentTime + 0.25);
    g.gain.setValueAtTime(0.18, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 1.0);
    osc.connect(g).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 1.0);
  } catch {}
}

function createNoise(type) {
  const c = getCtx();
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (type === "brown") {
      data[i] = ((last + 0.02 * w) / 1.02) * 3.2;
      last = data[i] / 3.2;
    } else {
      data[i] = w * 0.45;
    }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = type === "brown" ? "lowpass" : "bandpass";
  filter.frequency.value = type === "brown" ? 260 : 1200;
  const gain = c.createGain();
  gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(c.destination);
  src.start();
  return gain;
}

function setAmbient(type, pct) {
  if (!ambNodes[type] && pct > 0) ambNodes[type] = createNoise(type);
  if (ambNodes[type]) {
    ambNodes[type].gain.setTargetAtTime((pct / 100) * 0.35, getCtx().currentTime, 0.05);
  }
}

// --- Events ---
ui.tabs.forEach((t) => t.addEventListener("click", () => setMode(t.dataset.mode)));
ui.toggleTimerBtn.addEventListener("click", () => (state.running ? pauseTimer() : startTimer()));
ui.resetBtn.addEventListener("click", resetTimer);
ui.skipBtn.addEventListener("click", finishSession);
[ui.focusMin, ui.shortMin, ui.longMin].forEach((i) =>
  i.addEventListener("change", () => !state.running && resetTimer())
);

ui.zenBtn.addEventListener("click", () => {
  document.body.classList.toggle("zen");
  ui.zenBtn.textContent = document.body.classList.contains("zen") ? "Keluar Zen" : "Mode Zen";
});

ui.taskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = ui.taskInput.value.trim();
  if (!text) return;
  state.tasks.push({ text, done: false });
  ui.taskInput.value = "";
  saveTasks();
  renderTasks();
});

ui.filePicker.addEventListener("change", (e) => addFiles(e.target.files));
ui.folderPicker.addEventListener("change", (e) => addFiles(e.target.files));
ui.searchInput.addEventListener("input", filterTracks);

["dragenter", "dragover"].forEach((ev) =>
  ui.dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    ui.dropZone.classList.add("over");
  })
);
["dragleave", "drop"].forEach((ev) =>
  ui.dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    ui.dropZone.classList.remove("over");
  })
);
ui.dropZone.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));

ui.playBtn.addEventListener("click", () => {
  if (!ui.audioEl.src) return state.tracks.length && loadTrack(0, true);
  ui.audioEl.paused ? ui.audioEl.play() : ui.audioEl.pause();
});
ui.nextBtn.addEventListener("click", nextTrack);
ui.prevBtn.addEventListener("click", prevTrack);
ui.shuffleBtn.addEventListener("click", () => {
  state.shuffle = !state.shuffle;
  ui.shuffleBtn.classList.toggle("active", state.shuffle);
});
ui.repeatBtn.addEventListener("click", () => {
  state.repeat = !state.repeat;
  ui.audioEl.loop = state.repeat;
  ui.repeatBtn.classList.toggle("active", state.repeat);
});

ui.audioEl.addEventListener("play", syncPlayIcon);
ui.audioEl.addEventListener("pause", syncPlayIcon);
ui.audioEl.addEventListener("ended", () => !state.repeat && nextTrack());
ui.audioEl.addEventListener("timeupdate", () => {
  const { currentTime, duration } = ui.audioEl;
  ui.curTime.textContent = fmtAudio(currentTime);
  ui.totTime.textContent = fmtAudio(duration);
  if (duration > 0) ui.seekSlider.value = (currentTime / duration) * 100;
});

ui.seekSlider.addEventListener("input", () => {
  if (ui.audioEl.duration) ui.audioEl.currentTime = (ui.seekSlider.value / 100) * ui.audioEl.duration;
});
ui.volSlider.addEventListener("input", () => {
  ui.audioEl.volume = ui.volSlider.value / 100;
});
ui.audioEl.volume = ui.volSlider.value / 100;

ui.rainSlider.addEventListener("input", () => {
  const v = Number(ui.rainSlider.value);
  ui.rainLabel.textContent = `${v}%`;
  setAmbient("rain", v);
});
ui.brownSlider.addEventListener("input", () => {
  const v = Number(ui.brownSlider.value);
  ui.brownLabel.textContent = `${v}%`;
  setAmbient("brown", v);
});

document.addEventListener("keydown", (e) => {
  if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
  if (e.code === "Space") {
    e.preventDefault();
    state.running ? pauseTimer() : startTimer();
  } else if (e.key.toLowerCase() === "r") {
    resetTimer();
  } else if (e.key.toLowerCase() === "z") {
    ui.zenBtn.click();
  }
});

// Boot
ui.sessionCount.textContent = String(state.sessions);
renderTasks();
renderTimer();
