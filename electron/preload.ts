import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('freecellAPI', {
  isDesktop: true,
  loadState: (): Promise<unknown> => ipcRenderer.invoke('storage:load'),
  saveState: (data: unknown): Promise<boolean> => ipcRenderer.invoke('storage:save', data),
  quitApp: (): Promise<void> => ipcRenderer.invoke('app:quit')
});
