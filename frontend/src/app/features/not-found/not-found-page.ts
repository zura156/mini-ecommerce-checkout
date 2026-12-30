import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="empty-state">
      <h1>There is no page at this address</h1>
      <p>The link may be old or mistyped.</p>
      <a class="button" routerLink="/">Browse products</a>
    </div>
  `,
})
export class NotFoundPage {}
