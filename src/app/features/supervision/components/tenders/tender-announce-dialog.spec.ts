import { tenderSample } from '../../testing/tender-samples';
import { supervisionTest } from '../../testing/supervision-testing';
import { TenderAnnounceDialog } from './tender-announce-dialog';

describe('TenderAnnounceDialog', () => {
  function open(path = 2, permissions?: string[]) {
    const t = supervisionTest({ permissions });
    // الحد الأدنى يأتي مع العملية، ويكفي المعلنَ وحده
    const minAnnouncementDays = path === 1 ? null : 15;
    const view = t.create(TenderAnnounceDialog, {
      tender: tenderSample({ status: 2, path, minAnnouncementDays }),
    });
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('asks for a reason only when the period is shorter than the branch minimum', () => {
    const { c, http, sent, text, fixture } = open();
    c.form.patchValue({ opensAt: '2027-01-01T09:00', closesAt: '2027-01-10T12:00' });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('المدة أقل من');
    c.form.patchValue({ closesAt: '2027-01-16T08:00' });
    c.save();
    expect(sent('PUT', 'SupervisionTenders/Announce/5').request.body).toMatchObject({
      opensAt: '2027-01-01T09:00',
      closesAt: '2027-01-16T08:00',
      shortPeriodReason: null,
      rowVersion: 'r1',
    });
  });

  it('gives an announcer who reads no settings the minimum of the tender, and shows the server answer', () => {
    const { c, http, sent, text, fixture } = open(2, ['AnnounceSupervisionTender']);
    http.expectNone((r) => r.url.includes('Defaults'));
    c.form.patchValue({
      opensAt: '2027-01-01T09:00',
      closesAt: '2027-01-05T12:00',
      shortPeriodReason: ' حاجة عاجلة ',
    });
    fixture.detectChanges();
    expect(text()).toContain('أقل مدة بلا سبب');
    c.save();
    const request = sent('PUT', 'SupervisionTenders/Announce/5');
    expect(request.request.body.shortPeriodReason).toBe('حاجة عاجلة');
    request.flush({ message: 'مدة التقديم أقل' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(c.saving()).toBe(false);
    expect(c.error()).not.toBe('');
  });

  it('has no minimum for a direct purchase', () => {
    const { c, http, sent } = open(1);
    http.expectNone((r) => r.url.includes('Defaults'));
    expect(c.askReason()).toBe(false);
    c.form.patchValue({ opensAt: '2027-01-01T09:00', closesAt: '2027-01-01T08:00' });
    c.save();
    http.expectNone((r) => r.method === 'PUT');
    c.form.patchValue({ closesAt: '2027-01-02T09:00' });
    c.save();
    sent('PUT', 'SupervisionTenders/Announce/5');
  });
});
