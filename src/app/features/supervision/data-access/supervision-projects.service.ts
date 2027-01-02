import { Injectable, inject } from '@angular/core';
import { environment } from '@env/environment';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { StreamDownloadOptions, streamDownload } from '@core/utils/stream-download';
import { StudyScheduleTimeline } from '@features/studies';
import {
  SupervisionProject,
  SupervisionProjectFilter,
  SupervisionProjectInput,
  SupervisionProjectOption,
  SupervisionProjectStatusInput,
  SupervisionReadyStudy,
  SupervisionReadyStudyFilter,
  SupervisionStudyPackage,
} from './supervision.models';

const BASE = '/SupervisionProjects';

/** ملف من ملف الدراسة: مخطط بمعرّف مرفقه، ملف الجدول الزمني (1 PDF، 2 XML)، أو تقرير ضبط الجودة */
export type StudyPackageFile = { drawing: number } | { schedule: number } | { qualityReport: true };

/** مشاريع الإشراف، والدراسات المسلَّمة الجاهزة لفتح مشروع، وملف الدراسة للقراءة من مسارات المشروع لا من مسارات الدراسات */
@Injectable({ providedIn: 'root' })
export class SupervisionProjectsService {
  private api = inject(ApiService);
  private auth = inject(AuthService);

  readyStudies(filter: SupervisionReadyStudyFilter = {}) {
    return this.api.get<PagedResult<SupervisionReadyStudy>>(`${BASE}/ReadyStudies` + query(filter));
  }
  list(filter: SupervisionProjectFilter = {}) {
    return this.api.get<PagedResult<SupervisionProject>>(`${BASE}/GetAll` + query(filter));
  }
  /** لكل قائمة اختيار مشروع: يفتحه من لا يرى صفحة المشاريع أيضاً */
  options(search: string | null = null, branchId: number | null = null) {
    return this.api.get<SupervisionProjectOption[]>(
      `${BASE}/Options` + query({ search, branchId }),
    );
  }
  get(id: number) {
    return this.api.get<SupervisionProject>(`${BASE}/Get/${id}`);
  }
  create(body: SupervisionProjectInput) {
    return this.api.post<SupervisionProject>(`${BASE}/Create`, body);
  }
  update(id: number, body: SupervisionProjectInput) {
    return this.api.put<SupervisionProject>(`${BASE}/Update/${id}`, body);
  }
  changeStatus(id: number, body: SupervisionProjectStatusInput) {
    return this.api.put<SupervisionProject>(`${BASE}/Status/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BASE}/Delete/${id}`);
  }

  // ─────────── ملف الدراسة ───────────
  study(id: number) {
    return this.api.get<SupervisionStudyPackage>(`${BASE}/Study/${id}`);
  }
  studyTimeline(id: number) {
    return this.api.get<StudyScheduleTimeline>(`${BASE}/Study/${id}/Timeline`);
  }
  studyFileBlob(id: number, file: StudyPackageFile) {
    return this.api.getBlob(this.studyFilePath(id, file, false));
  }
  downloadStudyFile(
    id: number,
    file: StudyPackageFile,
    options: Omit<StreamDownloadOptions, 'token'>,
  ) {
    return streamDownload(environment.apiUrl + this.studyFilePath(id, file, true), {
      ...options,
      token: this.auth.getToken(),
    });
  }

  private studyFilePath(id: number, file: StudyPackageFile, download: boolean) {
    const flag = { download: download || null };
    const base = `${BASE}/Study/${id}`;
    if ('drawing' in file) return `${base}/DrawingFile/${file.drawing}` + query(flag);
    if ('schedule' in file) return `${base}/ScheduleFile` + query({ kind: file.schedule, ...flag });
    return `${base}/QualityReport` + query(flag);
  }
}
