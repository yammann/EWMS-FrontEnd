import { map } from 'rxjs';
import { SelectSearch } from '@shared/ui/search-select';
import { SupervisionReportsService } from '../data-access/supervision-reports.service';

/** محاضر حصر عقد بعينه في `<app-select [searchWith]="…">`، ومنها الحصر الفعلي؛ `status` = حالة بعينها */
export const quantityReportSearch =
  (service: SupervisionReportsService, contractId: () => number, status?: number): SelectSearch =>
  (term) =>
    service.quantities({ search: term || null, contractId: contractId(), status }).pipe(
      map(({ items }) =>
        items.map((r) => ({
          value: r.document.id,
          label: r.document.number,
          hint: `${r.document.kindName}، حتى ${r.periodTo.slice(0, 10).replaceAll('-', '/')}، ${r.document.statusName}`,
        })),
      ),
    );
