import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { StudyDashboard } from './studies.models';

/** لوحة مؤشرات الدراسات (ViewStudyDashboard) — النطاق فرع المستخدم ويحسبه الباكاند */
@Injectable({ providedIn: 'root' })
export class StudyDashboardService {
  private api = inject(ApiService);
  get() {
    return this.api.get<StudyDashboard>('/Dashboard/Studies');
  }
}
