import { Component, ElementRef, input, OnDestroy, OnInit, output, signal, viewChild } from '@angular/core';
import type { Track } from './library';
import { Icon } from './icon';

interface Player {
  destroy(): void;
}
interface PlayerAPI {
  Player: new (node: HTMLElement, config: {
    videoId: string;
    width: string;
    height: string;
    playerVars: Record<string, string | number>;
    events: {
      onReady(): void;
      onStateChange(event: {data: number}): void;
      onAutoplayBlocked(): void;
      onError(event: { data: number }): void;
    };
  }) => Player;
  PlayerState: { ENDED: number; PLAYING: number };
}
declare global {
  interface Window {
    YT?: PlayerAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let pending: Promise<PlayerAPI> | undefined;

function playerError(code: number): string {
  switch (code) {
    case 2: return 'El identificador del video es inválido. Volvé a importar el catálogo.';
    case 5: return 'Falló el reproductor de video. Probá recargar la página o usar otro navegador.';
    case 100: return 'El video es privado o ya no está disponible. Actualizá el catálogo.';
    case 101:
    case 150: return 'YouTube no permite reproducir este video dentro de la app desde esta dirección.';
    case 153: return 'YouTube no pudo identificar el sitio. Abrí la app desde su URL y revisá si alguna extensión bloquea el envío del origen.';
    default: return 'YouTube no pudo iniciar el video. Probá volver a abrirlo.';
  }
}

function loadAPI(): Promise<PlayerAPI> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return pending ??= new Promise<PlayerAPI>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      pending = undefined;
      reject();
    };
    const timer = window.setTimeout(fail, 15000);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      if (window.YT?.Player) resolve(window.YT);
      else fail();
    };
    script.onerror = fail;
    script.src = 'https://www.youtube.com/iframe_api';
    document.head.append(script);
  });
}

@Component({
  selector: 'om-player',
  imports: [Icon],
  template: `
    <section class="cinema" aria-label="Reproducción">
      <div class="player-heading">
        <button class="control" (click)="exit.emit()" autofocus><om-icon name="back"/>Volver al catálogo</button>
        <strong>#{{ track().code }} · {{ track().name }}</strong>
      </div>
      @if (failure(); as error) {
        <div class="unavailable" role="alert">
          <h2>{{ error.code ? 'Error ' + error.code + ' de YouTube' : 'Reproducción no disponible' }}</h2>
          <p>{{ error.message }}</p>
          @if (localTV && (error.code === 101 || error.code === 150 || error.code === 153)) {
            <a class="control" [href]="localTV">Abrir TV en localhost y buscar #{{ track().code }}</a>
          }
        </div>
      } @else {
        <div class="video"><div #target></div></div>
      }
      <div class="player-footer">
        <span role="status">{{ failure() ? '' : status() }}</span>
        <a class="control" [href]="'https://www.youtube.com/watch?v=' + track().id" target="_blank" rel="noopener">
          Abrir en YouTube <om-icon name="external"/>
        </a>
      </div>
    </section>
  `
})
export class PlayerView implements OnInit, OnDestroy {
  readonly track = input.required<Track>();
  readonly exit = output<void>();
  readonly failure = signal<{message: string; code?: number} | null>(null);
  readonly localTV = location.hostname === '127.0.0.1' || location.hostname === '[::1]'
    ? this.localAddress() : null;
  readonly status = signal('Cargando video…');
  private readonly target = viewChild.required<ElementRef<HTMLElement>>('target');
  private player?: Player;
  private disposed = false;
  private timer?: number;

  private localAddress() {
    const url = new URL('#/tv', document.baseURI);
    url.hostname = 'localhost';
    return url.href;
  }

  async ngOnInit() {
    if (!this.track().embeddable) {
      this.fail('Este video tiene la inserción deshabilitada. Usá «Abrir en YouTube» para verlo.');
      return;
    }
    try {
      const api = await loadAPI();
      if (this.disposed) return;
      this.timer = window.setTimeout(() => this.fail('El reproductor tardó demasiado en responder. Revisá la conexión y volvé a intentarlo.'), 20000);
      this.player = new api.Player(this.target().nativeElement, {
        videoId: this.track().id, width: '100%', height: '100%',
        playerVars: { autoplay: 1, controls: 1, fs: 1, playsinline: 1, origin: location.origin },
        events: {
          onReady: () => {
            window.clearTimeout(this.timer);
            this.status.set('Si no arranca, tocá Play en el video.');
          },
          onStateChange: ({ data }) => {
            if (this.disposed) return;
            if (data === api.PlayerState.ENDED) this.exit.emit();
            else if (data === api.PlayerState.PLAYING) this.status.set('');
          },
          onAutoplayBlocked: () => this.status.set('Tocá Play en el video para empezar.'),
          onError: ({ data }) => this.fail(playerError(data), data)
        }
      });
    } catch {
      this.fail('No se pudo cargar el reproductor de YouTube. Revisá la conexión y si alguna extensión impide cargarlo.');
    }
  }

  private fail(message: string, code?: number) {
    if (this.disposed || this.failure()) return;
    window.clearTimeout(this.timer);
    this.failure.set({message, code});
    this.player?.destroy();
    this.player = undefined;
  }

  ngOnDestroy() {
    this.disposed = true;
    window.clearTimeout(this.timer);
    this.player?.destroy();
  }
}
