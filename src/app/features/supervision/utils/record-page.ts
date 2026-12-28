import { inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { liveReload } from '@core/services/live-reload';
import { ActionKind } from '@shared/ui/action-icon';
import { errorMessage } from '@shared/ui/error-message';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest } from '@shared/ui/track-request';

export interface RecordPageOptions<T> {
  fetch: (id: number) => Observable<T>;
  /** مفاتيح التحديث اللحظي لما تعرضه الصفحة */
  keys: (id: number, record: T | null) => readonly string[];
  /** بعد كل تحميل (تعبئة نموذج صفحة كاملة…) */
  loaded?: (record: T) => void;
}

/**
 * صفحة سجل واحد (مشروع، عقد، وثيقة، زيارة، مقاول…): الرقم من الرابط، والتحميل والخطأ والتحديث اللحظي،
 * وعملية واحدة جارية في كل وقت (`pending` اسمها) بخطئها ورسالة نجاحها. تُنشأ كحقل في المكوّن.
 */
export class RecordPage<T> {
  readonly id = signal(0);
  readonly record = signal<T | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  /** اسم العملية الجارية؛ فارغ = لا شيء */
  readonly pending = signal('');
  readonly actionError = signal('');
  private latest = latestRequest();
  private toast = inject(ToastService);

  constructor(private options: RecordPageOptions<T>) {
    liveReload('supervision', () => this.load(), {
      keys: () => options.keys(this.id(), this.record()),
      pausedWhile: () => !!this.pending(),
    });
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.id.set(Number(params.get('id')));
        this.record.set(null);
        this.actionError.set('');
        this.load();
      });
  }

  load() {
    this.latest(this.options.fetch(this.id()), this.loading, this.error, (r) => this.show(r));
  }

  /** السجل كما أعاده الخادم بعد حفظ، بلا قراءة ثانية */
  show(record: T) {
    this.record.set(record);
    this.options.loaded?.(record);
  }

  /** ينفّذ عملية: يعطّل بقية الأزرار أثناءها، ويعرض خطأها فوق الصفحة، ورسالتها عند النجاح */
  act<R>(
    name: string,
    call: Observable<R>,
    message: string,
    next: (result: R) => void = () => this.load(),
    kind?: ActionKind,
  ) {
    if (this.pending()) return;
    this.pending.set(name);
    this.actionError.set('');
    call.subscribe({
      next: (result) => {
        this.pending.set('');
        this.toast.success(message, kind);
        next(result);
      },
      error: (e) => {
        this.pending.set('');
        this.actionError.set(errorMessage(e, 'تعذّر تنفيذ العملية'));
      },
    });
  }
}
