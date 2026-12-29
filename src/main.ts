import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet, withHashLocation } from '@angular/router';
import { LibraryView } from './app';

@Component({ selector: 'om-app', imports: [RouterOutlet], template: '<router-outlet />' })
class App {}

bootstrapApplication(App, {
  providers: [provideRouter([
    { path: 'catalogo', component: LibraryView },
    { path: 'tv', component: LibraryView, data: { tv: true } },
    { path: '**', redirectTo: 'catalogo' }
  ], withHashLocation())]
}).catch(() => {
  document.body.textContent = 'No se pudo abrir Otra Más. Recargá la página.';
});
