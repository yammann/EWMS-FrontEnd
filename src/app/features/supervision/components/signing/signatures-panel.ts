import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { countAr } from '@core/utils/arabic-count';
import { Icon } from '@shared/ui/icon';
import { SupervisionApprovalsService } from '../../data-access/supervision-approvals.service';
import {
  DocumentStatus,
  SupervisionDocument,
  SupervisionSignature,
} from '../../data-access/supervision.models';
import { Decision, signingSteps } from '../../utils/signing-steps';
import { AmountPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';
import { DecisionForm } from './decision-form';

/** أكثر من هذا يُختصر بعددهم */
const MAX_HOLDERS = 3;

/**
 * تواقيع الوثيقة بخطواتها: من وقّع وبأي قرار وملاحظة وحسم، ومن جاء دوره، ونموذج القرار تحت توقيعي. الموقّعون وترتيبهم
 * من الخادم لكل نوع، ولا يُكتب منهم شيء هنا.
 */
@Component({
  selector: 'app-signatures-panel',
  imports: [DatePipe, AmountPipe, Icon, DecisionForm, SupervisionChip],
  template: `
    @let d = doc();
    <section class="panel" id="signatures">
      <div class="panel-heading"><h2>التواقيع <span class="count">{{ d.signedCount }} من {{ d.signaturesCount }}</span></h2></div>
      <ol class="steps">
        @for (s of steps(); track s.step; let i = $index) {
          <li [class]="s.state" [attr.aria-current]="s.state === 'current' ? 'step' : null">
            <span class="order">@if (s.state === 'done') { <app-icon name="checkmark" [size]="15" /> } @else if (s.state === 'stopped') { <app-icon name="xmark" [size]="15" /> } @else { {{ i + 1 }} }</span>
            <div class="body">
              @if (s.signatures.length > 1 || s.signatures[0].kind === 2) {
                <p class="step-title"><strong>{{ s.title }}</strong> @if (s.state === 'waiting' && d.status === signing) { <span class="muted">بعد اكتمال ما قبلها</span> } @else if (s.signatures[0].isClearance && s.state === 'current') { <span class="muted">تُوقَّع بأي ترتيب</span> }</p>
              }
              <ul>
                @for (row of s.signatures; track row.id) {
                  <li class="signer" [class.mine]="row.canDecide">
                    <div class="who">
                      <strong>{{ row.kind === 2 ? row.signerName : row.capacity }}</strong>
                      @if (row.kind === 2) { <span class="muted">{{ row.capacity }}</span> }
                      @else if (row.signerName) { <span class="muted">{{ row.signerName }}@if (row.jobTitle) {<span>، {{ row.jobTitle }}</span>}</span> }
                      @if (row.decidedAt) { <small class="muted">{{ row.decidedAt | date:'yyyy/MM/dd — HH:mm' }}@if (!row.hasSignature && row.decision !== rejected) {<span>، بلا توقيع محفوظ</span>}</small> }
                      @if (row.deductionAmount) { <span class="deduction">حسم {{ row.deductionAmount | amount }} بعملة العقد</span> }
                      @if (row.note) { <p class="note">{{ row.note }}</p> }
                      @if (row.holders; as holders) {
                        @if (!row.canDecide) {
                          @if (holders.length) { <small class="muted">يوقّعه: {{ holderNames(holders) }}</small> }
                          @else { <small class="nobody"><app-icon name="warning" [size]="13" /> لا موظف يملك صلاحية هذا التوقيع. تُمنح من صفحة الأدوار.</small> }
                        }
                      }
                    </div>
                    @if (row.canDecide) { <span class="turn">دورك الآن</span> }
                    @else if (row.decision !== pending) { <app-supervision-chip kind="decision" [status]="row.decision" [name]="row.decisionName" /> }
                    @else if (s.state === 'current') { <app-supervision-chip kind="decision" [status]="row.decision" [name]="row.decisionName" /> }
                    @if (row.canDecide) { <app-decision-form class="decide" [signature]="row" [savedSignature]="savedSignature()" (decided)="decided.emit(row)" /> }
                  </li>
                }
              </ul>
            </div>
          </li>
        }
      </ol>
      @if (d.paperSigners) { <p class="paper muted"><app-icon name="pencil" [size]="15" /> {{ paperSigners(d.paperSigners) }} على الورق لا في النظام@if (!d.hasSignedScan) {<span>، فتُرفع صورة الورقة الموقّعة قبل الأرشفة</span>}.</p> }
    </section>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../styles/step-list.scss',
    './signatures-panel.scss',
  ],
})
export class SignaturesPanel {
  private service = inject(SupervisionApprovalsService);
  private auth = inject(AuthService);

  doc = input.required<SupervisionDocument>();
  /** بعد حفظ قراري: التوقيع الذي قرّرت عليه */
  decided = output<SupervisionSignature>();

  readonly signing = DocumentStatus.PendingSignatures;
  readonly pending = Decision.Pending;
  readonly rejected = Decision.Rejected;
  steps = computed(() => signingSteps(this.doc()));
  private mine = computed(
    () =>
      this.doc().status === DocumentStatus.PendingSignatures &&
      this.doc().signatures.some((s) => s.canDecide),
  );
  savedSignature = signal<boolean | null>(null);

  constructor() {
    // من لا يملك «توقيعي المحفوظ» لا يُعرف حاله، فلا يُقال له شيء
    effect(() => {
      if (!this.mine() || !this.auth.hasPermission(AppPermission.ManageMySignature)) return;
      untracked(() =>
        this.service.savedSignature().subscribe({
          next: ({ image }) => this.savedSignature.set(!!image),
          error: () => undefined,
        }),
      );
    });
  }

  paperSigners = (n: number) =>
    countAr(n, {
      zero: '',
      one: 'عضو واحد يوقّع',
      two: 'عضوان يوقّعان',
      few: 'أعضاء يوقّعون',
      many: 'عضواً يوقّعون',
    });

  holderNames(names: readonly string[]) {
    const rest = names.length - MAX_HOLDERS;
    const shown = names.slice(0, MAX_HOLDERS).join('، ');
    return rest > 0 ? `${shown} (و${rest} غيرهم)` : shown;
  }
}
