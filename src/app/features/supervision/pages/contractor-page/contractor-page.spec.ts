import { supervisionTest } from '../../testing/supervision-testing';
import { ContractorPage } from './contractor-page';

const CONTRACTOR = {
  id: 4,
  kind: 1,
  kindName: 'مقاول',
  name: 'شركة البناء',
  companyName: null,
  phone: '0933123456',
  status: 1,
  statusName: 'نشط',
  statusReason: null,
  statusUntil: null,
  isEligible: true,
  warnings: ['انتهى السجل التجاري'],
  rating: null,
  contractsCount: 3,
  openContractsCount: 1,
  createdByName: 'مدير',
  createdAt: '2026-12-01T10:00:00',
  rowVersion: 'v1',
  canEdit: true,
  canDelete: false,
  canChangeStatus: true,
};

describe('ContractorPage', () => {
  function open(contractor: object = CONTRACTOR) {
    const t = supervisionTest({ id: 4 });
    const view = t.create(ContractorPage);
    t.answer('SupervisionContractors/Get/4', contractor);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('shows the record with its document warnings, and no delete for one with contracts', () => {
    const { text, button } = open();
    expect(text()).toContain('شركة البناء');
    expect(text()).toContain('انتهى السجل التجاري');
    expect(text()).toContain('3 عقود');
    expect(button('حذف')).toBeUndefined();
  });

  it('التصنيف من البطاقات المؤرشفة، وآخرها بتوصيتها', () => {
    const { text } = open({
      ...CONTRACTOR,
      rating: {
        count: 2,
        averagePercent: 81.5,
        averageGradeName: 'جيد جداً',
        lastDate: '2026-12-20T00:00:00',
        lastGradeName: 'جيد',
        lastRecommendationName: 'الاستمرار مع إنذار',
      },
    });
    expect(text()).toContain('من بطاقتين. آخرها 2026/12/20: جيد، والتوصية الاستمرار مع إنذار');
  });

  it('asks for a reason before suspending, then shows why it cannot be picked', () => {
    const { button, el, http, sent, text, fixture } = open();
    button('إيقاف أو حرمان')!.click();
    fixture.detectChanges();
    const submit = () => {
      el.querySelector<HTMLFormElement>('app-contractor-status-dialog form')!.dispatchEvent(
        new Event('submit'),
      );
      fixture.detectChanges();
    };
    submit();
    http.expectNone('/api/SupervisionContractors/Status/4');
    expect(text()).toContain('اكتب سبب الإيقاف أو الحرمان');

    const reason = el.querySelector<HTMLTextAreaElement>('textarea')!;
    reason.value = 'تأخر متكرر';
    reason.dispatchEvent(new Event('input'));
    submit();
    const request = sent('PUT', 'SupervisionContractors/Status/4');
    expect(request.request.body).toEqual({
      status: 2,
      reason: 'تأخر متكرر',
      decisionNumber: null,
      decisionDate: null,
      until: null,
      rowVersion: 'v1',
    });
    request.flush({
      ...CONTRACTOR,
      status: 2,
      statusName: 'موقوف',
      statusReason: 'تأخر متكرر',
      isEligible: false,
    });
    fixture.detectChanges();
    expect(text()).toContain('لا يُختار لعقد جديد حتى إشعار آخر');
    expect(button('إعادة التفعيل')).toBeDefined();
  });
});
