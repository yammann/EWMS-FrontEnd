import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { PagedResult } from '@core/models/paged-result.model';
import { allPages } from '../utils/all-pages';
import { query } from '@core/http/query';
import {
  ProjectStage, StageTask, StageTaskInput, StageTaskProgressInput, StudyActivityLog,
  StudyProject, StudyProjectFilter, StudyProjectInput, StudyStageInput
} from './studies.models';

/** مهام المشروع كلها (حد الخادم 2000): total العدد الكلي، وtruncated = قُطع الرد فالمعروض بعضها */
export interface ProjectTasks { tasks: StageTask[]; total: number; truncated: boolean; }

/**
 * مشاريع الدراسات: المشروع يُنشأ من أمر بدء معتمد، وفريقه أقسام مشاركة لكل منها أعضاء يعيّنهم رئيس القسم،
 * ومراحله متتابعة (تُغلق بالترتيب)، ومهام كل مرحلة لقسم مشارك أو مكتب منه أو عضو في الفريق.
 * نسب الإنجاز يحسبها الخادم من الأوزان؛ عمليات الفريق تعيد تفاصيل المشروع كاملة.
 */
@Injectable({ providedIn: 'root' })
export class StudyProjectsService {
  private api = inject(ApiService);

  // ─────────── المشروع ───────────
  list(filter: StudyProjectFilter = {}) { return this.api.get<PagedResult<StudyProject>>('/StudyProjects/GetAll' + query(filter)); }
  get(id: number) { return this.api.get<StudyProject>(`/StudyProjects/Get/${id}`); }
  create(body: StudyProjectInput) { return this.api.post<StudyProject>('/StudyProjects/Create', body); }
  update(id: number, body: StudyProjectInput) { return this.api.put<StudyProject>(`/StudyProjects/Update/${id}`, body); }
  remove(id: number) { return this.api.delete<{ message: string }>(`/StudyProjects/Delete/${id}`); }
  cancel(id: number, reason: string) { return this.api.put<StudyProject>(`/StudyProjects/Cancel/${id}`, { reason: reason.trim() }); }
  reactivate(id: number) { return this.api.put<StudyProject>(`/StudyProjects/Reactivate/${id}`, {}); }
  /** بعد اعتماد ضبط الجودة: يُرسل الإنجاز للتوقيع (المركزية: إدارة المشاريع ثم رئيس الفرع؛ الجغرافي: التنسيق ثم رئيس الفرع) */
  requestCompletion(id: number) { return this.api.put<StudyProject>(`/StudyProjects/RequestCompletion/${id}`, {}); }

  // ─────────── خطوة ضبط الجودة الإلزامية ───────────
  /** بعد إغلاق كل مراحل العمل: يحيله من يديرها إلى ضبط الجودة (EditStudyProject) */
  referToQuality(id: number) { return this.api.put<StudyProject>(`/StudyProjects/ReferToQuality/${id}`, {}); }
  /** قسم ضبط الجودة يعتمد خطوته بتوقيعه بعد إغلاق مراحله (SignStudyAsQualityControl) */
  approveQuality(id: number) { return this.api.put<StudyProject>(`/StudyProjects/QualityApprove/${id}`, {}); }
  /** قسم ضبط الجودة يعيد المشروع إلى الأقسام بسبب إلزامي (حتى 1000 حرف) */
  returnFromQuality(id: number, reason: string) {
    return this.api.put<StudyProject>(`/StudyProjects/QualityReturn/${id}`, { reason: reason.trim() });
  }
  /** السجل مُرقَّم في الخادم (100 للصفحة): تُجمع صفحاته لتبقى التصفية في الواجهة كما كانت */
  activityLog(id: number) {
    return allPages(page => this.api.get<PagedResult<StudyActivityLog>>(`/StudyProjects/ActivityLog/${id}?page=${page}&pageSize=100`));
  }

  // ─────────── الفريق ───────────
  addDepartment(projectId: number, departmentId: number) {
    return this.api.post<StudyProject>(`/StudyProjects/Departments/${projectId}`, { departmentId });
  }
  removeDepartment(projectDepartmentId: number) {
    return this.api.delete<StudyProject>(`/StudyProjects/Departments/${projectDepartmentId}`);
  }
  addMember(projectDepartmentId: number, userId: number, roleTitle?: string | null) {
    return this.api.post<StudyProject>(`/StudyProjects/Members/${projectDepartmentId}`, { userId, roleTitle: roleTitle?.trim() || null });
  }
  removeMember(projectDepartmentId: number, userId: number) {
    return this.api.delete<StudyProject>(`/StudyProjects/Members/${projectDepartmentId}/${userId}`);
  }

  // ─────────── المراحل ───────────
  stages(projectId: number) { return this.api.get<ProjectStage[]>(`/StudyStages/ByProject/${projectId}`); }
  createStage(body: StudyStageInput) { return this.api.post<ProjectStage>('/StudyStages/Create', body); }
  updateStage(id: number, body: StudyStageInput) { return this.api.put<ProjectStage>(`/StudyStages/Update/${id}`, body); }
  removeStage(id: number) { return this.api.delete<{ message: string }>(`/StudyStages/Delete/${id}`); }
  /** ترتيب جديد: كل مراحل المشروع بالترتيب المطلوب */
  reorderStages(projectId: number, stageIds: number[]) {
    return this.api.put<ProjectStage[]>(`/StudyStages/Reorder/${projectId}`, { stageIds });
  }
  closeStage(id: number) { return this.api.put<ProjectStage>(`/StudyStages/Close/${id}`, {}); }
  reopenStage(id: number) { return this.api.put<ProjectStage>(`/StudyStages/Reopen/${id}`, {}); }

  // ─────────── المهام ───────────
  tasks(stageId: number) { return this.api.get<StageTask[]>(`/StudyTasks/ByStage/${stageId}`); }
  /** كل مهام المشروع في طلب واحد (لمخطط Gantt): بترتيب المرحلة ثم البدء المخطط، والأعلام كما في ByStage */
  projectTasks(projectId: number): Observable<ProjectTasks> {
    return this.api.getResponse<StageTask[]>(`/StudyTasks/ByProject/${projectId}`).pipe(map(r => {
      const tasks = r.body ?? [];
      // الخادم يقطع الرد عند 2000 مهمة ويكشف ذلك بترويستين: العدد الكلي وهل قُطع
      return { tasks, total: Number(r.headers.get('X-Total-Count')) || tasks.length, truncated: r.headers.get('X-Truncated') === 'true' };
    }));
  }
  task(id: number) { return this.api.get<StageTask>(`/StudyTasks/Get/${id}`); }
  /** مهامي: المسندة إليّ أو إلى مكتبي أو قسمي */
  myTasks(openOnly = true, page = 1, pageSize = 20) {
    return this.api.get<PagedResult<StageTask>>('/StudyTasks/My' + query({ openOnly, page, pageSize }));
  }
  createTask(body: StageTaskInput) { return this.api.post<StageTask>('/StudyTasks/Create', body); }
  updateTask(id: number, body: StageTaskInput) { return this.api.put<StageTask>(`/StudyTasks/Update/${id}`, body); }
  removeTask(id: number) { return this.api.delete<{ message: string }>(`/StudyTasks/Delete/${id}`); }
  updateProgress(id: number, body: StageTaskProgressInput) { return this.api.put<StageTask>(`/StudyTasks/Progress/${id}`, body); }
}
