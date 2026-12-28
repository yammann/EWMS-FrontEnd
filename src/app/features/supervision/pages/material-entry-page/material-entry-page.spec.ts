import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { supervisionTest } from '../../testing/supervision-testing';
import { materialFixture } from '../../testing/report-fixtures';
import { MaterialEntryPage } from './material-entry-page';

describe('MaterialEntryPage', () => {
  function open(report = materialFixture()) {
    const t = supervisionTest({ id: 340 });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(MaterialEntryPage);
    t.answer('SupervisionMaterialReports/Get/340', report);
    view.fixture.detectChanges();
    return { ...t, ...view, rows: view.c.form.controls.lines.controls };
  }

  it('الفرق وقيمته أثناء الكتابة، والفارغ من الكميات صفر عند الإرسال', () => {
    const { c, rows, sent } = open();
    expect(c.difference(rows[0])).toBe(0.5);
    expect(c.value(rows[0])).toBe(325);
    c.add();
    rows[1].patchValue({ material: 'إسمنت', unit: 'كيس', withdrawnQuantity: 10, unitPrice: 2 });
    expect(c.total()).toBe(345);
    c.save();
    const body = sent('PUT', 'SupervisionMaterialReports/Update/340').request.body;
    expect(body).toMatchObject({ contractId: 12, quantityReportId: 340, people: null });
    expect(body.lines[1]).toEqual({
      materialCode: null,
      material: 'إسمنت',
      unit: 'كيس',
      withdrawnQuantity: 10,
      executedQuantity: 0,
      returnedQuantity: 0,
      unitPrice: 2,
      proposedAction: null,
    });
  });

  it('مادة ناقصة توقف الحفظ وتُسمّى برقمها', () => {
    const { c, http, fixture, text } = open();
    c.add();
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('أكمل المادة 2 قبل الحفظ');
    expect(text()).toContain('اكتب اسم المادة');
  });
});
