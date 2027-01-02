import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { BidsTable } from '../../components/tenders/bids-table';
import { SessionFormDialog } from '../../components/tenders/session-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionTenderSessionsService } from '../../data-access/supervision-tenders.service';
import { SupervisionTenderSession, TenderPhase } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { sessionEffect } from '../../utils/document-effects';

/** محضر جلسة فض: وقائعها وإقرارات لجنتها، ونتائج عروضها، وتوصيتها في المالية */
@Component({
  selector: 'app-tender-session-page',
  imports: [DatePipe, RouterLink, ActionIcon, AcceptancePage, BidsTable, SessionFormDialog],
  templateUrl: './tender-session-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class TenderSessionPage {
  page = new AcceptanceRecord<SupervisionTenderSession>(inject(SupervisionTenderSessionsService));
  can = inject(SupervisionAccess).can;
  readonly financial = TenderPhase.Financial;
  editing = signal(false);
  effect = computed(() => {
    const s = this.page.record();
    return s?.document.tender ? sessionEffect(s.phase, s.document.tender.path) : null;
  });
  declarations = computed(() => {
    const s = this.page.record();
    return s
      ? [
          { label: 'عدد المغلفات يطابق سجل الاستلام', yes: s.countMatches },
          { label: 'لا محروم من التعاقد بين العارضين', yes: s.noBanned },
          { label: 'لا قرابة بين أعضاء اللجنة والعارضين', yes: s.noKinship },
          // ما لم تُسأل عنه اللجنة لا يظهر
          ...[
            { label: 'فُضّت العروض بالتسلسل وأشّر رئيس اللجنة عليها', yes: s.openedInOrder },
            { label: 'تحققت اللجنة من النتائج الحسابية', yes: s.pricesVerified },
          ].filter((x): x is { label: string; yes: boolean } => x.yes != null),
        ]
      : [];
  });

  saved(session: SupervisionTenderSession) {
    this.editing.set(false);
    this.page.show(session);
  }
}
