import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { StageTask, StudyTaskStatus } from '../../data-access/studies.models';
import { StudyMyTasksPage } from './study-my-tasks-page';

const task = (status: StudyTaskStatus, progress: number) =>
  ({ id: 3, title: 'مهمة', status, progress, canUpdateProgress: true }) as unknown as StageTask;
const drag = (t: StageTask) => ({ data: t }) as unknown as CdkDrag<StageTask>;
const column = (status: StudyTaskStatus) =>
  ({ data: status }) as unknown as CdkDropList<StudyTaskStatus>;

function open() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(StudyMyTasksPage);
  return { page: fixture.componentInstance, http: TestBed.inject(HttpTestingController) };
}

describe('StudyMyTasksPage drag — progress only goes forward', () => {
  it('lets a card move forward or stay, never back', () => {
    const { page } = open();
    const inProgress = drag(task(StudyTaskStatus.InProgress, 40));
    expect(page.canDrop(inProgress, column(StudyTaskStatus.NotStarted))).toBe(false);
    expect(page.canDrop(inProgress, column(StudyTaskStatus.InProgress))).toBe(true);
    expect(page.canDrop(inProgress, column(StudyTaskStatus.Done))).toBe(true);
    const done = drag(task(StudyTaskStatus.Done, 100));
    expect(page.canDrop(done, column(StudyTaskStatus.InProgress))).toBe(false);
  });

  it('ignores a backward drop without calling the server', async () => {
    const { page, http } = open();
    const t = task(StudyTaskStatus.Done, 100);
    await page.drop({
      item: { data: t },
      container: { data: StudyTaskStatus.NotStarted },
      previousContainer: { data: StudyTaskStatus.Done },
    } as unknown as CdkDragDrop<StudyTaskStatus>);
    http.expectNone((r) => r.url.includes('/StudyTasks/Progress'));
  });
});
