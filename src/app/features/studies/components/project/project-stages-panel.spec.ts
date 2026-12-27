import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { StudyAccess } from '../../data-access/study-access';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { ProjectStage, StudyProject } from '../../data-access/studies.models';
import { StudyProjectStagesPanel } from './project-stages-panel';

const stage = (id: number, over: Partial<ProjectStage> = {}) =>
  ({
    id,
    projectId: 7,
    name: `مرحلة ${id}`,
    linkedDocument: 0,
    isQualityControl: false,
    projectVersion: 1,
    sortOrder: id,
    weight: 20,
    plannedStartDate: '2026-11-01T00:00:00',
    plannedEndDate: '2026-12-30T00:00:00',
    status: 3,
    statusName: 'مغلقة',
    progress: 100,
    tasksTotal: 0,
    tasksDone: 0,
    rowVersion: 'AA==',
    ...over,
  }) as ProjectStage;

function open(stages: ProjectStage[], over: Partial<StudyProject> = {}) {
  const service = {
    changeStageEndDate: vi.fn(() => of({})),
    changeTaskEndDate: vi.fn(() => of({})),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: StudyProjectsService, useValue: service },
      { provide: StudyAccess, useValue: { can: () => ({}) } },
    ],
  });
  const fixture = TestBed.createComponent(StudyProjectStagesPanel);
  fixture.componentRef.setInput('project', {
    id: 7,
    code: 'ST-007',
    version: 1,
    qualityPhase: 1,
    canViewFull: true,
    canCloseStages: true,
    canEditStages: true,
    departments: [],
    stages,
    ...over,
  });
  fixture.componentRef.setInput('tasks', []);
  fixture.detectChanges();
  return { c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, service };
}

describe('StudyProjectStagesPanel reopening a stage', () => {
  it('offers the last closed work stage even with quality stages after it', () => {
    const stages = [stage(1), stage(2), stage(3, { isQualityControl: true })];
    const { c, el } = open(stages);
    expect(stages.map((s) => c.canReopen(s))).toEqual([false, true, false]);
    expect(el.textContent!.match(/إعادة فتح/g)).toHaveLength(1);
  });

  it('skips open stages after it, and offers quality stages at quality control', () => {
    const stages = [stage(1), stage(2, { status: 2 }), stage(3, { isQualityControl: true })];
    const inWork = open(stages);
    expect(stages.map((s) => inWork.c.canReopen(s))).toEqual([true, false, false]);
    TestBed.resetTestingModule();
    const atQuality = open(stages, { qualityPhase: 2 });
    expect(stages.map((s) => atQuality.c.canReopen(s))).toEqual([false, false, true]);
  });

  it('badges earlier-version stages and lets the reopenable one be edited to fit the new cap', () => {
    const stages = [stage(1), stage(2), stage(3, { projectVersion: 2, status: 2 })];
    const { c, el } = open(stages, { version: 2 });
    expect(stages.map((s) => c.previousVersion(s))).toEqual(['V1', 'V1', null]);
    expect(stages.map((s) => c.canEditStage(s))).toEqual([false, true, true]);
    expect(el.querySelectorAll('.tag.version')).toHaveLength(2);
  });

  it('keeps closed stages of the current version locked', () => {
    const stages = [stage(1), stage(2)];
    const { c } = open(stages);
    expect(stages.map((s) => c.canEditStage(s))).toEqual([false, false]);
  });
});

describe('StudyProjectStagesPanel end date', () => {
  it('changes the stage end with a reason and reloads', () => {
    const s = stage(1, { status: 2, canChangeEndDate: true });
    const { c, el, service } = open([s]);
    const changed = vi.fn();
    c.changed.subscribe(changed);
    expect(el.textContent).toContain('تعديل النهاية');
    c.openEndDate('stage', s);
    c.saveEndDate({ date: '2027-01-10', reason: 'تأخر المسح' });
    expect(service.changeStageEndDate).toHaveBeenCalledWith(1, {
      endDate: '2027-01-10',
      reason: 'تأخر المسح',
      rowVersion: 'AA==',
    });
    expect(c.endDateDialog()).toBeNull();
    expect(changed).toHaveBeenCalled();
  });

  it('hides the button where the server does not allow it', () => {
    expect(open([stage(1, { status: 2 })]).el.textContent).not.toContain('تعديل النهاية');
  });
});
