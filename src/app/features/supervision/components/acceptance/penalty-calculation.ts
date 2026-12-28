import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { daysAr } from '@core/utils/arabic-count';
import { SupervisionPenaltyCalculation } from '../../data-access/supervision.models';
import { AmountPipe, PercentPipe } from '../../utils/supervision-format';

/** حساب غرامة التأخير سطراً سطراً كما يُكتب في الكتاب: الأيام، ثم النسبة وسقفها، ثم المبلغ. كل أرقامه من الخادم */
@Component({
  selector: 'app-penalty-calculation',
  imports: [DatePipe, AmountPipe, PercentPipe],
  template: `
    @let c = calculation();
    <dl>
      <div><dt>الأيام التقويمية <span class="hint">من {{ c.delayFrom | date:'yyyy/MM/dd' }} إلى {{ c.delayTo | date:'yyyy/MM/dd' }}</span></dt><dd>{{ c.calendarDays }}</dd></div>
      <div><dt>أيام الجمعة</dt><dd><bdi dir="ltr">{{ minus(c.fridayDays) }}</bdi></dd></div>
      <div><dt>الأيام المبررة</dt><dd><bdi dir="ltr">{{ minus(c.justifiedDays) }}</bdi></dd></div>
      <div class="sum"><dt>أيام التأخير</dt><dd>{{ days(c.effectiveDays) }}</dd></div>
      <div><dt>نسبة الغرامة <span class="hint">{{ c.dailyPercent | percent:4 }} عن كل يوم{{ c.doublesEveryDays ? '، وتتضاعف كل ' + days(c.doublesEveryDays) : '' }}، وسقفها {{ c.capPercent | percent }}</span></dt>
        <dd [class.late]="c.isCapped">{{ c.appliedPercent | percent:4 }}@if (c.isCapped) { <span class="hint late">بلغت السقف</span> }</dd></div>
      <div><dt>{{ c.statementsTotal !== null && c.baseAmount > c.contractValue ? 'من مجموع الكشوف النهائية' : 'من قيمة العقد' }}
        <span class="hint">{{ c.statementsTotal === null ? 'لم يُكتب مجموع الكشوف' : 'الأكبر بين قيمة العقد ' + (c.contractValue | amount) + ' ومجموع الكشوف ' + (c.statementsTotal | amount) }}</span></dt><dd>{{ c.baseAmount | amount:c.currency }}</dd></div>
      <div class="sum"><dt>مبلغ الغرامة</dt><dd>{{ c.amount | amount:c.currency }}</dd></div>
    </dl>`,
  styles: [
    `
    :host { display: block; }
    dl { margin: 0; display: grid; }
    dl > div { display: flex; justify-content: space-between; align-items: baseline; gap: 4px 20px; padding: 9px 12px; }
    dl > div + div { border-top: 1px solid var(--separator); }
    dt { min-width: 0; color: var(--ink-700); overflow-wrap: anywhere; }
    dd { margin: 0; flex: none; text-align: end; font-variant-numeric: tabular-nums; color: var(--ink-900); }
    .hint { display: block; margin: 0; font-size: var(--text-sm); color: var(--ink-600); }
    .sum { border-radius: var(--radius-sm); background: var(--fill); }
    .sum dt, .sum dd { font-weight: 700; color: var(--ink-900); }
    dd.late, .hint.late { color: var(--danger-700); }
  `,
  ],
})
export class PenaltyCalculation {
  calculation = input.required<SupervisionPenaltyCalculation>();
  days = daysAr;
  /** أيام تُطرح: «−4»، والصفر بلا إشارة */
  minus = (days: number) => (days ? `−${days}` : '0');
}
