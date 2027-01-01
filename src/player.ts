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
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number };
}
declare global {
  interface Window {
    YT?: PlayerAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let pending: Promise<PlayerAPI> | undefined;

const messages = {
  loading: 'Cargando video…',
  ready: 'Si no arranca, tocá Play en el video.',
  blocked: 'Tocá Play en el video para empezar.',
  playing: 'Sonando ahora',
  paused: 'En pausa',
  buffering: 'Cargando video…'
};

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
  templateUrl: './player.html',
  host: { '(window:keydown)': 'showControls()' }
})
export class PlayerView implements OnInit, OnDestroy {
  readonly track = input.required<Track>();
  readonly exit = output<void>();
  readonly failure = signal<{message: string; code?: number} | null>(null);
  readonly localHome = location.hostname === '127.0.0.1' || location.hostname === '[::1]'
    ? this.localAddress() : null;
  readonly messages = messages;
  readonly state = signal<keyof typeof messages>('loading');
  readonly idle = signal(false);
  private readonly target = viewChild.required<ElementRef<HTMLElement>>('target');
  private player?: Player;
  private disposed = false;
  private loadTimer?: number;
  private idleTimer?: number;

  private localAddress() {
    const url = new URL(document.baseURI);
    url.hostname = 'localhost';
    return url.href;
  }

  showControls() {
    window.clearTimeout(this.idleTimer);
    this.idle.set(false);
    if (this.state() === 'playing' && !this.failure()) {
      this.idleTimer = window.setTimeout(() => this.idle.set(true), 4000);
    }
  }

  private setState(state: keyof typeof messages) {
    if (this.disposed || this.failure()) return;
    this.state.set(state);
    this.showControls();
  }

  async ngOnInit() {
    try {
      const api = await loadAPI();
      if (this.disposed) return;
      this.loadTimer = window.setTimeout(() => this.fail('El reproductor tardó demasiado en responder. Revisá la conexión y volvé a intentarlo.'), 20000);
      this.player = new api.Player(this.target().nativeElement, {
        videoId: this.track().id, width: '100%', height: '100%',
        playerVars: { autoplay: 1, controls: 1, fs: 1, playsinline: 1, origin: location.origin },
        events: {
          onReady: () => {
            window.clearTimeout(this.loadTimer);
            if (this.state() === 'loading') this.setState('ready');
          },
          onStateChange: ({ data }) => {
            if (this.disposed || this.failure()) return;
            switch (data) {
              case api.PlayerState.ENDED: this.exit.emit(); break;
              case api.PlayerState.PLAYING: this.setState('playing'); break;
              case api.PlayerState.PAUSED: this.setState('paused'); break;
              case api.PlayerState.BUFFERING: this.setState('buffering'); break;
              case api.PlayerState.CUED: this.setState('ready'); break;
            }
          },
          onAutoplayBlocked: () => this.setState('blocked'),
          onError: ({ data }) => this.fail(playerError(data), data)
        }
      });
    } catch {
      this.fail('No se pudo cargar el reproductor de YouTube. Revisá la conexión y si alguna extensión impide cargarlo.');
    }
  }

  private fail(message: string, code?: number) {
    if (this.disposed || this.failure()) return;
    window.clearTimeout(this.loadTimer);
    this.failure.set({message, code});
    this.showControls();
    this.player?.destroy();
    this.player = undefined;
  }

  ngOnDestroy() {
    this.disposed = true;
    window.clearTimeout(this.loadTimer);
    window.clearTimeout(this.idleTimer);
    this.player?.destroy();
  }
}
