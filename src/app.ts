import { Component, computed, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Catalog, categories, Category, genres, indexSong, search, songText, Track } from './library';
import { Icon } from './icon';
import { PlayerView } from './player';

function favorites(): Set<string> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem('otra-mas:favoritos') || '[]');
    if (Array.isArray(data)) return new Set(data.filter(id => typeof id === 'string'));
  } catch { /* El almacenamiento puede estar deshabilitado. */ }
  return new Set();
}

@Component({
  selector: 'om-library',
  imports: [Icon, PlayerView, RouterLink, NgTemplateOutlet],
  templateUrl: './app.html',
  host: { '(window:keydown)': 'shortcut($event)', '(window:resize)': 'resize()' }
})
export class LibraryView implements OnDestroy {
  readonly tv = !!inject(ActivatedRoute).snapshot.data['tv'];
  readonly catalog = signal<Catalog | null>(null);
  readonly error = signal(false);
  readonly updated = computed(() => {
    const date = this.catalog()?.updatedAt;
    return date ? new Date(date).toLocaleDateString('es-AR', { day:'numeric', month:'short', year:'numeric' }) : '';
  });
  readonly tracks = computed(() => (this.catalog()?.songs ?? []).map(indexSong));
  readonly categories = computed(() => categories.filter(c => this.tracks().some(song => song.category === c)));
  readonly category = signal<Category | ''>('');
  readonly inCategory = computed(() => {
    const category = this.category();
    return category ? this.tracks().filter(song => song.category === category) : this.tracks();
  });
  readonly genres = computed(() => {
    const available = new Set(this.inCategory().flatMap(song => song.genres));
    return this.category() ? [...available] : [...new Set([...genres, ...available])];
  });
  readonly languages = computed(() => [...new Set(this.tracks().map(s => s.language))].sort());
  readonly query = signal('');
  readonly genre = signal('');
  readonly language = signal('');
  readonly onlyFavorites = signal(false);
  readonly favorites = signal(favorites());
  readonly filtered = computed(() => {
    const genre = this.genre(), lang = this.language(), only = this.onlyFavorites(), fav = this.favorites();
    return search(this.inCategory().filter(song =>
      (!genre || song.genres.includes(genre)) && (!lang || lang === song.language)
      && (!only || fav.has(song.id))), this.query());
  });
  readonly filterSummary = computed(() => [this.category(), this.genre(), this.language(), this.onlyFavorites() ? 'Favoritos' : ''].filter(Boolean).join(' · '));
  readonly hasFilters = computed(() => !!(this.query() || this.filterSummary()));
  readonly list = signal(!this.tv && window.matchMedia('(max-width: 700px)').matches);
  readonly selection = signal<Track | null>(null);
  readonly playing = signal(false);
  readonly suggested = signal(false);
  readonly manual = signal('');
  readonly message = signal('');
  readonly canGoBack = signal(false);
  readonly canGoForward = signal(false);
  private timeout?: number;
  private focus?: HTMLElement;
  private scrollY = 0;
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');
  private readonly chips = viewChild.required<ElementRef<HTMLElement>>('chips');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly controller = new AbortController();

  constructor() {
    void this.load();
    document.fonts.ready.then(() => this.resize());
  }

  async load() {
    this.error.set(false);
    try {
      const response = await fetch('catalogo.json', { cache: 'no-cache', signal: this.controller.signal });
      if (!response.ok) throw new Error();
      const data: Catalog = await response.json();
      if (typeof data.demo !== 'boolean' || !Array.isArray(data.songs) || !Number.isFinite(Date.parse(data.updatedAt))
        || data.songs.some(s => !s.id || !s.name || !s.code || !Array.isArray(s.genres) || !Array.isArray(s.aliases)
          || (!data.demo && !/^[\w-]{11}$/.test(s.id)))) throw new Error();
      this.catalog.set(data);
      this.resize();
    } catch {
      if (!this.controller.signal.aborted) this.error.set(true);
    }
  }

  resize() {
    requestAnimationFrame(() => {
      if (!this.controller.signal.aborted) this.checkScroll();
    });
  }

  checkScroll() {
    const el = this.chips().nativeElement;
    this.canGoBack.set(el.scrollLeft > 2);
    this.canGoForward.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }

  scrollGenres(direction: number) {
    const el = this.chips().nativeElement;
    el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: 'smooth' });
  }

  setCategory(category: Category | '') {
    this.category.set(this.category() === category ? '' : category);
    if (!category || !this.genres().includes(this.genre())) this.genre.set('');
    this.resize();
  }

  clear() {
    this.setCategory('');
    this.language.set('');
    this.query.set('');
    this.onlyFavorites.set(false);
    this.chips().nativeElement.scrollLeft = 0;
  }

  toggleFavorite(song: Track) {
    const next = new Set(this.favorites());
    if (!next.delete(song.id)) next.add(song.id);
    this.favorites.set(next);
    try {
      localStorage.setItem('otra-mas:favoritos', JSON.stringify([...next]));
    } catch {
      this.notify('Tus favoritos solo se guardarán durante esta visita.');
    }
  }

  private open() {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    this.scrollY = window.scrollY;
    this.focus = document.activeElement as HTMLElement;
    dialog.showModal();
    requestAnimationFrame(() => dialog.querySelector<HTMLElement>('[autofocus]')?.focus({preventScroll:true}));
  }

  choose(track: Track, suggest = false) {
    this.manual.set('');
    this.selection.set(track);
    this.suggested.set(suggest);
    this.playing.set(!suggest && this.tv && !this.catalog()?.demo);
    this.open();
  }

  surprise() {
    const songs = this.filtered();
    if (!songs.length) return;
    const options = songs.length > 1 ? songs.filter(t => t !== this.selection()) : songs;
    this.choose(options[Math.floor(Math.random() * options.length)], true);
  }

  onDialogClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.playing()) this.close();
  }

  close() {
    this.dialog().nativeElement.close();
    this.playing.set(false);
    this.selection.set(null);
    this.manual.set('');
    this.focus?.focus({ preventScroll: true });
    window.scrollTo(0, this.scrollY);
  }

  shortcut(e: KeyboardEvent) {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement
        || e.target instanceof HTMLSelectElement) return;
    e.preventDefault();
    if (this.dialog().nativeElement.open) this.close();
    this.searchBox().nativeElement.select();
    this.searchBox().nativeElement.focus();
    window.scrollTo(0, 0);
  }

  async copy(song?: Track) {
    const text = song ? songText(song) : new URL('#/catalogo', document.baseURI).href;
    try {
      await navigator.clipboard.writeText(text);
      this.notify(song ? 'Canción copiada' : 'Link del catálogo copiado');
    } catch {
      this.manual.set(text);
      this.open();
      requestAnimationFrame(() => this.dialog().nativeElement.querySelector('input')?.select());
    }
  }

  private notify(text: string) {
    this.message.set(text);
    window.clearTimeout(this.timeout);
    this.timeout = window.setTimeout(() => this.message.set(''), 2400);
  }

  ngOnDestroy() {
    this.controller.abort();
    window.clearTimeout(this.timeout);
  }
}
