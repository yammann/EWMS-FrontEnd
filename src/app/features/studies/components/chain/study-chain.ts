import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { StepChain, StepNode, StepTone } from '@shared/ui/step-chain';
import { StepIconName } from '@shared/ui/step-icon';
import { StudyChainMemory } from '../../data-access/study-chain-memory';
import { StudyChain } from '../../data-access/studies.models';
import { ChainStep, StudyChainPage, chainSteps } from '../../utils/chain-steps';

const STEP_ICONS: Record<ChainStep['key'], StepIconName> = {
  requests: 'request',
  assignments: 'assignment',
  responses: 'response',
  diwan: 'diwan',
  startOrders: 'start',
  project: 'project',
  quality: 'quality',
  schedule: 'schedule',
  archive: 'archive',
  handover: 'handover',
};

/** حالة المستند (3 معتمد، 4 مرفوض، 5 ملغى، وما سواها جارٍ) بشكل خطوته */
const TONES: Record<number, StepTone> = { 3: 'done', 4: 'bad', 5: 'off' };
const toneOf = (step: ChainStep): StepTone =>
  !step.number && step.status === null ? 'missing' : (TONES[step.status ?? 0] ?? 'wait');

/**
 * سلسلة الدراسة من الطلب إلى المشروع ثم خطواته الإلزامية (ضبط الجودة، الجدول الزمني لتنفيذ المشروع، الطباعة والأرشفة، تسليم المشروع).
 * الشكل والحركة في app-step-chain، والخطوات في utils/chain-steps.ts.
 * - ضبط الجودة ينقل إلى صفحة المشروع، والجدول الزمني لتنفيذ المشروع إلى تبويبه فيها (2026-12-06).
 * - الصفحة التالية من الدراسة نفسها تعرض السلسلة فوراً من StudyChainMemory أثناء تحميلها.
 * - الخطوة التي لم تصدر لا تُنشأ من هنا (زر «إنشاء التالي» في صفحة المستند السابق).
 */
@Component({
  selector: 'app-study-chain',
  imports: [StepChain],
  template: `<app-step-chain label="سلسلة الدراسة" [steps]="steps()" [group]="'study-' + chain().requestId" [current]="current()" />`,
  styles: `:host { display: block; min-width: 0; }`,
})
export class StudyChainView {
  chain = input.required<StudyChain>();
  /** الصفحة المعروضة */
  current = input<StudyChainPage | null>(null);
  /** رقم الرد RSP (بيانات السلسلة من الخادم لا تحمله): تُمرّره الصفحة بعد جلبه، وإلا يظهر اسم الخطوة */
  responseNumber = input<string | null>(null);

  private memory = inject(StudyChainMemory);

  steps = computed(() => {
    const c = this.chain();
    // رقم الرد: من الصفحة بعد جلبه، أو مما حفظته صفحة سابقة من الدراسة نفسها
    const response =
      this.responseNumber() ?? (c.responseId ? this.memory.responseNumber(c.responseId) : null);
    return chainSteps(c, response).map((step): StepNode => {
      const tone = toneOf(step);
      return {
        ...step,
        tone,
        icon: STEP_ICONS[step.key],
        state: step.statusName || (tone === 'missing' && !step.projectStep ? 'لم يصدر بعد' : ''),
      };
    });
  });

  constructor() {
    // السلسلة ورقم الرد للصفحة التالية
    effect(() => {
      const c = this.chain(),
        number = this.responseNumber();
      untracked(() => {
        this.memory.remember(c);
        if (c.responseId && number) this.memory.rememberResponseNumber(c.responseId, number);
      });
    });
  }
}
