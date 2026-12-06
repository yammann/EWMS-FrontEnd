import { HttpEventType } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnDestroy, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { fileSize } from '@core/utils/file-size';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionButton } from '@shared/ui/action-button';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { errorMessage } from '@shared/ui/error-message';
import { FilePreview, PreviewFile } from '@shared/ui/file-preview';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest } from '@shared/ui/track-request';
import { StudyAccess } from '../data-access/study-access';
import { StudyProjectsService } from '../data-access/study-projects.service';
import {
  StudyProject, StudyProjectStatus, StudyQualityPhase, StudyScheduleFile, StudyScheduleFileKind, StudyScheduleTimeline
} from '../data-access/studies.models';
import { ExecutionScheduleGantt } from './execution-schedule-gantt';

/** حدّ ملف XML في الخادم (StudyScheduleRules.MaxXmlBytes)؛ PDF بلا سقف */
export const MAX_SCHEDULE_XML_BYTES = 50 * 1024 * 1024;

interface Slot { kind: StudyScheduleFileKind; title: string; hint: string; accept: string; icon: 'docText' | 'chart'; }
const SLOTS: readonly Slot[] = [
  { kind: StudyScheduleFileKind.Pdf, title: 'المخطط بصيغة PDF', hint: 'مطلوب — للعرض والطباعة كما صدر من برنامج الجدولة', accept: '.pdf,application/pdf', icon: 'docText' },
  {
    kind: StudyScheduleFileKind.Xml, title: 'ملف XML (اختياري)', accept: '.xml,text/xml,application/xml', icon: 'chart',
    hint: 'من Primavera P6 (File ← Export ← XML) أو MS Project (حفظ باسم ← XML)؛ يُعرض تفاعلياً هنا'
  }
];

/** فحص سريع قبل الرفع (الخادم يفحص المحتوى نفسه): الامتداد والحجم */
export function scheduleFileProblem(kind: StudyScheduleFileKind, file: File): string | null {
  const ext = file.name.toLowerCase().split('.').pop();
  if (file.size === 0) return 'الملف فارغ';
  if (kind === StudyScheduleFileKind.Pdf && ext !== 'pdf') return 'اختر ملف PDF';
  if (kind === StudyScheduleFileKind.Xml && ext !== 'xml') return 'اختر ملف XML مصدَّراً من Primavera P6 أو MS Project';
  if (kind === StudyScheduleFileKind.Xml && file.size > MAX_SCHEDULE_XML_BYTES) return 'ملف XML أكبر من 50 ميغابايت — صدّره دون مرفقات أو ملاحظات طويلة';
  return null;
}

/**
 * خطوة مخطط التنفيذ الزمني الإلزامية بعد اعتماد ضبط الجودة: يرفع التخطيط وإدارة المشاريع ملف PDF (مطلوب) وملف XML اختيارياً
 * من Primavera P6 أو MS Project (ويستبدلهما حتى تُؤكَّد الطباعة والأرشفة)، ثم «تأكيد رفع المخطط» فتبدأ الطباعة والأرشفة.
 * زر التأكيد في ترويسة صفحة المشروع (طلب المستخدم 2026-12-06)، والصفحة تمرّر حالة التأكيد (submitting) لتعطيل الرفع أثناءه،
 * وتقرأ uploading لتعطيل التأكيد أثناء الرفع. ملف XML يُعرض تفاعلياً (ExecutionScheduleGantt).
 * الأعلام من الخادم (canUploadSchedule، canSubmitSchedule)، وكل رفع يعيد تفاصيل المشروع كاملة.
 */
