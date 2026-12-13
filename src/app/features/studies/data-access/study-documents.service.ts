import { Injectable, Signal, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { PagedResult } from '@core/models/paged-result.model';
import { allPages } from '../utils/all-pages';
import { StudyChainMemory } from './study-chain-memory';
import { query } from '@core/http/query';
import {
  STUDY_DOCUMENT_ROUTES,
  StudyActivityLog,
  StudyChain,
  StudyDocumentFilter,
  StudyDocumentKind,
  StudyDocumentKinds,
  StudyRequest,
  StudyResponse,
  StudyResponsePlanningInput,
  StudyResponsePlanningOfficeDaysInput,
} from './studies.models';

type Item<K extends StudyDocumentKind> = StudyDocumentKinds[K]['item'];
type Input<K extends StudyDocumentKind> = StudyDocumentKinds[K]['input'];

/**
 * مستندات الدراسة الأربعة (الطلب، التكليف، الرد، أمر البدء) بواجهة واحدة: نفس المسارات لكل نوع.
 * الإنشاء يحمل رقم المستند السابق المعتمد، والحذف للمسودة فقط، والمعتمد يُلغى بسبب (يبقى للأرشيف).
 * Submit يرسل للتوقيع بالترتيب (الطلب يُعتمد فوراً لأنه بلا موقّعين).
 */
@Injectable({ providedIn: 'root' })
export class StudyDocumentsService {
  private api = inject(ApiService);
  private chainMemory = inject(StudyChainMemory);

  private base(kind: StudyDocumentKind) {
    return '/' + STUDY_DOCUMENT_ROUTES[kind];
  }

  list<K extends StudyDocumentKind>(
    kind: K,
    filter: StudyDocumentFilter = {},
  ): Observable<PagedResult<Item<K>>> {
    return this.api.get<PagedResult<Item<K>>>(`${this.base(kind)}/GetAll` + query(filter));
  }
  get<K extends StudyDocumentKind>(kind: K, id: number): Observable<Item<K>> {
    return this.api.get<Item<K>>(`${this.base(kind)}/Get/${id}`);
  }
  create<K extends StudyDocumentKind>(kind: K, body: Input<K>): Observable<Item<K>> {
    return this.api.post<Item<K>>(`${this.base(kind)}/Create`, body);
  }
  update<K extends StudyDocumentKind>(kind: K, id: number, body: Input<K>): Observable<Item<K>> {
    return this.api.put<Item<K>>(`${this.base(kind)}/Update/${id}`, body);
  }
  remove(kind: StudyDocumentKind, id: number) {
    return this.api.delete<{ message: string }>(`${this.base(kind)}/Delete/${id}`);
  }
  submit<K extends StudyDocumentKind>(kind: K, id: number): Observable<Item<K>> {
    return this.api.put<Item<K>>(`${this.base(kind)}/Submit/${id}`, {});
  }

  /** assignmentId: معاينة كود مسودة قائمة بعد تغيير تاريخها */
  previewProjectCode(
    requestId: number,
    assignmentDate: string,
    adminArchiveNumber: string,
    assignmentId?: number,
  ) {
    return this.api.get<{ projectCode: string }>(
      `/StudyAssignments/ProjectCode/${requestId}` +
        query({ assignmentDate, adminArchiveNumber, assignmentId }),
    );
  }
  cancel<K extends StudyDocumentKind>(kind: K, id: number, reason: string): Observable<Item<K>> {
    return this.api.put<Item<K>>(`${this.base(kind)}/Cancel/${id}`, { reason: reason.trim() });
  }

  /** الرقم الرسمي لطلب شفهي: يحل محل XXX في الطلب وفي كود التكليف والمشروع، ما لم يُلغَ الطلب */
  setOfficialNumber(
    id: number,
    requestNumber: string,
    rowVersion: string,
  ): Observable<StudyRequest> {
    return this.api.put<StudyRequest>(`/StudyRequests/OfficialNumber/${id}`, {
      requestNumber: requestNumber.trim(),
      rowVersion,
    });
  }

  /** جزء التخطيط وإدارة المشاريع من الرد: يحفظه من يملك EditStudyResponsePlanning بعد توقيع القسم المتابع وقبل توقيع التخطيط */
  updateResponsePlanning(id: number, body: StudyResponsePlanningInput): Observable<StudyResponse> {
    return this.api.put<StudyResponse>(`/StudyResponses/UpdatePlanning/${id}`, body);
  }

  /** مدة مكتب التخطيط في الرد: يحفظها من يملك SetStudyPlanningOfficeDuration في نافذة جزء التخطيط (علم canEditPlanningOfficeDays) */
  updateResponsePlanningOfficeDays(
    id: number,
    body: StudyResponsePlanningOfficeDaysInput,
  ): Observable<StudyResponse> {
    return this.api.put<StudyResponse>(`/StudyResponses/PlanningOfficeDays/${id}`, body);
  }

  /**
   * رقم الرد RSP لسلسلة: بيانات السلسلة من الخادم لا تحمله فيُجلب من الرد نفسه.
   * من لا يملك عرض الردود (أو لا رد بعد) يحصل على null فتعرض الواجهة اسم الخطوة.
   */
  responseNumberOf(chain: StudyChain | null | undefined): Observable<string | null> {
    if (!chain?.responseId) return of(null);
    const id = chain.responseId,
      known = this.chainMemory.responseNumber(id);
    if (known) return of(known);
    return this.get('responses', id).pipe(
      map((r) => r.responseNumber || null),
      tap((n) => {
        if (n) this.chainMemory.rememberResponseNumber(id, n);
      }),
      catchError(() => of(null)),
    );
  }

  /** سجل الدراسة كلها (من الطلب حتى المشروع)، الأحدث أولاً. مُرقَّم في الخادم (100 للصفحة) فتُجمع صفحاته */
  activityLog(requestId: number) {
    return allPages((page) =>
      this.api.get<PagedResult<StudyActivityLog>>(
        `/StudyActivityLogs/ByRequest/${requestId}?page=${page}&pageSize=100`,
      ),
    );
  }
}

/**
 * رقم إشعار الرد لسلسلة تتغيّر (صفحات المستند والمشروع): إشارة تتبع السلسلة، وكل سلسلة جديدة تلغي طلب السابقة
 * فلا يصل رقم سلسلة أخرى متأخراً (كان effect يشترك بلا إلغاء في أربع صفحات). يُستدعى في سياق الحقن (حقل في المكوّن).
 */
export function responseNumberSignal(
  chain: () => StudyChain | null | undefined,
): Signal<string | null> {
  const service = inject(StudyDocumentsService);
  return toSignal(
    toObservable(computed(chain)).pipe(switchMap((c) => service.responseNumberOf(c))),
    { initialValue: null },
  );
}
