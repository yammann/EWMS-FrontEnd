import { Component, input } from '@angular/core';
import { daysAr, monthsAr } from '@core/utils/arabic-count';
import { SupervisionTerms } from '../../data-access/supervision.models';
import { PercentPipe } from '../../utils/supervision-format';

/** الشروط المالية والمدد مطويّة: في العقد، وفي طلب التعاقد الذي ينتقل منه إلى عقده */
@Component({
  selector: 'app-supervision-terms-facts',
  imports: [PercentPipe],
  styleUrl: '../../../../shared/styles/list-tools.scss',
  styles: [`h3 { margin: 18px 0 10px; font-size: var(--text-md); color: var(--ink-700); }`],
  template: `
    @let t = terms();
    <details>
      <summary>الشروط المالية والمدد</summary>
      <h3>غرامة التأخير</h3>
      <dl class="facts">
        <div><dt>غرامة اليوم الواحد</dt><dd>{{ t.dailyPenaltyPercent | percent:4 }}</dd></div>
        <div><dt>التضاعف</dt><dd>{{ t.penaltyDoublesEveryDays ? 'كل ' + daysAr(t.penaltyDoublesEveryDays) : 'لا تتضاعف' }}</dd></div>
        <div><dt>سقف الغرامة</dt><dd>{{ t.penaltyCapPercent | percent }}</dd></div>
        <div><dt>أقصى مدة تأخير</dt><dd>{{ t.maxDelayDays ? daysAr(t.maxDelayDays) : 'بلا حد' }}</dd></div>
      </dl>
      <h3>التأمين والمحتجز والضمان</h3>
      <dl class="facts">
        <div><dt>التأمين النهائي</dt><dd>{{ t.finalGuaranteePercent | percent }}</dd></div>
        <div><dt>المحتجز من الكشوف</dt><dd>{{ t.retentionPercent | percent }}</dd></div>
        <div><dt>حد أوامر التغيير</dt><dd>{{ t.changeLimitPercent | percent }}</dd></div>
        <div><dt>مدة الضمان</dt><dd>{{ monthsAr(t.warrantyMonths) }}</dd></div>
      </dl>
    </details>`,
})
export class SupervisionTermsFacts {
  terms = input.required<SupervisionTerms>();
  daysAr = daysAr;
  monthsAr = monthsAr;
}
