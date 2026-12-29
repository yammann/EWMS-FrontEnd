import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { LIVE_QUIET_MS } from '@core/services/live-reload';
import { NotificationService } from '@core/services/notification.service';
import { ReportPage } from './report-page';

const filter = (key: string) => ({
  key,
  label: key,
  type: 'date',
  required: true,
  dependsOn: null,
  default: '2026-12-01',
  hint: null,
  options: [],
});
const DEFINITION = {
  key: 'supervision-indicators',
  title: 'مؤشرات التعاقد في فترة',
  group: 'الإشراف الهندسي',
  description: '',
  landscape: true,
  filters: [filter('from'), filter('to')],
  previewRows: 50,
  maxExcelRows: 20000,
  maxPrintRows: 2000,
};
const PREVIEW = { filtersText: '', table: { columns: [], rows: [], total: 0 } };

describe('ReportPage', () => {
  const key = DEFINITION.key;
  let http: HttpTestingController;

  function open(query: Record<string, string>) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ key }),
              queryParamMap: convertToParamMap(query),
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.createComponent(ReportPage).detectChanges();
    http.expectOne(`/api/Reports/Definition/${key}`).flush(DEFINITION);
  }
  const preview = () => http.expectOne(`/api/Reports/Preview/${key}`);

  it('opens with the filters of the link that led to it', () => {
    open({ from: '2026-10-01', to: '2026-12-31' });
    expect(preview().request.body).toEqual({ filters: { from: '2026-10-01', to: '2026-12-31' } });
  });

  it('refreshes the preview when anything in supervision is saved', () => {
    vi.useFakeTimers();
    try {
      open({});
      preview().flush(PREVIEW);
      TestBed.inject(NotificationService).dataChanged$.next({
        topics: ['supervision'],
        keys: null,
        origin: null,
      });
      vi.advanceTimersByTime(LIVE_QUIET_MS);
      preview().flush(PREVIEW);
    } finally {
      vi.useRealTimers();
    }
  });
});
