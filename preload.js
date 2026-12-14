'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onEvent: (cb) => ipcRenderer.on('event', (_e, ev) => cb(ev)),
  onNav: (cb) => ipcRenderer.on('nav', (_e, section) => cb(section)),

  act: (name, payload) => ipcRenderer.invoke('act', name, payload),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  setLabel: (key, name) => ipcRenderer.invoke('label:set', key, name),
  renameSession: (id, name) => ipcRenderer.invoke('session:rename', id, name),
  deleteSession: (id) => ipcRenderer.invoke('session:delete', id),
  addTask: (name) => ipcRenderer.invoke('task:add', name),
  updateTask: (name, patch) => ipcRenderer.invoke('task:update', name, patch),

  upsert: (coll, item) => ipcRenderer.invoke('store:upsert', coll, item),
  upsertMany: (coll, items) => ipcRenderer.invoke('store:upsertMany', coll, items),
  remove: (coll, id) => ipcRenderer.invoke('store:remove', coll, id),
  getNote: (key) => ipcRenderer.invoke('note:get', key),
  saveNote: (key, html) => ipcRenderer.invoke('note:save', key, html),
  appInfo: () => ipcRenderer.invoke('app:info'),
  account: (kind, payload) => ipcRenderer.invoke('account', kind, payload),
  accountToken: () => ipcRenderer.invoke('account:token'),
  getUpdateState: () => ipcRenderer.invoke('updates:get'),
  checkUpdates: () => ipcRenderer.invoke('updates:check'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  onUpdate: (cb) => ipcRenderer.on('update:state', (_e, s) => cb(s)),
  markInboxRead: (id) => ipcRenderer.invoke('inbox:read', id),
  markAllInboxRead: () => ipcRenderer.invoke('inbox:readAll'),
  simplifyStroke: (pts, eps) => ipcRenderer.invoke('engine:simplify', pts, eps),

  pickDocs: (subjectId) => ipcRenderer.invoke('docs:pick', subjectId),
  importDocs: (paths, subjectId) => ipcRenderer.invoke('docs:import', paths, subjectId),
  docData: (id) => ipcRenderer.invoke('docs:data', id),
  retryDoc: (id) => ipcRenderer.invoke('docs:retry', id),
  revealDoc: (id) => ipcRenderer.invoke('docs:reveal', id),
  openOriginal: (id) => ipcRenderer.invoke('docs:openOriginal', id),
  pathForFile: (file) => webUtils.getPathForFile(file),

  pickLaunchPath: (kind) => ipcRenderer.invoke('launch:pick', kind),
  openLauncher: (id) => ipcRenderer.invoke('launch:open', id),

  hotkeyStatus: () => ipcRenderer.invoke('hotkeys:status'),
  pauseHotkeys: () => ipcRenderer.invoke('hotkeys:pause'),
  resumeHotkeys: () => ipcRenderer.invoke('hotkeys:resume'),

  exportCSV: () => ipcRenderer.invoke('data:export'),
  exportBackup: () => ipcRenderer.invoke('data:backup'),
  importBackup: () => ipcRenderer.invoke('data:restore'),
  openDataFolder: () => ipcRenderer.invoke('data:folder'),

  openApp: (section) => ipcRenderer.send('win:app', section),
  hideWidget: () => ipcRenderer.send('win:hide'),
  setWidgetSize: (w, h) => ipcRenderer.send('widget:size', { w, h }),
  widgetHover: (h) => ipcRenderer.send('widget:hover', h),
  widgetDrag: (on) => ipcRenderer.send('widget:drag', on),
  showWidget: () => ipcRenderer.send('widget:show'),
  resetWidget: () => ipcRenderer.send('widget:reset'),
  widgetMenu: () => ipcRenderer.send('widget:menu'),
  quit: () => ipcRenderer.send('app:quit'),
});
