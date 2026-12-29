import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { StepChain } from '@shared/ui/step-chain';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionAcceptancesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionContractsService } from '../../data-access/supervision-contracts.service';
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  ContractStatus,
  DocumentKind,
  DocumentStatus,
  SupervisionContract,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { contractLabel } from '../../utils/contract-picker';
import { takesAcceptance } from '../../utils/document-kinds';
import { ContractFacts, chainNodes, leadingContract } from '../../utils/project-chain';
import { ChainRun, needsFacts, nextStep } from '../../utils/project-next-step';

/** أكبر صفحة يعيدها الخادم؛ عقود المشروع الواحد دونها بكثير */
const ALL_CONTRACTS = 100;

interface Loaded {
  project: SupervisionProject | null;
  contracts: SupervisionContract[];
  /** العقد الذي قُرئت وثائقه */
  contractId: number;
  facts: ContractFacts | null;
}

/** السلسلة عون لا أصل: ما لا يصل من بياناتها يُترك فارغاً، ولا يحجب بقيتها */
const orNull = <T>(source: Observable<T>) =>
  source.pipe(catchError(() => of(null))) as Observable<T | null>;

/**
 * سير مشروع الإشراف من فتحه إلى إكماله على عجلة الخطوات، وتحتها الخطوة التالية: ما هي، ومن ينفّذها، وزرّها.
 * في صفحة المشروع تتبع أبعد عقوده وصولاً، وتُختار غيره إن تعددت؛ وفي صفحة العقد تتبعه وحده.
 */
@Component({
  selector: 'app-project-chain',
  imports: [RouterLink, Icon, SearchSelect, SelectOption, StepChain],
  templateUrl: './project-chain.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: `
    :host { display: block; min-width: 0; }
    .which { display: flex; margin-top: 8px; }
    .which app-select { flex: 0 1 460px; min-width: 0; }
    .next { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 12px;
            min-height: 62px; margin-top: 8px; padding: 10px 0; border-top: 1px solid var(--separator); }
    .next > app-icon { color: var(--brand-600); }
    .next.closed > app-icon { color: var(--ink-500); }
    .what { display: grid; gap: 2px; min-width: 0; }
    .what p { margin: 0; line-height: 1.7; }
    .title { color: var(--ink-900); font-size: var(--text-md); }
    .title span { color: var(--ink-600); font-weight: 500; }
    @media (max-width: 620px) {
      .next { grid-template-columns: auto minmax(0, 1fr); align-items: start; }
      .next > .btn { grid-column: 2; justify-self: start; margin-top: 6px; }
    }
  `,
})
export class ProjectChain {
  private projects = inject(SupervisionProjectsService);
  private contractsService = inject(SupervisionContractsService);
  private documents = inject(SupervisionDocumentsService);
  private visits = inject(SupervisionVisitsService);
  private acceptances = inject(SupervisionAcceptancesService);
  private can = inject(SupervisionAccess).can;
  private latest = latestRequest();

  /** أحدهما: المشروع في صفحته، أو العقد في صفحته */
  project = input<SupervisionProject | null>(null);
  contract = input<SupervisionContract | null>(null);
  /** خطوة تنفّذها الصفحة في نافذتها */
  run = output<ChainRun>();

  /** العقد المختار: من القائمة، أو العائد من صفحة عقد (?contract=) */
  picked = signal(Number(inject(ActivatedRoute).snapshot.queryParamMap.get('contract')) || 0);
  private loaded = signal<Loaded | null>(null);
  private loading = signal(false);
  private error = signal('');

  contracts = computed(() => (this.project() ? (this.loaded()?.contracts ?? []) : []));
  current = computed(() => this.contract() ?? this.choose(this.contracts()));
  /** عقود المشروع لم تصل بعد: لا تُعرض السلسلة، فلا تقف على خطوة ثم تقفز إلى غيرها */
  ready = computed(() => !!this.contract() || !!this.loaded() || !this.readsContracts());
  group = computed(() => `supervision-${this.project()?.id ?? this.contract()?.projectId}`);

  private source = computed(() => {
    const contract = this.current();
    const loaded = this.loaded();
    return {
      project: this.project() ?? loaded?.project ?? null,
      contract,
      facts: loaded && loaded.contractId === contract?.id ? loaded.facts : null,
      can: this.can(),
      page: this.contract() ? ('contract' as const) : ('project' as const),
    };
  });
  steps = computed(() => chainNodes(this.source()));
  /** null حتى تصل وثائق العقد التي تتوقف عليها */
  next = computed(() => {
    const source = this.source();
    const known = this.loaded()?.contractId === (source.contract?.id ?? 0);
    return needsFacts(source.contract) && !known ? null : nextStep(source);
  });

  constructor() {
    effect(() => {
      const project = this.project(),
        contract = this.contract();
      this.picked();
      untracked(() => this.load(project, contract));
    });
  }

  label = (c: SupervisionContract) => `${contractLabel(c)}، ${c.statusName}`;

  private readsContracts() {
    return this.can().viewContracts && !!this.project()?.contractsCount;
  }

  private choose(contracts: readonly SupervisionContract[]) {
    return contracts.find((c) => c.id === this.picked()) ?? leadingContract(contracts);
  }

  private load(project: SupervisionProject | null, contract: SupervisionContract | null) {
    const none: SupervisionContract[] = [];
    const base = contract
      ? (this.can().viewProjects ? orNull(this.projects.get(contract.projectId)) : of(null)).pipe(
          map((p) => ({ project: p, contracts: none })),
        )
      : (this.readsContracts()
          ? orNull(
              this.contractsService.list({ projectId: project!.id, pageSize: ALL_CONTRACTS }),
            ).pipe(map((page) => page?.items ?? none))
          : of(none)
        ).pipe(map((contracts) => ({ project, contracts })));
    this.latest(
      base.pipe(
        switchMap((b) => {
          const followed = contract ?? this.choose(b.contracts);
          return this.facts(followed).pipe(
            map((facts): Loaded => ({ ...b, facts, contractId: followed?.id ?? 0 })),
          );
        }),
      ),
      this.loading,
      this.error,
      (loaded) => this.loaded.set(loaded),
    );
  }

  /** وثائق العقد التي تلزم خطوته: أمر المباشرة قبلها، وبعدها أعداد الزيارات والحصر وخطوات الاستلام */
  private facts(c: SupervisionContract | null): Observable<ContractFacts | null> {
    if (!c) return of(null);
    const can = this.can();
    const under = takesAcceptance(c);
    const waiting = c.status === ContractStatus.AwaitingCommencement;
    const count = (kind: number) =>
      orNull(this.documents.list({ contractId: c.id, kind, pageSize: 1 })).pipe(
        map((page) => page?.totalCount ?? null),
      );
    return forkJoin({
      visits:
        under && can.viewVisits
          ? orNull(this.visits.list({ contractId: c.id, pageSize: 1 })).pipe(
              map((page) => page?.totalCount ?? null),
            )
          : of(null),
      surveys: under && can.viewQuantities ? count(DocumentKind.QuantityReport) : of(null),
      progress:
        under && can.viewAcceptanceProgress ? orNull(this.acceptances.progress(c.id)) : of(null),
      commencement:
        waiting && can.viewGeneralDocuments
          ? orNull(this.documents.list({ contractId: c.id, kind: DocumentKind.Commencement })).pipe(
              map((page) => page?.items.find((d) => d.status !== DocumentStatus.Cancelled) ?? null),
            )
          : of(null),
    });
  }
}
