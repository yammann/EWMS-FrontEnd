import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { MyDay, TodayMessage, WorkdaySettings, WorkdaySettingsBody } from './workday.models';

/** رسائل الدوام ومواقيت الصلاة: القراءات الثلاث لأي مستخدم مسجّل، والتعديل بـ EditWorkdaySettings */
@Injectable({ providedIn: 'root' })
export class WorkdayService {
  private api = inject(ApiService);

  settings() {
    return this.api.get<WorkdaySettings>('/WorkdaySettings/Get');
  }
  updateSettings(body: WorkdaySettingsBody) {
    return this.api.put<WorkdaySettings>('/WorkdaySettings/Update', body);
  }
  myDay() {
    return this.api.get<MyDay>('/Workday/MyDay');
  }
  todayMessages() {
    return this.api.get<TodayMessage[]>('/WelcomeMessages/Today');
  }
}