@Component({
  selector: 'app-study-project-schedule-panel',
  imports: [ActionButton, ActionIcon, Alert, DatePipe, UtcPipe, FilePreview, Icon, RouterLink, ExecutionScheduleGantt],
  template: `
    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>مخطط التنفيذ الزمني</h2>
          <p>خطوة إلزامية بعد اعتماد ضبط الجودة: يرفع التخطيط وإدارة المشاريع المخطط بصيغة PDF، ومعه اختيارياً ملف XML من Primavera P6 أو MS Project للعرض التفاعلي، ثم يؤكد الرفع فتبدأ الطباعة والأرشفة ثم تسليم المشروع.</p>
        </div>
      </div>

      <p class="alert state" [class.alert-success]="phase() >= 4" [class.alert-warning]="phase() === 3 && !project().canSubmitSchedule" role="status">
        <app-icon [name]="phase() >= 4 ? 'checkmark' : phase() === 3 ? 'clock' : 'lock'" [size]="16" />
        <span>{{ stateText() }}</span>
        @if (phase() === 4 && canOpenArchive()) { <a class="btn btn-ghost btn-sm" [routerLink]="['/studies/projects', project().id, 'archive']">الطباعة والأرشفة</a> }
      </p>
      <app-alert [message]="error()" />

      <div class="slots">
        @for (s of slots; track s.kind) {
          <article class="slot" [class.empty]="!fileOf(s.kind)">
            <app-icon class="slot-icon" [name]="s.icon" [size]="22" />
            <div class="slot-body">
              <strong>{{ s.title }}</strong>
              @if (fileOf(s.kind); as f) {
                <span class="file-name" [title]="f.fileName">{{ f.fileName }}</span>
                <small class="muted">{{ size(f.size) }} · {{ f.uploadedByName }} · {{ f.uploadedAt | utc | date:'yyyy/MM/dd HH:mm' }}</small>
              } @else {
                <small class="muted">لم يُرفع بعد — {{ s.hint }}</small>
              }
              @if (progress()[s.kind] !== undefined) {
                <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="progress()[s.kind]"><span [style.width.%]="progress()[s.kind]"></span></div>
                <small class="muted">{{ progress()[s.kind]! < 100 ? progress()[s.kind] + '%' : 'جارٍ فحص الملف…' }}</small>
              }
            </div>
            <div class="slot-actions">
              @if (fileOf(s.kind); as f) {
                @if (s.kind === 1) { <button type="button" class="btn btn-ghost btn-sm" (click)="preview(f)">معاينة</button> }
                <button type="button" class="btn btn-ghost btn-sm" appAction="download" [iconSize]="15" [busy]="downloading() === s.kind" busyLabel="جارٍ التنزيل…" (click)="download(f)">تنزيل</button>
              }
              @if (project().canUploadSchedule) {
                @if (progress()[s.kind] !== undefined) {
                  <button type="button" class="btn btn-ghost btn-sm" (click)="cancelUpload(s.kind)">إلغاء</button>
                } @else {
                  <button type="button" class="btn btn-sm" [disabled]="submitting()" (click)="picker.click()">
                    <app-action-icon kind="upload" [size]="15" /> {{ fileOf(s.kind) ? 'استبدال' : 'رفع' }}
                  </button>
                }
                <input #picker type="file" hidden [accept]="s.accept" (change)="picked(s.kind, picker)" />
              }
            </div>
          </article>
        }
      </div>
    </section>

    @if (xml()) {
      <section class="panel">
        <div class="panel-heading"><div>
          <h2>المخطط التفاعلي @if (timeline()?.title; as t) { <small class="count">— {{ t }}</small> }</h2>
          <p>من ملف XML المرفوع: انقر مهمة لتفاصيلها وارتباطاتها، واطوِ المهام الملخّصة أو ابحث فيها.</p>
        </div></div>
        <app-alert [message]="timelineError()" retryLabel="إعادة المحاولة" (retry)="loadTimeline()" />
        @if (timeline(); as t) { <app-execution-schedule-gantt [timeline]="t" /> }
        @else if (timelineLoading()) { <p class="muted">جارٍ قراءة المخطط…</p> }
      </section>
    }

    <app-file-preview [file]="viewing()" [load]="pdfBlob" [save]="downloadViewing" (closed)="viewing.set(null)" />
  `,
  styles: [`
    /* عنصر الشبكة في الصفحة هو المضيف لا .panel: بلا min-width: 0 يمدّ عرضُ المخطط الصفحةَ بدل أن يُمرَّر داخله */
    :host { display: grid; gap: 22px; min-width: 0; }
    @media (max-width: 760px) { :host { gap: 16px; } }
    .state { margin: 0 0 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .state span { flex: 1 1 260px; }
    .slots { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px; }
    .slot { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 14px; border-radius: 12px; background: var(--fill); }
    .slot.empty { background: transparent; border: 1.5px dashed var(--ink-300); }
    .slot-icon { color: var(--brand-700); }
    .slot-body { display: grid; gap: 3px; min-width: 0; }
    .slot-body strong { font-size: 14px; }
    .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: var(--ink-900); }
    .slot-body small { font-size: 12px; }
    .slot-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
    .bar { height: 6px; border-radius: 3px; background: var(--fill-strong); overflow: hidden; margin-top: 4px; }
    .bar span { display: block; height: 100%; background: var(--brand-600); transition: width .2s; }
    .count { font-weight: 400; color: var(--ink-500); font-size: 14px; }
    @media (max-width: 640px) { .slot { grid-template-columns: auto minmax(0, 1fr); } .slot-actions { grid-column: 1 / -1; justify-content: flex-start; } }
  `]
})
export class StudyProjectSchedulePanel implements OnDestroy {
  private service = inject(StudyProjectsService);
  private toast = inject(ToastService);
  private access = inject(StudyAccess).can;
  private latest = latestRequest();

