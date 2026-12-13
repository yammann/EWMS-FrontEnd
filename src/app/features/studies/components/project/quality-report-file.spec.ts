import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StageTask, StudyQualityReport, StudyTaskStatus } from '../../data-access/studies.models';
import { StudyQualityReportFile, qualityReportProblem } from './quality-report-file';
import { StudyTaskProgressDialog } from './task-progress-dialog';

const REPORT: StudyQualityReport = {
  id: 5,
  referredAt: '2026-12-10T08:00:00Z',
  isCurrent: true,
  fileName: 'تقرير الجودة.pdf',
  contentType: 'application/pdf',
  size: 2048,
  uploadedByName: 'مهندس الجودة',
  uploadedAt: '2026-12-10T09:00:00Z',
};

function setup<T>(type: Type<T>, inputs: Record<string, unknown>) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(type);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return {
    fixture,
    c: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
  };
}

const pick = (input: HTMLInputElement, file: File) => {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
};

describe('qualityReportProblem', () => {
  it('accepts a PDF by type or extension and rejects anything else or an empty file', () => {
    expect(qualityReportProblem(new File(['x'], 'r.PDF'))).toBeNull();
    expect(qualityReportProblem(new File(['x'], 'r', { type: 'application/pdf' }))).toBeNull();
    expect(qualityReportProblem(new File(['x'], 'r.docx'))).toBe(
      'تقرير ضبط الجودة يجب أن يكون ملف PDF',
    );
    expect(qualityReportProblem(new File([], 'r.pdf'))).toBe('الملف فارغ');
  });
});

describe('StudyQualityReportFile', () => {
  it('shows the report with preview and download, and no upload or print unless allowed', () => {
    const { el } = setup(StudyQualityReportFile, { report: REPORT });
    expect(el.textContent).toContain('تقرير الجودة.pdf');
    expect(el.textContent).toContain('مهندس الجودة');
    const labels = Array.from(el.querySelectorAll('button')).map((b) => b.textContent!.trim());
    expect(labels.some((l) => l.includes('معاينة'))).toBe(true);
    expect(labels.some((l) => l.includes('طباعة'))).toBe(false);
    expect(el.querySelector('input[type=file]')).toBeNull();
  });

  it('offers printing on the archive page', () => {
    const { el } = setup(StudyQualityReportFile, { report: REPORT, printable: true });
    expect(
      Array.from(el.querySelectorAll('button')).some((b) => b.textContent!.includes('طباعة')),
    ).toBe(true);
  });

  it('uploads a PDF to the task and emits the completed task', () => {
    const { fixture, c, el, http } = setup(StudyQualityReportFile, { report: null, taskId: 12 });
    expect(el.textContent).toContain('رفع التقرير (PDF)');
    let done: StageTask | null = null;
    c.uploaded.subscribe((t) => (done = t));
    pick(
      el.querySelector<HTMLInputElement>('input[type=file]')!,
      new File(['%PDF'], 'تقرير.pdf', { type: 'application/pdf' }),
    );
    const req = http.expectOne('/api/StudyTasks/QualityReport/12');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('file')).toBeInstanceOf(File);
    req.flush({ id: 12, progress: 100, qualityReport: REPORT });
    expect(done).toMatchObject({ id: 12, progress: 100 });
    fixture.detectChanges();
    expect(c.progress()).toBeNull();
    http.verify();
  });

  it('refuses a non-PDF without calling the server, and labels replacement once a report exists', () => {
    const { fixture, c, el, http } = setup(StudyQualityReportFile, { report: REPORT, taskId: 12 });
    expect(el.textContent).toContain('استبدال التقرير');
    pick(el.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'report.docx'));
    http.expectNone('/api/StudyTasks/QualityReport/12');
    fixture.detectChanges();
    expect(c.error()).toBe('تقرير ضبط الجودة يجب أن يكون ملف PDF');
    expect(el.textContent).toContain('يجب أن يكون ملف PDF');
  });
});

describe('StudyTaskProgressDialog on the quality report task', () => {
  const task = (qualityReport: StudyQualityReport | null) =>
    ({
      id: 12,
      title: 'رفع تقرير ضبط الجودة',
      projectCode: 'P',
      stageName: 'تقرير ضبط الجودة',
      assignedByName: 'النظام',
      progress: 0,
      status: StudyTaskStatus.NotStarted,
      isQualityReport: true,
      qualityReport,
    }) as unknown as StageTask;

  it('allows partial progress but not completion until the report is uploaded', () => {
    const { fixture, c, el } = setup(StudyTaskProgressDialog, { task: task(null) });
    expect(el.textContent).toContain('تكتمل المهمة برفع تقرير ضبط الجودة');
    expect(c.statusOptions().some((s) => s.value === StudyTaskStatus.Done)).toBe(false);
    c.form.controls.progress.setValue(50);
    c.sync();
    expect(c.form.valid).toBe(true);
    c.form.controls.progress.setValue(100);
    c.sync();
    expect(c.form.hasError('needsReport')).toBe(true);
    fixture.detectChanges();
    c.save();
    TestBed.inject(HttpTestingController).expectNone('/api/StudyTasks/Progress/12');
  });

  it('places no limit once the report exists', () => {
    const { c } = setup(StudyTaskProgressDialog, { task: task(REPORT) });
    c.form.controls.progress.setValue(100);
    c.sync();
    expect(c.form.valid).toBe(true);
  });
});
