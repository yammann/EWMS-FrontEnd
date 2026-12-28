import { DatePipe } from '@angular/common';
import { Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';
import { DateInput } from '@shared/ui/date-input';
import { Icon } from '@shared/ui/icon';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { FollowUpResult, isNonConforming } from '../../data-access/supervision.models';
import { FieldResultsEntry } from '../../utils/field-results-entry';
import { MAX_CHECKS, MAX_FINDINGS } from '../../utils/visit-results-form';

/** أقسام إدخال كشف ميداني: الفحوص، والملاحظات الجديدة، ومتابعة السابقة. لنتائج الزيارة ولتقرير لجنة الجودة (quality) */
@Component({
  selector: 'app-field-results-fields',
  imports: [DatePipe, ReactiveFormsModule, DateInput, Icon, Pager, SearchSelect, SelectOption],
  templateUrl: './field-results-fields.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: contents; }
    .check-row { grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.4fr) auto; }
    .finding-row { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
    .follow-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .row .full { grid-column: 1 / -1; }
    .row p { margin: 0; overflow-wrap: anywhere; }
    .open-finding { justify-self: start; }
    @media (max-width: 900px) { .check-row, .finding-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 560px) { .check-row, .finding-row, .follow-row { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
})
export class FieldResultsFields {
  private lookups = inject(SupervisionLookupsService);

  entry = input.required<FieldResultsEntry>();
  quality = input(false, { transform: booleanAttribute });

  readonly maxChecks = MAX_CHECKS;
  readonly maxFindings = MAX_FINDINGS;
  readonly closing = FollowUpResult.Closed;
  readonly continues = FollowUpResult.Continues;
  private visitResults = this.lookups.enum('checkResult');
  private qualityResults = this.lookups.enum('qualityCheckResult');
  checkResults = computed(() => (this.quality() ? this.qualityResults() : this.visitResults()));
  priorities = this.lookups.enum('findingPriority');
  followUpResults = this.lookups.enum('followUpResult');
  nonConforming = isNonConforming;

  /** خطأ حقل بعد لمسه أو بعد محاولة حفظ */
  wrong(control: AbstractControl, error?: string) {
    this.entry().attempts();
    return control.touched && (error ? control.hasError(error) : control.invalid);
  }
}
