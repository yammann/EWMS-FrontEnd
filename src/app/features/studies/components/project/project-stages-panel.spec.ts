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
