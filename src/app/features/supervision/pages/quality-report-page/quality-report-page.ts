import { DatePipe } from '@angular/common';
import { Component, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { FieldResults } from '../../components/visits/field-results';
import { SupervisionQualityService } from '../../data-access/supervision-acceptances.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { AttachmentKind, SupervisionQualityReport } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { linkableFindings } from '../../utils/field-lists';
import { FindingPhotosList } from '../../utils/finding-photos-list';

/** تقرير لجنة الجودة PC_02_02: زيارتها وما تحققت منه، وتقييم كل بند، وملاحظات تُفتح على العقد كملاحظات الزيارات */
@Component({
  selector: 'app-quality-report-page',
  imports: [DatePipe, RouterLink, ActionIcon, AcceptancePage, FieldResults],
  template: `
    <app-acceptance-page section="تقارير الجودة" [page]="page" [attachmentKind]="photo" [findings]="linkable()">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as r) {
          @if (r.document.canEdit) { <a class="btn btn-ghost" [routerLink]="['/supervision/quality-reports', r.document.id, 'edit']"><app-action-icon kind="edit" /> تعديل</a> }
        }
      </ng-container>
      @if (page.record(); as r) {
        <section class="panel">
          <div class="panel-heading"><h2>زيارة اللجنة</h2></div>
          <dl class="facts">
            <div><dt>الزيارة الميدانية</dt><dd>{{ r.visitedAt | date:'yyyy/MM/dd HH:mm' }}</dd></div>
            <div><dt>مطابق</dt><dd class="num">{{ r.conformingCount }}@if (r.conformingWithNotesCount) { <span class="sub">ومع ملاحظات {{ r.conformingWithNotesCount }}</span> }</dd></div>
            <div><dt>غير مطابق</dt><dd class="num" [class.late]="r.severeCount">{{ r.nonConformingCount + r.severeCount }}@if (r.severeCount) { <span class="sub late">منها جسيمة {{ r.severeCount }}</span> }</dd></div>
            <div class="wide"><dt>المراجع التي جرى التحقق منها</dt><dd>{{ references() || 'لم يُحدَّد مرجع' }}</dd></div>
            @if (r.recommendations) { <div class="wide"><dt>التوصيات</dt><dd>{{ r.recommendations }}</dd></div> }
            @if (r.document.summary) { <div class="wide"><dt>ملاحظات</dt><dd>{{ r.document.summary }}</dd></div> }
          </dl>
        </section>
        <app-field-results quality [doc]="r.document" [lists]="r" [photos]="photos" (photoAdded)="photoAdded()" />
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class QualityReportPage {
  private allReferences = inject(SupervisionLookupsService).enum('checkedReferences');
  private shell = viewChild(AcceptancePage);

  readonly photo = AttachmentKind.FieldPhoto;
  photos = new FindingPhotosList();
  page = new AcceptanceRecord<SupervisionQualityReport>(inject(SupervisionQualityService), (r) =>
    this.photos.load(r.document.id),
  );
  references = computed(() => {
    const checked = this.page.record()?.checkedReferences ?? [];
    return this.allReferences()
      .filter((x) => checked.includes(x.value))
      .map((x) => x.name)
      .join('، ');
  });
  linkable = computed(() => {
    const r = this.page.record();
    return r ? linkableFindings(r) : null;
  });

  photoAdded() {
    this.shell()?.reloadAttachments();
    this.page.load();
  }
}
