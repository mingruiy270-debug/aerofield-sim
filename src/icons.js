const paths={
  flight:'M3 21 10 5l2-3 2 3 7 16-9-5-9 5Zm9-5V9',
  focus:'M8 3H4a1 1 0 0 0-1 1v4M16 3h4a1 1 0 0 1 1 1v4m0 8v4a1 1 0 0 1-1 1h-4m-8 0H4a1 1 0 0 1-1-1v-4M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 12h.1',
  list:'M9 5H6q-2 0-2 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-3M9 3h6v4H9zM8 13l3 3 5-5',
  map:'m2 5 6-3 8 3 6-3v17l-6 3-8-3-6 3ZM8 2v17m8-14v17',
  history:'M3 11a9 9 0 1 1 2.5 7.3M3 5v6h5m4-4v5l3 2',
  sound:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m-6 0 6-6',
  pad:'M8 6h8q4 0 5 5l1 6q0 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-6q1-5 5-5ZM6 11h4M8 9v4m7-1h.2m2.6-2h.2',
  settings:'m10 2-.8 2.6-2.1 1.2-2.6-.5-2 3.4 1.8 2v2.6l-1.8 2 2 3.4 2.6-.5 2.1 1.2L10 22h4l.8-2.6 2.1-1.2 2.6.5 2-3.4-1.8-2v-2.6l1.8-2-2-3.4-2.6.5-2.1-1.2L14 2ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0Z',
  expand:'M3 9V4h5M16 4h5v5m0 6v5h-5M8 20H3v-5',
  book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2ZM12 6v15',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  wind:'M2 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3',
  camera:'M3 6h12v12H3zm12 4 6-4v12l-6-4z',
  pause:'M7 5h2v14H7zm8 0h2v14h-2z',
  play:'M6 4 20 12 6 20Z',close:'M5 5l14 14M19 5 5 19',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.1',
  up:'M12 20V4m-7 7 7-7 7 7M4 21h16',
  spin:'M21 12a9 9 0 1 1-3-7l3 4M21 3v6h-6',
  eight:'M12 12C8 5 2 6 2 12s6 7 10 0 10-6 10 0-6 7-10 0Z',
  land:'M12 3v14m-7-7 7 7 7-7M4 21h16',
  check:'m4 12 5 5L20 6'
}
export const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
export const $=q=>document.querySelector(q)
export const $$=q=>[...document.querySelectorAll(q)]
export function initIcons(){$$('[data-ico]').forEach(e=>e.innerHTML=icon(e.dataset.ico))}
export const formatTime=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':')
export const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
