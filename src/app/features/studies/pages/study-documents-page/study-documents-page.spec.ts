import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { StudyAccess } from '../../data-access/study-access';
import { StudyDocumentsPage } from './study-documents-page';

function open(type: string | null, permissions: string[]) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { queryParamMap: of(convertToParamMap(type ? { type } : {})) },
      },
      {
        provide: AuthService,
        useValue: {
          hasPermission: (p: string) => permissions.includes(p),
          currentUser: () => null,
        },
      },
      { provide: StudyAccess, useValue: { can: () => ({ createRequest: false }) } },
    ],
  });
  const fixture = TestBed.createComponent(StudyDocumentsPage);
  fixture.detectChanges();
  return { fixture, page: fixture.componentInstance, http: TestBed.inject(HttpTestingController) };
}

describe('StudyDocumentsPage Diwan tab', () => {
  it('places Diwan transactions between responses and start orders', () => {
    const { page } = open(null, [
      'ViewStudyRequests',
      'ViewStudyResponses',
      'ViewStudyStartOrders',
      'ViewStudyDiwanTransactions',
    ]);
    expect(page.tabs()).toEqual(['requests', 'responses', 'diwan', 'startOrders']);
  });

  it('shows the transactions list instead of the documents table', () => {
    const { fixture, http } = open('diwan', ['ViewStudyRequests', 'ViewStudyDiwanTransactions']);
    http
      .expectOne('/api/StudyDiwanTransactions/GetAll?page=1&pageSize=20')
      .flush({ items: [], totalCount: 0 });
    http.expectNone((r) => r.url.includes('StudyRequests'));
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-study-diwan-list'),
    ).not.toBeNull();
  });

  it('opens on the Diwan tab for a user who sees nothing else', () => {
    const { page, http } = open(null, ['ViewStudyDiwanTransactions']);
    expect(page.diwan()).toBe(true);
    http
      .expectOne('/api/StudyDiwanTransactions/GetAll?page=1&pageSize=20')
      .flush({ items: [], totalCount: 0 });
  });

  it('hides the tab without its permission', () => {
    const { page, http } = open('diwan', ['ViewStudyRequests']);
    expect(page.tabs()).toEqual(['requests']);
    expect(page.diwan()).toBe(false);
    http
      .expectOne((r) => r.url.startsWith('/api/StudyRequests/GetAll'))
      .flush({ items: [], totalCount: 0 });
  });
});
