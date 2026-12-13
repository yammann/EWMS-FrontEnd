import { Pipe, PipeTransform } from '@angular/core';
import { managerLabel } from '../../utils/external-manager';

/** {{ p.managerName | managerName: p.managerUserId : p.externalManagerName }} ← الموظف، أو «الاسم (من خارج النظام)»، أو — */
@Pipe({ name: 'managerName' })
export class ManagerNamePipe implements PipeTransform {
  transform(
    name: string | null | undefined,
    userId: number | null | undefined,
    outsideName: string | null | undefined,
  ): string {
    return managerLabel(name, userId, outsideName) || '—';
  }
}
