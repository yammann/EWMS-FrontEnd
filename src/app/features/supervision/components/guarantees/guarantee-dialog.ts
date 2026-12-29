import { DatePipe } from '@angular/common';
import { Component, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { errorMessage } from '@shared/ui/error-message';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import {
  AttachmentKind,
  GuaranteeStatus,
  SupervisionGuarantee,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { AmountPipe } from '../../utils/supervision-format';
import { SupervisionAttachments } from '../common/supervision-attachments';
import { SupervisionChip } from '../common/supervision-chip';

/** تفاصيل تأمين ومرفقاته (صورة الكفالة وكتاب الإفراج)، ومنها تعديله وقراره وحذفه */
@Component({
  selector: 'app-guarantee-dialog',
  imports: [
    DatePipe,
    RouterLink,
    ActionIcon,
    Alert,
    DeleteActionContent,
    Modal,
    AmountPipe,
    SupervisionAttachments,
    SupervisionChip,
  ],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  template: `
    @let g = guarantee();
    <app-modal size="lg" [heading]="g.kindName + '، ' + g.formName" [subheading]="g.projectCode + '، ' + (g.contractTitle ?? g.tenderTitle)" [busy]="deleting()" (closed)="closed.emit()">
      <div class="modal-body form-stack">
        <app-alert [message]="error()" />
        <div><app-supervision-chip kind="guarantee" [status]="g.status" [name]="g.statusName" /></div>
        <dl class="facts">
          <div><dt>المبلغ</dt><dd class="num">{{ g.amount | amount:g.currency }}</dd></div>
          <div><dt>الرقم</dt><dd>{{ g.number || '—' }}@if (g.bankName) { <span class="sub">{{ g.bankName }}</span> }</dd></div>
          <div><dt>الإصدار</dt><dd>{{ g.issueDate | date:'yyyy/MM/dd' }}</dd></div>
          <div><dt>الانتهاء</dt><dd [class.late]="(g.daysToExpiry ?? 0) < 0">{{ g.expiryDate ? (g.expiryDate | date:'yyyy/MM/dd') : 'سارٍ حتى يُعاد' }}</dd></div>
          @if (g.bidId) {
            <div><dt>العرض</dt><dd>@if (can().viewTenders) { <a [routerLink]="['/supervision/bids', g.bidId]" (click)="closed.emit()">{{ g.contractorName }}</a> } @else { {{ g.contractorName }} }<span class="sub">العملية {{ g.tenderNumber }}</span></dd></div>
          } @else {
            <div><dt>العقد</dt><dd><a [routerLink]="['/supervision/contracts', g.contractId]" [queryParams]="{ tab: 'guarantees' }" (click)="closed.emit()">{{ g.contractNumber || g.contractTitle }}</a><span class="sub">{{ g.contractorName }}</span></dd></div>
          }
          @if (g.decisionDate) { <div><dt>القرار</dt><dd>{{ g.decisionDate | date:'yyyy/MM/dd' }}<span class="sub">{{ g.decidedByName }}</span></dd></div> }
          @if (g.decisionReason) { <div class="wide"><dt>سبب القرار</dt><dd>{{ g.decisionReason }}</dd></div> }
        </dl>
        <app-supervision-attachments heading="صورة الكفالة وكتبها" [ownerType]="owner" [ownerId]="g.id" [canWrite]="g.canAttach" [defaultKind]="letter" (changed)="changed.emit()" />
      </div>
      <footer class="modal-actions">
        @if (g.canDelete) { <button type="button" class="btn btn-danger" [disabled]="deleting()" (click)="remove()"><app-delete-action-content [busy]="deleting()" /></button> }
        @if (g.canEdit) { <button type="button" class="btn btn-ghost" (click)="edit.emit()"><app-action-icon kind="edit" /> تعديل أو تمديد</button> }
        @if (g.allowedStatuses.includes(statusOf.Held)) { <button type="button" class="btn btn-ghost" (click)="decide.emit(statusOf.Held)">تراجع عن القرار</button> }
        @if (g.allowedStatuses.includes(statusOf.Forfeited)) { <button type="button" class="btn btn-ghost" (click)="decide.emit(statusOf.Forfeited)">مصادرة</button> }
        @if (g.allowedStatuses.includes(statusOf.Released)) { <button type="button" class="btn" (click)="decide.emit(statusOf.Released)">إفراج</button> }
      </footer>
    </app-modal>`,
})
export class GuaranteeDialog {
  private service = inject(SupervisionContractsService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  can = inject(SupervisionAccess).can;
  guarantee = input.required<SupervisionGuarantee>();
  edit = output<void>();
  decide = output<number>();
  /** رُفع مرفق أو حُذف: قد يتغيّر ما يُسمح به (الحذف لتأمين بلا مرفقات) */
  changed = output<void>();
  removed = output<void>();
  closed = output<void>();

  owner = SupervisionOwner.Guarantee;
  letter = AttachmentKind.Letter;
  statusOf = GuaranteeStatus;
  deleting = signal(false);
  error = signal('');

  async remove() {
    const sure = await this.confirm.ask(
      `حذف هذا التأمين من ${this.guarantee().bidId ? 'العرض' : 'العقد'}؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف التأمين',
      'delete',
    );
    if (!sure || this.deleting()) return;
    this.deleting.set(true);
    this.error.set('');
    this.service.removeGuarantee(this.guarantee().id).subscribe({
      next: () => {
        this.toast.success('حُذف التأمين', 'delete');
        this.removed.emit();
      },
      error: (e) => {
        this.deleting.set(false);
        this.error.set(errorMessage(e, 'تعذّر حذف التأمين'));
      },
    });
  }
}
