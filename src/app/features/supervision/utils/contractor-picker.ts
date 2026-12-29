import { inject } from '@angular/core';
import { map } from 'rxjs';
import { SupervisionContractorsService } from '../data-access/supervision-contractors.service';

/**
 * بحث المقاولين في نموذج (عقد، عرض): غير المؤهل يظهر معطّلاً بسببه، والمحفوظ يبقى ولو أُوقف بعد اختياره.
 * تُنشأ كحقل في المكوّن (تحتاج سياق الحقن).
 */
export function contractorPicker(saved: () => number | null | undefined) {
  const service = inject(SupervisionContractorsService);
  return (term: string) =>
    service.options(term).pipe(
      map((list) =>
        list.map((c) => ({
          value: c.id,
          label: c.companyName ? `${c.name} — ${c.companyName}` : c.name,
          disabled: !c.isEligible && c.id !== saved(),
          hint: c.isEligible
            ? c.warnings.join('، ') || null
            : `${c.statusName}: ${c.statusReason ?? ''}`,
        })),
      ),
    );
}
