import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RecordLink } from '../../utils/record-links';

/** اسم سجل: رابط إلى صفحته لمن يملكها، وإلا نصاً */
@Component({
  selector: 'app-record-anchor',
  imports: [RouterLink],
  template: `
    @if (to(); as link) { <a class="number" [routerLink]="link.path" [queryParams]="link.query ?? null">{{ label() }}</a> }
    @else { <span class="cell-strong">{{ label() }}</span> }`,
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [`:host { display: inline; }`],
})
export class RecordAnchor {
  to = input.required<RecordLink | null>();
  label = input.required<string>();
}
