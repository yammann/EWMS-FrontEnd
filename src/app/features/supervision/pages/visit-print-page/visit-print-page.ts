import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PRINT_HEADER } from '@core/constants/print';
import { daysAr } from '@core/utils/arabic-count';
import { Alert } from '@shared/ui/alert';
import { BackButton } from '@shared/ui/back-button';
import { Icon } from '@shared/ui/icon';
import { Logo } from '@shared/ui/logo';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import { SupervisionVisitSheet } from '../../data-access/supervision.models';
import { percent } from '../../utils/supervision-format';

/** أسطر فارغة تُكتب باليد في الموقع */
const BLANK_CHECKS = 8;
const BLANK_FINDINGS = 4;

/**
 * ورقة الزيارة P_03 تُطبع قبل الخروج: بيانات المشروع والعقد معبّأة، والملاحظات المفتوحة بمراجعها ليتابعها من يخرج،
 * وما يُكتب في الموقع فارغ. صفحة خارج الإطار العام، بألوان ثابتة كالورق.
 */
@Component({
  selector: 'app-visit-print-page',
  imports: [DatePipe, Alert, BackButton, Icon, Logo],
  templateUrl: './visit-print-page.html',
  styleUrls: ['../../styles/print-sheet.scss', './visit-print-page.scss'],
})
export class VisitPrintPage {
  private service = inject(SupervisionVisitsService);
  private id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  header = PRINT_HEADER;
  daysAr = daysAr;
  percent = percent;
  data = signal<SupervisionVisitSheet | null>(null);
  loading = signal(false);
  error = signal('');
  blankChecks = Array.from({ length: BLANK_CHECKS }, (_, i) => i + 1);
  blankFindings = Array.from({ length: BLANK_FINDINGS }, (_, i) => i + 1);
  place = computed(() => {
    const d = this.data();
    return d ? [d.governorateName, d.area, d.siteName].filter(Boolean).join('، ') : '';
  });

  constructor() {
    this.load();
  }

  load() {
    trackRequest(this.service.sheet(this.id), this.loading, this.error, (d) => this.data.set(d));
  }

  print() {
    window.print();
  }
}
