import { DatePipe } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '@shared/ui/empty-state';
import { SupervisionAccess } from '../../data-access/supervision-access';
import {
  DocumentKind,
  SupervisionTender,
  SupervisionTenderPaper,
} from '../../data-access/supervision.models';
import { documentLink } from '../../utils/document-kinds';
import { PHASE_NAMES } from '../../utils/tender-steps';
import { SupervisionChip } from '../common/supervision-chip';

/** وثائق العملية: محاضر جلساتها، ثم كتاب الترسية وإخطارها. وما يُضاف منها الآن */
@Component({
  selector: 'app-tender-papers',
  imports: [DatePipe, RouterLink, EmptyState, SupervisionChip],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  template: `
    @let t = tender();
    <section class="panel">
      <div class="panel-heading"><h2>المحاضر والكتب</h2>
        @if (t.canAddSession; as phase) { <button type="button" class="btn" (click)="add.emit('session')">+ محضر جلسة {{ phases[phase] }}</button> }
        @if (t.canAddAward) { <button type="button" class="btn" (click)="add.emit('award')">+ كتاب الترسية</button> }
        @if (t.canAddNotice) { <button type="button" class="btn" (click)="add.emit('notice')">+ إخطار الفائز</button> }</div>
      @if (!t.papers.length) {
        <app-empty-state><h3>لا وثائق بعد</h3><p>لكل جلسة محضر يوقّعه أعضاء لجنتها، ثم كتاب الترسية وإخطار الفائز.</p></app-empty-state>
      } @else {
        <div class="table-wrap"><table>
          <thead><tr><th>الوثيقة</th><th>التاريخ</th><th>الحالة</th></tr></thead>
          <tbody>
            @for (p of t.papers; track p.documentId) {
              <tr>
                <td>@if (readable(p)) { <a class="number" [routerLink]="link(p)">{{ p.number }}</a> } @else { <span class="mono">{{ p.number }}</span> }<span class="cell-strong block">{{ p.kindName }}@if (p.phaseName) {<span>، {{ p.phaseName }}</span>}</span></td>
                <td class="nowrap">{{ p.documentDate | date:'yyyy/MM/dd' }}</td>
                <td><app-supervision-chip kind="document" [status]="p.status" [name]="p.statusName" /></td>
              </tr>
            }
          </tbody>
        </table></div>
      }
    </section>`,
})
export class TenderPapers {
  tender = input.required<SupervisionTender>();
  add = output<'session' | 'award' | 'notice'>();

  private can = inject(SupervisionAccess).can;
  readonly phases = PHASE_NAMES;
  link = (p: SupervisionTenderPaper) => documentLink({ id: p.documentId, kind: p.kind });
  /** الإخطار من الوثائق العامة: يفتحه من يراها */
  readable = (p: SupervisionTenderPaper) =>
    p.kind !== DocumentKind.AwardNotice || this.can().viewDocuments;
}
