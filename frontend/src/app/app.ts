import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Auth } from './core/auth';
import { Theme } from './core/theme';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class App implements OnInit {
  private readonly auth = inject(Auth);
  // Instantiate Theme at root so [data-theme] is synced immediately on boot.
  protected readonly theme = inject(Theme);

  ngOnInit(): void {
    void this.auth.bootstrap();
  }
}