  project = input.required<StudyProject>();
  /** رفع أو تأكيد نجح: تفاصيل المشروع المحدَّثة */
  updated = output<StudyProject>();

  readonly slots = SLOTS;
  size = fileSize;

  phase = computed(() => this.project().qualityPhase);
  fileOf = (kind: StudyScheduleFileKind) => this.project().scheduleFiles.find(f => f.kind === kind) ?? null;
  xml = computed(() => this.fileOf(StudyScheduleFileKind.Xml));

  /** صفحة الطباعة والأرشفة: لمن يرى المخططات أو مكتب الطباعة */
  canOpenArchive = computed(() => this.access().viewArchive);

  stateText = computed(() => {
    const p = this.project(), hasXml = !!this.xml();
    const by = p.scheduleSubmittedByName ? ' — ' + p.scheduleSubmittedByName : '';
    if (p.qualityPhase === StudyQualityPhase.Archived)
      return `أُكّد مخطط التنفيذ الزمني${by}، وطُبعت المخططات وأُرشفت. `
        + (p.status === StudyProjectStatus.Completed ? 'سُلِّم المشروع.' : 'تسليم المشروع قيد التوقيع، فلا تُستبدل الملفات حتى يُسلَّم أو يُرفض تسليمه.');
    if (p.qualityPhase === StudyQualityPhase.ScheduleUploaded)
      return `أُكّد مخطط التنفيذ الزمني${by}. الخطوة التالية: الطباعة والأرشفة.`
        + (!p.canUploadSchedule ? '' : hasXml ? ' يمكن استبدال الملفين حتى تُؤكَّد الطباعة والأرشفة.'
          : ' يمكن استبدال ملف PDF أو إضافة ملف XML حتى تُؤكَّد الطباعة والأرشفة.');
    if (p.qualityPhase === StudyQualityPhase.QualityApproved)
      return p.canSubmitSchedule
        ? (hasXml ? 'رُفع الملفان: راجعهما ثم أكّد رفع المخطط لتبدأ الطباعة والأرشفة.'
          : 'رُفع ملف PDF: أكّد رفع المخطط لتبدأ الطباعة والأرشفة، أو أضف أولاً ملف XML (اختياري) للعرض التفاعلي.')
        : p.canUploadSchedule ? 'اعتمد ضبط الجودة المشروع: ارفع المخطط بصيغة PDF (وملف XML اختياري من Primavera P6 أو MS Project)، ثم أكّد الرفع.'
        : 'اعتمد ضبط الجودة المشروع، وينتظر رفع مخطط التنفيذ الزمني من التخطيط وإدارة المشاريع.';
    return 'يُرفع مخطط التنفيذ الزمني بعد اعتماد ضبط الجودة المشروع.';
  });

