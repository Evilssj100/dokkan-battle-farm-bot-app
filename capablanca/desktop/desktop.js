// Only in the Windows program: keep progress in a file on this computer, and open web links in the normal browser.
(() => {
  const call = async (f, ...a) => { try { return await window.go.main.App[f](...a) } catch (e) { throw Object.assign(new Error(String(e?.message || e)), { code: 'unavailable' }) } } // "unavailable": the app tries again later
  const doc = () => ({ get: async () => { const t = await call('Load'); return { exists: !!t, data: () => JSON.parse(t) } }, set: o => call('Save', JSON.stringify(o)) })
  self.claude = { place: 'a file on this computer', use: async n => n === 'db' ? { doc } : { id: async () => 'me' } }
  addEventListener('click', e => { const a = e.target.closest?.('a[href^="http"]'); if (a) { e.preventDefault(); window.runtime.BrowserOpenURL(a.href) } }, true)
})()
