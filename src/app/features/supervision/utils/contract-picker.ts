import { inject } from '@angular/core';
import { map, tap } from 'rxjs';
import { SelectSearch } from '@shared/ui/search-select';
import { SupervisionContractsService } from '../data-access/supervision-contracts.service';
import { SupervisionContract } from '../data-access/supervision.models';
import { takesDocuments, takesKind } from './document-kinds';

/** عقد فُتح النموذج منه: كاملاً من صفحته، أو كما في خطوات استلامه (بلا فرعه) */
export type ContractRef = Pick<SupervisionContract, 'id' | 'number' | 'title'> &
  Partial<
    Pick<
      SupervisionContract,
      'branchId' | 'commencementDate' | 'actualEndDate' | 'status' | 'terms'
    >
  >;

/** «ع-15 — الأعمال الكهربائية»، أو الموضوع وحده قبل ترقيمه */
export const contractLabel = (c: { number: string | null; title: string }) =>
  c.number ? `${c.number} — ${c.title}` : c.title;

/**
 * بحث عقد لوثيقة ميدانية في `<app-select [searchWith]="contracts.search">`: ما لا يقبل وثائق (غير موقّع، ملغى، أو
 * مشروعه مقفل، أو حالته لا تناسب نوع الوثيقة) يظهر معطّلاً بسببه. تُنشأ كحقل في المكوّن، و`find` تعيد عقداً ظهر في
 * البحث.
 */
export class ContractPicker {
  private service = inject(SupervisionContractsService);
  private seen = new Map<number, SupervisionContract>();

  constructor(
    private projectId: () => number | null = () => null,
    /** نوع الوثيقة المضافة؛ 0 = لم يُختر */
    private kind: () => number = () => 0,
  ) {}

  search: SelectSearch = (term) =>
    this.service.list({ search: term || null, projectId: this.projectId() }).pipe(
      tap(({ items }) => items.forEach((c) => this.seen.set(c.id, c))),
      map(({ items }) =>
        items.map((c) => ({
          value: c.id,
          label: contractLabel(c),
          disabled: !takesKind(c, this.kind()),
          hint: this.hint(c),
        })),
      ),
    );

  private hint(c: SupervisionContract) {
    if (takesKind(c, this.kind())) return `${c.contractorName}، ${c.projectName}`;
    return takesDocuments(c)
      ? `لا يقبل هذه الوثيقة: العقد ${c.statusName}`
      : `لا يقبل وثائق: العقد ${c.statusName}`;
  }

  find(id: number) {
    return this.seen.get(id) ?? null;
  }
}
