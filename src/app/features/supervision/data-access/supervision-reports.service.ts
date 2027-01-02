import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import { excelForm } from './supervision-boqs.service';
import {
  SupervisionDocumentFilter,
  SupervisionItemsImportReport,
  SupervisionMaterialReport,
  SupervisionMaterialReportInput,
  SupervisionQuantityReport,
  SupervisionQuantityReportInput,
  SupervisionQuantitySummary,
  SupervisionDocumentPick,
} from './supervision.models';

const QUANTITIES = '/SupervisionQuantityReports';
const MATERIALS = '/SupervisionMaterialReports';

/** محاضر حصر الكميات (P_04) وتقارير مطابقة مواد المستودع (P_05)، إدخالاً أو من Excel */
@Injectable({ providedIn: 'root' })
export class SupervisionReportsService {
  private api = inject(ApiService);

  // ─────────── حصر الكميات ───────────
  quantities(filter: SupervisionDocumentFilter = {}) {
    return this.api.get<PagedResult<SupervisionQuantityReport>>(
      `${QUANTITIES}/GetAll` + query(filter),
    );
  }
  /** allItems = كل بنود العقد، وما لم يُكتب منها سطر فارغ (لشبكة الإدخال) */
  /** محاضر حصر العقد المؤرشفة، الأحدث أولاً */
  quantityPick(contractId: number) {
    return this.api.get<SupervisionDocumentPick[]>(`${QUANTITIES}/Pick/${contractId}`);
  }
  quantity(id: number, allItems = false) {
    return this.api.get<SupervisionQuantityReport>(
      `${QUANTITIES}/Get/${id}` + query({ allItems: allItems || null }),
    );
  }
  /** المنفَّذ من بنود العقد حتى آخر محضر مؤرشف */
  quantitySummary(contractId: number) {
    return this.api.get<SupervisionQuantitySummary>(`${QUANTITIES}/Summary/${contractId}`);
  }
  createQuantity(body: SupervisionQuantityReportInput) {
    return this.api.post<SupervisionQuantityReport>(`${QUANTITIES}/Create`, body);
  }
  updateQuantity(id: number, body: SupervisionQuantityReportInput) {
    return this.api.put<SupervisionQuantityReport>(`${QUANTITIES}/Update/${id}`, body);
  }
  quantityTemplate(id: number) {
    return this.api.getBlob(`${QUANTITIES}/Template/${id}`);
  }
  importQuantities(id: number, file: File, dryRun: boolean) {
    return this.api.post<SupervisionItemsImportReport>(
      `${QUANTITIES}/ImportLines/${id}` + query({ dryRun }),
      excelForm(file),
    );
  }
  removeQuantity(id: number) {
    return this.api.delete<{ message: string }>(`${QUANTITIES}/Delete/${id}`);
  }

  // ─────────── مطابقة المواد ───────────
  materials(filter: SupervisionDocumentFilter = {}) {
    return this.api.get<PagedResult<SupervisionMaterialReport>>(
      `${MATERIALS}/GetAll` + query(filter),
    );
  }
  material(id: number) {
    return this.api.get<SupervisionMaterialReport>(`${MATERIALS}/Get/${id}`);
  }
  createMaterial(body: SupervisionMaterialReportInput) {
    return this.api.post<SupervisionMaterialReport>(`${MATERIALS}/Create`, body);
  }
  updateMaterial(id: number, body: SupervisionMaterialReportInput) {
    return this.api.put<SupervisionMaterialReport>(`${MATERIALS}/Update/${id}`, body);
  }
  materialTemplate(id: number) {
    return this.api.getBlob(`${MATERIALS}/Template/${id}`);
  }
  importMaterials(id: number, file: File, dryRun: boolean) {
    return this.api.post<SupervisionItemsImportReport>(
      `${MATERIALS}/ImportLines/${id}` + query({ dryRun }),
      excelForm(file),
    );
  }
  removeMaterial(id: number) {
    return this.api.delete<{ message: string }>(`${MATERIALS}/Delete/${id}`);
  }
}
