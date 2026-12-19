// Sub pages (P3). The part of the address after "#/" says which page is shown,
// for example "#/patient". Only one <section data-view> is visible at a time.
const VIEWS = ['overview', 'patient', 'diagnosis'];

export function setupRouter() {
  window.addEventListener('hashchange', showCurrentView);
  showCurrentView();
}

export function goTo(view) {
  if (location.hash === `#/${view}`) return;
  location.hash = `#/${view}`;
}

function showCurrentView() {
  // Links like #how or #main only scroll inside the current page.
  if (location.hash && !location.hash.startsWith('#/')) return;
  const name = location.hash.replace('#/', '');
  const view = VIEWS.includes(name) ? name : 'overview';

  document.querySelectorAll('section[data-view]').forEach((section) => {
    section.hidden = section.dataset.view !== view;
  });
  document.querySelectorAll('nav a[data-view]').forEach((link) => {
    const active = link.dataset.view === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  window.scrollTo({ top: 0 });
  // Move keyboard and screen reader focus to the new page's title.
  document.querySelector(`section[data-view="${view}"] h1`)?.focus({ preventScroll: true });
}
