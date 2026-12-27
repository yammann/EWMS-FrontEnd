import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '@env/environment';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { StreamDownloadResult, streamDownload } from '@core/utils/stream-download';
import { PagedResult } from '@core/models/paged-result.model';
import { allPages } from '../utils/all-pages';
import { query } from '@core/http/query';
import {
  ProjectStage,
  StageTask,
  StageTaskInput,
  StageTaskProgressInput,
  StudyActivityLog,
  StudyEndDateInput,
  StudyProject,
  StudyProjectArchive,
  StudyProjectFilter,
  StudyProjectInput,
  StudyProjectReopenInput,
  StudyQualityReport,
  StudyScheduleFile,
  StudyScheduleFileKind,
  StudyScheduleTimeline,
  StudyStageInput,
} from './studies.models';

/** مهام المشروع كلها (حد الخادم 2000): total العدد الكلي، وtruncated = قُطع الرد فالمعروض بعضها */
export interface ProjectTasks {
  tasks: StageTask[];
  total: number;
  truncated: boolean;
}

/**
 * مشاريع الدراسات: المشروع يُنشئه الخادم عند اعتماد أمر البدء، وفريقه أقسام مشاركة لكل منها أعضاء يعيّنهم رئيس القسم،
 * ومراحله متتابعة (تُغلق بالترتيب)، ومهام كل مرحلة لقسم مشارك أو مكتب منه أو عضو في الفريق.
 * نسب الإنجاز يحسبها الخادم من الأوزان؛ عمليات الفريق تعيد تفاصيل المشروع كاملة.
 */
@Injectable({ providedIn: 'root' })
export class StudyProjectsService {
  private api = inject(ApiService);
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  // ─────────── المشروع ───────────
  list(filter: StudyProjectFilter = {}) {
    return this.api.get<PagedResult<StudyProject>>('/StudyProjects/GetAll' + query(filter));
  }
  get(id: number) {
    return this.api.get<StudyProject>(`/StudyProjects/Get/${id}`);
  }
  /** إنشاء يدوي لأمر بدء معتمد بلا مشروع (canCreateProject): الأصل أن يُنشأ تلقائياً عند اعتماد الأمر */
  create(body: StudyProjectInput) {
    return this.api.post<StudyProject>('/StudyProjects/Create', body);
  }
  update(id: number, body: StudyProjectInput) {
    return this.api.put<StudyProject>(`/StudyProjects/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`/StudyProjects/Delete/${id}`);
  }
  cancel(id: number, reason: string) {
    return this.api.put<StudyProject>(`/StudyProjects/Cancel/${id}`, { reason: reason.trim() });
  }
  reactivate(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/Reactivate/${id}`, {});
  }
  /** إعادة فتح مشروع مسلَّم كإصدار جديد (ReopenStudyProject): يعود إلى عمل الأقسام ومراحله السابقة مغلقة */
  reopen(id: number, body: StudyProjectReopenInput) {
    return this.api.put<StudyProject>(`/StudyProjects/Reopen/${id}`, body);
  }
  /** تعديل تاريخ نهاية المشروع بسبب يُحفظ في سجل التعديلات */
  changeProjectEndDate(id: number, body: StudyEndDateInput) {
    return this.api.put<StudyProject>(`/StudyProjects/EndDate/${id}`, body);
  }

