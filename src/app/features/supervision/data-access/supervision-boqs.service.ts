import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionBoq,
  SupervisionBoqInput,
  SupervisionItemsImportReport,
} from './supervision.models';

const BASE = '/SupervisionBoqs';

/** جسم رفع ملف Excel: الحقل `file` كما يقرؤه الخادم في الاستيرادات الأربعة */
export function excelForm(file: File): FormData {
  const form = new FormData();
  form.append('file', file, file.name);
  return form;
}

/** نسخ جدول الكميات لمشروع: كل استيراد أو إدخال نسخة جديدة، والأحدث هي المعمول بها */
@Injectable({ providedIn: 'root' })
export class SupervisionBoqsService {
  private api = inject(ApiService);

  /** النسخ بلا بنودها، من الأحدث */
  byProject(projectId: number) {
    return this.api.get<SupervisionBoq[]>(`${BASE}/ByProject/${projectId}`);
  }
  get(id: number) {
    return this.api.get<SupervisionBoq>(`${BASE}/Get/${id}`);
  }
  create(projectId: number, body: SupervisionBoqInput) {
    return this.api.post<SupervisionBoq>(`${BASE}/Create/${projectId}`, body);
  }
  /** قالب البنود: لجدول الكميات ولبنود العقد */
  template() {
    return this.api.getBlob(`${BASE}/Template`);
  }
  import(projectId: number, file: File, currency: number, dryRun: boolean) {
    return this.api.post<SupervisionItemsImportReport>(
      `${BASE}/Import/${projectId}` + query({ currency, dryRun }),
      excelForm(file),
    );
  }
  /** forPricing = نسخة بلا أسعار تُرسل للمقاولين للتسعير */
  export(id: number, forPricing: boolean) {
    return this.api.getBlob(`${BASE}/Export/${id}` + query({ forPricing: forPricing || null }));
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BASE}/Delete/${id}`);
  }
}
