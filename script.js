/* =========================================================
   Focusing Collector — Core Application Logic
   ========================================================= */

// --- State ---
const state = {
  mode: "focus", // focus | short | long
  isRunning: false,
  timerId: null,
  remainingSeconds: 25 * 60,
  totalSeconds: 25 * 60,
  sessionsToday: Number(localStorage.getItem("fc_sessions") || 0),
  tasks: JSON.parse(localStorage.getItem("fc_tasks") || "[]"),
  tracks: [],
  filteredTracks: [],
  currentIndex: -1,
  shuffle: false,
  repeat: false,
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 114;

// --- DOM References ---
const el = {
  sessionCount: document.getElementById("sessionCount"),
  zenModeBtn: document.getElementById("zenModeBtn"),
  modeTabs: document.querySelectorAll(".mode-tab"),
  progressCircle: document.getElementById("progressCircle"),
  timerLabel: document.getElementById("timerLabel"),
  timeDisplay: document.getElementById("timeDisplay"),
  nowFocusHint: document.getElementById("nowFocusHint"),
  startPauseBtn: document.getElementById("startPauseBtn"),
  resetBtn: document.getElementById("resetBtn"),
  skipBtn: document.getElementById("skipBtn"),
  focusMinutes: document.getElementById("focusMinutes"),
  shortMinutes: document.getElementById("shortMinutes"),
  longMinutes: document.getElementById("longMinutes"),
  taskForm: document.getElementById("taskForm"),
  taskInput: document.getElementById("taskInput"),
  taskList: document.getElementById("taskList"),
  taskCounter: document.getElementById("taskCounter"),
  fileInput: document.getElementById("fileInput"),
  folderInput: document.getElementById("folderInput"),
  dropZone: document.getElementById("dropZone"),
  searchTrack: document.getElementById("searchTrack"),
  trackCount: document.getElementById("trackCount"),
  playlist: document.getElementById("playlist"),
  audioPlayer: document.getElementById("audioPlayer"),
  currentTitle: document.getElementById("currentTitle"),
  currentArtist: document.getElementById("currentArtist"),
  playPauseAudioBtn: document.getElementById("playPauseAudioBtn"),
  playIcon: document.getElementById("playIcon"),
  prevBtn: document.getElementById("prevBtn"),
  nextBtn: document.getElementById("nextBtn"),
  shuffleBtn: document.getElementById("shuffleBtn"),
  repeatBtn: document.getElementById("repeatBtn"),
  seekBar: document.getElementById("seekBar"),
  currentTime: document.getElementById("currentTime"),
  durationTime: document.getElementById("durationTime"),
  volumeBar: document.getElementById("volumeBar"),
  rainVol: document.getElementById("rainVol"),
  rainVal: document.getElementById("rainVal"),
  brownVol: document.getElementById("brownVol"),
  brownVal: document.getElementById("brownVal"),
};

// --- Initialize Progress Ring ---
el.progressCircle.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;
el.progressCircle.style.strokeDashoffset = 0;

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function formatAudioTime(sec) {
  if (!Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

// --- Pomodoro Timer ---
function getDurationForMode(mode) {
  if (mode === "short") return Math.max(1, Number(el.shortMinutes.value) || 5) * 60;
  if (mode === "long") return Math.max(1, Number(el.longMinutes.value) || 15) * 60;
  return Math.max(1, Number(el.focusMinutes.value) || 25) * 60;
}

function updateTimerUI() {
  el.timeDisplay.textContent = formatTime(state.remainingSeconds);
  const progress = state.totalSeconds > 0 ? 1 - state.remainingSeconds / state.totalSeconds : 0;
  el.progressCircle.style.strokeDashoffset = RING_CIRCUMFERENCE * progress;

  const modeNames = {
    focus: state.isRunning ? "SEDANG FOKUS" : "SIAP FOKUS",
    short: "ISTIRAHAT SINGKAT",
    long: "ISTIRAHAT PANJANG",
  };
  el.timerLabel.textContent = modeNames[state.mode];
  document.title = `${formatTime(state.remainingSeconds)} • Focusing Collector`;
}

function setMode(mode) {
  pauseTimer();
  state.mode = mode;
  state.totalSeconds = getDurationForMode(mode);
  state.remainingSeconds = state.totalSeconds;

  el.modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });

  updateTimerUI();
}

function startTimer() {
  if (state.isRunning) return;
  state.isRunning = true;
  el.startPauseBtn.textContent = "Jeda";
  el.nowFocusHint.textContent = "Jaga fokus, kurangi distraksi";

  state.timerId = setInterval(() => {
    if (state.remainingSeconds > 0) {
      state.remainingSeconds--;
      updateTimerUI();
    } else {
      completeSession();
    }
  }, 1000);

  updateTimerUI();
}

function pauseTimer() {
  state.isRunning = false;
  clearInterval(state.timerId);
  state.timerId = null;
  el.startPauseBtn.textContent = "Mulai";
  el.nowFocusHint.textContent = "Tekan Spasi untuk lanjut";
  updateTimerUI();
}

function resetTimer() {
  pauseTimer();
  state.totalSeconds = getDurationForMode(state.mode);
  state.remainingSeconds = state.totalSeconds;
  el.nowFocusHint.textContent = "Tekan Spasi untuk mulai";
  updateTimerUI();
}

function completeSession() {
  pauseTimer();
  playChime();

  if (state.mode === "focus") {
    state.sessionsToday++;
    localStorage.setItem("fc_sessions", String(state.sessionsToday));
    el.sessionCount.textContent = String(state.sessionsToday);
    setMode(state.sessionsToday % 4 === 0 ? "long" : "short");
  } else {
    setMode("focus");
  }
}

function playChime() {
  try {
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.1);
  } catch {
    // Ignore if audio context is blocked
  }
}

