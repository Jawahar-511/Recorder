const sourcesContainer = document.getElementById('sources');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const refreshBtn = document.getElementById('refresh-sources');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const videoElement = document.getElementById('preview');
const durationLabel = document.getElementById('duration-label');
const progressInner = document.getElementById('progress');
const savedBar = document.getElementById('saved-bar');
const playBtn = document.getElementById('play-btn');
const openFolderBtn = document.getElementById('open-folder-btn');
const openFileBtn = document.getElementById('open-file-btn');

let selectedSourceId = null;
let mediaRecorder = null;
let recordedChunks = [];
let durationSeconds = 0;
let durationTimer = null;
let lastSavedPath = null;
let lastBlobUrl = null;

function setStatus(recording) {
  if (recording) {
    statusDot.classList.add('recording');
    statusText.textContent = 'Recording…';
  } else {
    statusDot.classList.remove('recording');
    statusText.textContent = 'Idle';
  }
}

function resetDuration() {
  durationSeconds = 0;
  durationLabel.textContent = '00:00';
  progressInner.style.width = '0%';
  if (durationTimer) {
    clearInterval(durationTimer);
    durationTimer = null;
  }
}

function startDuration() {
  resetDuration();
  durationTimer = setInterval(() => {
    durationSeconds += 1;
    const mins = String(Math.floor(durationSeconds / 60)).padStart(2, '0');
    const secs = String(durationSeconds % 60).padStart(2, '0');
    durationLabel.textContent = `${mins}:${secs}`;
    const clamped = Math.min(durationSeconds / 600, 1); // 10-minute scale
    progressInner.style.width = `${clamped * 100}%`;
  }, 1000);
}

async function loadSources() {
  sourcesContainer.innerHTML = '';
  selectedSourceId = null;
  startBtn.disabled = true;

  try {
    const mapped = await window.screenAPI.getSources();

    if (!mapped.length) {
      const empty = document.createElement('div');
      empty.textContent = 'No sources found.';
      empty.style.fontSize = '13px';
      empty.style.color = '#9ca3af';
      sourcesContainer.appendChild(empty);
      return;
    }

    for (const source of mapped) {
      const card = document.createElement('button');
      card.className = 'source-card';
      card.type = 'button';
      card.dataset.id = source.id;

      const thumb = document.createElement('img');
      thumb.className = 'source-thumb';
      thumb.src = source.thumbnail;
      thumb.alt = source.name;

      const info = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'source-name';
      name.textContent = source.name;

      const pill = document.createElement('div');
      pill.className = 'pill';
      const dot = document.createElement('span');
      dot.className = 'pill-dot';
      const label = document.createElement('span');
      label.textContent = source.id.startsWith('screen:') ? 'Screen' : 'Window';
      pill.appendChild(dot);
      pill.appendChild(label);

      info.appendChild(name);
      info.appendChild(pill);

      card.appendChild(thumb);
      card.appendChild(info);

      card.addEventListener('click', () => {
        document
          .querySelectorAll('.source-card.selected')
          .forEach(el => el.classList.remove('selected'));
        card.classList.add('selected');
        selectedSourceId = source.id;
        startBtn.disabled = false;
      });

      sourcesContainer.appendChild(card);
    }
  } catch (err) {
    console.error('Failed to load sources', err);
    const error = document.createElement('div');
    error.textContent = 'Error loading sources. See console.';
    error.style.fontSize = '13px';
    error.style.color = '#f97373';
    sourcesContainer.appendChild(error);
  }
}

function hideSavedBar() {
  savedBar.style.display = 'none';
  if (lastBlobUrl) {
    URL.revokeObjectURL(lastBlobUrl);
    lastBlobUrl = null;
  }
  lastSavedPath = null;
  videoElement.src = '';
}

async function startRecording() {
  if (!selectedSourceId) return;
  hideSavedBar();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: selectedSourceId
        }
      }
    });

    videoElement.srcObject = stream;
    videoElement.play();

    recordedChunks = [];

    mediaRecorder = new MediaRecorder(stream, {
      mimeType: 'video/webm; codecs=vp9'
    });

    mediaRecorder.ondataavailable = e => {
      if (e.data.size > 0) {
        recordedChunks.push(e.data);
      }
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(recordedChunks, {
        type: 'video/webm'
      });
      const arrayBuffer = await blob.arrayBuffer();

      if (lastBlobUrl) {
        URL.revokeObjectURL(lastBlobUrl);
        lastBlobUrl = null;
      }

      let filePath = null;
      try {
        filePath = await window.screenAPI.saveRecording(arrayBuffer);
        console.log('Saved recording to', filePath);
      } catch (err) {
        console.error('Failed to save recording', err);
      }

      const tracks = stream.getTracks();
      tracks.forEach(track => track.stop());
      videoElement.srcObject = null;

      if (filePath) {
        lastSavedPath = filePath;
        lastBlobUrl = URL.createObjectURL(blob);
        videoElement.src = lastBlobUrl;
        videoElement.muted = false;
        videoElement.controls = true;
        videoElement.play().catch(() => {});
        savedBar.style.display = 'flex';
      }

      resetDuration();
      setStatus(false);
      startBtn.disabled = !selectedSourceId;
      stopBtn.disabled = true;
    };

    mediaRecorder.start();
    setStatus(true);
    startDuration();
    startBtn.disabled = true;
    stopBtn.disabled = false;
  } catch (err) {
    console.error('Error starting recording', err);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

playBtn.addEventListener('click', () => {
  if (videoElement.src) {
    videoElement.currentTime = 0;
    videoElement.play();
  }
});
openFolderBtn.addEventListener('click', () => {
  if (lastSavedPath) window.screenAPI.openRecordingFolder(lastSavedPath);
});
openFileBtn.addEventListener('click', () => {
  if (lastSavedPath) window.screenAPI.openRecordingFile(lastSavedPath);
});

startBtn.addEventListener('click', startRecording);
stopBtn.addEventListener('click', stopRecording);
refreshBtn.addEventListener('click', loadSources);

window.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !startBtn.disabled) {
    startRecording();
  }
  if (e.key === 'Escape' && !stopBtn.disabled) {
    stopRecording();
  }
});

loadSources();

