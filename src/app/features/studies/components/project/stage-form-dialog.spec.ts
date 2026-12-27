import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProjectStage, StageTask, StudyProject } from '../../data-access/studies.models';
import { StudyStageFormDialog } from './stage-form-dialog';
import { StudyTaskFormDialog } from './task-form-dialog';

const stage = (id: number, weight: number, over: Partial<ProjectStage> = {}) =>
  ({
    id,
    projectId: 7,
    name: `مرحلة ${id}`,
    linkedDocument: 0,
    isQualityControl: false,
    projectVersion: 1,
    sortOrder: id,
    weight,
    plannedStartDate: null,
    plannedEndDate: null,
    actualStartDate: null,
    status: 1,
    progress: 0,
    responsibleDepartmentId: 3,
    tasksTotal: 0,
    rowVersion: 'AA==',
    ...over,
  }) as ProjectStage;

const project = (stages: ProjectStage[], over: Partial<StudyProject> = {}) =>
  ({
    id: 7,
    code: 'ST-007',
    version: 1,
    qualityPhase: 1,
    canViewFull: true,
    departments: [{ departmentId: 3, departmentName: 'المعماري', members: [] }],
    stages,
    ...over,
  }) as unknown as StudyProject;

function open(p: StudyProject, s: ProjectStage | null = null) {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(StudyStageFormDialog);
  fixture.componentRef.setInput('project', p);
  fixture.componentRef.setInput('stage', s);
  fixture.detectChanges();
  return { c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, fixture };
}

describe('StudyStageFormDialog weights (مجموع أوزان المراحل ≤ 100%)', () => {
  it('shows what is available and refuses more than it', () => {
    const { c, el, fixture } = open(
      project([stage(1, 60), stage(2, 25, { linkedDocument: 1 }), stage(3, 32)]),
    );
    expect(el.textContent).toContain('المتاح 8% (المستخدَم 92% من 100%)');
    // المقترح لمرحلة جديدة لا يتجاوز المتاح
    expect(c.form.controls.weight.value).toBe(8);
    c.form.controls.weight.setValue(9);
    fixture.detectChanges();
    expect(c.form.controls.weight.hasError('budget')).toBe(true);
    expect(el.textContent).toContain('مجموع أوزان المراحل لا يتجاوز 100%');
  });

  it('counts the current version only in a reopened project', () => {
    const stages = [stage(1, 100, { status: 3 }), stage(2, 30, { projectVersion: 2 })];
    expect(open(project(stages, { version: 2 })).el.textContent).toContain('المتاح 70%');
  });

  it('lets an over-cap weight from older data stay or go down, not up', () => {
    const over = [stage(1, 79), stage(2, 40)];
    const { c } = open(project(over), over[1]);
    expect(c.form.controls.weight.valid).toBe(true);
    c.form.controls.weight.setValue(41);
    expect(c.form.controls.weight.valid).toBe(false);
    c.form.controls.weight.setValue(30);
    expect(c.form.controls.weight.valid).toBe(true);
  });

  it('locks a set end date but still sends it', () => {
    const s = stage(1, 20, { plannedEndDate: '2026-12-30T00:00:00', canChangeEndDate: true });
    const { c, el } = open(project([s]), s);
    expect(c.form.controls.plannedEndDate.disabled).toBe(true);
    expect(el.textContent).toContain('تعديل النهاية');
    c.save();
    const request = TestBed.inject(HttpTestingController).expectOne((r) => r.method === 'PUT');
    expect(request.request.body).toMatchObject({ plannedEndDate: '2026-12-30' });
  });

  it('leaves an unset end date open', () => {
    const s = stage(1, 20, { canChangeEndDate: true });
    expect(open(project([s]), s).c.form.controls.plannedEndDate.enabled).toBe(true);
  });
});

describe('StudyTaskFormDialog weights (مجموع أوزان مهام المرحلة ≤ 100%)', () => {
  const task = (id: number, weight: number) => ({ id, weight, title: `مهمة ${id}` }) as StageTask;
  const openTask = (tasks: StageTask[], tasksTotal: number) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const s = stage(1, 50, { tasksTotal });
    const fixture = TestBed.createComponent(StudyTaskFormDialog);
    fixture.componentRef.setInput('project', project([s]));
    fixture.componentRef.setInput('stage', s);
    fixture.componentRef.setInput('tasks', tasks);
    fixture.detectChanges();
    return { c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  };

  it('shows the available weight when every task of the stage is visible', () => {
    const { c, el } = openTask([task(1, 50), task(2, 45)], 2);
    expect(el.textContent).toContain('المتاح 5%');
    expect(c.form.controls.weight.value).toBe(5);
    c.form.controls.weight.setValue(6);
    expect(c.form.controls.weight.hasError('budget')).toBe(true);
  });

  it('does not claim an available weight when some tasks are hidden', () => {
    const { el } = openTask([task(1, 50)], 3);
    expect(el.textContent).not.toContain('المتاح');
    expect(el.textContent).toContain('مجموع أوزان مهام المرحلة لا يتجاوز 100%');
  });
});