  error = signal('');
  /** رفع جارٍ لكل نوع: نسبة التقدّم */
  progress = signal<Partial<Record<StudyScheduleFileKind, number>>>({});
  uploading = computed(() => Object.keys(this.progress()).length > 0);
  /** تأكيد رفع المخطط جارٍ من ترويسة الصفحة: يُعطَّل الرفع والاستبدال */
  submitting = input(false);
  downloading = signal<StudyScheduleFileKind | null>(null);
  private uploads = new Map<StudyScheduleFileKind, Subscription>();

  timeline = signal<StudyScheduleTimeline | null>(null);
  timelineLoading = signal(false);
  timelineError = signal('');

  viewing = signal<PreviewFile | null>(null);
  pdfBlob = () => this.service.schedulePdf(this.project().id);
  downloadViewing = () => { const f = this.fileOf(StudyScheduleFileKind.Pdf); if (f) void this.download(f); };

  constructor() {
    // يُقرأ المخطط من جديد كلما تغيّر ملف XML (رفع أو استبدال)
    let shown = '';
    effect(() => {
      const x = this.xml(), id = this.project().id;
      const key = x ? `${id}:${x.id}:${x.uploadedAt}:${x.size}` : '';
      if (key === shown) return;
      shown = key;
      untracked(() => { this.timeline.set(null); if (x) this.loadTimeline(); });
    });
  }

  loadTimeline() {
    this.latest(this.service.scheduleTimeline(this.project().id), this.timelineLoading, this.timelineError, t => this.timeline.set(t));
  }

  picked(kind: StudyScheduleFileKind, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set('');
    const problem = scheduleFileProblem(kind, file);
    if (problem) { this.error.set(problem); return; }
    this.progress.update(p => ({ ...p, [kind]: 0 }));
    const sub = this.service.uploadSchedule(this.project().id, kind, file).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress)
          this.progress.update(p => ({ ...p, [kind]: event.total ? Math.min(100, Math.round(100 * event.loaded / event.total)) : 0 }));
        else if (event.type === HttpEventType.Response && event.body) {
          this.toast.success(kind === StudyScheduleFileKind.Pdf ? 'رُفع ملف PDF' : 'رُفع ملف XML', 'save');
          this.updated.emit(event.body);
        }
      },
      error: e => { this.error.set(errorMessage(e, 'تعذر رفع الملف')); this.finish(kind); },
      complete: () => this.finish(kind)
    });
    this.uploads.set(kind, sub);
  }

  cancelUpload(kind: StudyScheduleFileKind) { this.uploads.get(kind)?.unsubscribe(); this.finish(kind); }

  private finish(kind: StudyScheduleFileKind) {
    this.uploads.delete(kind);
    this.progress.update(p => { const { [kind]: _done, ...rest } = p; return rest; });
  }

  preview(f: StudyScheduleFile) { this.viewing.set({ id: f.id, fileName: f.fileName, contentType: f.contentType }); }

  async download(f: StudyScheduleFile) {
    if (this.downloading() != null) return;
    this.downloading.set(f.kind);
    try {
      if (await this.service.downloadScheduleFile(this.project().id, f) === 'saved') this.toast.success(`حُفظ «${f.fileName}»`);
    } catch (e) {
      this.toast.error(errorMessage(e, 'تعذر تنزيل الملف'));
    } finally {
      this.downloading.set(null);
    }
  }

  ngOnDestroy() { this.uploads.forEach(s => s.unsubscribe()); }
}
