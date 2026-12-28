import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { Pager } from '@shared/ui/pager';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import { SupervisionProject } from '../../data-access/supervision.models';
import { PagedList } from '../../utils/paged-list';
import { ProgressAxis } from '../common/progress-axis';
import { SupervisionChip } from '../common/supervision-chip';

/** بطاقة «مشاريع الإشراف» في صفحة الموقع. تعرضها الصفحة لمن يملك ViewSupervisionProjects. */
@Component({
  selector: 'app-site-supervision-panel',
  imports: [RouterLink, Alert, Pager, ProgressAxis, SupervisionChip],
  template: `
    <section class="panel">
      <div class="panel-heading"><div>
        <h2>مشاريع الإشراف @if (list.total()) { <small class="count">({{ list.total() }})</small> }</h2>
        <p>مشاريع التنفيذ في هذا الموقع وعقودها.</p>
      </div></div>
      <app-alert [message]="list.error()" retryLabel="إعادة المحاولة" (retry)="list.load()" />
      @if (list.loading() && !list.rows().length) { <p class="muted" role="status">جارٍ التحميل…</p> }
      @else if (!list.rows().length && !list.error()) { <p class="muted">لا مشاريع إشراف في هذا الموقع.</p> }
      @else {
        <ul class="projects">
          @for (p of list.rows(); track p.id) {
            <li><a class="row" [routerLink]="['/supervision/projects', p.id]" [attr.aria-label]="'فتح المشروع ' + p.code">
              <span class="head"><span class="code">{{ p.code }}</span>
                <app-supervision-chip kind="project" [status]="p.status" [name]="p.statusName" /></span>
              <span class="name">{{ p.name }}</span>
              <app-progress-axis compact [progress]="p.followUp.progressPercent" [measured]="p.followUp.progressIsMeasured" />
            </a></li>
          }
        </ul>
        <app-pager [sizes]="[]" [page]="list.page()" [pageSize]="list.pageSize" [total]="list.total()" [disabled]="list.loading()" (pageChange)="list.goTo($event)" />
      }
    </section>`,
  styles: [
    `
    .count { font-weight: 400; color: var(--ink-500); }
    .muted { margin: 0; color: var(--ink-500); }
    .projects { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); }
    .row { display: grid; gap: 8px; height: 100%; box-sizing: border-box; padding: 12px 14px; border-radius: var(--radius-md); background: var(--fill); color: inherit; text-decoration: none; transition: background .15s; }
    .row:hover, .row:focus-visible { background: var(--fill-strong); }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .code { font-weight: 700; color: var(--brand-700); unicode-bidi: isolate; }
    .name { font-size: var(--text-md); color: var(--ink-800); }
  `,
  ],
})
export class SiteSupervisionPanel {
  private service = inject(SupervisionProjectsService);
  siteId = input.required<number>();
  list = new PagedList<SupervisionProject>({
    filter: () => ({ siteId: this.siteId() }),
    fetch: (q) => this.service.list(q),
  });
}
