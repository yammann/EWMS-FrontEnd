import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { liveReload } from '@core/services/live-reload';
import { fileSize } from '@core/utils/file-size';
import {
  DrawingFilesSource,
  ExecutionScheduleGantt,
  StudyArchiveDrawings,
  StudyScheduleTimeline,
} from '@features/studies';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { errorMessage } from '@shared/ui/error-message';
import { FilePreview, PreviewFile } from '@shared/ui/file-preview';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest } from '@shared/ui/track-request';
import {
  StudyPackageFile,
  SupervisionProjectsService,
} from '../../data-access/supervision-projects.service';
import { SupervisionStudyPackage } from '../../data-access/supervision.models';

interface PackageFile extends PreviewFile {
  title: string;
  size: number;
  uploadedByName: string;
  uploadedAt: string;
  ref: StudyPackageFile;
}

/**
 * ملف الدراسة التي فُتح منها المشروع، للقراءة: مخططاتها، وجدولها الزمني، وتقرير ضبط جودتها. تُجلب الملفات من مسارات
 * مشروع الإشراف (من يعمل فيه لا يدخل صفحات الدراسات)، وتتغيّر من فرع الدراسات فيُراقب التبويب مجاله أيضاً.
 */
@Component({
  selector: 'app-study-package-panel',
  imports: [
    DatePipe,
    UtcPipe,
    ActionButton,
    Alert,
    EmptyState,
    FilePreview,
    Icon,
    ExecutionScheduleGantt,
    StudyArchiveDrawings,
  ],
  templateUrl: './study-package-panel.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 20px; }
    .files { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .files li { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--fill); }
    .files .about { flex: 1; min-width: 200px; display: grid; gap: 2px; overflow-wrap: anywhere; }
  `,
  ],
})
export class StudyPackagePanel {
  private service = inject(SupervisionProjectsService);
  private toast = inject(ToastService);
  private latest = latestRequest();
  private latestTimeline = latestRequest();

  projectId = input.required<number>();
  studyProjectId = input.required<number>();

  study = signal<SupervisionStudyPackage | null>(null);
  loading = signal(false);
  error = signal('');
  timeline = signal<StudyScheduleTimeline | null>(null);
  timelineLoading = signal(false);
  timelineError = signal('');
  viewing = signal<PackageFile | null>(null);
  downloading = signal<PackageFile | null>(null);
  size = fileSize;

  drawingFiles = computed<DrawingFilesSource>(() => {
    const id = this.projectId();
    return {
      previewBlob: (file) => this.service.studyFileBlob(id, { drawing: file }),
      download: (file, onProgress, signal) =>
        this.service.downloadStudyFile(
          id,
          { drawing: file.id },
          { fileName: file.fileName, onProgress, signal },
        ),
    };
  });
  files = computed<PackageFile[]>(() => {
    const s = this.study();
    if (!s) return [];
    return [
      ...s.scheduleFiles.map((f) => ({
        ...f,
        title: `الجدول الزمني (${f.kindName})`,
        ref: { schedule: f.kind },
      })),
      ...(s.qualityReport
        ? [
            {
              ...s.qualityReport,
              title: 'تقرير ضبط الجودة',
              ref: { qualityReport: true } as const,
            },
          ]
        : []),
    ];
  });

  constructor() {
    liveReload(['supervision', 'studies'], () => this.load(), {
      keys: () => [
        `SupervisionProject:${this.projectId()}`,
        `StudyProject:${this.studyProjectId()}`,
      ],
    });
    effect(() => {
      this.projectId();
      untracked(() => {
        this.study.set(null);
        this.timeline.set(null);
        this.load();
      });
    });
  }

  load() {
    this.latest(this.service.study(this.projectId()), this.loading, this.error, (s) => {
      this.study.set(s);
      if (s.hasTimeline) this.loadTimeline();
      else this.timeline.set(null);
    });
  }

  loadTimeline() {
    this.latestTimeline(
      this.service.studyTimeline(this.projectId()),
      this.timelineLoading,
      this.timelineError,
      (t) => this.timeline.set(t),
    );
  }

  previewBlob = () => this.service.studyFileBlob(this.projectId(), this.viewing()!.ref);

  async download(file: PackageFile) {
    if (this.downloading()) return;
    this.downloading.set(file);
    try {
      const result = await this.service.downloadStudyFile(this.projectId(), file.ref, {
        fileName: file.fileName,
      });
      if (result === 'saved') this.toast.success(`حُفظ «${file.fileName}»`, 'download');
    } catch (e) {
      this.toast.error(errorMessage(e, 'تعذّر تنزيل الملف'));
    } finally {
      this.downloading.set(null);
    }
  }
}
