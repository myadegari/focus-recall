// Where the state is stored: the SQLite file through the desktop bridge, or the old
// localStorage key when there is no shell (browser preview and the jsdom tests).
export const dbMode = typeof window != 'undefined' && !!window.api?.db

export const dbLoad = () => window.api.db.load()
export const dbSave = json => window.api.db.save(json)
export const dbSaveSync = json => window.api.db.saveSync(json)
export const dbInfo = () => window.api?.db?.info?.()
