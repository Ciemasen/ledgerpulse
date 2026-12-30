import { Injectable, signal } from '@angular/core';
import { ToastMessage } from './models';

@Injectable({ providedIn: 'root' })
export class Toast {
  private nextId = 1;
  readonly toasts = signal<ToastMessage[]>([]);

  success(title: string, detail?: string): void {
    this.push('success', title, detail);
  }

  error(title: string, detail?: string): void {
    this.push('error', title, detail);
  }

  info(title: string, detail?: string): void {
    this.push('info', title, detail);
  }

  dismiss(id: number): void {
    this.toasts.update((items) => items.filter((item) => item.id !== id));
  }

  private push(tone: ToastMessage['tone'], title: string, detail?: string): void {
    const id = this.nextId++;
    this.toasts.update((items) => [...items.slice(-3), { id, tone, title, detail }]);
    if (typeof setTimeout !== 'undefined') {
      setTimeout(() => this.dismiss(id), 4500);
    }
  }
}
