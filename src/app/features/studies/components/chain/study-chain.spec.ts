import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { StepChain } from '@shared/ui/step-chain';
import { StudyChain, StudyDiwanStage, StudyQualityPhase } from '../../data-access/studies.models';
import { StudyChainView } from './study-chain';

const chain = (over: Partial<StudyChain> = {}): StudyChain => ({
  requestId: 1,
  requestNumber: 'REQ-26-0001',
  requestStatus: 3,
  assignmentId: 2,
  assignmentNumber: 'IPA-26-0001',
  assignmentStatus: 2,
  responseId: null,
  responseStatus: null,
  startOrderId: null,
  startOrderNumber: null,
  startOrderStatus: null,
  projectId: null,
  projectCode: null,
  projectStatus: null,
  ...over,
});

/** السطر الثاني تحت عنوان الخطوة (حالتها)، أو null إن لم يُعرض شيء */
const stateOf = (li: Element) => li.querySelector('.state')?.textContent?.trim() ?? null;

/** العجلة المشتركة داخل سلسلة الدراسة */
const wheel = (fixture: ComponentFixture<StudyChainView>) =>
  fixture.debugElement.query(By.directive(StepChain)).componentInstance as StepChain;

function open(
  c: StudyChain,
  current: 'requests' | 'assignments' | 'project' | null = 'assignments',
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(StudyChainView);
  fixture.componentRef.setInput('chain', c);
  fixture.componentRef.setInput('current', current);
  fixture.detectChanges();
  return {
    fixture,
    view: wheel(fixture),
    steps: Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li')),
  };
}

