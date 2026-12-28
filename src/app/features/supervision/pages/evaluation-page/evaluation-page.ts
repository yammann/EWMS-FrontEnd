import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { SupervisionEvaluationsService } from '../../data-access/supervision-acceptances.service';
import { SupervisionEvaluation } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { PercentPipe } from '../../utils/supervision-format';

/** بطاقة تقييم مقاول: نتيجتها وتصنيفها والتوصية، ثم علامات بنودها بمحاورها */
@Component({
  selector: 'app-evaluation-page',
  imports: [RouterLink, ActionIcon, AcceptancePage, PercentPipe],
  template: `
    <app-acceptance-page section="تقييم المقاولين" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record()?.document; as d) {
          @if (d.canEdit) { <a class="btn btn-ghost" [routerLink]="['/supervision/evaluations', d.id, 'edit']"><app-action-icon kind="edit" /> تعديل</a> }
        }
      </ng-container>
      @if (page.record(); as r) {
        <section class="panel">
          <div class="panel-heading"><h2>النتيجة</h2></div>
          <dl class="facts">
            <div><dt>المقاول</dt><dd>{{ r.document.contract?.contractorName }}</dd></div>
            <div><dt>التصنيف</dt><dd>@if (r.gradeName) { {{ r.gradeName }}<span class="sub num">{{ r.percent | percent:2 }}</span> } @else { بعد تقييم كل البنود }</dd></div>
            <div><dt>المجموع</dt><dd class="num">{{ r.total }} من {{ r.maxTotal }}<span class="sub">قُيِّم {{ r.scoredCount }} من {{ r.criteriaCount }} بنداً</span></dd></div>
            <div><dt>التوصية</dt><dd>{{ r.recommendationName }}</dd></div>
            <div><dt>مهندس الموقع</dt><dd>{{ r.siteEngineerName || '—' }}</dd></div>
            <div><dt>المهندس المشرف</dt><dd>{{ r.supervisingEngineerName || '—' }}</dd></div>
            @if (r.document.summary) { <div class="wide"><dt>ملاحظات</dt><dd>{{ r.document.summary }}</dd></div> }
          </dl>
        </section>
        <section class="panel">
          <div class="panel-heading"><h2>علامات البنود</h2><p class="hint">من 5 لكل بند</p></div>
          <div class="axes">
            @for (axis of r.axes; track axis.number) {
              <div class="axis">
                <h3>{{ axis.number }}. {{ axis.title }} <span class="num">{{ axis.total }} من {{ axis.maxTotal }}</span></h3>
                <ul>@for (x of axis.criteria; track x.id) { <li>{{ x.text }} @if (x.score !== null) { <strong class="num">{{ x.score }}</strong> } @else { <span class="muted">لم يُقيَّم</span> }</li> }</ul>
              </div>
            }
          </div>
        </section>
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    .axes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 20px 32px; }
    .axis h3 { display: flex; justify-content: space-between; gap: 12px; margin: 0; padding-bottom: 8px; border-bottom: 1px solid var(--separator); font-size: var(--text-md); }
    .axis h3 span { flex: none; color: var(--ink-600); font-weight: 400; }
    .axis ul { display: grid; margin: 0; padding: 0; list-style: none; }
    .axis li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; }
    .axis li > * { flex: none; }
  `,
  ],
})
export class EvaluationPage {
  page = new AcceptanceRecord<SupervisionEvaluation>(inject(SupervisionEvaluationsService));
}
