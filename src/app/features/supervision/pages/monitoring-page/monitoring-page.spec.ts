import { supervisionTest } from '../../testing/supervision-testing';
import { MonitoringPage } from './monitoring-page';

describe('MonitoringPage', () => {
  const tabs = (permissions?: string[]) => {
    const { el } = supervisionTest({ permissions }).create(MonitoringPage);
    return {
      el,
      labels: [...el.querySelectorAll('[role=tab]')].map((t) => t.textContent),
    };
  };

  it('offers the three tabs, starting with the dashboard', () => {
    const { el, labels } = tabs();
    expect(labels).toEqual(['اللوحة', 'المعاملات المنتظرة', 'المؤشرات']);
    expect(el.querySelector('app-contracting-dashboard')).not.toBeNull();
  });

  it('opens straight on the indicators for someone who holds them alone', () => {
    const { el, labels } = tabs(['ViewSupervisionIndicators']);
    expect(labels).toEqual([]);
    expect(el.querySelector('app-indicators-panel')).not.toBeNull();
  });
});
