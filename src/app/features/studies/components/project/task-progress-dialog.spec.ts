import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StageTask, StudyTaskStatus } from '../../data-access/studies.models';
import { StudyTaskProgressDialog } from './task-progress-dialog';

const task = (progress: number, status: StudyTaskStatus) =>
  ({
    id: 7,
    title: 'المخططات المعمارية',
    projectCode: 'P',
    stageName: 'التصميم',
    assignedByName: 'رئيس القسم',
    progress,
    status,
    isQualityReport: false,
    qualityReport: null,
  }) as unknown as StageTask;

function setup(t: StageTask) {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(StudyTaskProgressDialog);
  fixture.componentRef.setInput('task', t);
  fixture.detectChanges();
  return {
    fixture,
    c: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
  };
}

describe('StudyTaskProgressDialog — progress only goes up', () => {
  it('rejects a lower percentage than the saved one and does not save it', () => {
    const { fixture, c, el, http } = setup(task(40, StudyTaskStatus.InProgress));
    c.form.controls.progress.setValue(30);
    c.sync();
    fixture.detectChanges();
    expect(c.form.hasError('decrease')).toBe(true);
    expect(el.querySelector('.form-error')?.textContent).toContain('40%');
    c.save();
    http.expectNone('/api/StudyTasks/Progress/7');
  });

  it('accepts the same or a higher percentage', () => {
    const { c } = setup(task(40, StudyTaskStatus.InProgress));
    expect(c.form.valid).toBe(true);
    c.form.controls.progress.setValue(60);
    c.sync();
    expect(c.form.valid).toBe(true);
    expect(c.form.controls.status.value).toBe(StudyTaskStatus.InProgress);
  });

  it('snaps the slider back to the saved percentage', () => {
    const { c } = setup(task(40, StudyTaskStatus.InProgress));
    c.form.controls.progress.setValue(10);
    c.slide();
    expect(c.form.controls.progress.value).toBe(40);
    expect(c.form.valid).toBe(true);
  });

  it('never moves the status back', () => {
    const { c } = setup(task(0, StudyTaskStatus.InProgress));
    expect(c.statusOptions().map((s) => s.value)).toEqual([
      StudyTaskStatus.InProgress,
      StudyTaskStatus.Done,
    ]);
    c.sync();
    expect(c.form.controls.status.value).toBe(StudyTaskStatus.InProgress);
  });

  it('keeps a done task done', () => {
    const { c } = setup(task(100, StudyTaskStatus.Done));
    expect(c.statusOptions().map((s) => s.value)).toEqual([StudyTaskStatus.Done]);
  });
});
