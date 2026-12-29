import { DatePipe } from '@angular/common';
import { Component, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { Modal } from '@shared/ui/modal';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionComplaintsService } from '../../data-access/supervision-tenders.service';
import { ComplaintDecision, SupervisionComplaint } from '../../data-access/supervision.models';
import { SupervisionChip } from '../common/supervision-chip';

/** نص التظلم وقراره، ومنه تعديله وحذفه والبت فيه */
@Component({
  selector: 'app-complaint-dialog',
  imports: [DatePipe, RouterLink, ActionIcon, Alert, DeleteActionContent, Modal, SupervisionChip],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  template: `
    @let c = complaint();
    <app-modal [heading]="'تظلم ' + c.contractorName" [subheading]="c.tenderTitle" [busy]="deleting()" (closed)="closed.emit()">
      <div class="modal-body form-stack">
        <app-alert [message]="error()" />
        <div><app-supervision-chip kind="complaint" [status]="c.decision" [name]="c.decisionName" /></div>
        <dl class="facts">
          <div><dt>العملية</dt><dd><a class="mono" [routerLink]="['/supervision/tenders', c.tenderId]" [queryParams]="{ tab: 'complaints' }" (click)="closed.emit()">{{ c.tenderNumber }}</a></dd></div>
          <div><dt>تاريخ التظلم</dt><dd>{{ c.filedAt | date:'yyyy/MM/dd' }}<span class="sub">سجّله {{ c.createdByName }}</span></dd></div>
          @if (c.decidedAt) { <div><dt>تاريخ القرار</dt><dd>{{ c.decidedAt | date:'yyyy/MM/dd' }}<span class="sub">{{ c.decidedByName }}</span></dd></div> }
          <div class="wide"><dt>نص التظلم</dt><dd>{{ c.text }}</dd></div>
          @if (c.decisionNote) { <div class="wide"><dt>نص القرار</dt><dd>{{ c.decisionNote }}</dd></div> }
        </dl>
      </div>
      <footer class="modal-actions">
        @if (c.canDelete) { <button type="button" class="btn btn-danger" [disabled]="deleting()" (click)="remove()"><app-delete-action-content [busy]="deleting()" /></button> }
        @if (c.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="deleting()" (click)="edit.emit()"><app-action-icon kind="edit" /> تعديل</button> }
        @if (c.canDecide) {
          @if (c.decision === decisions.Pending) {
            <button type="button" class="btn btn-ghost" [disabled]="deleting()" (click)="decide.emit(decisions.Rejected)">رفض</button>
            <button type="button" class="btn" [disabled]="deleting()" (click)="decide.emit(decisions.Accepted)">قبول</button>
          } @else { <button type="button" class="btn btn-ghost" (click)="decide.emit(decisions.Pending)">تراجع عن القرار</button> }
        }
      </footer>
    </app-modal>`,
})
export class ComplaintDialog {
  private service = inject(SupervisionComplaintsService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  complaint = input.required<SupervisionComplaint>();
  edit = output<void>();
  /** القرار المطلوب من ComplaintDecision */
  decide = output<number>();
  removed = output<void>();
  closed = output<void>();

  decisions = ComplaintDecision;
  deleting = signal(false);
  error = signal('');

  async remove() {
    const { id, contractorName } = this.complaint();
    const sure = await this.confirm.ask(
      `حذف تظلم ${contractorName}؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف التظلم',
      'delete',
    );
    if (!sure || this.deleting()) return;
    trackRequest(this.service.remove(id), this.deleting, this.error, () => {
      this.toast.success('حُذف التظلم', 'delete');
      this.removed.emit();
    });
  }
}
