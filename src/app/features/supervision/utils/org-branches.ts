import { Signal, inject, signal } from '@angular/core';
import { orEmpty } from '@core/http/or-empty';
import { Branch } from '@core/models/ewms.models';
import { LookupsService } from '@core/services/lookups.service';
import { SupervisionAccess } from '../data-access/supervision-access';

/** أفرع النظام لمن يتصفح المؤسسة (فلتر الفرع، واختيار فرع سجل جديد)؛ فارغة لغيره: حدّه فرعه يطبّقه الخادم */
export function orgBranches(): Signal<Branch[]> {
  const branches = signal<Branch[]>([]);
  if (inject(SupervisionAccess).can().orgWide)
    inject(LookupsService)
      .branchOptions()
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => branches.set(list));
  return branches;
}
