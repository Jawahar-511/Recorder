const { ipcRenderer } = require('electron');

window.screenAPI = {
  getSources: () => ipcRenderer.invoke('get-sources'),
  saveRecording: buffer => ipcRenderer.invoke('save-recording', buffer),
  openRecordingFolder: filePath => ipcRenderer.invoke('open-recording-folder', filePath),
  openRecordingFile: filePath => ipcRenderer.invoke('open-recording-file', filePath)
};

