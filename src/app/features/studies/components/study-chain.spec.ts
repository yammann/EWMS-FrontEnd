import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StudyChain, StudyDiwanStage, StudyQualityPhase } from '../data-access/studies.models';
import { StudyChainView } from './study-chain';

const chain = (over: Partial<StudyChain> = {}): StudyChain => ({
  requestId: 1, requestNumber: 'REQ-26-0001', requestStatus: 3,
  assignmentId: 2, assignmentNumber: 'IPA-26-0001', assignmentStatus: 2,
  responseId: null, responseStatus: null, startOrderId: null, startOrderNumber: null, startOrderStatus: null,
  projectId: null, projectCode: null, projectStatus: null, ...over
});

function open(c: StudyChain, current: 'requests' | 'assignments' | 'project' | null = 'assignments') {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(StudyChainView);
  fixture.componentRef.setInput('chain', c);
  fixture.componentRef.setInput('current', current);
  fixture.detectChanges();
  return { fixture, view: fixture.componentInstance, steps: Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li')) };
}

describe('StudyChainView', () => {
  it('shows the Diwan transaction between the response and the start order, linked once created', () => {
    const { steps } = open(chain({ responseId: 3, responseStatus: 3, diwanId: 6, diwanNumber: 'DWN-26-0001', diwanStatus: 2,
      diwanStage: StudyDiwanStage.AtBranchHead }));
    expect(steps[3].textContent).toContain('معاملة الديوان');
    expect(steps[3].textContent).toContain('بانتظار رئيس الفرع');
    expect(steps[3].querySelector('a')?.getAttribute('href')).toBe('/studies/diwan/6');
    expect(steps[3].classList.contains('wait')).toBe(true);
    expect(steps[4].textContent).toContain('لم يصدر بعد');
  });
  it('shapes each step by its state: done, waiting, missing', () => {
    const { view, steps } = open(chain());
    expect(view.steps().map(s => view.tone(s))).toEqual(['done', 'wait', 'missing', 'missing', 'missing', 'missing']);
    expect(steps.map(li => li.className.includes('done') ? 'done' : li.className.includes('wait') ? 'wait' : 'missing'))
      .toEqual(['done', 'wait', 'missing', 'missing', 'missing', 'missing']);
    expect(steps[2].textContent).toContain('لم يصدر بعد');
  });

  it('fills the line only after a finished step that has a next one, and marks the current step', () => {
    const { view, steps } = open(chain());
    expect([0, 1, 2, 3].map(i => view.filled(i))).toEqual([true, false, false, false]);
    expect([0, 1, 2, 3].map(i => view.linked(i))).toEqual([true, false, false, false]);
    expect(steps[1].classList.contains('current')).toBe(true);
    expect(steps[1].getAttribute('aria-current')).toBe('step');
    expect(steps[0].getAttribute('aria-current')).toBeNull();
  });

  it('links other steps but not the current one, and maps project statuses', () => {
    const done = chain({ responseId: 3, responseStatus: 3, startOrderId: 4, startOrderNumber: 'PIO-26-0001', startOrderStatus: 3,
      projectId: 5, projectCode: 'ST-26-001', projectStatus: 3 });
    const { view, steps } = open(done, 'project');
    expect(view.steps().map(s => view.tone(s))).toEqual(['done', 'wait', 'done', 'done', 'done']);
    expect(view.steps().some(s => s.key === 'diwan')).toBe(false);
    expect(steps[0].querySelector('a')?.getAttribute('href')).toBe('/studies/requests/1');
    expect(steps[4].querySelector('a')).toBeNull();
    expect(steps[4].textContent).toContain('مكتمل');
    expect(open(chain({ projectId: 5, projectCode: 'ST-26-001', projectStatus: 4 })).view.tone({ number: 'x', status: 5 } as never)).toBe('off');
  });

  it('adds one quality-control node after the project from the chain, on any document page', () => {
    const running = chain({ diwanId: 6, diwanNumber: 'DWN-26-0001', diwanStage: StudyDiwanStage.CentralApproved,
      startOrderId: 4, startOrderNumber: 'PIO-26-0001', startOrderStatus: 3, projectId: 5, projectCode: 'ST-26-001', projectStatus: 1 });
    // خادم أقدم بلا الخطوة، أو لا مشروع بعد: لا عقدة
    expect(open(running, 'project').view.steps().some(s => s.key === 'quality')).toBe(false);
    expect(open(chain({ projectQualityPhase: 1 })).view.steps().some(s => s.key === 'quality')).toBe(false);
    // صفحة مستند غير المشروع (الطلب) تعرضها أيضاً
    expect(open({ ...running, projectQualityPhase: 2 }, 'requests').view.steps().at(-2)?.key).toBe('quality');

    const states = [
      { phase: StudyQualityPhase.Execution, returned: false, tone: 'missing', text: 'بعد إغلاق مراحل العمل' },
      { phase: StudyQualityPhase.QualityControl, returned: false, tone: 'wait', text: 'عند ضبط الجودة' },
      { phase: StudyQualityPhase.QualityApproved, returned: false, tone: 'done', text: 'اعتمده ضبط الجودة' },
      { phase: StudyQualityPhase.ScheduleUploaded, returned: false, tone: 'done', text: 'اعتمده ضبط الجودة' },
      { phase: StudyQualityPhase.Execution, returned: true, tone: 'bad', text: 'أُعيد إلى الأقسام' }
    ] as const;
    for (const q of states) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideRouter([])] });
      const fixture = TestBed.createComponent(StudyChainView);
      fixture.componentRef.setInput('chain', { ...running, projectQualityPhase: q.phase, projectQualityReturned: q.returned });
      fixture.componentRef.setInput('current', 'project');
      fixture.detectChanges();
      const view = fixture.componentInstance;
      const quality = view.steps().at(-2)!;
      expect(view.steps().filter(s => s.key === 'quality')).toHaveLength(1);
      expect(quality.label).toBe('ضبط الجودة');
      expect(view.tone(quality)).toBe(q.tone);
      const items = (fixture.nativeElement as HTMLElement).querySelectorAll('li');
      expect(items[items.length - 2].textContent).toContain(q.text);
    }
  });

  it('adds the mandatory execution-schedule node after quality control', () => {
    const running = chain({ diwanId: 6, diwanNumber: 'DWN-26-0001', diwanStage: StudyDiwanStage.CentralApproved,
      startOrderId: 4, startOrderNumber: 'PIO-26-0001', startOrderStatus: 3, projectId: 5, projectCode: 'ST-26-001', projectStatus: 1 });
    expect(open(running, 'project').view.steps().some(s => s.key === 'schedule')).toBe(false);

    const states = [
      { phase: StudyQualityPhase.Execution, tone: 'missing', text: 'بعد اعتماد ضبط الجودة' },
      { phase: StudyQualityPhase.QualityControl, tone: 'missing', text: 'بعد اعتماد ضبط الجودة' },
      { phase: StudyQualityPhase.QualityApproved, tone: 'wait', text: 'بانتظار الرفع' },
      { phase: StudyQualityPhase.ScheduleUploaded, tone: 'done', text: 'رُفع المخطط' }
    ] as const;
    for (const q of states) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideRouter([])] });
      const fixture = TestBed.createComponent(StudyChainView);
      fixture.componentRef.setInput('chain', { ...running, projectQualityPhase: q.phase });
      fixture.componentRef.setInput('current', 'project');
      fixture.detectChanges();
      const view = fixture.componentInstance;
      const last = view.steps().at(-1)!;
      expect(last.key).toBe('schedule');
      expect(last.label).toBe('مخطط التنفيذ الزمني');
      expect(view.tone(last)).toBe(q.tone);
      expect((fixture.nativeElement as HTMLElement).querySelector('li:last-child')!.textContent).toContain(q.text);
    }
  });
});
