import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { supervisionTest } from '../../testing/supervision-testing';
import { PageTabs } from './page-tabs';

describe('PageTabs', () => {
  const tabs = [
    { id: 'contracts', label: 'العقود' },
    { id: 'guarantees', label: 'الكفالات' },
  ];
  function open(keeps: string[] | null) {
    const t = supervisionTest({ query: { status: '3', branch: '6' } });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    t.create(PageTabs, { tabs, active: 'contracts', keeps }).button('الكفالات')!.click();
    return navigate.mock.lastCall?.[1];
  }

  it('keeps the rest of the link by default', () => {
    expect(open(null)).toEqual({
      queryParams: { tab: 'guarantees' },
      queryParamsHandling: 'merge',
    });
  });

  it('does not carry the filters of one list to the next', () => {
    expect(open(['branch'])).toEqual({
      queryParams: { branch: '6', tab: 'guarantees' },
      queryParamsHandling: 'replace',
    });
  });
});
