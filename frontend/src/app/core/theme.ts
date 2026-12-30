import { Injectable, effect, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'ledgerpulse-theme';

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly mode = signal<ThemeMode>(this.readInitialMode());

  constructor() {
    effect(() => {
      const current = this.mode();
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', current);
      }
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(STORAGE_KEY, current);
        }
      } catch {
        // Ignore storage restrictions in private contexts.
      }
    });
  }

  toggle(): void {
    this.mode.update((current) => (current === 'light' ? 'dark' : 'light'));
  }

  setMode(next: ThemeMode): void {
    this.mode.set(next);
  }

  private readInitialMode(): ThemeMode {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored === 'dark' || stored === 'light') {
          return stored;
        }
      }
    } catch {
      // Fall back to light mode.
    }
    return 'light';
  }
}
