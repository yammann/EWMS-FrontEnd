import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { PRINT_HEADER, PRINT_LETTERHEAD } from '@core/constants/print';
import { Alert } from '@shared/ui/alert';
import { BackButton } from '@shared/ui/back-button';
import { Icon } from '@shared/ui/icon';
import { Logo } from '@shared/ui/logo';
import { trackRequest } from '@shared/ui/track-request';
import {
  SupervisionAcceptancesService,
  SupervisionEvaluationsService,
  SupervisionHandoversService,
  SupervisionPenaltiesService,
  SupervisionPriceMatchesService,
  SupervisionQualityService,
} from '../../data-access/supervision-acceptances.service';
import {
  SupervisionAnnexesService,
  SupervisionChangesService,
  SupervisionWarningsService,
} from '../../data-access/supervision-changes.service';
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  SupervisionTenderAwardsService,
  SupervisionTenderSessionsService,
  SupervisionTendersService,
} from '../../data-access/supervision-tenders.service';
import {
  CommitteeRole,
  DocumentKind,
  SupervisionCommitteeMember,
  SupervisionDocumentPrint,
  SupervisionTender,
  SupervisionTenderAward,
  SupervisionTenderSession,
} from '../../data-access/supervision.models';
import {
  acceptancePaper,
  committeePaper,
  evaluationPaper,
  handoverPaper,
  materialPaper,
  penaltyPaper,
  priceMatchPaper,
  qualityPaper,
  surveyPaper,
} from '../../utils/acceptance-papers';
import { annexPaper, changePaper, warningPaper } from '../../utils/change-papers';
import { FindingPhotosList } from '../../utils/finding-photos-list';
import {
  Paper,
  PaperBlock,
  PaperCheck,
  PaperMember,
  fieldRows,
  isUnsent,
  memberSigners,
  roleSigners,
  signingMembers,
} from '../../utils/paper';
import { AmountPipe } from '../../utils/supervision-format';
import {
  awardPaper,
  noticePaper,
  openingCommitteePaper,
  sessionMinutesPaper,
} from '../../utils/tender-papers';
import { PrintPhoto } from './print-photo';

/** منظم جلسات الفض يحضر ولا يوقّع */
const signing = (members: readonly SupervisionCommitteeMember[]) =>
  members.filter((m) => m.role !== CommitteeRole.Organizer);

/**
 * ورقة وثيقة إلكترونية على A4 بشكل نموذج الفرع: الترويسة وبيانات المشروع، ثم محتوى النوع (acceptance-papers وtender-papers)، ثم التواقيع
 * بصورها المحفوظة لحظة القرار، فتعطي إعادة الطباعة بعد سنة الورقة نفسها. من يوقّع على الورق له مربع فارغ باسمه.
 */
@Component({
  selector: 'app-document-print-page',
  imports: [DatePipe, NgTemplateOutlet, Alert, BackButton, Icon, Logo, AmountPipe, PrintPhoto],
  templateUrl: './document-print-page.html',
  styleUrls: ['../../styles/print-sheet.scss', './document-print-page.scss'],
})
export class DocumentPrintPage {
  private documents = inject(SupervisionDocumentsService);
  private reports = inject(SupervisionReportsService);
  private quality = inject(SupervisionQualityService);
  private priceMatches = inject(SupervisionPriceMatchesService);
  private acceptances = inject(SupervisionAcceptancesService);
  private handovers = inject(SupervisionHandoversService);
  private penalties = inject(SupervisionPenaltiesService);
  private evaluations = inject(SupervisionEvaluationsService);
  private changes = inject(SupervisionChangesService);
  private annexes = inject(SupervisionAnnexesService);
  private warnings = inject(SupervisionWarningsService);
  private tenders = inject(SupervisionTendersService);
  private sessions = inject(SupervisionTenderSessionsService);
  private awards = inject(SupervisionTenderAwardsService);
  private id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  private references = inject(SupervisionLookupsService).enum('checkedReferences');

  header = PRINT_HEADER;
  letterhead = PRINT_LETTERHEAD;
  rows = fieldRows;
  photos = new FindingPhotosList();
  data = signal<{ print: SupervisionDocumentPrint; paper: Paper } | null>(null);
  loading = signal(false);
  error = signal('');
  unsent = computed(() => !!this.data() && isUnsent(this.data()!.print));
  /** مربعات التواقيع: اللجنة أولاً، ثم من يوقّع على الورق وحده، ثم المناصب */
  members = computed(() => {
    const d = this.data();
    return d ? memberSigners(d.print, d.paper.members ?? []) : [];
  });
  private roles = computed(() => {
    const d = this.data();
    return d ? [...(d.paper.outside ?? []), ...roleSigners(d.print)] : [];
  });
  /** آخر موقّعي الكتاب (رئيس الفرع) يوقّع تحت تاريخه */
  signers = computed(() => this.roles().slice(0, this.data()?.paper.letter ? -1 : undefined));
  lastSigner = computed(() => (this.data()?.paper.letter ? this.roles().slice(-1) : []));
  clearances = computed(
    () => this.data()?.print.signatures.filter((s) => s.signature.isClearance) ?? [],
  );
  /** ملاحظات من وافق بملاحظات؛ وملاحظات المخالصات في جدولها */
  notes = computed(
    () =>
      this.data()?.print.signatures.filter((s) => s.signature.note && !s.signature.isClearance) ??
      [],
  );

