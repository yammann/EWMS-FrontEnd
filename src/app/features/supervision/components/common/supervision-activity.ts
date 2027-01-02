import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { liveReload } from '@core/services/live-reload';
import { ActivityEntry, ActivityLog, ActivityTone } from '@shared/ui/activity-log';
import { Alert } from '@shared/ui/alert';
import { IconName } from '@shared/ui/icon';
import { Pager } from '@shared/ui/pager';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionActivityLog } from '../../data-access/supervision.models';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';

const PAGE_SIZE = 20;

const ENTITIES = {
  project: 'SupervisionProject',
  contractor: 'SupervisionContractor',
  document: 'SupervisionDocument',
};

/** أيقونة كل إجراء ولونه (SupervisionLogAction) */
const ACTIONS: Record<number, { icon: IconName; tone: ActivityTone }> = {
  1: { icon: 'plus', tone: 'plain' },
  2: { icon: 'pencil', tone: 'plain' },
  3: { icon: 'forward', tone: 'plain' },
  4: { icon: 'checkmark', tone: 'ok' },
  5: { icon: 'xmark', tone: 'bad' },
  6: { icon: 'lock', tone: 'mute' },
  7: { icon: 'lock', tone: 'mute' },
  8: { icon: 'trash', tone: 'bad' },
  9: { icon: 'table', tone: 'plain' },
  10: { icon: 'shield', tone: 'ok' },
  11: { icon: 'undo', tone: 'plain' },
  12: { icon: 'folder', tone: 'ok' },
};

/** سجل مشروع إشراف (بعقوده وكفالاته ووثائقه) أو مقاول أو وثيقة بعينها، من الأحدث إلى الأقدم. من يعرضه يتحقق من ViewSupervisionActivityLog. */
@Component({
  selector: 'app-supervision-activity',
  imports: [ActivityLog, Alert, Pager],
  template: `
    <section class="panel">
      <div class="panel-heading"><div>
        <h2>السجل</h2>
        <p>{{ scopes[owner()] }}، من الأحدث إلى الأقدم.</p>
      </div></div>
      <app-alert [message]="error()" retryLabel="إعادة المحاولة" (retry)="load()" />
      @if (loading() && !rows().length) { <p class="muted" role="status">جارٍ التحميل…</p> }
      @else if (!rows().length && !error()) { <p class="muted">لا أحداث بعد.</p> }
      @else {
        <app-activity-log [entries]="entries()" />
        <app-pager [sizes]="[]" [page]="page()" [pageSize]="pageSize" [total]="total()" [disabled]="loading()" (pageChange)="goTo($event)" />
      }
    </section>
  `,
})
export class SupervisionActivity {
  private service = inject(SupervisionRecordsService);
  private latest = latestRequest();

  owner = input.required<'project' | 'contractor' | 'document'>();
  ownerId = input.required<number>();

  pageSize = PAGE_SIZE;
  readonly scopes = {
    project: 'كل ما جرى على المشروع وعقوده ووثائقه',
    contractor: 'كل ما جرى على سجل المقاول',
    document: 'كل ما جرى على هذه الوثيقة',
  };
  rows = signal<SupervisionActivityLog[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(false);
  error = signal('');
  entries = computed<ActivityEntry[]>(() =>
    this.rows().map((e) => ({
      ...e,
      tag: `${e.entityTypeName}، ${e.actionName}`,
      icon: ACTIONS[e.action]?.icon ?? 'note',
      tone: ACTIONS[e.action]?.tone ?? 'plain',
    })),
  );

  constructor() {
    liveReload('supervision', () => this.load(), {
      keys: () => [`${ENTITIES[this.owner()]}:${this.ownerId()}`],
    });
    effect(() => {
      this.owner();
      this.ownerId();
      untracked(() => {
        this.page.set(1);
        this.load();
      });
    });
  }

  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  load() {
    const args = [this.ownerId(), this.page(), PAGE_SIZE] as const;
    const owner = this.owner();
    const request =
      owner === 'project'
        ? this.service.projectLog(...args)
        : owner === 'contractor'
          ? this.service.contractorLog(...args)
          : this.service.documentLog(...args);
    this.latest(request, this.loading, this.error, (r) => {
      this.rows.set(r.items);
      this.total.set(r.totalCount);
    });
  }
}