describe('StudyChainView', () => {
  it('shows the Diwan transaction between the response and the start order, linked once created', () => {
    const { steps } = open(
      chain({
        responseId: 3,
        responseStatus: 3,
        diwanId: 6,
        diwanNumber: 'DWN-26-0001',
        diwanStatus: 2,
        diwanStage: StudyDiwanStage.AtBranchHead,
      }),
    );
    expect(steps[3].textContent).toContain('معاملة الديوان');
    expect(steps[3].textContent).toContain('بانتظار رئيس الفرع');
    expect(steps[3].querySelector('a')?.getAttribute('href')).toBe('/studies/diwan/6');
    expect(steps[3].classList.contains('wait')).toBe(true);
    expect(steps[4].textContent).toContain('لم يصدر بعد');
  });
  it('shapes each step by its state: done, waiting, missing', () => {
    const { view, steps } = open(chain());
    expect(view.steps().map((s) => s.tone)).toEqual([
      'done',
      'wait',
      'missing',
      'missing',
      'missing',
      'missing',
    ]);
    expect(
      steps.map((li) =>
        li.className.includes('done') ? 'done' : li.className.includes('wait') ? 'wait' : 'missing',
      ),
    ).toEqual(['done', 'wait', 'missing', 'missing', 'missing', 'missing']);
    expect(steps[2].textContent).toContain('لم يصدر بعد');
  });

  it('fills the line only after a finished step that has a next one, and marks the current step', () => {
    const { view, steps } = open(chain());
    expect([0, 1, 2, 3].map((i) => view.filled(i))).toEqual([true, false, false, false]);
    expect([0, 1, 2, 3].map((i) => view.linked(i))).toEqual([true, false, false, false]);
    expect(steps[1].classList.contains('current')).toBe(true);
    expect(steps[1].getAttribute('aria-current')).toBe('step');
    expect(steps[0].getAttribute('aria-current')).toBeNull();
  });

  it('links other steps but not the current one, and maps project statuses', () => {
    const done = chain({
      responseId: 3,
      responseStatus: 3,
      startOrderId: 4,
      startOrderNumber: 'PIO-26-0001',
      startOrderStatus: 3,
      projectId: 5,
      projectCode: 'ST-26-001',
      projectStatus: 3,
    });
    const { view, steps } = open(done, 'project');
    expect(view.steps().map((s) => s.tone)).toEqual(['done', 'wait', 'done', 'done', 'done']);
    expect(view.steps().some((s) => s.key === 'diwan')).toBe(false);
    expect(steps[0].querySelector('a')?.getAttribute('href')).toBe('/studies/requests/1');
    expect(steps[4].querySelector('a')).toBeNull();
    expect(steps[4].textContent).toContain('مكتمل');
    expect(
      open(chain({ projectId: 5, projectCode: 'ST-26-001', projectStatus: 4 }))
        .view.steps()
        .find((x) => x.key === 'project')?.tone,
    ).toBe('off');
  });

  it('adds one quality-control node after the project from the chain, on any document page', () => {
    const running = chain({
      diwanId: 6,
      diwanNumber: 'DWN-26-0001',
      diwanStage: StudyDiwanStage.CentralApproved,
      startOrderId: 4,
      startOrderNumber: 'PIO-26-0001',
      startOrderStatus: 3,
      projectId: 5,
      projectCode: 'ST-26-001',
      projectStatus: 1,
    });
    // خادم أقدم بلا الخطوة، أو لا مشروع بعد: لا عقدة
    expect(
      open(running, 'project')
        .view.steps()
        .some((s) => s.key === 'quality'),
    ).toBe(false);
    expect(
      open(chain({ projectQualityPhase: 1 }))
        .view.steps()
        .some((s) => s.key === 'quality'),
    ).toBe(false);
    // صفحة مستند غير المشروع (الطلب) تعرضها أيضاً، بعد المشروع مباشرة
    const keys = open({ ...running, projectQualityPhase: 2 }, 'requests')
      .view.steps()
      .map((s) => s.key);
    expect(keys.slice(keys.indexOf('project'))).toEqual([
      'project',
      'quality',
      'schedule',
      'archive',
      'handover',
    ]);

    // قبل أن يبلغها المشروع: العنوان وحده، بلا سطر ثانٍ (لا «بعد…» ولا «لم يصدر بعد»)
    const states = [
      { phase: StudyQualityPhase.Execution, returned: false, tone: 'missing', text: null },
      {
        phase: StudyQualityPhase.QualityControl,
        returned: false,
        tone: 'wait',
        text: 'عند ضبط الجودة',
      },
      {
        phase: StudyQualityPhase.QualityControl,
        returned: false,
        awaiting: true,
        tone: 'wait',
        text: 'بانتظار رئيس الفرع',
      },
      {
        phase: StudyQualityPhase.QualityApproved,
        returned: false,
        tone: 'done',
        text: 'اعتمده ضبط الجودة',
      },
      {
        phase: StudyQualityPhase.ScheduleUploaded,
        returned: false,
        tone: 'done',
        text: 'اعتمده ضبط الجودة',
      },
      {
        phase: StudyQualityPhase.Archived,
        returned: false,
        tone: 'done',
        text: 'اعتمده ضبط الجودة',
      },
      { phase: StudyQualityPhase.Execution, returned: true, tone: 'bad', text: 'أُعيد إلى الأقسام' },
    ] as const;
    for (const q of states) {
      const { view, steps } = open(
        {
          ...running,
          projectQualityPhase: q.phase,
          projectQualityReturned: q.returned,
          projectQualityAwaitingBranchHead: 'awaiting' in q,
        },
        'project',
      );
      const at = view.steps().findIndex((s) => s.key === 'quality');
      expect(view.steps().filter((s) => s.key === 'quality')).toHaveLength(1);
      expect(view.steps()[at].label).toBe('ضبط الجودة');
      expect(view.steps()[at].tone).toBe(q.tone);
      expect(stateOf(steps[at])).toBe(q.text);
    }
  });

  it('adds the mandatory execution-schedule node after quality control', () => {
    const running = chain({
      diwanId: 6,
      diwanNumber: 'DWN-26-0001',
      diwanStage: StudyDiwanStage.CentralApproved,
      startOrderId: 4,
      startOrderNumber: 'PIO-26-0001',
      startOrderStatus: 3,
      projectId: 5,
      projectCode: 'ST-26-001',
      projectStatus: 1,
    });
    expect(
      open(running, 'project')
        .view.steps()
        .some((s) => s.key === 'schedule'),
    ).toBe(false);

    const states = [
      { phase: StudyQualityPhase.Execution, tone: 'missing', text: null },
      { phase: StudyQualityPhase.QualityControl, tone: 'missing', text: null },
      { phase: StudyQualityPhase.QualityApproved, tone: 'wait', text: 'بانتظار الرفع' },
      // اعتماد المخطط بالتواقيع إجراء داخل العقدة نفسها (2026-12-10): أُكّد الرفع فهو قيد التوقيع حتى تكتمل
      {
        phase: StudyQualityPhase.ScheduleUploaded,
        approved: false,
        tone: 'wait',
        text: 'قيد التوقيع',
      },
      {
        phase: StudyQualityPhase.ScheduleUploaded,
        approved: true,
        tone: 'done',
        text: 'اعتُمد الجدول',
      },
      // بعد الطباعة والأرشفة يبقى المخطط منجزاً
      { phase: StudyQualityPhase.Archived, tone: 'done', text: 'اعتُمد الجدول' },
    ] as const;
    for (const q of states) {
      const approved = 'approved' in q ? q.approved : false;
      const { view, steps } = open(
        { ...running, projectQualityPhase: q.phase, projectScheduleApproved: approved },
        'project',
      );
      const at = view.steps().findIndex((s) => s.key === 'schedule');
      expect(view.steps()[at].label).toBe('الجدول الزمني لتنفيذ المشروع');
      expect(view.steps()[at].tone).toBe(q.tone);
      expect(stateOf(steps[at])).toBe(q.text);
    }
  });

  describe('schedule, archive and handover nodes (2026-12-10)', () => {
    const running = chain({
      diwanId: 6,
      diwanNumber: 'DWN-26-0001',
      diwanStage: StudyDiwanStage.CentralApproved,
      startOrderId: 4,
      startOrderNumber: 'PIO-26-0001',
      startOrderStatus: 3,
      projectId: 5,
      projectCode: 'ST-26-001',
      projectStatus: 1,
    });
    const nodes = (c: StudyChain, current: 'project' | null = 'project') => {
      const { view, steps } = open(c, current as 'project');
      const at = (key: string) => view.steps().findIndex((s) => s.key === key);
      const scheduleAt = at('schedule'),
        archiveAt = at('archive'),
        handoverAt = at('handover');
      return {
        view,
        approval: view.steps()[scheduleAt],
        archive: view.steps()[archiveAt],
        handover: view.steps()[handoverAt],
        approvalLi: steps[scheduleAt],
        archiveLi: steps[archiveAt],
        handoverLi: steps[handoverAt],
        last: view.steps().at(-1),
      };
    };

    it('has no separate approval node: the schedule node is followed by print-and-archive, then the handover confirmation', () => {
      const { view, archive, handover, last } = nodes({
        ...running,
        projectQualityPhase: StudyQualityPhase.QualityControl,
      });
      const keys = view.steps().map((s) => s.key);
      expect(keys.slice(keys.indexOf('schedule'))).toEqual(['schedule', 'archive', 'handover']);
      expect(archive.label).toBe('الطباعة والأرشفة');
      expect(handover.label).toBe('تأكيد التسليم');
      expect(last?.key).toBe('handover');
    });

    it.each([
      {
        phase: StudyQualityPhase.QualityApproved,
        status: 1,
        approved: false,
        approval: ['wait', 'بانتظار الرفع'],
        archive: ['missing', null],
        handover: ['missing', null],
      },
      // أُكّد المخطط وهو قيد التواقيع: الطباعة لم يحن وقتها
      {
        phase: StudyQualityPhase.ScheduleUploaded,
        status: 1,
        approved: false,
        approval: ['wait', 'قيد التوقيع'],
        archive: ['missing', null],
        handover: ['missing', null],
      },
      {
        phase: StudyQualityPhase.ScheduleUploaded,
        status: 1,
        approved: true,
        approval: ['done', 'اعتُمد الجدول'],
        archive: ['wait', 'بانتظار الطباعة'],
        handover: ['missing', null],
      },
      {
        phase: StudyQualityPhase.Archived,
        status: 1,
        approved: true,
        approval: ['done', 'اعتُمد الجدول'],
        archive: ['done', 'طُبعت وأُرشفت'],
        handover: ['wait', 'بانتظار التأكيد'],
      },
      {
        phase: StudyQualityPhase.Archived,
        status: 3,
        approved: true,
        approval: ['done', 'اعتُمد الجدول'],
        archive: ['done', 'طُبعت وأُرشفت'],
        handover: ['done', 'سُلِّم'],
      },
      {
        phase: StudyQualityPhase.Archived,
        status: 4,
        approved: true,
        approval: ['done', 'اعتُمد الجدول'],
        archive: ['done', 'طُبعت وأُرشفت'],
        handover: ['off', 'أُلغي المشروع'],
      },
      // رفض قديم للتسليم يعيد الخطوة 1: العقد متقطعة من جديد، بلا نص تحتها
      {
        phase: StudyQualityPhase.Execution,
        status: 1,
        approved: false,
        approval: ['missing', null],
        archive: ['missing', null],
        handover: ['missing', null],
      },
    ] as const)('phase $phase, project $status, approved $approved', (s) => {
      const { approval, archive, handover, approvalLi, archiveLi, handoverLi } = nodes({
        ...running,
        projectQualityPhase: s.phase,
        projectStatus: s.status,
        projectScheduleApproved: s.approved,
      });
      expect([approval.tone, stateOf(approvalLi)]).toEqual([...s.approval]);
      expect([archive.tone, stateOf(archiveLi)]).toEqual([...s.archive]);
      expect([handover.tone, stateOf(handoverLi)]).toEqual([...s.handover]);
    });

    it('keeps «لم يصدر بعد» for a document step that was not issued yet', () => {
      const { view, steps } = open(chain(), 'assignments');
      expect(stateOf(steps[view.steps().findIndex((s) => s.key === 'responses')])).toBe(
        'لم يصدر بعد',
      );
    });

    it('links the two pages once the project reaches them, but not on the page itself or before', () => {
      const atArchive = nodes({
        ...running,
        projectQualityPhase: StudyQualityPhase.ScheduleUploaded,
        projectScheduleApproved: true,
      });
      expect(atArchive.archiveLi.querySelector('a')?.getAttribute('href')).toBe(
        '/studies/projects/5/archive',
      );
      expect(atArchive.handoverLi.querySelector('a')).toBeNull();

      const signing = { ...running, projectQualityPhase: StudyQualityPhase.Archived };
      expect(nodes(signing).handoverLi.querySelector('a')?.getAttribute('href')).toBe(
        '/studies/projects/5/handover',
      );
      const onHandover = open(signing, 'handover' as never);
      const li = onHandover.steps[onHandover.view.steps().findIndex((s) => s.key === 'handover')];
      expect(li.querySelector('a')).toBeNull();
      expect(li.getAttribute('aria-current')).toBe('step');
    });

    it('keeps the four project steps on a legacy direct-referral regional project', () => {
      const legacy = chain({
        track: 2,
        assignmentId: null,
        assignmentNumber: null,
        assignmentStatus: null,
        projectId: 5,
        projectCode: '1-26-N-7-1',
        projectStatus: 1,
        projectQualityPhase: StudyQualityPhase.ScheduleUploaded,
      });
      expect(
        open(legacy, 'project')
          .view.steps()
          .map((s) => s.key),
      ).toEqual(['requests', 'project', 'quality', 'schedule', 'archive', 'handover']);
    });
  });

  describe('wheel (2026-12-06)', () => {
    const atSchedule = chain({
      responseId: 3,
      responseStatus: 3,
      diwanId: 6,
      diwanNumber: 'DWN-26-0001',
      diwanStage: StudyDiwanStage.CentralApproved,
      startOrderId: 4,
      startOrderNumber: 'PIO-26-0001',
      startOrderStatus: 3,
      projectId: 5,
      projectCode: 'ST-26-001',
      projectStatus: 1,
      projectQualityPhase: StudyQualityPhase.QualityApproved,
    });
    const icons = (fixture: { nativeElement: HTMLElement }) =>
      Array.from(fixture.nativeElement.querySelectorAll('app-step-icon svg')).map((svg) =>
        svg.parentElement!.closest('li')!,
      );

    it('centres the step of the open page, while the running step keeps its pulse', () => {
      const { view, steps } = open(atSchedule, 'requests');
      expect(view.home()).toBe(0);
      expect(view.aimed()).toBe(0);
      expect(view.steps()[view.running()].key).toBe('schedule');
      expect(steps[view.running()].classList.contains('running')).toBe(true);
      expect(open(atSchedule, 'project').view.home()).toBe(5);
      // صفحة ليست في السلسلة: الجارية
      expect(open(atSchedule, null).view.home()).toBe(view.running());
      // دراسة لم تتجاوز التكليف: الجارية التكليف
      expect(open(chain()).view.running()).toBe(1);
    });

    it('opens a step page from its circle, except the open page and steps not reached', () => {
      const { view, steps } = open(atSchedule, 'project');
      const hit = (key: string) =>
        steps[view.steps().findIndex((s) => s.key === key)].querySelector('.dot a.hit');
      expect(hit('requests')?.getAttribute('href')).toBe('/studies/requests/1');
      expect(hit('requests')?.getAttribute('aria-label')).toBe('فتح طلب تجهيز الدراسة');
      expect(hit('diwan')?.getAttribute('href')).toBe('/studies/diwan/6');
      expect(hit('project')).toBeNull();
      expect(hit('quality')).toBeNull();
      expect(hit('archive')).toBeNull();
    });

    it('gives every step its own icon, with a status mark in the corner', () => {
      const { fixture, view, steps } = open(atSchedule, 'project');
      expect(icons(fixture)).toHaveLength(view.steps().length);
      const names = view.steps().map((s) => s.icon);
      expect(names).toEqual([
        'request',
        'assignment',
        'response',
        'diwan',
        'start',
        'project',
        'quality',
        'schedule',
        'archive',
        'handover',
      ]);
      // منجزة = علامة صح، جارية أو لم تصدر = بلا علامة
      expect(steps[0].querySelector('.mark')).not.toBeNull();
      expect(steps[view.running()].querySelector('.mark')).toBeNull();
      expect(steps[view.running()].classList.contains('running')).toBe(true);
    });

    it('opens a step page by clicking anywhere on the step, like its number', () => {
      const { fixture, view, steps } = open(atSchedule, 'project');
      const router = TestBed.inject(Router);
      const go = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      steps[1].querySelector('.label')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();
      expect(router.serializeUrl(go.mock.calls[0][0] as never)).toBe('/studies/assignments/2');
      steps[view.steps().findIndex((s) => s.key === 'schedule')].dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
      expect(router.serializeUrl(go.mock.calls[1][0] as never)).toBe(
        '/studies/projects/5?tab=schedule',
      );
      expect(view.aimed()).toBe(view.home());
    });

    it('turns to a step not issued yet and back by clicking the page step (no back button), and lets links navigate', () => {
      const { fixture, view, steps } = open(atSchedule, 'project');
      const click = (el: Element) => {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        fixture.detectChanges();
      };
      const archive = view.steps().findIndex((s) => s.key === 'archive');
      click(steps[archive].querySelector('.label')!);
      expect(view.aimed()).toBe(archive);
      expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();
      click(steps[5].querySelector('.label')!);
      expect(view.aimed()).toBe(view.home());
      // الضغط على الدائرة أو الرقم لا يدير العجلة (ينقل إلى المستند؛ ctrl كي لا يتنقّل الموجّه في الاختبار)
      for (const link of Array.from(steps[0].querySelectorAll('a'))) {
        link.addEventListener('click', (e) => e.preventDefault());
        link.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }),
        );
        fixture.detectChanges();
        expect(view.aimed()).toBe(view.home());
      }
    });

    it('opens quality control on the project page and the execution schedule on its tab', () => {
      const hits = (current: string) => {
        const { view, steps } = open(atSchedule, current as never);
        return (key: string) =>
          steps[view.steps().findIndex((s) => s.key === key)]
            .querySelector('.dot a.hit')
            ?.getAttribute('href') ?? null;
      };
      const fromRequest = hits('requests');
      expect(fromRequest('quality')).toBe('/studies/projects/5');
      expect(fromRequest('schedule')).toBe('/studies/projects/5?tab=schedule');
      // في صفحة المشروع: الجودة هي الصفحة نفسها، والمخطط تبويبها
      const onProject = hits('project');
      expect(onProject('quality')).toBeNull();
      expect(onProject('schedule')).toBe('/studies/projects/5?tab=schedule');
      // في تبويب المخطط: المشروع والجودة يعودان إلى المراحل والمهام
      const onSchedule = hits('schedule');
      expect(onSchedule('schedule')).toBeNull();
      expect(onSchedule('project')).toBe('/studies/projects/5');
      expect(onSchedule('quality')).toBe('/studies/projects/5');
    });

    it('starts from the step left on the previous page of the same study, not from the beginning', () => {
      const first = open(atSchedule, 'assignments');
      expect(first.view.centered()).not.toBe(1);
      first.fixture.destroy();
      // الصفحة التالية (بلا إعادة ضبط الوحدة: الذاكرة باقية) تبدأ من التكليف وتتجه إلى المشروع
      const next = TestBed.createComponent(StudyChainView);
      next.componentRef.setInput('chain', atSchedule);
      next.componentRef.setInput('current', 'project');
      next.detectChanges();
      expect(wheel(next).centered()).toBe(1);
      expect(wheel(next).aimed()).toBe(5);
      // دراسة أخرى: من أول السلسلة
      next.destroy();
      const other = TestBed.createComponent(StudyChainView);
      other.componentRef.setInput('chain', { ...atSchedule, requestId: 99 });
      other.componentRef.setInput('current', 'project');
      other.detectChanges();
      expect(wheel(other).centered()).toBe(0);
    });

    it('turns with the arrow keys in reading direction, and Home/End', () => {
      const { fixture, view } = open(atSchedule, 'project');
      const stage = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.stage')!;
      const press = (key: string) => {
        stage.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        fixture.detectChanges();
      };
      press('Home');
      expect(view.aimed()).toBe(0);
      // من آخر السلسلة (تأكيد التسليم) أربع خطوات إلى الخلف = المشروع، خطوة الصفحة
      press('End');
      for (let i = 0; i < 4; i++) press('ArrowRight');
      expect(view.aimed()).toBe(view.home());
    });
  });
});
