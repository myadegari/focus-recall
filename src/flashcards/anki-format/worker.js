// Web Worker for .apkg import and export: the zip, sql.js and the state merge
// run here, so the page stays responsive on a big package.
import { handleApkgMessage } from './jobs.js'

self.onmessage = e => {
  handleApkgMessage(e.data, (message, transfer) => self.postMessage(message, transfer || []))
}
