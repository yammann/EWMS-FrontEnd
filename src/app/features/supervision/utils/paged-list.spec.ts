import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { PagedResult } from '@core/models/paged-result.model';
import { paged, supervisionTest } from '../testing/supervision-testing';
import { PagedList } from './paged-list';

const calls: object[] = [];
let answer: (query: { page: number }) => PagedResult<string> = () => paged(['أ']);

@Component({ template: '' })
class Host {
  search = signal('');
  list = new PagedList<string>({
    filter: () => ({ search: this.search() }),
    fetch: (q): Observable<PagedResult<string>> => {
      calls.push(q);
      return of(answer(q as { page: number }));
    },
  });
}

describe('PagedList', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    answer = () => paged(['أ']);
    supervisionTest();
  });
  afterEach(() => vi.useRealTimers());

  it('loads at once, then gathers filter changes into one request from the first page', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    expect(calls).toEqual([{ search: '', page: 1, pageSize: 20 }]);
    const c = fixture.componentInstance;
    expect(c.list.rows()).toEqual(['أ']);

    c.list.goTo(3);
    for (const text of ['ع', 'عق', 'عقد']) {
      c.search.set(text);
      fixture.detectChanges();
      vi.advanceTimersByTime(100);
    }
    expect(calls).toHaveLength(2);
    vi.advanceTimersByTime(300);
    expect(calls[2]).toEqual({ search: 'عقد', page: 1, pageSize: 20 });
  });

  it('steps back when the last page lost its only row', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    answer = (q) => (q.page > 1 ? paged<string>([], 20) : paged(['أ'], 20));
    fixture.componentInstance.list.goTo(2);
    expect(fixture.componentInstance.list.page()).toBe(1);
    expect(fixture.componentInstance.list.rows()).toEqual(['أ']);
  });
});
