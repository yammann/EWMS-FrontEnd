import { Component, input } from '@angular/core';
import {
  SupervisionCommitteeMember,
  SupervisionPerson,
} from '../../data-access/supervision.models';

/** من على الورقة، وأعضاء اللجنة بأدوارهم */
@Component({
  selector: 'app-document-people',
  template: `
    @if (members().length) {
      <section class="panel">
        <div class="panel-heading"><h2>أعضاء اللجنة</h2></div>
        <ul>@for (m of members(); track $index) { <li><strong>{{ m.name }}</strong><span>{{ m.roleName }}@if (m.jobTitle) {<span>، {{ m.jobTitle }}</span>}</span>@if (m.signsElectronically === false) { <span class="paper">يوقّع على الورق</span> }</li> }</ul>
      </section>
    }
    @if (people().length) {
      <section class="panel">
        <div class="panel-heading"><h2>{{ heading() }}</h2></div>
        <ul>@for (p of people(); track $index) { <li><strong>{{ p.name }}</strong>@if (p.title) { <span>{{ p.title }}</span> }</li> }</ul>
      </section>
    }`,
  styles: [
    `
    :host { display: contents; }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); }
    li { display: grid; align-content: start; gap: 2px; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--fill); overflow-wrap: anywhere; }
    li > .paper { color: var(--warning-700); }
    li > span { color: var(--ink-600); font-size: var(--text-base); }
  `,
  ],
})
export class DocumentPeople {
  heading = input('الأسماء على الورقة');
  people = input<readonly SupervisionPerson[]>([]);
  members = input<readonly SupervisionCommitteeMember[]>([]);
}
