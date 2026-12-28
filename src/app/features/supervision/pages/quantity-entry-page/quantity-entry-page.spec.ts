import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { supervisionTest } from '../../testing/supervision-testing';
import { quantityFixture, surveyFixture } from '../../testing/report-fixtures';
import { QuantityEntryPage } from './quantity-entry-page';

describe('QuantityEntryPage', () => {
  function open(report = quantityFixture()) {
    const t = supervisionTest({ id: 340 });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(QuantityEntryPage);
    const request = t.http.expectOne((r) =>
      r.url.startsWith('/api/SupervisionQuantityReports/Get/340'),
    );
    expect(request.request.urlWithParams).toContain('allItems=true');
    request.flush(report);
    view.fixture.detectChanges();
    const rows = view.c.form.controls.lines.controls;
    return { ...t, ...view, navigate, rows };
  }

  it('كل بنود العقد تظهر، ويُرسل ما كُتبت كميته وحده ومنه الصفر', () => {
    const { c, rows, sent, navigate } = open();
    expect(rows).toHaveLength(3);
    rows[1].patchValue({ execution: 0 });
    expect(c.writtenCount()).toBe(2);
    c.save();
    const request = sent('PUT', 'SupervisionQuantityReports/Update/340');
    expect(request.request.body).toMatchObject({
      contractId: 12,
      periodFrom: '2026-12-01',
      people: null,
      rowVersion: 'v1',
      lines: [
        {
          contractItemId: 501,
          executionQuantity: 42,
          supervisionQuantity: 40,
          contractorQuantity: 45,
        },
        { contractItemId: 502, executionQuantity: 0, supervisionQuantity: null },
      ],
    });
    expect(request.request.body.lines).toHaveLength(2);
    request.flush(quantityFixture());
    expect(navigate).toHaveBeenCalledWith(['/supervision/quantities', 340]);
  });

  it('الإجمالي بعد المحضر: الإشراف قبل التنفيذ، والمقاول وحده لا يُحسب، والزائد يُذكر', () => {
    const { c, rows, fixture, text } = open();
    expect(c.total(rows[0])).toBe(90);
    rows[0].patchValue({ supervision: 60.5 });
    expect(c.total(rows[0])).toBe(110.5);
    expect(c.over(rows[0])).toBe(10.5);
    fixture.detectChanges();
    expect(text()).toContain('زاد 10.5');
    rows[1].patchValue({ contractor: 30 });
    expect(c.total(rows[1])).toBe(10);
  });

  it('التراكمي يحل محل ما قبله', () => {
    const { c, rows } = open(quantityFixture({ isCumulative: true }));
    expect(c.total(rows[0])).toBe(40);
  });

  it('الحصر الفعلي: قياس المساحة وما رفعه المقاول والفارق بينهما، ولا عمود لفريقي التنفيذ والإشراف', () => {
    const { c, rows, text, el, fixture, sent } = open(surveyFixture());
    expect(el.querySelector('[formControlName="execution"]')).toBeNull();
    expect(c.gap(rows[0])).toBe(-8.5);
    expect(c.gap(rows[1])).toBeNull();
    rows[0].patchValue({ survey: 103 });
    fixture.detectChanges();
    expect(text()).toContain('زاد عن العقد 3');
    rows[1].patchValue({ survey: 0 });
    c.save();
    expect(sent('PUT', 'SupervisionQuantityReports/Update/340').request.body.lines).toMatchObject([
      { contractItemId: 501, surveyQuantity: 103, contractorQuantity: 104.5 },
      { contractItemId: 502, surveyQuantity: 0, contractorQuantity: null },
    ]);
  });

  it('البحث يضيّق العرض ولا يُسقط ما كُتب خارجه عند الحفظ', () => {
    const { c, el, fixture, sent } = open();
    c.find('B1');
    fixture.detectChanges();
    expect(el.querySelectorAll('fieldset.row')).toHaveLength(1);
    c.save();
    const { lines } = sent('PUT', 'SupervisionQuantityReports/Update/340').request.body;
    expect(lines[0].contractItemId).toBe(501);
  });

  it('خطأ في بند يخفيه البحث: يُفتح البند ويُسمّى', () => {
    const { c, rows, el, fixture, http, text } = open();
    rows[1].patchValue({ note: 'لم يبدأ' });
    c.find('B1');
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('راجع كميات البند A2');
    expect(el.querySelectorAll('fieldset.row')).toHaveLength(3);
  });

  it('محضر مؤرشف لا تُعدَّل كمياته: يعود إلى صفحته', () => {
    const { navigate } = open(quantityFixture({}, { canEdit: false, statusName: 'مؤرشفة' }));
    expect(navigate).toHaveBeenCalledWith(['/supervision/quantities', 340]);
  });
});
