import { bootstrapApplication } from '@angular/platform-browser';
import { LibraryView } from './app';

function removeLegacyRoute() {
  if (location.hash.startsWith('#/')) {
    history.replaceState(history.state, '', location.pathname + location.search);
  }
}

removeLegacyRoute();
window.addEventListener('hashchange', removeLegacyRoute);

bootstrapApplication(LibraryView).catch(() => {
  document.body.textContent = 'No se pudo abrir Otra Más. Recargá la página.';
});
