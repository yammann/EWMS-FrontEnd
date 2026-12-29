import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '@shared/ui/icon';

/** ما ينتظره السجل الآن: ما هو، ومن ينفّذه، وزرّه. `run` لما تنفّذه الصفحة نفسها، و`link` لصفحة أخرى. */
export interface NextStepView<R extends string = string> {
  title: string;
  note: string;
  /** من ينفّذها، لمن لا يملك تنفيذها */
  who?: string;
  action?: { label: string; run?: R; link?: string; query?: Record<string, string> };
  /** لا خطوة بعدها */
  closed?: boolean;
}

/** سطر «الخطوة التالية» تحت سلسلة المشروع وشريط عملية التعاقد؛ null = لم تصل بياناتها، ويبقى مكانه */
@Component({
  selector: 'app-next-step-line',
  imports: [RouterLink, Icon],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: `
    :host { display: block; min-width: 0; }
    .next { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 12px;
            min-height: 62px; margin-top: 8px; padding: 10px 0; border-top: 1px solid var(--separator); }
    .next > app-icon { color: var(--brand-600); }
    .next.closed > app-icon { color: var(--ink-500); }
    .what { display: grid; gap: 2px; min-width: 0; }
    .what p { margin: 0; line-height: 1.7; }
    .title { color: var(--ink-900); font-size: var(--text-md); }
    .title span { color: var(--ink-600); font-weight: 500; }
    @media (max-width: 620px) {
      .next { grid-template-columns: auto minmax(0, 1fr); align-items: start; }
      .next > .btn { grid-column: 2; justify-self: start; margin-top: 6px; }
    }
  `,
  template: `
    <div class="next" [class.closed]="step()?.closed" aria-live="polite">
      @if (step(); as n) {
        <app-icon [name]="n.closed ? 'checkmark' : 'target'" [size]="18" />
        <div class="what">
          <strong class="title">@if (!n.closed) {<span>الخطوة التالية: </span>}{{ n.title }}</strong>
          <p class="sub">{{ n.note }}@if (n.who) {<span> {{ n.who }}</span>}</p>
        </div>
        @if (n.action; as a) {
          @if (a.run; as step) { <button type="button" class="btn btn-sm" [disabled]="busy()" (click)="run.emit(step)">{{ a.label }}</button> }
          @else { <a class="btn btn-sm" [routerLink]="a.link" [queryParams]="a.query ?? null">{{ a.label }}</a> }
        }
      }
    </div>`,
})
export class NextStepLine<R extends string = string> {
  step = input.required<NextStepView<R> | null>();
  busy = input(false);
  run = output<R>();
}

/** من ينفّذ خطوة لا يملكها المستخدم */
export const holder = (permission: string) => `ينفذها من يملك صلاحية ${permission}.`;
