import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmService } from '@shared/ui/confirm.service';
import { SupervisionAccess } from '../data-access/supervision-access';
import { SupervisionKindService } from '../data-access/supervision-kind.service';
import { SupervisionDocument } from '../data-access/supervision.models';
import { RecordPage } from './record-page';

/** صفحة وثيقة استلام: سجلها، وحذفها ثم العودة إلى خطوات عقدها. تُنشأ كحقل في المكوّن، وترسمها `app-acceptance-page` */
export class AcceptanceRecord<T extends { document: SupervisionDocument }> extends RecordPage<T> {
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private can = inject(SupervisionAccess).can;

  constructor(
    private service: Pick<SupervisionKindService<T, never>, 'get' | 'remove'>,
    loaded?: (record: T) => void,
  ) {
    super({
      fetch: (id) => service.get(id),
      keys: (id, record) => [
        `SupervisionDocument:${id}`,
        ...(record ? [`SupervisionContract:${record.document.contract!.id}`] : []),
      ],
      loaded,
    });
  }

  async remove(record: T) {
    const { id, kindName, number, contract } = record.document;
    const sure = await this.confirm.ask(
      `حذف «${kindName}» ${number}؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف الوثيقة',
      'delete',
    );
    if (!sure) return;
    const back = this.can().viewContracts
      ? { path: ['/supervision/contracts', contract!.id], tab: 'acceptance' }
      : { path: ['/supervision/contracts', contract!.id, 'acceptance'], tab: null };
    this.act(
      'delete',
      this.service.remove(id),
      'حُذفت الوثيقة',
      () => this.router.navigate(back.path, { queryParams: { tab: back.tab } }),
      'delete',
    );
  }
}
