import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { apiErrorInterceptor } from '@core/interceptors/api-error.interceptor';
import {
  SupervisionAcceptancesService,
  SupervisionEvaluationsService,
  SupervisionHandoversService,
  SupervisionPenaltiesService,
  SupervisionPriceMatchesService,
  SupervisionQualityService,
} from './supervision-acceptances.service';
import { SupervisionApprovalsService } from './supervision-approvals.service';
import { SupervisionBoqsService } from './supervision-boqs.service';
import {
  SupervisionAnnexesService,
  SupervisionChangesService,
  SupervisionWarningsService,
} from './supervision-changes.service';
import { SupervisionContractorsService } from './supervision-contractors.service';
import { SupervisionContractsService } from './supervision-contracts.service';
import { SupervisionDocumentsService } from './supervision-documents.service';
import { SupervisionKindService } from './supervision-kind.service';
import { SupervisionLookupsService } from './supervision-lookups.service';
import { SupervisionMonitoringService } from './supervision-monitoring.service';
import { SupervisionProjectsService } from './supervision-projects.service';
import { SupervisionRecordsService } from './supervision-records.service';
import { SupervisionReportsService } from './supervision-reports.service';
import { SupervisionSettingsService } from './supervision-settings.service';
import {
  SupervisionBidsService,
  SupervisionComplaintsService,
  SupervisionTenderAwardsService,
  SupervisionTenderSessionsService,
  SupervisionTendersService,
} from './supervision-tenders.service';
import { SupervisionVisitsService } from './supervision-visits.service';
import {
  SupervisionContractAnnexInput,
  SupervisionContractChangeInput,
  SupervisionContractInput,
  SupervisionOwner,
  SupervisionTenderInput,
} from './supervision.models';

