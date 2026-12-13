import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { WelcomeMessage, WelcomeMessageBody } from './welcome-message.models';

/** رسائل الدوام (كانت «الرسائل الترحيبية»): رسالة الدخول العشوائية + مكتبة الفترات التي يعرضها رفيق الدوام */
@Injectable({ providedIn: 'root' })
export class WelcomeMessageService {
  private api = inject(ApiService);

  getAll() {
    return this.api.get<WelcomeMessage[]>('/WelcomeMessages/GetAll');
  }
  create(body: WelcomeMessageBody) {
    return this.api.post<WelcomeMessage>('/WelcomeMessages/Create', body);
  }
  update(id: number, body: WelcomeMessageBody) {
    return this.api.put<WelcomeMessage>(`/WelcomeMessages/Update/${id}`, body);
  }
  delete(id: number) {
    return this.api.delete<{ message: string }>(`/WelcomeMessages/Delete/${id}`);
  }
}
