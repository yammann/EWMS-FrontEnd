import { Component, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { AnnexFormDialog } from '../../components/changes/annex-form-dialog';
import { ChangeDetails } from '../../components/changes/change-details';
import { ChangeFormDialog } from '../../components/changes/change-form-dialog';
import { SupervisionChangesService } from '../../data-access/supervision-changes.service';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';
import {
  AttachmentKind,
  DocumentKind,
  SupervisionContractAnnex,
  SupervisionContractChange,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { documentLink } from '../../utils/document-kinds';

/** أمر تغيير: أثره وبنوده، ودراسته التبريرية، وملحق العقد الصادر عنه */
@Component({
  selector: 'app-change-page',
  imports: [
    RouterLink,
    ActionIcon,
    AcceptancePage,
    AnnexFormDialog,
    ChangeDetails,
    ChangeFormDialog,
  ],
  template: `
    <app-acceptance-page section="أوامر التغيير" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as r) {
          @if (r.document.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
          @if (r.canAddAnnex) { <button type="button" class="btn" (click)="annexing.set(true)">+ ملحق العقد</button> }
        }
      </ng-container>
      @if (page.record(); as r) {
        @if (r.needsJustification && !r.hasJustification && r.document.canAttach) {
          <div class="alert alert-warning state-note" role="status">
            <span>لا يُرسل الأمر للتوقيع قبل رفع <strong>الدراسة التبريرية</strong>.</span>
            <button type="button" class="btn btn-sm" [disabled]="!!page.pending()" (click)="file.click()">{{ page.pending() === 'upload' ? 'جارٍ الرفع…' : 'رفع الدراسة' }}</button>
            <input #file type="file" hidden (change)="upload(r, file)">
          </div>
        }
        <app-change-details [change]="r" />
        @if (r.annex; as a) {
          <section class="panel">
            <div class="panel-heading"><h2>ملحق العقد</h2></div>
            <p><a class="number" [routerLink]="annexLink(a.id)">{{ a.number }}</a> — {{ a.statusName }}</p>
          </section>
        }
        @if (editing()) { <app-change-form-dialog [change]="r" (saved)="saved($event)" (closed)="editing.set(false)" /> }
        @if (annexing()) { <app-annex-form-dialog [changeId]="r.document.id" [changeNumber]="r.document.number" (saved)="annexed($event)" (closed)="annexing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class ChangePage {
  private records = inject(SupervisionRecordsService);
  private router = inject(Router);
  private frame = viewChild<AcceptancePage<SupervisionContractChange>>(AcceptancePage);

  page = new AcceptanceRecord<SupervisionContractChange>(inject(SupervisionChangesService));
  editing = signal(false);
  annexing = signal(false);

  annexLink = (id: number) => documentLink({ id, kind: DocumentKind.ContractAnnex });

  saved(change: SupervisionContractChange) {
    this.editing.set(false);
    this.page.show(change);
  }

  annexed(annex: SupervisionContractAnnex) {
    this.annexing.set(false);
    void this.router.navigate(documentLink(annex.document));
  }

  upload(change: SupervisionContractChange, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.page.act(
      'upload',
      this.records.upload(SupervisionOwner.Document, change.document.id, file, {
        kind: AttachmentKind.Justification,
      }),
      'رُفعت الدراسة التبريرية',
      () => {
        this.frame()?.reloadAttachments();
        this.page.load();
      },
      'upload',
    );
  }
}