/** المسارات والأفعال كما في متحكمات EWMSSS/API/Controllers/EngineeringSupervision */
describe('Engineering supervision API contract', () => {
  let http: HttpTestingController;
  let allowed = true;

  beforeEach(() => {
    allowed = true;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            getToken: () => 't',
            hasAnyPermission: () => allowed,
            hasPermission: () => true,
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  /** يشترك في الطلب ويتحقق من فعله ومساره (بعد /api/) وجسمه */
  function sends(call: Observable<unknown>, method: string, url: string, body?: unknown) {
    call.subscribe();
    const request = http.expectOne(
      (r) => r.method === method && decodeURIComponent(r.urlWithParams) === `/api/${url}`,
    );
    if (body !== undefined) expect(request.request.body).toEqual(body);
    request.flush({});
  }

  const reason = { reason: 'سبب', rowVersion: 'v1' };

  it('projects, ready studies and the study package', () => {
    const s = TestBed.inject(SupervisionProjectsService);
    sends(
      s.readyStudies({ search: 'أ', page: 1 }),
      'GET',
      'SupervisionProjects/ReadyStudies?search=أ&page=1',
    );
    sends(s.list({ mine: true, status: null }), 'GET', 'SupervisionProjects/GetAll?mine=true');
    sends(s.get(7), 'GET', 'SupervisionProjects/Get/7');
    sends(s.changeStatus(7, { status: 2, ...reason }), 'PUT', 'SupervisionProjects/Status/7', {
      status: 2,
      ...reason,
    });
    sends(s.remove(7), 'DELETE', 'SupervisionProjects/Delete/7');
    sends(s.study(7), 'GET', 'SupervisionProjects/Study/7');
    sends(s.studyTimeline(7), 'GET', 'SupervisionProjects/Study/7/Timeline');
    s.studyFileBlob(7, { drawing: 31 }).subscribe();
    s.studyFileBlob(7, { schedule: 1 }).subscribe();
    s.studyFileBlob(7, { qualityReport: true }).subscribe();
    http.expectOne('/api/SupervisionProjects/Study/7/DrawingFile/31').flush(new Blob());
    http.expectOne('/api/SupervisionProjects/Study/7/ScheduleFile?kind=1').flush(new Blob());
    http.expectOne('/api/SupervisionProjects/Study/7/QualityReport').flush(new Blob());
  });

  it('bill of quantities versions, with a dry run before saving', () => {
    const s = TestBed.inject(SupervisionBoqsService);
    const file = new File(['x'], 'boq.xlsx');
    sends(s.byProject(7), 'GET', 'SupervisionBoqs/ByProject/7');
    sends(s.get(3), 'GET', 'SupervisionBoqs/Get/3');
    sends(s.create(7, { currency: 1, items: [] }), 'POST', 'SupervisionBoqs/Create/7');
    sends(s.remove(3), 'DELETE', 'SupervisionBoqs/Delete/3');
    s.import(7, file, 2, true).subscribe();
    const dry = http.expectOne('/api/SupervisionBoqs/Import/7?currency=2&dryRun=true');
    expect((dry.request.body as FormData).get('file')).toBeInstanceOf(File);
    dry.flush({});
    sends(s.import(7, file, 1, false), 'POST', 'SupervisionBoqs/Import/7?currency=1&dryRun=false');
    s.template().subscribe();
    http.expectOne('/api/SupervisionBoqs/Template').flush(new Blob());
    s.export(3, true).subscribe();
    http.expectOne('/api/SupervisionBoqs/Export/3?forPricing=true').flush(new Blob());
    s.export(3, false).subscribe();
    http.expectOne('/api/SupervisionBoqs/Export/3').flush(new Blob());
  });

  it('contracts through their stages, and guarantees', () => {
    const s = TestBed.inject(SupervisionContractsService);
    const body = { projectId: 7, title: 'عقد' } as SupervisionContractInput;
    sends(
      s.list({ projectId: 7, delayed: true }),
      'GET',
      'SupervisionContracts/GetAll?projectId=7&delayed=true',
    );
    sends(s.get(4), 'GET', 'SupervisionContracts/Get/4');
    sends(s.create(body), 'POST', 'SupervisionContracts/Create', body);
    sends(s.update(4, body), 'PUT', 'SupervisionContracts/Update/4', body);
    sends(
      s.importItems(4, new File(['x'], 'i.xlsx'), true),
      'POST',
      'SupervisionContracts/ImportItems/4?dryRun=true',
    );
    sends(
      s.sign(4, { number: '15', contractDate: '2026-12-20' }),
      'PUT',
      'SupervisionContracts/Sign/4',
    );
    sends(s.certify(4, { certifiedDate: '2026-12-21' }), 'PUT', 'SupervisionContracts/Certify/4');
    for (const action of ['ReturnToPreparation', 'Cancel', 'Terminate'] as const)
      sends(s.withReason(4, action, reason), 'PUT', `SupervisionContracts/${action}/4`, reason);
    sends(s.remove(4), 'DELETE', 'SupervisionContracts/Delete/4');

    sends(
      s.guarantees({ expiringWithinDays: 30 }),
      'GET',
      'SupervisionGuarantees/GetAll?expiringWithinDays=30',
    );
    sends(s.guarantee(2), 'GET', 'SupervisionGuarantees/Get/2');
    sends(
      s.decideGuarantee(2, { status: 2, date: '2026-12-20' }),
      'PUT',
      'SupervisionGuarantees/Decide/2',
    );
    sends(s.removeGuarantee(2), 'DELETE', 'SupervisionGuarantees/Delete/2');
  });

  it('contractors, settings and executing branches', () => {
    const c = TestBed.inject(SupervisionContractorsService);
    sends(c.list({ kind: 1 }), 'GET', 'SupervisionContractors/GetAll?kind=1');
    sends(c.options('شركة'), 'GET', 'SupervisionContractors/Options?search=شركة');
    sends(
      c.changeStatus(4, { status: 3, reason: 'سبب' }),
      'PUT',
      'SupervisionContractors/Status/4',
    );
    sends(c.remove(4), 'DELETE', 'SupervisionContractors/Delete/4');

    const s = TestBed.inject(SupervisionSettingsService);
    sends(s.get(), 'GET', 'SupervisionSettings/Get');
    sends(s.get(5), 'GET', 'SupervisionSettings/Get?branchId=5');
    const branch = { name: 'دمشق', isActive: true };
    sends(s.createExecutingBranch(branch), 'POST', 'SupervisionExecutingBranches/Create', branch);
    sends(
      s.updateExecutingBranch(9, branch),
      'PUT',
      'SupervisionExecutingBranches/Update/9',
      branch,
    );
    sends(s.removeExecutingBranch(9), 'DELETE', 'SupervisionExecutingBranches/Delete/9');
  });

  it('documents share archive and return to draft', () => {
    const s = TestBed.inject(SupervisionDocumentsService);
    sends(
      s.list({ awaitingScan: true, kind: 3 }),
      'GET',
      'SupervisionDocuments/GetAll?awaitingScan=true&kind=3',
    );
    sends(s.get(40), 'GET', 'SupervisionDocuments/Get/40');
    sends(s.archive(40, 'v1'), 'PUT', 'SupervisionDocuments/Archive/40', { rowVersion: 'v1' });
    sends(s.returnToDraft(40, reason), 'PUT', 'SupervisionDocuments/ReturnToDraft/40', reason);
    sends(s.remove(40), 'DELETE', 'SupervisionDocuments/Delete/40');
  });

  it('signed documents: submit, the pending signatures, a decision, and the printed sheet', () => {
    const s = TestBed.inject(SupervisionDocumentsService);
    sends(s.submit(40, 'v1'), 'PUT', 'SupervisionDocuments/Submit/40', { rowVersion: 'v1' });
    sends(s.print(40), 'GET', 'SupervisionDocuments/Print/40');

    const a = TestBed.inject(SupervisionApprovalsService);
    sends(
      a.pending({ page: 1, pageSize: 1 }),
      'GET',
      'SupervisionApprovals/Pending?page=1&pageSize=1',
    );
    const body = { decision: 3, note: 'بقي تسليم المفاتيح', deductionAmount: 250.5 };
    sends(a.decide(7, body), 'PUT', 'SupervisionApprovals/Decide/7', body);
  });

  it('acceptance documents share one set of routes per kind', () => {
    const kinds = [
      [SupervisionAcceptancesService, 'SupervisionAcceptances'],
      [SupervisionQualityService, 'SupervisionQualityReports'],
      [SupervisionPriceMatchesService, 'SupervisionPriceMatches'],
      [SupervisionPenaltiesService, 'SupervisionPenalties'],
      [SupervisionHandoversService, 'SupervisionInvestmentHandovers'],
      [SupervisionEvaluationsService, 'SupervisionEvaluations'],
    ] as const;
    for (const [type, base] of kinds) {
      const s = TestBed.inject<SupervisionKindService<unknown, object>>(type);
      sends(s.list({ contractId: 4, status: 2 }), 'GET', `${base}/GetAll?contractId=4&status=2`);
      sends(s.get(45), 'GET', `${base}/Get/45`);
      sends(s.create({ contractId: 4 }), 'POST', `${base}/Create`, { contractId: 4 });
      sends(s.update(45, { contractId: 4 }), 'PUT', `${base}/Update/45`, { contractId: 4 });
      sends(s.remove(45), 'DELETE', `${base}/Delete/45`);
    }
  });

  it('acceptance progress, price match lines, penalty calculation and evaluation criteria', () => {
    sends(
      TestBed.inject(SupervisionAcceptancesService).progress(4),
      'GET',
      'SupervisionAcceptances/Progress/4',
    );
    const m = TestBed.inject(SupervisionPriceMatchesService);
    sends(m.withAllItems(43), 'GET', 'SupervisionPriceMatches/Get/43?allItems=true');
    sends(
      m.importLines(43, new File(['x'], 's.xlsx'), true),
      'POST',
      'SupervisionPriceMatches/ImportLines/43?dryRun=true',
    );
    m.template(43).subscribe();
    http.expectOne('/api/SupervisionPriceMatches/Template/43').flush(new Blob());
    sends(
      TestBed.inject(SupervisionPenaltiesService).calculate({
        contractId: 4,
        statementsTotal: null,
        delayTo: null,
      }),
      'GET',
      'SupervisionPenalties/Calculate?contractId=4',
    );
    sends(
      TestBed.inject(SupervisionEvaluationsService).criteria(),
      'GET',
      'SupervisionEvaluations/Criteria',
    );
  });

  it('change orders, annexes and contractor warnings', () => {
    const changes = TestBed.inject(SupervisionChangesService);
    const body = { contractId: 4 } as SupervisionContractChangeInput;
    sends(
      changes.list({ contractId: 4, status: 3 }),
      'GET',
      'SupervisionContractChanges/GetAll?contractId=4&status=3',
    );
    sends(changes.get(20), 'GET', 'SupervisionContractChanges/Get/20');
    sends(changes.form(4), 'GET', 'SupervisionContractChanges/Form/4');
    sends(changes.preview(body), 'POST', 'SupervisionContractChanges/Preview', body);
    sends(changes.create(body), 'POST', 'SupervisionContractChanges/Create', body);
    sends(changes.update(20, body), 'PUT', 'SupervisionContractChanges/Update/20', body);
    sends(changes.remove(20), 'DELETE', 'SupervisionContractChanges/Delete/20');

    const annexes = TestBed.inject(SupervisionAnnexesService);
    const annex = { changeId: 20 } as SupervisionContractAnnexInput;
    sends(annexes.get(21), 'GET', 'SupervisionContractChanges/Annexes/Get/21');
    sends(annexes.create(annex), 'POST', 'SupervisionContractChanges/Annexes/Create', annex);
    sends(annexes.update(21, annex), 'PUT', 'SupervisionContractChanges/Annexes/Update/21', annex);
    sends(annexes.remove(21), 'DELETE', 'SupervisionContractChanges/Annexes/Delete/21');

    const warnings = TestBed.inject(SupervisionWarningsService);
    sends(warnings.list({ contractorId: 9 }), 'GET', 'SupervisionWarnings/GetAll?contractorId=9');
    sends(warnings.get(22), 'GET', 'SupervisionWarnings/Get/22');
    sends(warnings.remove(22), 'DELETE', 'SupervisionWarnings/Delete/22');
  });

  it('tenders: request, announcement, steps, and what follows the award', () => {
    const s = TestBed.inject(SupervisionTendersService);
    const body = { projectId: 7, title: 'كهرباء' } as SupervisionTenderInput;
    const version = { rowVersion: 'v1' };
    sends(
      s.list({ projectId: 7, active: true }),
      'GET',
      'SupervisionTenders/GetAll?projectId=7&active=true',
    );
    sends(s.get(3), 'GET', 'SupervisionTenders/Get/3');
    sends(s.defaults(7, 2), 'GET', 'SupervisionTenders/Defaults?projectId=7&path=2');
    sends(s.create(body), 'POST', 'SupervisionTenders/Create', body);
    sends(s.update(3, body), 'PUT', 'SupervisionTenders/Update/3', body);
    sends(s.remove(3), 'DELETE', 'SupervisionTenders/Delete/3');
    for (const step of ['Approve', 'StartOpening', 'OpenFinancial'] as const)
      sends(s.step(3, step, 'v1'), 'PUT', `SupervisionTenders/${step}/3`, version);
    for (const action of ['ReturnToDraft', 'Fail', 'Cancel', 'WinnerWithdrew'] as const)
      sends(s.withReason(3, action, reason), 'PUT', `SupervisionTenders/${action}/3`, reason);
    const announce = { opensAt: '2026-12-29T09:00', closesAt: '2027-01-20T14:00' };
    sends(s.announce(3, announce), 'PUT', 'SupervisionTenders/Announce/3', announce);
    const extend = { closesAt: '2027-01-25T14:00', reason: 'طلب المقاولين' };
    sends(s.extend(3, extend), 'PUT', 'SupervisionTenders/Extend/3', extend);
    sends(s.secretValue(3, { value: null }), 'PUT', 'SupervisionTenders/SecretValue/3', {
      value: null,
    });
    sends(s.retender(3, 'v1'), 'POST', 'SupervisionTenders/Retender/3', version);
    sends(s.createContract(3, 'v1'), 'POST', 'SupervisionTenders/CreateContract/3', {
      ...version,
      usdToSypRate: null,
    });
    s.exportItems(3).subscribe();
    http.expectOne('/api/SupervisionTenders/ExportItems/3').flush(new Blob());
  });

  it('bids: receipt, evaluation and prices', () => {
    const s = TestBed.inject(SupervisionBidsService);
    const body = { tenderId: 3, contractorId: 4 };
    sends(s.get(8), 'GET', 'SupervisionBids/Get/8');
    sends(s.create(body), 'POST', 'SupervisionBids/Create', body);
    sends(s.update(8, body), 'PUT', 'SupervisionBids/Update/8', body);
    sends(s.remove(8), 'DELETE', 'SupervisionBids/Delete/8');
    sends(s.withdraw(8, { withdraw: false }), 'PUT', 'SupervisionBids/Withdraw/8');
    sends(s.evaluate(8, 'Documents', { scores: [] }), 'PUT', 'SupervisionBids/EvaluateDocuments/8');
    sends(s.evaluate(8, 'Technical', { scores: [] }), 'PUT', 'SupervisionBids/EvaluateTechnical/8');
    sends(s.price(8, { price: 900 }), 'PUT', 'SupervisionBids/Price/8', { price: 900 });
    sends(
      s.importPrices(8, new File(['x'], 'p.xlsx'), true),
      'POST',
      'SupervisionBids/ImportPrices/8?dryRun=true',
    );
  });

  it('opening sessions, awards, complaints and the checklist before signing', () => {
    const kinds = [
      [SupervisionTenderSessionsService, 'SupervisionTenderSessions'],
      [SupervisionTenderAwardsService, 'SupervisionTenderAwards'],
    ] as const;
    for (const [type, base] of kinds) {
      const s = TestBed.inject<SupervisionKindService<unknown, object>>(type);
      sends(s.get(62), 'GET', `${base}/Get/62`);
      sends(s.create({ tenderId: 3 }), 'POST', `${base}/Create`, { tenderId: 3 });
      sends(s.update(62, { tenderId: 3 }), 'PUT', `${base}/Update/62`, { tenderId: 3 });
      sends(s.remove(62), 'DELETE', `${base}/Delete/62`);
    }
    const c = TestBed.inject(SupervisionComplaintsService);
    const complaint = { tenderId: 3, contractorId: 4, filedAt: '2026-12-28', text: 'اعتراض' };
    sends(
      c.list({ tenderId: 3, decision: 1 }),
      'GET',
      'SupervisionComplaints/GetAll?tenderId=3&decision=1',
    );
    sends(c.create(complaint), 'POST', 'SupervisionComplaints/Create', complaint);
    sends(c.update(5, complaint), 'PUT', 'SupervisionComplaints/Update/5', complaint);
    const decision = { decision: 3, note: 'لا سند له', decidedAt: '2026-12-29' };
    sends(c.decide(5, decision), 'PUT', 'SupervisionComplaints/Decide/5', decision);
    sends(c.remove(5), 'DELETE', 'SupervisionComplaints/Delete/5');

    const contracts = TestBed.inject(SupervisionContractsService);
    sends(contracts.checklist(4), 'GET', 'SupervisionContracts/Checklist/4');
    const answers = { answers: [{ itemId: 1, isAvailable: true }], rowVersion: 'v1' };
    sends(contracts.saveChecklist(4, answers), 'PUT', 'SupervisionContracts/Checklist/4', answers);
  });

  it('monitoring: the dashboard, what waits, and the indicators of a period', () => {
    const s = TestBed.inject(SupervisionMonitoringService);
    const base = 'SupervisionDashboards';
    sends(s.contracting({ branchId: null, days: 60 }), 'GET', `${base}/Contracting?days=60`);
    sends(
      s.waiting({ step: 14, lateOnly: true, page: 1, pageSize: 20 }),
      'GET',
      `${base}/Waiting?step=14&lateOnly=true&page=1&pageSize=20`,
    );
    sends(
      s.indicators({ from: '2026-12-01', to: '2026-12-31', requestingParty: 'مديرية التربية' }),
      'GET',
      `${base}/Indicators?from=2026-12-01&to=2026-12-31&requestingParty=مديرية+التربية`,
    );
    sends(s.requestingParties(6), 'GET', `${base}/RequestingParties?branchId=6`);
  });

  it('visits, their paper sheet and results, and the findings register', () => {
    const s = TestBed.inject(SupervisionVisitsService);
    sends(s.list({ state: 2 }), 'GET', 'SupervisionVisits/GetAll?state=2');
    sends(s.get(41), 'GET', 'SupervisionVisits/Get/41');
    sends(s.sheet(41), 'GET', 'SupervisionVisits/Sheet/41');
    sends(
      s.saveResults(41, { visitedAt: '2026-12-28T10:00' }),
      'PUT',
      'SupervisionVisits/Results/41',
    );
    sends(s.cancel(41, reason), 'PUT', 'SupervisionVisits/Cancel/41', reason);
    sends(s.remove(41), 'DELETE', 'SupervisionVisits/Delete/41');
    sends(
      s.findings({ contractId: 4, overdue: true }),
      'GET',
      'SupervisionFindings/GetAll?contractId=4&overdue=true',
    );
    sends(s.finding(88), 'GET', 'SupervisionFindings/Get/88');
  });

  it('quantity and material reports', () => {
    const s = TestBed.inject(SupervisionReportsService);
    const file = new File(['x'], 'q.xlsx');
    sends(s.quantities({ contractId: 4 }), 'GET', 'SupervisionQuantityReports/GetAll?contractId=4');
    sends(s.quantity(50, true), 'GET', 'SupervisionQuantityReports/Get/50?allItems=true');
    sends(s.quantity(50), 'GET', 'SupervisionQuantityReports/Get/50');
    sends(s.quantitySummary(4), 'GET', 'SupervisionQuantityReports/Summary/4');
    sends(
      s.importQuantities(50, file, true),
      'POST',
      'SupervisionQuantityReports/ImportLines/50?dryRun=true',
    );
    sends(s.removeQuantity(50), 'DELETE', 'SupervisionQuantityReports/Delete/50');
    sends(s.materials({ contractId: 4 }), 'GET', 'SupervisionMaterialReports/GetAll?contractId=4');
    sends(s.material(60), 'GET', 'SupervisionMaterialReports/Get/60');
    sends(
      s.importMaterials(60, file, false),
      'POST',
      'SupervisionMaterialReports/ImportLines/60?dryRun=false',
    );
    sends(s.removeMaterial(60), 'DELETE', 'SupervisionMaterialReports/Delete/60');
  });

  it('attachments keep their finding link, and logs are paged', () => {
    const s = TestBed.inject(SupervisionRecordsService);
    sends(
      s.attachments(SupervisionOwner.Document, 41),
      'GET',
      'SupervisionAttachments/ByOwner?ownerType=9&ownerId=41',
    );
    s.upload(SupervisionOwner.Document, 41, new File(['x'], 'p.jpg'), {
      kind: 2,
      findingId: 88,
    }).subscribe();
    http
      .expectOne('/api/SupervisionAttachments/Upload?ownerType=9&ownerId=41&kind=2&findingId=88')
      .flush({});
    const edit = { kind: 2, caption: null, findingId: 88 };
    sends(s.updateAttachment(5, edit), 'PUT', 'SupervisionAttachments/Update/5', edit);
    sends(s.removeAttachment(5), 'DELETE', 'SupervisionAttachments/Delete/5');
    sends(s.projectLog(7, 2, 20), 'GET', 'SupervisionActivityLogs/ByProject/7?page=2&pageSize=20');
    sends(
      s.contractorLog(4, 1, 20),
      'GET',
      'SupervisionActivityLogs/ByContractor/4?page=1&pageSize=20',
    );
  });

  it('reads the fixed lists once, only for those who may read them', () => {
    const s = TestBed.inject(SupervisionLookupsService);
    allowed = false;
    expect(s.enum('currency')()).toEqual([]);
    http.expectNone('/api/SupervisionLookups/Enums');

    allowed = true;
    const currency = s.enum('currency');
    const kinds = s.enum('contractorKind');
    http
      .expectOne('/api/SupervisionLookups/Enums')
      .flush({ currency: [{ value: 1, name: 'دولار أمريكي' }], contractorKind: [] });
    expect(currency()).toEqual([{ value: 1, name: 'دولار أمريكي' }]);
    expect(kinds()).toEqual([]);

    sends(s.employees(5), 'GET', 'SupervisionLookups/Employees?branchId=5');
    sends(
      s.executingBranches({ activeOnly: true }),
      'GET',
      'SupervisionExecutingBranches/GetAll?activeOnly=true',
    );
  });
});
