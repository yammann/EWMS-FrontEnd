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
import { SupervisionContractorsService } from './supervision-contractors.service';
import { SupervisionContractsService } from './supervision-contracts.service';
import { SupervisionDocumentsService } from './supervision-documents.service';
import { SupervisionKindService } from './supervision-kind.service';
import { SupervisionLookupsService } from './supervision-lookups.service';
import { SupervisionProjectsService } from './supervision-projects.service';
import { SupervisionRecordsService } from './supervision-records.service';
import { SupervisionReportsService } from './supervision-reports.service';
import { SupervisionSettingsService } from './supervision-settings.service';
import { SupervisionVisitsService } from './supervision-visits.service';
import { SupervisionContractInput, SupervisionOwner } from './supervision.models';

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
        justifiedDays: 45,
        statementsTotal: null,
        delayTo: null,
      }),
      'GET',
      'SupervisionPenalties/Calculate?contractId=4&justifiedDays=45',
    );
    sends(
      TestBed.inject(SupervisionEvaluationsService).criteria(),
      'GET',
      'SupervisionEvaluations/Criteria',
    );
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
