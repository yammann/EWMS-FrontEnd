import { Injectable } from '@angular/core';
import { query } from '@core/http/query';
import { excelForm } from './supervision-boqs.service';
import { SupervisionKindService } from './supervision-kind.service';
import {
  SupervisionAcceptance,
  SupervisionAcceptanceInput,
  SupervisionAcceptanceProgress,
  SupervisionDocumentPick,
  SupervisionEvaluation,
  SupervisionEvaluationAxis,
  SupervisionEvaluationInput,
  SupervisionInvestmentHandover,
  SupervisionInvestmentHandoverInput,
  SupervisionItemsImportReport,
  SupervisionPenalty,
  SupervisionPenaltyCalculation,
  SupervisionPenaltyInput,
  SupervisionPenaltyTerms,
  SupervisionPriceMatch,
  SupervisionPriceMatchInput,
  SupervisionQualityReport,
  SupervisionQualityReportInput,
} from './supervision.models';

/** محضرا الاستلام المؤقت (45) والنهائي (48)، وخطوات استلام العقد كلها */
@Injectable({ providedIn: 'root' })
export class SupervisionAcceptancesService extends SupervisionKindService<
  SupervisionAcceptance,
  SupervisionAcceptanceInput
> {
  protected readonly base = '/SupervisionAcceptances';

  /** قرارات لجنة محضر من هذا النوع (45 أو 48) في العقد */
  committees(contractId: number, kind: number) {
    return this.api.get<SupervisionDocumentPick[]>(
      `${this.base}/Committees/${contractId}` + query({ kind }),
    );
  }

  /** من كتاب انتهاء الأعمال إلى تقييم المقاول، وما يمنع كل خطوة */
  progress(contractId: number) {
    return this.api.get<SupervisionAcceptanceProgress>(`${this.base}/Progress/${contractId}`);
  }
}

/** تقارير لجنة الجودة (41) */
@Injectable({ providedIn: 'root' })
export class SupervisionQualityService extends SupervisionKindService<
  SupervisionQualityReport,
  SupervisionQualityReportInput
> {
  protected readonly base = '/SupervisionQualityReports';
}

/** مطابقة الكميات والكشوف المالية (43) */
@Injectable({ providedIn: 'root' })
export class SupervisionPriceMatchesService extends SupervisionKindService<
  SupervisionPriceMatch,
  SupervisionPriceMatchInput
> {
  protected readonly base = '/SupervisionPriceMatches';

  /** كل بنود العقد، وما ليس في المطابقة منها id = 0 (لشبكة الإدخال) */
  withAllItems(id: number) {
    return this.api.get<SupervisionPriceMatch>(
      `${this.base}/Get/${id}` + query({ allItems: true }),
    );
  }
  template(id: number) {
    return this.api.getBlob(`${this.base}/Template/${id}`);
  }
  importLines(id: number, file: File, dryRun: boolean) {
    return this.api.post<SupervisionItemsImportReport>(
      `${this.base}/ImportLines/${id}` + query({ dryRun }),
      excelForm(file),
    );
  }
}

/** كتب غرامة التأخير (23) */
@Injectable({ providedIn: 'root' })
export class SupervisionPenaltiesService extends SupervisionKindService<
  SupervisionPenalty,
  SupervisionPenaltyInput
> {
  protected readonly base = '/SupervisionPenalties';

  /** الحساب بلا حفظ، أثناء الكتابة */
  calculate(terms: SupervisionPenaltyTerms) {
    return this.api.get<SupervisionPenaltyCalculation>(`${this.base}/Calculate` + query(terms));
  }
}

/** محاضر تسليم الأعمال للاستثمار (46) */
@Injectable({ providedIn: 'root' })
export class SupervisionHandoversService extends SupervisionKindService<
  SupervisionInvestmentHandover,
  SupervisionInvestmentHandoverInput
> {
  protected readonly base = '/SupervisionInvestmentHandovers';
}

/** بطاقات تقييم المقاولين (24) */
@Injectable({ providedIn: 'root' })
export class SupervisionEvaluationsService extends SupervisionKindService<
  SupervisionEvaluation,
  SupervisionEvaluationInput
> {
  protected readonly base = '/SupervisionEvaluations';

  /** محاور البطاقة وبنودها لبطاقة جديدة */
  criteria() {
    return this.api.get<SupervisionEvaluationAxis[]>(`${this.base}/Criteria`);
  }
}
