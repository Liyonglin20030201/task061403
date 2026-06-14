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

  // Citation
  formatCitation: (paperId, formatType) => ipcRenderer.invoke('citation:format', paperId, formatType),
  formatCitationBatch: (paperIds, formatType) => ipcRenderer.invoke('citation:format-batch', paperIds, formatType),
  exportBibTeX: (paperIds) => ipcRenderer.invoke('citation:export-bibtex', paperIds),
  exportEndNote: (paperIds) => ipcRenderer.invoke('citation:export-endnote', paperIds),
  updateCitationMetadata: (paperId, data) => ipcRenderer.invoke('citation:update-metadata', paperId, data),

  // Reading Progress
  updateReadingProgress: (paperId, pageNumber, status, timeSpent) => ipcRenderer.invoke('reading:update-progress', paperId, pageNumber, status, timeSpent),
  batchUpdateReading: (paperId, pages) => ipcRenderer.invoke('reading:batch-update', paperId, pages),
  getReadingProgress: (paperId) => ipcRenderer.invoke('reading:get-progress', paperId),
  startReadingSession: (paperId) => ipcRenderer.invoke('reading:start-session', paperId),
  endReadingSession: (sessionId, pagesRead) => ipcRenderer.invoke('reading:end-session', sessionId, pagesRead),
  getReadingStatistics: (dateRange) => ipcRenderer.invoke('reading:get-statistics', dateRange),
  getWeeklyReport: () => ipcRenderer.invoke('reading:get-weekly-report'),

  // Highlights
  saveHighlight: (data) => ipcRenderer.invoke('highlights:save', data),
  listHighlights: (paperId, pageNumber) => ipcRenderer.invoke('highlights:list', paperId, pageNumber),
  deleteHighlight: (id) => ipcRenderer.invoke('highlights:delete', id),
  exportHighlights: (paperId) => ipcRenderer.invoke('highlights:export', paperId),

  // Recommendation
  getRecommendations: (limit) => ipcRenderer.invoke('recommendation:get', limit),
  rebuildRecommendations: () => ipcRenderer.invoke('recommendation:rebuild'),
  explainRecommendation: (paperId) => ipcRenderer.invoke('recommendation:explain', paperId),

  // Folder Sync
  configureFolderSync: (config) => ipcRenderer.invoke('folder-sync:configure', config),
  getFolderSyncConfig: () => ipcRenderer.invoke('folder-sync:get-config'),
  selectSyncFolder: () => ipcRenderer.invoke('folder-sync:select-folder'),
  startFolderSync: () => ipcRenderer.invoke('folder-sync:start'),
  stopFolderSync: () => ipcRenderer.invoke('folder-sync:stop'),
  triggerSync: () => ipcRenderer.invoke('folder-sync:trigger'),
  getSyncStatus: () => ipcRenderer.invoke('folder-sync:status'),
  getSyncQueue: () => ipcRenderer.invoke('folder-sync:queue'),

  // Events
  onImportProgress: (callback) => ipcRenderer.on('import:progress', (_, data) => callback(data)),
  onIndexProgress: (callback) => ipcRenderer.on('index:progress', (_, data) => callback(data)),
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
})
