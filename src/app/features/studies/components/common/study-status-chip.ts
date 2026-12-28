import { Component, computed, input } from '@angular/core';
import { StatusTone } from '@shared/ui/status-chip';

/**
 * نوع الحالة: مستند (1 مسودة … 5 ملغى)، قرار موقّع (1 بانتظار … 4 مرفوض)، مشروع (1 جارٍ … 4 ملغى)،
 * مرحلة/مهمة (1 لم تبدأ، 2 جارية، 3 منجزة)، أو خطوة المشروع (1 عمل الأقسام، 2 عند الجودة، 3 ينتظر المخطط،
 * 4 ينتظر الطباعة والأرشفة، 5 طُبعت وأُرشفت)
 */
type ChipKind = 'document' | 'decision' | 'project' | 'progress' | 'quality';

const DOCUMENT_TONES: Record<number, StatusTone> = {
  1: 'draft',
  2: 'pending',
  3: 'approved',
  4: 'rejected',
  5: 'cancelled',
};
const DECISION_TONES: Record<number, StatusTone> = {
  1: 'pending',
  2: 'approved',
  3: 'noted',
  4: 'rejected',
};
const PROJECT_TONES: Record<number, StatusTone> = {
  1: 'noted',
  2: 'pending',
  3: 'approved',
  4: 'cancelled',
};
const PROGRESS_TONES: Record<number, StatusTone> = { 1: 'draft', 2: 'noted', 3: 'approved' };
/** الخطوات 2–4 «بانتظار» جهة (الجودة، ثم التخطيط، ثم مكتب الطباعة)، و5 = طُبعت وأُرشفت */
const QUALITY_TONES: Record<number, StatusTone> = {
  1: 'noted',
  2: 'pending',
  3: 'pending',
  4: 'pending',
  5: 'approved',
};
const TONES: Record<ChipKind, Record<number, StatusTone>> = {
  document: DOCUMENT_TONES,
  decision: DECISION_TONES,
  project: PROJECT_TONES,
  progress: PROGRESS_TONES,
  quality: QUALITY_TONES,
};

/** شارة حالة مستند دراسة أو قرار توقيع: لون ونقطة ونص (الاسم العربي من الخادم) — لا تعتمد على اللون وحده */
@Component({
  selector: 'app-study-status-chip',
  template: `<span class="status-badge tone-{{ tone() }}"><span class="status-badge-dot" aria-hidden="true"></span>{{ name() }}</span>`,
  styleUrl: '../../../../shared/ui/status-chip.scss',
})
export class StudyStatusChip {
  status = input.required<number>();
  name = input.required<string>();
  kind = input<ChipKind>('document');
  tone = computed(() => TONES[this.kind()][this.status()] ?? 'draft');
}
