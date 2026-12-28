import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { AcceptanceSteps } from '../../components/acceptance/acceptance-steps';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocumentContract } from '../../data-access/supervision.models';

/** خطوات استلام عقد وحدها: لقسم له وثيقة منها ولا يملك عرض العقود (وجهة إشعار «الخطوة التالية») */
@Component({
  selector: 'app-contract-acceptance-page',
  imports: [RouterLink, AcceptanceSteps, SupervisionChip],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <span class="eyebrow">الإشراف الهندسي / الاستلام</span>
          <h1 class="title">
            @if (contract(); as c) { {{ c.title }} <app-supervision-chip kind="contract" [status]="c.status" [name]="c.statusName" /> } @else { خطوات الاستلام }
          </h1>
          <p class="muted">@if (contract(); as c) { {{ c.number ? 'العقد ' + c.number : 'بلا رقم' }}، {{ c.contractorName }} } @else { &nbsp; }</p>
        </div>
        @if (can().viewContracts) { <div class="header-actions"><a class="btn btn-ghost" [routerLink]="['/supervision/contracts', id()]" [queryParams]="{ tab: 'acceptance' }">صفحة العقد</a></div> }
      </header>
      <app-acceptance-steps [contractId]="id()" (loaded)="contract.set($event.contract)" />
    </div>`,
  styleUrls: ['../../../../shared/styles/page-base.scss', '../../styles/supervision.scss'],
})
export class ContractAcceptancePage {
  private params = toSignal(inject(ActivatedRoute).paramMap);
  can = inject(SupervisionAccess).can;
  id = computed(() => Number(this.params()?.get('id')));
  contract = signal<SupervisionDocumentContract | null>(null);
}
