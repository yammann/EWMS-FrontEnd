import { supervisionTest } from '../../testing/supervision-testing';
import { QuantitySummaryPanel } from './quantity-summary-panel';

const item = (id: number, executed: number) => ({
  contractItemId: id,
  code: `A${id}`,
  description: 'بند',
  unit: 'م3',
  contractQuantity: 100,
  executedQuantity: executed,
  remainingQuantity: Math.max(0, 100 - executed),
  overrunQuantity: Math.max(0, executed - 100),
  executedPercent: executed,
  executedValue: executed * 10,
});

describe('QuantitySummaryPanel', () => {
  it('البند المتجاوز يقول كم زاد، ويُصفّى وحده', () => {
    const { create, answer } = supervisionTest();
    const { fixture, text, el, c } = create(QuantitySummaryPanel, { contractId: 12 });
    answer('SupervisionQuantityReports/Summary/12', {
      contractId: 12,
      currency: 1,
      itemsValue: 2000,
      measuredPercent: 70,
      executedValue: 1520,
      reportsCount: 2,
      lastReportId: 340,
      lastReportNumber: 'P04-26-0002',
      lastPeriodTo: '2026-12-25T00:00:00',
      hasFinalReport: false,
      items: [item(1, 40), item(2, 112)],
    });
    fixture.detectChanges();
    expect(text()).toContain('70%');
    expect(text()).toContain('زاد 12');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    c.overOnly.set(true);
    fixture.detectChanges();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(el.querySelector<HTMLElement>('.bar i')!.style.inlineSize).toBe('100%');
  });
});
