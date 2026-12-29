import { TestBed } from '@angular/core/testing';
import { ProgressAxis } from './progress-axis';

describe('ProgressAxis', () => {
  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(ProgressAxis);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const bars = [...el.querySelectorAll('[role=progressbar]')];
    return { el, bars, text: (el.textContent ?? '').replace(/\s+/g, ' ') };
  }

  it('says how far the work is behind the time', () => {
    const { text, bars } = render({ elapsed: 60, progress: 42, measured: true });
    expect(bars.map((b) => b.getAttribute('aria-valuenow'))).toEqual(['60', '42']);
    expect(text).toContain('الإنجاز خلف المدة بـ 18 نقطة');
    expect(text).toContain('مقيس من محاضر الحصر');
  });

  it('puts both bars on one longer axis once the time has run out', () => {
    const { bars, el } = render({ elapsed: 125, progress: 50 });
    expect(bars.map((b) => b.getAttribute('aria-valuemax'))).toEqual(['125', '125']);
    expect(el.querySelector<HTMLElement>('.work')!.style.inlineSize).toBe('40%');
    expect(el.querySelectorAll('.limit').length).toBe(2);
  });

  it('shows only the work when there is no single duration, and a dash without a figure', () => {
    const { bars, text } = render({ progress: null });
    expect(bars.length).toBe(1);
    expect(text).toContain('—');
  });

  it('says why there is no figure when it is told', () => {
    expect(render({ progress: null, missing: 'ينقص سعر الصرف' }).text).toContain('ينقص سعر الصرف');
    expect(render({ progress: 40, missing: 'ينقص سعر الصرف' }).text).not.toContain('سعر الصرف');
  });

  it('keeps the time bar on the first day (0%)', () => {
    expect(render({ elapsed: 0, progress: null }).bars.length).toBe(2);
  });
});
