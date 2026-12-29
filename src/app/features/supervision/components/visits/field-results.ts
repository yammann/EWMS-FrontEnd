import { DatePipe } from '@angular/common';
import { Component, booleanAttribute, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { sinceDays } from '../../utils/counts';
import { EmptyState } from '@shared/ui/empty-state';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocument } from '../../data-access/supervision.models';
import { FieldLists } from '../../utils/field-lists';
import { FindingPhotosList } from '../../utils/finding-photos-list';
import { SupervisionChip } from '../common/supervision-chip';
import { FindingPhotos } from '../findings/finding-photos';

/**
 * نتائج كشف ميداني: فحوصه، وملاحظات فتحها، وما تابعه من ملاحظات سابقة، وما لم يتابعه، وصور كل ملاحظة تحتها.
 * لصفحة الزيارة ولتقرير لجنة الجودة (quality). ما يُمرَّر داخله يظهر بعد المتابعات.
 */
@Component({
  selector: 'app-field-results',
  imports: [DatePipe, RouterLink, EmptyState, FindingPhotos, SupervisionChip],
  templateUrl: './field-results.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: contents; }
    .findings { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
    .findings li { display: grid; gap: 8px; padding: 14px; border-radius: var(--radius-sm); background: var(--fill); }
    .finding-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
    .findings p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
  `,
  ],
})
export class FieldResults {
  doc = input.required<Pick<SupervisionDocument, 'id' | 'canAttach'>>();
  lists = input.required<FieldLists>();
  photos = input.required<FindingPhotosList>();
  /** false = زيارة لم تُدخل نتائجها: الملاحظات المفتوحة وحدها */
  entered = input(true);
  quality = input(false, { transform: booleanAttribute });
  photoAdded = output<void>();

  can = inject(SupervisionAccess).can;
  sinceDays = sinceDays;
}