  // ─────────── خطوة ضبط الجودة الإلزامية ───────────
  /** بعد إغلاق كل مراحل العمل: يحيله من يديرها إلى ضبط الجودة (EditStudyProject) */
  referToQuality(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/ReferToQuality/${id}`, {});
  }
  /** قسم ضبط الجودة يعتمد خطوته بتوقيعه بعد إغلاق مراحله (SignStudyAsQualityControl) */
  approveQuality(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/QualityApprove/${id}`, {});
  }
  /** قسم ضبط الجودة يعيد المشروع إلى الأقسام بسبب إلزامي (حتى 1000 حرف) */
  returnFromQuality(id: number, reason: string) {
    return this.api.put<StudyProject>(`/StudyProjects/QualityReturn/${id}`, {
      reason: reason.trim(),
    });
  }
  /** رئيس الفرع يوقّع اعتماد ضبط الجودة فينتقل المشروع إلى الجدول الزمني لتنفيذ المشروع (SignStudyAsBranchHead) — 2026-12-12 */
  approveQualityAsBranchHead(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/QualityBranchHead/${id}/Approve`, {});
  }
  /** رئيس الفرع يعيد الاعتماد إلى ضبط الجودة بسبب إلزامي (حتى 1000 حرف): يُمسح اعتماد الجودة */
  returnQualityAsBranchHead(id: number, reason: string) {
    return this.api.put<StudyProject>(`/StudyProjects/QualityBranchHead/${id}/Return`, {
      reason: reason.trim(),
    });
  }
  /**
   * تقرير ضبط الجودة (PDF) لمهمة «رفع تقرير ضبط الجودة» الإلزامية: يرفعه المكلَّف أو يستبدله فتكتمل المهمة.
   * أحداث HTTP لشريط التقدّم، وآخرها المهمة بعد الرفع.
   */
  uploadQualityReport(taskId: number, file: File): Observable<HttpEvent<StageTask>> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<StageTask>(
      `${environment.apiUrl}/StudyTasks/QualityReport/${taskId}`,
      form,
      { reportProgress: true, observe: 'events' },
    );
  }
  /** ملف التقرير للمعاينة والطباعة (Blob عبر معترض رمز الدخول) */
  qualityReportBlob(reportId: number) {
    return this.api.getBlob(`/StudyProjects/QualityReport/${reportId}`);
  }
  /** تنزيل التقرير تدفقاً */
  downloadQualityReport(
    report: StudyQualityReport,
    onProgress?: (received: number, total: number | null) => void,
  ): Promise<StreamDownloadResult> {
    return streamDownload(
      `${environment.apiUrl}/StudyProjects/QualityReport/${report.id}?download=true`,
      {
        fileName: report.fileName,
        token: this.auth.getToken(),
        onProgress,
      },
    );
  }

  // ─────────── الجدول الزمني لتنفيذ المشروع (خطوة إلزامية بعد اعتماد ضبط الجودة) ───────────
  /**
   * يرفع ملف PDF (kind 1) أو XML من Primavera P6 أو MS Project (kind 2) ويستبدل السابق من نوعه؛ أحداث HTTP لشريط التقدّم، وآخرها تفاصيل المشروع.
   * النوع في العنوان كي يفحص الخادم الصلاحية والحالة قبل استقبال الملف.
   */
  uploadSchedule(
    id: number,
    kind: StudyScheduleFileKind,
    file: File,
  ): Observable<HttpEvent<StudyProject>> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<StudyProject>(
      `${environment.apiUrl}/StudyProjects/Schedule/${id}/Upload` + query({ kind }),
      form,
      { reportProgress: true, observe: 'events' },
    );
  }
  /** تأكيد رفع المخطط بعد رفع الملفين PDF وXML: ينتقل المشروع إلى الخطوة 4 وتبدأ تواقيع اعتماده من أولها */
  submitSchedule(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/Schedule/${id}/Submit`, {});
  }
  /** الموقّع الذي حان دوره يوافق على سطره (اكتمال السطور = اعتماد المخطط فيُشعَر مكتب الطباعة والأرشفة) */
  approveSchedule(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/Schedule/${id}/Approve`, {});
  }
  /** الموقّع الذي حان دوره يرفض سطره بسبب إلزامي (حتى 1000 حرف): يعود المشروع إلى الخطوة 3 */
  returnSchedule(id: number, reason: string) {
    return this.api.put<StudyProject>(`/StudyProjects/Schedule/${id}/Return`, {
      reason: reason.trim(),
    });
  }
  /** مهام المخطط مقروءة من ملف XML للعرض التفاعلي */
  scheduleTimeline(id: number) {
    return this.api.get<StudyScheduleTimeline>(`/StudyProjects/Schedule/${id}/Timeline`);
  }
  /** ملف PDF للمعاينة داخل الصفحة (Blob عبر معترض رمز الدخول) */
  schedulePdf(id: number) {
    return this.api.getBlob(`/StudyProjects/Schedule/${id}/File?kind=1`);
  }
  /** تنزيل أحد الملفين تدفقاً */
  downloadScheduleFile(
    projectId: number,
    file: StudyScheduleFile,
    onProgress?: (received: number, total: number | null) => void,
  ): Promise<StreamDownloadResult> {
    return streamDownload(
      `${environment.apiUrl}/StudyProjects/Schedule/${projectId}/File?kind=${file.kind}&download=true`,
      {
        fileName: file.fileName,
        token: this.auth.getToken(),
        onProgress,
      },
    );
  }

  // ─────────── الطباعة والأرشفة ثم تأكيد التسليم (حلّا محلّ طلب اعتماد الإنجاز) ───────────
  /** مخططات المشروع كلها بملفاتها للطباعة أو التنزيل (لمن يرى المخططات ولمكتب الطباعة والأرشفة، وإلا 403) */
  archive(id: number) {
    return this.api.get<StudyProjectArchive>(`/StudyProjects/Archive/${id}`);
  }
  /** «تمّت الطباعة والأرشفة» (الخطوة 4 ← 5): تُقفل المخططات ويُشعَر من يؤكد التسليم؛ يعيد الصفحة محدَّثة */
  confirmArchive(id: number) {
    return this.api.put<StudyProjectArchive>(`/StudyProjects/Archive/${id}/Confirm`, {});
  }
  /** تأكيد التسليم (الديوان أو التنسيق والارتباط، ConfirmStudyProjectHandover، الخطوة 5): يكتمل المشروع؛ بلا رفض */
  confirmHandover(id: number) {
    return this.api.put<StudyProject>(`/StudyProjects/Handover/${id}/Confirm`, {});
  }

  /** السجل مُرقَّم في الخادم (100 للصفحة): تُجمع صفحاته لتبقى التصفية في الواجهة كما كانت */
  activityLog(id: number) {
    return allPages((page) =>
      this.api.get<PagedResult<StudyActivityLog>>(
        `/StudyProjects/ActivityLog/${id}?page=${page}&pageSize=100`,
      ),
    );
  }

  // ─────────── الفريق ───────────
  addDepartment(projectId: number, departmentId: number) {
    return this.api.post<StudyProject>(`/StudyProjects/Departments/${projectId}`, { departmentId });
  }
  removeDepartment(projectDepartmentId: number) {
    return this.api.delete<StudyProject>(`/StudyProjects/Departments/${projectDepartmentId}`);
  }
  addMember(projectDepartmentId: number, userId: number, roleTitle?: string | null) {
    return this.api.post<StudyProject>(`/StudyProjects/Members/${projectDepartmentId}`, {
      userId,
      roleTitle: roleTitle?.trim() || null,
    });
  }
  removeMember(projectDepartmentId: number, userId: number) {
    return this.api.delete<StudyProject>(`/StudyProjects/Members/${projectDepartmentId}/${userId}`);
  }

  // ─────────── المراحل ───────────
  stages(projectId: number) {
    return this.api.get<ProjectStage[]>(`/StudyStages/ByProject/${projectId}`);
  }
  createStage(body: StudyStageInput) {
    return this.api.post<ProjectStage>('/StudyStages/Create', body);
  }
  updateStage(id: number, body: StudyStageInput) {
    return this.api.put<ProjectStage>(`/StudyStages/Update/${id}`, body);
  }
  removeStage(id: number) {
    return this.api.delete<{ message: string }>(`/StudyStages/Delete/${id}`);
  }
  /** ترتيب جديد: كل مراحل المشروع بالترتيب المطلوب */
  reorderStages(projectId: number, stageIds: number[]) {
    return this.api.put<ProjectStage[]>(`/StudyStages/Reorder/${projectId}`, { stageIds });
  }
  closeStage(id: number) {
    return this.api.put<ProjectStage>(`/StudyStages/Close/${id}`, {});
  }
  reopenStage(id: number) {
    return this.api.put<ProjectStage>(`/StudyStages/Reopen/${id}`, {});
  }
  changeStageEndDate(id: number, body: StudyEndDateInput) {
    return this.api.put<ProjectStage>(`/StudyStages/EndDate/${id}`, body);
  }

  // ─────────── المهام ───────────
  tasks(stageId: number) {
    return this.api.get<StageTask[]>(`/StudyTasks/ByStage/${stageId}`);
  }
  /** كل مهام المشروع في طلب واحد (لمخطط Gantt): بترتيب المرحلة ثم البدء المخطط، والأعلام كما في ByStage */
  projectTasks(projectId: number): Observable<ProjectTasks> {
    return this.api.getResponse<StageTask[]>(`/StudyTasks/ByProject/${projectId}`).pipe(
      map((r) => {
        const tasks = r.body ?? [];
        // الخادم يقطع الرد عند 2000 مهمة ويكشف ذلك بترويستين: العدد الكلي وهل قُطع
        return {
          tasks,
          total: Number(r.headers.get('X-Total-Count')) || tasks.length,
          truncated: r.headers.get('X-Truncated') === 'true',
        };
      }),
    );
  }
  task(id: number) {
    return this.api.get<StageTask>(`/StudyTasks/Get/${id}`);
  }
  /** مهامي: المسندة إليّ أو إلى مكتبي أو قسمي */
  myTasks(openOnly = true, page = 1, pageSize = 20) {
    return this.api.get<PagedResult<StageTask>>(
      '/StudyTasks/My' + query({ openOnly, page, pageSize }),
    );
  }
  createTask(body: StageTaskInput) {
    return this.api.post<StageTask>('/StudyTasks/Create', body);
  }
  updateTask(id: number, body: StageTaskInput) {
    return this.api.put<StageTask>(`/StudyTasks/Update/${id}`, body);
  }
  removeTask(id: number) {
    return this.api.delete<{ message: string }>(`/StudyTasks/Delete/${id}`);
  }
  changeTaskEndDate(id: number, body: StudyEndDateInput) {
    return this.api.put<StageTask>(`/StudyTasks/EndDate/${id}`, body);
  }
  updateProgress(id: number, body: StageTaskProgressInput) {
    return this.api.put<StageTask>(`/StudyTasks/Progress/${id}`, body);
  }
}
