const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  // Auth
  login: (username, password) => ipcRenderer.invoke('auth:login', username, password),
  register: (username, password, displayName) => ipcRenderer.invoke('auth:register', username, password, displayName),
  logout: () => ipcRenderer.invoke('auth:logout'),

  // Papers
  importPaper: (filePaths) => ipcRenderer.invoke('papers:import', filePaths),
  listPapers: (options) => ipcRenderer.invoke('papers:list', options),
  getPaper: (id) => ipcRenderer.invoke('papers:get', id),
  updatePaper: (id, data) => ipcRenderer.invoke('papers:update', id, data),
  deletePaper: (id) => ipcRenderer.invoke('papers:delete', id),
  getPaperFile: (id) => ipcRenderer.invoke('papers:get-file', id),

  // Tags
  createTag: (data) => ipcRenderer.invoke('tags:create', data),
  listTags: () => ipcRenderer.invoke('tags:list'),
  updateTag: (id, data) => ipcRenderer.invoke('tags:update', id, data),
  attachTag: (paperId, tagId) => ipcRenderer.invoke('tags:attach', paperId, tagId),
  detachTag: (paperId, tagId) => ipcRenderer.invoke('tags:detach', paperId, tagId),
  deleteTag: (id) => ipcRenderer.invoke('tags:delete', id),

  // Notes
  saveNote: (data) => ipcRenderer.invoke('notes:save', data),
  listNotes: (paperId) => ipcRenderer.invoke('notes:list', paperId),
  deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),

  // Search
  search: (query) => ipcRenderer.invoke('search:fulltext', query),
  rebuildIndex: () => ipcRenderer.invoke('search:rebuild-index'),

  // Sync & Backup
  createBackup: () => ipcRenderer.invoke('sync:backup'),
  restoreBackup: (backupId) => ipcRenderer.invoke('sync:restore', backupId),
  listBackups: () => ipcRenderer.invoke('sync:list-backups'),
  getSyncLog: (options) => ipcRenderer.invoke('sync:log', options),
  listConflicts: () => ipcRenderer.invoke('sync:list-conflicts'),
  resolveConflict: (logIds, resolution) => ipcRenderer.invoke('sync:resolve-conflict', logIds, resolution),

  // Recycle Bin
  listRecycled: () => ipcRenderer.invoke('recycle:list'),
  restoreRecycled: (id) => ipcRenderer.invoke('recycle:restore', id),
  purgeRecycled: (id) => ipcRenderer.invoke('recycle:purge', id),
  emptyRecycleBin: () => ipcRenderer.invoke('recycle:empty'),

  // Events
  onImportProgress: (callback) => ipcRenderer.on('import:progress', (_, data) => callback(data)),
  onIndexProgress: (callback) => ipcRenderer.on('index:progress', (_, data) => callback(data)),
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
})
