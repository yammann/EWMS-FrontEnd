import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { sinceDays } from '../../utils/counts';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { FindingPhotos } from '../../components/findings/finding-photos';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import { SupervisionFinding } from '../../data-access/supervision.models';
import { RecordPage } from '../../utils/record-page';

/** ملاحظة ميدانية من فتحها حتى إغلاقها: نصها ومسؤولها وموعدها، ومسارها زيارةً زيارة، وصورها. للقراءة فقط. */
@Component({
  selector: 'app-finding-page',
  imports: [DatePipe, RouterLink, Alert, EmptyState, FindingPhotos, SupervisionChip],
  templateUrl: './finding-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    .course { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
    .course li { position: relative; display: grid; gap: 6px; padding: 0 0 20px; padding-inline-start: 26px; }
    .course li::before { content: ''; position: absolute; inset-inline-start: 0; top: 7px; inline-size: 10px; block-size: 10px; border-radius: 50%; background: var(--brand-500); }
    .course li:not(:last-child)::after { content: ''; position: absolute; inset-inline-start: 4px; top: 20px; bottom: -5px; inline-size: 2px; background: var(--separator); }
    .course li:last-child { padding-bottom: 0; }
    .step-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
    .course p { margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
  `,
  ],
})
export class FindingPage {
  private service = inject(SupervisionVisitsService);

  can = inject(SupervisionAccess).can;
  sinceDays = sinceDays;
  page = new RecordPage<SupervisionFinding>({
    fetch: (id) => this.service.finding(id),
    keys: (id) => [`SupervisionFinding:${id}`],
  });
}
