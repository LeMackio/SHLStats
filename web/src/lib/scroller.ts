// What scrolls the page. Opened from a phone's home screen it is #root, not the document (look.css, ":root.app"): there iPhones
// can let the whole document slide, and with it everything that should stay put, like the menu. Read and set the page's
// scroll position through this, never through window.
export const scroller = (): Element =>
  (document.documentElement.classList.contains('app') && matchMedia('(max-width: 700px)').matches && document.getElementById('root')) || document.scrollingElement || document.documentElement
