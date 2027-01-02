const params = new URLSearchParams(location.search)
if (
  ['studio', 'live', 'template', 'headless'].some(key => params.has(key)) ||
  matchMedia('(display-mode: standalone)').matches
) {
  document.title = 'Plinth'
  void import('./main')
} else {
  void import('./landing')
}
export {}
