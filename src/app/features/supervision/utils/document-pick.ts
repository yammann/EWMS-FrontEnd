import { Observable, map } from 'rxjs';
import { dayText } from '@core/utils/format';
import { SelectSearch } from '@shared/ui/search-select';
import { SupervisionDocumentPick } from '../data-access/supervision.models';

/** «حصر فعلي، حتى 2027/01/15، مؤرشفة»، أو «مسودة، من 2027/01/02 إلى 2027/06/30» */
const hint = (d: SupervisionDocumentPick) => {
  if (d.periodTo) return `${d.kindName}، حتى ${dayText(d.periodTo)}، ${d.statusName}`;
  const until = d.validUntil ? ` إلى ${dayText(d.validUntil)}` : '';
  return `${d.statusName}، من ${dayText(d.documentDate)}${until}`;
};

/** قائمة اختيار وثيقة تُبنى عليها أخرى: يعيدها الخادم كلها، فيُصفّى رقمها هنا */
export const documentPickSearch =
  (load: () => Observable<SupervisionDocumentPick[]>): SelectSearch =>
  (term) =>
    load().pipe(
      map((list) =>
        list
          .filter((d) => d.number.toLowerCase().includes(term.trim().toLowerCase()))
          .map((d) => ({ value: d.id, label: d.number, hint: hint(d) })),
      ),
    );
