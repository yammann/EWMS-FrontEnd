import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { daysAr } from '@core/utils/arabic-count';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionOwner, SupervisionWaiting } from '../../data-access/supervision.models';
import { sinceDays } from '../../utils/counts';
import { documentRecordLink, recordLink } from '../../utils/record-links';
import { RecordAnchor } from '../common/record-anchor';

/** معاملات تنتظر خطوة: أين تقف كلٌّ منها، وعند من، ومنذ متى. في اللوحة أقدم المتأخرة، وفي صفحتها كلها */
@Component({
  selector: 'app-waiting-table',
  imports: [DatePipe, RecordAnchor],
  templateUrl: './waiting-table.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: block; }
    .people { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
    .people .sub { display: inline; }
  `,
  ],
})
export class WaitingTable {
  private can = inject(SupervisionAccess).can;

  items = input.required<readonly SupervisionWaiting[]>();
  /** لمن يتصفح كل الفروع */
  showBranch = input(false);

  daysAr = daysAr;
  sinceDays = sinceDays;

  rows = computed(() => {
    const can = this.can();
    return this.items().map((w) => {
      const document =
        w.documentId !== null && w.documentKind !== null
          ? documentRecordLink(can, { id: w.documentId, kind: w.documentKind })
          : null;
      const isDocument = w.entityType === SupervisionOwner.Document;
      return {
        ...w,
        key: `${w.entityType}:${w.entityId}`,
        link: isDocument ? document : recordLink(can, w.entityType, w.entityId),
        name: w.number || (isDocument ? w.title : 'بلا رقم بعد'),
        /** الوثيقة التي تقف عندها العملية */
        paper: isDocument ? null : w.documentKindName,
        paperLink: document,
        others: w.responsibleTotal - w.responsible.length,
      };
    });
  });
}
