import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { SUPERVISION_ANY_VIEW } from '@core/constants/access';
import { query } from '@core/http/query';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import {
  SupervisionEmployee,
  SupervisionEnumKey,
  SupervisionEnumValue,
  SupervisionExecutingBranch,
} from './supervision.models';

type EnumLists = Partial<Record<SupervisionEnumKey, SupervisionEnumValue[]>>;

/**
 * قوائم نماذج الإشراف: القيم الثابتة بأسمائها من الخادم (تُجلب مرة واحدة)، وموظفو الفرع، والأفرع التنفيذية.
 * الحد فرع المستخدم؛ من يتصفح المؤسسة يمرّر branchId.
 */
@Injectable({ providedIn: 'root' })
export class SupervisionLookupsService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private lists = signal<EnumLists>({});
  private requested = false;

  /** قيم قائمة ثابتة بأسمائها العربية؛ فارغة حتى تصل (تُطلب مع أول قراءة، وتُعاد المحاولة إن فشلت) */
  enum(key: SupervisionEnumKey): Signal<SupervisionEnumValue[]> {
    this.ensureEnums();
    return computed(() => this.lists()[key] ?? []);
  }

  private ensureEnums() {
    // من لا يعرض أي سجل إشراف (إعدادات أو دراسات جاهزة فقط) لا تُفتح له القوائم الثابتة
    if (this.requested || !this.auth.hasAnyPermission(SUPERVISION_ANY_VIEW)) return;
    this.requested = true;
    this.api.get<EnumLists>('/SupervisionLookups/Enums').subscribe({
      next: (lists) => this.lists.set(lists),
      error: () => (this.requested = false),
    });
  }

  employees(branchId?: number | null) {
    return this.api.get<SupervisionEmployee[]>(
      '/SupervisionLookups/Employees' + query({ branchId }),
    );
  }

  executingBranches(filter: { branchId?: number | null; activeOnly?: boolean } = {}) {
    return this.api.get<SupervisionExecutingBranch[]>(
      '/SupervisionExecutingBranches/GetAll' +
        query({ branchId: filter.branchId, activeOnly: filter.activeOnly || null }),
    );
  }
}