  constructor() {
    this.load();
  }

  load() {
    const both = this.documents
      .print(this.id)
      .pipe(switchMap((print) => this.paper(print).pipe(map((paper) => ({ print, paper })))));
    trackRequest(both, this.loading, this.error, (data) => this.data.set(data));
  }

  print() {
    window.print();
  }

  checksOf(b: PaperBlock): PaperCheck[] {
    const all = b.references ? this.references() : [];
    return b.checks ?? all.map((x) => ({ text: x.name, checked: b.references!.includes(x.value) }));
  }

  /** صورة ملاحظة يعرضها المتصفح (صور آيفون HEIC لا تُطبع) */
  photosOf(findingId: number) {
    return this.photos.of(findingId).filter((p) => p.previewable);
  }

  private paper(print: SupervisionDocumentPrint): Observable<Paper> {
    const { id, kind } = print.document;
    switch (kind) {
      case DocumentKind.QualityReport:
        this.photos.load(id);
        return this.quality.get(id).pipe(map((r) => qualityPaper(print, r)));
      case DocumentKind.QuantitySurvey:
        return this.reports.quantity(id).pipe(map((r) => surveyPaper(print, r)));
      case DocumentKind.PriceMatch:
        return this.priceMatches.get(id).pipe(map((r) => priceMatchPaper(print, r)));
      case DocumentKind.MaterialMatch:
        return this.reports.material(id).pipe(map((r) => materialPaper(print, r)));
      case DocumentKind.ProvisionalAcceptance:
      case DocumentKind.FinalAcceptance:
        return this.acceptances
          .get(id)
          .pipe(
            switchMap((r) =>
              this.committee(print, r.committeeDocumentId).pipe(
                map((members) => acceptancePaper(print, r, members)),
              ),
            ),
          );
      case DocumentKind.InvestmentHandover:
        return this.handovers.get(id).pipe(map((r) => handoverPaper(print, r)));
      case DocumentKind.ContractChange:
        return this.changes.get(id).pipe(map((r) => changePaper(print, r)));
      case DocumentKind.ContractAnnex:
        return this.annexes.get(id).pipe(map((r) => annexPaper(print, r)));
      case DocumentKind.ContractorWarning:
        return this.warnings.get(id).pipe(map((r) => warningPaper(print, r)));
      case DocumentKind.Penalty:
        return this.penalties.get(id).pipe(map((r) => penaltyPaper(print, r)));
      case DocumentKind.Evaluation:
        return this.evaluations.get(id).pipe(map((r) => evaluationPaper(print, r)));
      case DocumentKind.TechnicalOpeningCommittee:
      case DocumentKind.FinancialOpeningCommittee:
        return of(openingCommitteePaper(print));
      case DocumentKind.TenderSession:
        return this.sessions.get(id).pipe(switchMap((s) => this.minutes(print, s)));
      case DocumentKind.TenderAward:
        return this.awards.get(id).pipe(switchMap((a) => this.award(print, a)));
      case DocumentKind.AwardNotice:
        return this.notice(print);
      default:
        return of(committeePaper(print));
    }
  }

  /** محضر الجلسة توقّعه لجنتها ومتمموها (أسماؤهم كلها فيه)، وعملة أسعاره ورقم إعلانها من العملية */
  private minutes(print: SupervisionDocumentPrint, s: SupervisionTenderSession) {
    const members = signing(s.document.members);
    return this.tender(print).pipe(map((tender) => sessionMinutesPaper(print, s, members, tender)));
  }

  /** نتائج العروض في كتاب الترسية من محضر جلسته المالية */
  private award(print: SupervisionDocumentPrint, a: SupervisionTenderAward): Observable<Paper> {
    return this.sessions.get(a.sessionDocumentId).pipe(
      catchError(() => of(null)),
      map((session) => awardPaper(print, a, signing(a.document.members), session)),
    );
  }

  /** الفائز وقيمته مع الوثيقة؛ وسعر عرضه من كتاب الترسية لمن يراه، فيُذكر ما تم التفاوض عليه */
  private notice(print: SupervisionDocumentPrint): Observable<Paper> {
    const award = print.document.tender?.award;
    if (!award) return of(noticePaper(print));
    return this.awards.get(award.documentId).pipe(
      map((a) => noticePaper(print, a.offerPrice !== null && a.offerPrice !== a.value)),
      catchError(() => of(noticePaper(print))),
    );
  }

  /** null = لا يراها من يطبع */
  private tender(print: SupervisionDocumentPrint): Observable<SupervisionTender | null> {
    const id = print.document.tender?.id;
    return id ? this.tenders.get(id).pipe(catchError(() => of(null))) : of(null);
  }

  /** محضر الاستلام توقّعه اللجنة التي سمّاها قرار تشكيلها */
  private committee(
    print: SupervisionDocumentPrint,
    decisionId: number,
  ): Observable<PaperMember[]> {
    return this.documents.get(decisionId).pipe(
      map((d) => signing(d.members)),
      catchError(() => of(signingMembers(print))),
    );
  }
}
