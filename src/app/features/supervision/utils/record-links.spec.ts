import { Route } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { AppPermission } from '@core/constants/access';
import { SupervisionAccess } from '../data-access/supervision-access';
import { DocumentKind, SupervisionOwner } from '../data-access/supervision.models';
import { SUPERVISION_ROUTES } from '../supervision.routes';
import { supervisionTest } from '../testing/supervision-testing';
import { documentLink } from './document-kinds';
import { documentRecordLink, recordLink } from './record-links';

describe('record links of the monitoring pages', () => {
  function can(...permissions: string[]) {
    supervisionTest({ permissions });
    return TestBed.inject(SupervisionAccess).can();
  }

  it('leads to a page only for those who can open it', () => {
    const none = can();
    const { Tender, Contract, Guarantee } = SupervisionOwner;
    expect([Tender, Contract, Guarantee].map((type) => recordLink(none, type, 4))).toEqual([
      null,
      null,
      null,
    ]);
    TestBed.resetTestingModule();
    const all = can(
      AppPermission.ViewSupervisionTenders,
      AppPermission.ViewSupervisionContracts,
      AppPermission.ViewSupervisionGuarantees,
    );
    expect(recordLink(all, Tender, 4)).toEqual({ path: ['/supervision/tenders', 4] });
    expect(recordLink(all, Contract, 4)).toEqual({ path: ['/supervision/contracts', 4] });
    // لا صفحة للتأمين: نافذته فوق قائمته
    expect(recordLink(all, Guarantee, 4)).toEqual({
      path: ['/supervision/contracts'],
      query: { tab: 'guarantees', guarantee: 4 },
    });
  });

  it('opens each kind of document with its own view permission, which its page accepts too', () => {
    const pages = SUPERVISION_ROUTES[0].children as Route[];
    const views = Object.values(AppPermission).filter((p) => p.startsWith('ViewSupervision'));
    for (const kind of Object.values(DocumentKind)) {
      const doc = { id: 9, kind };
      const opening = views.filter((permission) => {
        TestBed.resetTestingModule();
        return documentRecordLink(can(permission), doc);
      });
      expect(opening, `kind ${kind}`).toHaveLength(1);
      const [path] = documentLink(doc);
      const guard = pages.find((r) => `/supervision/${r.path}` === `${path}/:id`)?.data;
      const accepted = guard?.['anyPermission'] ?? [guard?.['permission']];
      expect(accepted, `kind ${kind}`).toContain(opening[0]);
    }
  });

  it('opens a document to whoever is asked to sign it, without its view permission', () => {
    const signer = can(AppPermission.SignSupervisionAsContracts);
    const award = { id: 9, kind: DocumentKind.TenderAward };
    expect(documentRecordLink(signer, award)).toBeNull();
    expect(documentRecordLink(signer, award, true)).toEqual({
      path: ['/supervision/tender-awards', 9],
    });
  });
});
