import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { Icon } from '@shared/ui/icon';
import { latestRequest } from '@shared/ui/track-request';
import { StudyAccess } from '../../data-access/study-access';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import {
  BasisOption,
  DRAWING_KINDS,
  DrawingKind,
  StudyDrawing,
  StudyProject,
  StudyQualityPhase,
  StudyTrack,
} from '../../data-access/studies.models';
import { StudyDrawingFormDialog } from './drawing-form-dialog';
import { StudyDrawingsZipButton } from './drawings-zip-button';
import { StudyStatusChip } from '../common/study-status-chip';

/**
 * مخططات المشروع: جدول بكل المخططات مع فلتر بالنوع، ومنه تُفتح صفحة المخطط (نسخه واعتماده ومرفقاته).
 * إضافة مخطط لمن يملك CreateStudyDrawing في مشروع جارٍ، والخادم يحصر التعديل بالقسم المُصدِر.
 * مخطط غير معماري يحتاج نسخة معمارية معتمدة يُبنى عليها (تُجلب عند فتح نافذة الإضافة).
 * مشروع الفرع الجغرافي (2026-12-05): يرفع التنسيق والارتباط وحده المخططات كما وردت من فرع الدراسات فتُسجَّل معتمدة.
 */
@Component({
  selector: 'app-study-project-drawings-panel',
  imports: [
    RouterLink,
    Alert,
    Icon,
    StudyStatusChip,
    StudyDrawingFormDialog,
    StudyDrawingsZipButton,
  ],
  templateUrl: './project-drawings-panel.html',
  styles: [
    `
    .state { margin: 0 0 12px; display: flex; align-items: center; gap: 8px; }
    .state a { margin-inline-start: 6px; font-weight: 700; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .heading-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
    .chips button { min-height: 30px; padding: 0 12px; border-radius: var(--radius-full); background: var(--fill); color: var(--ink-600); font-size: var(--text-base); font-weight: 700; box-shadow: none; }
    .chips button.on { background: var(--brand-600); color: var(--on-brand); }
    td small { display: block; color: var(--ink-500); font-size: var(--text-sm); }
    .dim { opacity: .55; transition: opacity .15s; }
  `,
  ],
})
export class StudyProjectDrawingsPanel {
  private service = inject(StudyDrawingsService);
  private router = inject(Router);
  private latest = latestRequest();

  project = input.required<StudyProject>();
  regional = computed(() => this.project().track === StudyTrack.Coordination);
  /** الخطوة 5: ما طُبع هو ما يُسلَّم، فتُقفل المخططات حتى يُرفض التسليم (الخادم يرفض بـ 400 وأعلام canEdit = false) */
  archived = computed(() => this.project().qualityPhase === StudyQualityPhase.Archived);

  can = inject(StudyAccess).can;
  kinds = DRAWING_KINDS;
  kind = signal<0 | DrawingKind>(0);
  rows = signal<StudyDrawing[]>([]);
  loading = signal(false);
  error = signal('');
  creating = signal(false);
  opening = signal(false);
  basis = signal<BasisOption[]>([]);

  constructor() {
    effect(() => {
      this.project();
      this.kind();
      untracked(() => this.load());
    });
  }

  setKind(kind: 0 | DrawingKind) {
    this.kind.set(kind);
  }

  load() {
    this.latest(
      this.service.byProject(this.project().id, this.kind() || null),
      this.loading,
      this.error,
      (list) => this.rows.set(list),
    );
  }

  /** النسخ المعمارية المعتمدة أولاً (لمخطط غير معماري) ثم تُفتح النافذة */
  openCreate() {
    this.opening.set(true);
    this.service.approvedBasis(this.project().id).subscribe({
      next: (list) => {
        this.basis.set(list);
        this.opening.set(false);
        this.creating.set(true);
      },
      error: () => {
        this.basis.set([]);
        this.opening.set(false);
        this.creating.set(true);
      },
    });
  }

  /** أُضيف المخطط: إلى صفحته لإضافة نسخه ومرفقاته */
  created(d: StudyDrawing) {
    this.creating.set(false);
    this.router.navigate(['/studies/drawings', d.id]);
  }
}
