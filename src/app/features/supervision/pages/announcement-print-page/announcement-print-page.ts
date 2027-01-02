import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { PRINT_LETTERHEAD } from '@core/constants/print';
import { Alert } from '@shared/ui/alert';
import { BackButton } from '@shared/ui/back-button';
import { Icon } from '@shared/ui/icon';
import { Logo } from '@shared/ui/logo';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import { SupervisionTender } from '../../data-access/supervision.models';
import { announcementSections, announcementTitle } from '../../utils/announcement-paper';

/** إعلان عملية التعاقد على A4، كما في نموذجه: يُطبع بعد تسجيل الإعلان، ويوقّعه قسم التعاقد ورئيس الفرع باليد */
@Component({
  selector: 'app-announcement-print-page',
  imports: [Alert, BackButton, Icon, Logo],
  templateUrl: './announcement-print-page.html',
  styleUrls: ['../../styles/print-sheet.scss'],
})
export class AnnouncementPrintPage {
  private tenders = inject(SupervisionTendersService);
  private projects = inject(SupervisionProjectsService);
  private id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  letterhead = PRINT_LETTERHEAD;
  data = signal<{ tender: SupervisionTender; branchName: string } | null>(null);
  loading = signal(false);
  error = signal('');
  title = computed(() => (this.data() ? announcementTitle(this.data()!.tender) : ''));
  sections = computed(() => {
    const d = this.data();
    return d ? announcementSections(d.tender, d.branchName) : [];
  });

  constructor() {
    this.load();
  }

  load() {
    // اسم الفرع من المشروع؛ ومن لا يراه يُطبع له «فرع الإشراف الهندسي»
    const both = this.tenders.get(this.id).pipe(
      switchMap((tender) =>
        this.projects.get(tender.projectId).pipe(
          map((p) => p.branchName),
          catchError(() => of('فرع الإشراف الهندسي')),
          map((branchName) => ({ tender, branchName })),
        ),
      ),
    );
    trackRequest(both, this.loading, this.error, (data) => this.data.set(data));
  }

  print() {
    window.print();
  }
}
