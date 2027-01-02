import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { AnnexFormDialog } from '../../components/changes/annex-form-dialog';
import { ChangeDetails } from '../../components/changes/change-details';
import { SupervisionAnnexesService } from '../../data-access/supervision-changes.service';
import { SupervisionContractAnnex } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { documentLink } from '../../utils/document-kinds';

/** ملحق عقد: نصه، وأمر التغيير الذي صدر عنه كاملاً (ومن يوقّع الملحق يراه ولو لم يعرض الأوامر) */
@Component({
  selector: 'app-annex-page',
  imports: [RouterLink, ActionIcon, AcceptancePage, AnnexFormDialog, ChangeDetails],
  template: `
    <app-acceptance-page section="ملاحق العقود" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as r) {
          @if (r.document.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
        }
      </ng-container>
      @if (page.record(); as r) {
        <section class="panel">
          <div class="panel-heading"><div><h2>الملحق</h2><p>يوقّعه المقاول على الورق، فتلزمه صورة موقّعة.</p></div></div>
          <dl class="facts">
            <div><dt>أمر التغيير</dt><dd><a class="mono" [routerLink]="link(r.change.document)">{{ r.change.document.number }}</a></dd></div>
            @if (r.document.summary) { <div class="wide"><dt>نص الملحق</dt><dd>{{ r.document.summary }}</dd></div> }
          </dl>
        </section>
        <app-change-details [change]="r.change" />
        @if (editing()) { <app-annex-form-dialog [annex]="r" (saved)="saved($event)" (closed)="editing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class AnnexPage {
  page = new AcceptanceRecord<SupervisionContractAnnex>(inject(SupervisionAnnexesService));
  editing = signal(false);
  link = documentLink;

  saved(annex: SupervisionContractAnnex) {
    this.editing.set(false);
    this.page.show(annex);
  }
}
