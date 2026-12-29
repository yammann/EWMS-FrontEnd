import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import {
  SupervisionContract,
  SupervisionContractChecklist,
} from '../../data-access/supervision.models';
import { ChecklistForm, checklistForm, checklistValue } from '../../utils/checklist-form';
import { ChecklistAnswers } from '../common/checklist-answers';
import { ChecklistFields } from '../common/checklist-fields';

/** بطاقة التحقق قبل توقيع العقد: تُعبَّأ ما دام قيد الإعداد، وتبقى بعده للقراءة. نقصها يُنبَّه عليه عند التوقيع ولا يمنعه */
@Component({
  selector: 'app-contract-checklist',
  imports: [ActionButton, Alert, EmptyState, ChecklistAnswers, ChecklistFields],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  styles: `:host { display: grid; gap: 20px; }`,
  template: `
    <app-alert [message]="error()" retryLabel="إعادة المحاولة" (retry)="load(contract().id)" />
    @if (card(); as c) {
      @if (!c.items.length) { <app-empty-state panel><h3>لا بنود في البطاقة</h3><p>تُحدَّد بنود التحقق قبل التوقيع في إعدادات الإشراف.</p></app-empty-state> }
      @else if (rows(); as form) {
        <section class="panel form-stack">
          <div class="panel-heading"><div><h2>بطاقة التحقق قبل التوقيع</h2><p>ما لا يُختار له حال يبقى «لم يُفحص».</p></div></div>
          <app-checklist-fields [items]="c.items" [rows]="form" />
          <app-alert [message]="saveError()" />
          <div class="actions">
            <button type="button" class="btn btn-ghost" [disabled]="saving()" (click)="rows.set(null)">إلغاء</button>
            <button type="button" appAction="save" [busy]="saving()" busyLabel="جارٍ الحفظ…" (click)="save(form)">حفظ البطاقة</button>
          </div>
        </section>
      } @else {
        <app-checklist-answers heading="بطاقة التحقق قبل التوقيع" [items]="c.items">
          @if (c.canEdit) { <button type="button" class="btn" (click)="edit(c)">تعبئة البطاقة</button> }
        </app-checklist-answers>
      }
    } @else if (loading()) { <app-empty-state panel>جارٍ تحميل البطاقة…</app-empty-state> }`,
})
export class ContractChecklist {
  private service = inject(SupervisionContractsService);
  private toast = inject(ToastService);

  contract = input.required<SupervisionContract>();
  /** حُفظت: تغيّر إصدار العقد */
  saved = output<void>();

  card = signal<SupervisionContractChecklist | null>(null);
  /** نموذج التعبئة وهو مفتوح */
  rows = signal<ChecklistForm | null>(null);
  loading = signal(false);
  error = signal('');
  saving = signal(false);
  saveError = signal('');

  constructor() {
    effect(() => {
      const { id, rowVersion } = this.contract();
      untracked(() => {
        if (this.card()?.rowVersion !== rowVersion) this.load(id);
      });
    });
  }

  load(id: number) {
    trackRequest(this.service.checklist(id), this.loading, this.error, (card) =>
      this.card.set(card),
    );
  }

  edit(card: SupervisionContractChecklist) {
    this.saveError.set('');
    this.rows.set(checklistForm(card.items));
  }

  save(form: ChecklistForm) {
    if (this.saving()) return;
    const { contractId, rowVersion } = this.card()!;
    const call = this.service.saveChecklist(contractId, {
      answers: checklistValue(form),
      rowVersion,
    });
    trackRequest(call, this.saving, this.saveError, (card) => {
      this.card.set(card);
      this.rows.set(null);
      this.toast.success('حُفظت بطاقة التحقق', 'save');
      this.saved.emit();
    });
  }
}
