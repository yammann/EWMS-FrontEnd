import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { daysAr } from '@core/utils/arabic-count';
import { SupervisionContractChange } from '../../data-access/supervision.models';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';
import { ChangeLimitBars } from './limit-bars';

/** أثر أمر التغيير: ما قبله وما بعده، وبنوده، وما بلغه من الحد. لصفحة الأمر وصفحة ملحقه */
@Component({
  selector: 'app-change-details',
  imports: [DatePipe, AmountPipe, QuantityPipe, ChangeLimitBars],
  template: `
    @let c = change();
    <section class="panel">
      <div class="panel-heading"><h2>أثر الأمر @if (c.sequence) { <span class="count">(رقم {{ c.sequence }} في العقد)</span> }</h2></div>
      <dl class="facts">
        <div><dt>جهة الطلب</dt><dd>{{ c.requestedByName }}</dd></div>
        <div><dt>قيمة العقد قبله</dt><dd class="num">{{ c.valueBefore | amount: c.currency }}</dd></div>
        <div><dt>التغيير</dt><dd class="num">{{ signed() }} {{ abs(c.valueChange) | amount: c.currency }}</dd></div>
        <div><dt>قيمة العقد بعده</dt><dd class="num">{{ c.valueAfter | amount: c.currency }}</dd></div>
        <div><dt>المدة</dt><dd>{{ days(c.durationBefore) }}@if (c.extensionDays) { ← {{ days(c.durationAfter) }} }</dd></div>
        @if (c.plannedEndAfter) { <div><dt>الإنجاز التعاقدي</dt><dd>{{ c.plannedEndBefore | date: 'yyyy/MM/dd' }}@if (c.extensionDays) { ← {{ c.plannedEndAfter | date: 'yyyy/MM/dd' }} }</dd></div> }
        @if (c.justifiedDays) { <div><dt>أيام تأخير مبررة</dt><dd>{{ days(c.justifiedDays) }}<span class="sub">عدا الجمعة، ولا تمدّد العقد</span></dd></div> }
        <div class="wide"><dt>السبب</dt><dd>{{ c.reason }}</dd></div>
        @if (c.exceptionalDecision) { <div class="wide"><dt>القرار الاستثنائي</dt><dd>{{ c.exceptionalDecision }}<span class="sub">{{ c.exceptionalReason }}</span></dd></div> }
        @if (c.document.summary) { <div class="wide"><dt>ملاحظات</dt><dd>{{ c.document.summary }}</dd></div> }
      </dl>
    </section>
    @if (c.lines.length) {
      <section class="panel">
        <div class="panel-heading"><h2>البنود <span class="count">({{ c.lines.length }})</span></h2></div>
        <div class="table-wrap"><table>
          <thead><tr><th>الكود</th><th>الوصف</th><th>الوحدة</th><th>قبله</th><th>التغيير</th><th>بعده</th><th>السعر</th><th>أثره على القيمة</th></tr></thead>
          <tbody>
            @for (l of c.lines; track $index) {
              <tr>
                <td class="mono">{{ l.code }}</td>
                <td class="wrap">{{ l.description }}@if (l.isNew) { <span class="sub">بند جديد. {{ l.priceReason }}@if (l.estimatedUnitPrice !== null) { <span>، سعره في الجدول {{ l.estimatedUnitPrice | amount }} {{ l.estimatedCurrencyName }}</span> }</span> }</td>
                <td>{{ l.unit }}</td>
                <td class="num">{{ l.quantityBefore | quantity }}</td>
                <td class="num nowrap"><bdi dir="ltr">{{ l.quantityChange > 0 ? '+' : '' }}{{ l.quantityChange | quantity }}</bdi></td>
                <td class="num">{{ l.quantityAfter | quantity }}</td>
                <td class="num nowrap">{{ l.unitPrice | amount: c.currency }}</td>
                <td class="num nowrap"><bdi dir="ltr">{{ l.valueChange > 0 ? '+' : l.valueChange < 0 ? '−' : '' }}</bdi>{{ abs(l.valueChange) | amount: c.currency }}</td>
              </tr>
            }
          </tbody>
        </table></div>
      </section>
    }
    <section class="panel">
      <div class="panel-heading"><div><h2>حد أوامر التغيير</h2><p>أوامر العقد المعتمدة مع هذا الأمر.</p></div></div>
      <app-change-limit-bars [limit]="c.limit" [currency]="c.currency" />
    </section>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: contents; }`],
})
export class ChangeDetails {
  change = input.required<SupervisionContractChange>();

  days = daysAr;
  abs = Math.abs;
  signed = computed(() => {
    const value = this.change().valueChange;
    return value > 0 ? 'زيادة' : value < 0 ? 'نقص' : '';
  });
}