// --- Tasks ---
function saveTasks() {
  localStorage.setItem("fc_tasks", JSON.stringify(state.tasks));
}

function renderTasks() {
  el.taskList.innerHTML = "";
  const doneCount = state.tasks.filter((t) => t.done).length;
  el.taskCounter.textContent = `${doneCount} / ${state.tasks.length} selesai`;

  state.tasks.forEach((task, idx) => {
    const li = document.createElement("li");
    li.className = `task-item ${task.done ? "done" : ""}`;
    li.innerHTML = `
      <label>
        <input type="checkbox" ${task.done ? "checked" : ""} />
        <span></span>
      </label>
      <button class="task-del" aria-label="Hapus tugas">&times;</button>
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
    el.taskList.appendChild(li);
  });
}

// --- Local Music Library ---
function isAudioFile(file) {
  return (
    file.type.startsWith("audio/") ||
    /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name)
  );
}

function cleanTrackTitle(filename) {
  return filename.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
}

function addFiles(fileList) {
  const incoming = Array.from(fileList).filter(isAudioFile);
  if (!incoming.length) return;

  incoming.forEach((file) => {
    const ext = (file.name.split(".").pop() || "AUDIO").toUpperCase();
    const relPath = file.webkitRelativePath || "";
    const folder = relPath.includes("/") ? relPath.split("/").slice(0, -1).join("/") : "Folder Lokal";
    state.tracks.push({
      id: `${file.name}-${file.size}-${file.lastModified}`,
      title: cleanTrackTitle(file.name),
      folder,
      ext,
      url: URL.createObjectURL(file),
    });
  });

  // Remove duplicates by id
  const unique = new Map();
  state.tracks.forEach((t) => unique.set(t.id, t));
  state.tracks = Array.from(unique.values());

  applySearch();
  if (state.currentIndex === -1 && state.tracks.length > 0) {
    loadTrack(0, false);
  }
}

function applySearch() {
  const q = el.searchTrack.value.trim().toLowerCase();
  state.filteredTracks = q
    ? state.tracks.filter(
        (t) => t.title.toLowerCase().includes(q) || t.folder.toLowerCase().includes(q)
      )
    : [...state.tracks];
  renderPlaylist();
}

function renderPlaylist() {
  el.trackCount.textContent = `${state.filteredTracks.length} lagu`;
  el.playlist.innerHTML = "";

  if (!state.filteredTracks.length) {
    el.playlist.innerHTML = `
      <div class="empty-state">
        ${
          state.tracks.length
            ? "Tidak ada lagu yang cocok dengan pencarian."
            : "Belum ada lagu. Klik <strong>Pilih Folder</strong> untuk memuat koleksi musik Anda."
        }
      </div>
    `;
    return;
  }

  state.filteredTracks.forEach((track, i) => {
    const realIndex = state.tracks.findIndex((t) => t.id === track.id);
    const isActive = realIndex === state.currentIndex;

    const row = document.createElement("div");
    row.className = `track-row ${isActive ? "active" : ""}`;
    row.innerHTML = `
      <div class="track-index">${isActive ? "▶" : i + 1}</div>
      <div style="min-width:0">
        <div class="track-name"></div>
        <div class="track-folder"></div>
      </div>
      <span class="track-ext"></span>
    `;
    row.querySelector(".track-name").textContent = track.title;
    row.querySelector(".track-folder").textContent = track.folder;
    row.querySelector(".track-ext").textContent = track.ext;
    row.addEventListener("click", () => loadTrack(realIndex, true));
    el.playlist.appendChild(row);
  });
}

function loadTrack(index, autoPlay = true) {
  if (index < 0 || index >= state.tracks.length) return;
  state.currentIndex = index;
  const track = state.tracks[index];
  el.audioPlayer.src = track.url;
  el.currentTitle.textContent = track.title;
  el.currentArtist.textContent = track.folder;
  renderPlaylist();
  if (autoPlay) {
    el.audioPlayer.play().catch(() => {});
  }
}

function updatePlayIcon() {
  const paused = el.audioPlayer.paused;
  el.playIcon.innerHTML = paused
    ? `<polygon points="6 4 20 12 6 20 6 4"></polygon>`
    : `<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>`;
}

function playNext() {
  if (!state.tracks.length) return;
  if (state.shuffle && state.tracks.length > 1) {
    let next = state.currentIndex;
    while (next === state.currentIndex) {
      next = Math.floor(Math.random() * state.tracks.length);
    }
    loadTrack(next, true);
    return;
  }
  const next = (state.currentIndex + 1) % state.tracks.length;
  loadTrack(next, true);
}

function playPrev() {
  if (!state.tracks.length) return;
  const prev = (state.currentIndex - 1 + state.tracks.length) % state.tracks.length;
  loadTrack(prev, true);
}

// --- Ambient Sound Synthesizer (Web Audio API) ---
let audioCtx = null;
const ambientNodes = { rain: null, brown: null };

function getAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

function createNoiseGain(type) {
  const ctx = getAudioContext();
  const bufferSize = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = buffer.getChannelData(0);

  let lastOut = 0.0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    if (type === "brown") {
      output[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = output[i];
      output[i] *= 3.5;
    } else {
      output[i] = white * 0.45;
    }
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = type === "brown" ? "lowpass" : "bandpass";
  filter.frequency.value = type === "brown" ? 280 : 1200;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  noise.connect(filter).connect(gain).connect(ctx.destination);
  noise.start();
  return gain;
}

function setAmbientVolume(type, valuePercent) {
  if (!ambientNodes[type] && valuePercent > 0) {
    ambientNodes[type] = createNoiseGain(type);
  }
  if (ambientNodes[type]) {
    const ctx = getAudioContext();
    ambientNodes[type].gain.setTargetAtTime((valuePercent / 100) * 0.35, ctx.currentTime, 0.05);
  }
}

// --- Event Listeners ---
el.modeTabs.forEach((tab) => {
  tab.addEventListener("click", () => setMode(tab.dataset.mode));
});

el.startPauseBtn.addEventListener("click", () => {
  state.isRunning ? pauseTimer() : startTimer();
});
el.resetBtn.addEventListener("click", resetTimer);
el.skipBtn.addEventListener("click", completeSession);

[el.focusMinutes, el.shortMinutes, el.longMinutes].forEach((input) => {
  input.addEventListener("change", () => {
    if (!state.isRunning) resetTimer();
  });
});

el.zenModeBtn.addEventListener("click", () => {
  document.body.classList.toggle("zen-mode");
  el.zenModeBtn.textContent = document.body.classList.contains("zen-mode")
    ? "Keluar Zen"
    : "Mode Zen";
});

el.taskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = el.taskInput.value.trim();
  if (!text) return;
  state.tasks.push({ text, done: false });
  el.taskInput.value = "";
  saveTasks();
  renderTasks();
});

el.fileInput.addEventListener("change", (e) => addFiles(e.target.files));
el.folderInput.addEventListener("change", (e) => addFiles(e.target.files));
el.searchTrack.addEventListener("input", applySearch);

// Drag & Drop
["dragenter", "dragover"].forEach((evt) => {
  el.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    el.dropZone.classList.add("drag-over");
  });
});
["dragleave", "drop"].forEach((evt) => {
  el.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    el.dropZone.classList.remove("drag-over");
  });
});
el.dropZone.addEventListener("drop", (e) => {
  addFiles(e.dataTransfer.files);
});

// Audio Controls
el.playPauseAudioBtn.addEventListener("click", () => {
  if (!el.audioPlayer.src) {
    if (state.tracks.length) loadTrack(0, true);
    return;
  }
  el.audioPlayer.paused ? el.audioPlayer.play() : el.audioPlayer.pause();
});
el.nextBtn.addEventListener("click", playNext);
el.prevBtn.addEventListener("click", playPrev);
el.shuffleBtn.addEventListener("click", () => {
  state.shuffle = !state.shuffle;
  el.shuffleBtn.classList.toggle("active", state.shuffle);
});
el.repeatBtn.addEventListener("click", () => {
  state.repeat = !state.repeat;
  el.audioPlayer.loop = state.repeat;
  el.repeatBtn.classList.toggle("active", state.repeat);
});

el.audioPlayer.addEventListener("play", updatePlayIcon);
el.audioPlayer.addEventListener("pause", updatePlayIcon);
el.audioPlayer.addEventListener("ended", () => {
  if (!state.repeat) playNext();
});
el.audioPlayer.addEventListener("timeupdate", () => {
  const { currentTime, duration } = el.audioPlayer;
  el.currentTime.textContent = formatAudioTime(currentTime);
  el.durationTime.textContent = formatAudioTime(duration);
  if (duration > 0) {
    el.seekBar.value = (currentTime / duration) * 100;
  }
});

el.seekBar.addEventListener("input", () => {
  if (el.audioPlayer.duration) {
    el.audioPlayer.currentTime = (el.seekBar.value / 100) * el.audioPlayer.duration;
  }
});

el.volumeBar.addEventListener("input", () => {
  el.audioPlayer.volume = el.volumeBar.value / 100;
});
el.audioPlayer.volume = el.volumeBar.value / 100;

// Ambient Listeners
el.rainVol.addEventListener("input", () => {
  const val = Number(el.rainVol.value);
  el.rainVal.textContent = `${val}%`;
  setAmbientVolume("rain", val);
});
el.brownVol.addEventListener("input", () => {
  const val = Number(el.brownVol.value);
  el.brownVal.textContent = `${val}%`;
  setAmbientVolume("brown", val);
});

// Keyboard Shortcuts
document.addEventListener("keydown", (e) => {
  if (["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
  if (e.code === "Space") {
    e.preventDefault();
    state.isRunning ? pauseTimer() : startTimer();
  } else if (e.key.toLowerCase() === "r") {
    resetTimer();
  } else if (e.key.toLowerCase() === "z") {
    el.zenModeBtn.click();
  }
});

// --- Boot ---
el.sessionCount.textContent = String(state.sessionsToday);
renderTasks();
updateTimerUI();
