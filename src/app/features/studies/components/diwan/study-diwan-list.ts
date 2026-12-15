import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { latestRequest } from '@shared/ui/track-request';
import { StudyStatusChip } from '../common/study-status-chip';
import { StudyDiwanService } from '../../data-access/study-diwan.service';
import {
  DIWAN_STAGES,
  StudyDiwanStage,
  StudyDiwanTransaction,
  diwanReplyNumber,
} from '../../data-access/studies.models';
import { liveReload } from '@core/services/live-reload';

const PAGE_SIZE = 20;

/**
 * تبويب «معاملات الديوان» في مستندات الدراسة: قائمة بفلتر المرحلة (كل دور يختار مرحلته). المعاملة الجديدة تُنشأ من صفحة إشعار الرد المعتمد.
 */
@Component({
  selector: 'app-study-diwan-list',
  imports: [
    SearchSelect,
    SelectOption,
    DatePipe,
    RouterLink,
    Alert,
    EmptyState,
    Pager,
    StudyStatusChip,
  ],
  templateUrl: './study-diwan-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 16px; }
    .dim { opacity: .55; transition: opacity .15s; }
    td small { display: block; color: var(--ink-500); font-size: var(--text-sm); }
  `,
  ],
})
export class StudyDiwanList {
  private service = inject(StudyDiwanService);
  private latest = latestRequest();

  pageSize = PAGE_SIZE;
  stages = Object.entries(DIWAN_STAGES).map(([value, label]) => ({
    value: Number(value) as StudyDiwanStage,
    label,
  }));
  replyNumber = diwanReplyNumber;
  stage = signal<StudyDiwanStage | 0>(0);
  search = signal('');
  rows = signal<StudyDiwanTransaction[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(false);
  error = signal('');

  private search$ = new Subject<void>();

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load());
    this.search$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => {
      this.page.set(1);
      this.load();
    });
    this.load();
  }

  changed() {
    this.search$.next();
  }
  setStage(value: string) {
    this.stage.set(Number(value) as StudyDiwanStage | 0);
    this.changed();
  }
  goTo(page: number) {
    this.page.set(page);
    this.load();
  }

  load() {
    const call = this.service.list({
      diwanStage: this.stage() || null,
      search: this.search().trim() || null,
      page: this.page(),
      pageSize: PAGE_SIZE,
    });
    this.latest(call, this.loading, this.error, (r) => {
      this.rows.set(r.items);
      this.total.set(r.totalCount);
    });
  }
}
