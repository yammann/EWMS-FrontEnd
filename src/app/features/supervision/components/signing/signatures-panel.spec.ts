import { SupervisionDocument, SupervisionSignature } from '../../data-access/supervision.models';
import { signatureFixture } from '../../testing/signature-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { SignaturesPanel } from './signatures-panel';

const member = (over: Partial<SupervisionSignature>) =>
  signatureFixture({ kind: 2, role: null, capacity: 'عضو اللجنة', decision: 2, ...over });
const clearance = (over: Partial<SupervisionSignature>) =>
  signatureFixture({ isClearance: true, step: 2, ...over });

/** محضر استلام مؤقت: وقّعت لجنته، والمخالصات جارية */
const SIGNATURES = [
  member({ id: 1, capacity: 'رئيس اللجنة', signerName: 'سامر', decidedAt: '2026-12-20T10:00:00' }),
  member({ id: 2, signerName: 'ليلى', decidedAt: '2026-12-20T11:00:00', hasSignature: true }),
  clearance({
    id: 3,
    capacity: 'ضبط الجودة',
    decision: 3,
    decisionName: 'موافق بملاحظات',
    signerName: 'رنا',
    jobTitle: 'ضبط الجودة',
    decidedAt: '2026-12-21T09:00:00',
    note: 'بقي إصلاح الدهان',
    deductionAmount: 1200000,
  }),
  clearance({ id: 4, capacity: 'المالية', canDecide: true, holders: ['مهندس'] }),
  clearance({ id: 5, capacity: 'المستودعات', holders: [] }),
  clearance({ id: 6, capacity: 'العقود', holders: ['أ', 'ب', 'ج', 'د', 'هـ'] }),
  signatureFixture({ id: 7, step: 3 }),
];

describe('SignaturesPanel', () => {
  function open(over: Partial<SupervisionDocument> = {}, image: string | null = 'data:x') {
    const t = supervisionTest();
    const doc = {
      status: 2,
      signaturesCount: 7,
      signedCount: 3,
      paperSigners: 0,
      signatures: SIGNATURES,
      ...over,
    };
    const view = t.create(SignaturesPanel, { doc });
    t.answer('Auth/Signature', { image });
    view.fixture.detectChanges();
    const states = () => [...view.el.querySelectorAll('.steps > li')].map((li) => li.className);
    return { ...t, ...view, states };
  }

  it('يجمع التواقيع بخطواتها: ما تم، وما جاء دوره، وما ينتظر', () => {
    const { states, text } = open();
    expect(states()).toEqual(['done', 'current', 'waiting']);
    expect(text()).toContain('التواقيع 3 من 7');
    expect(text()).toContain('مخالصات الأقسام');
    expect(text()).toContain('حسم 1,200,000');
    expect(text()).toContain('بقي إصلاح الدهان');
  });

  it('توقيع لا يملك أحد صلاحيته يُقال صراحة، والموقّعون الكثر يُختصرون', () => {
    const { text } = open();
    expect(text()).toContain('لا موظف يملك صلاحية هذا التوقيع');
    expect(text()).toContain('أ، ب، ج (و2 غيرهم)');
  });

  it('نموذج القرار تحت توقيعي وحده، ويرسل الحسم والملاحظة', () => {
    const { el, sent, c, button, fixture, http, text } = open();
    expect(el.querySelectorAll('app-decision-form')).toHaveLength(1);
    const decided = vi.fn();
    c.decided.subscribe(decided);
    const radio = (i: number) => el.querySelectorAll<HTMLInputElement>('input[type=radio]')[i];
    radio(1).click();
    fixture.detectChanges();
    button('توقيع')!.click();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('اكتب الملاحظة');

    const write = (selector: string, value: string) => {
      const field = el.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    write('textarea', ' بقي كشف واحد ');
    write('input[type=number]', '250.5');
    button('توقيع')!.click();
    const request = sent('PUT', 'SupervisionApprovals/Decide/4');
    expect(request.request.body).toEqual({
      decision: 3,
      note: 'بقي كشف واحد',
      deductionAmount: 250.5,
    });
    request.flush({});
    expect(decided).toHaveBeenCalledOnce();
  });

  it('الرفض يلزمه سبب، ولا حسم معه', () => {
    const { el, sent, button, fixture } = open();
    el.querySelectorAll<HTMLInputElement>('input[type=radio]')[2].click();
    fixture.detectChanges();
    expect(el.querySelector('input[type=number]')).toBeNull();
    const note = el.querySelector('textarea')!;
    note.value = 'كشف ناقص';
    note.dispatchEvent(new Event('input'));
    button('رفض الوثيقة')!.click();
    expect(sent('PUT', 'SupervisionApprovals/Decide/4').request.body).toEqual({
      decision: 4,
      note: 'كشف ناقص',
    });
  });

  it('من لا توقيع محفوظ له يُنبَّه قبل قراره', () => {
    expect(open({}, null).text()).toContain('لا توقيع محفوظ لك');
  });

  it('المرفوضة: تقف عند خطوة الرفض، بلا نموذج قرار', () => {
    const signatures = [
      signatureFixture({ id: 1, decision: 4, decisionName: 'مرفوض', note: 'الحساب خطأ' }),
      signatureFixture({ id: 2, step: 2 }),
    ];
    const { states, el, text } = open({ status: 4, signatures, signaturesCount: 2 });
    expect(states()).toEqual(['stopped', 'waiting']);
    expect(text()).toContain('الحساب خطأ');
    expect(el.querySelector('app-decision-form')).toBeNull();
  });
});
