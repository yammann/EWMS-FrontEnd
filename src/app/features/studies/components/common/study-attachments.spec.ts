import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudyAttachment } from '../../data-access/studies.models';
import { StudyAttachments } from './study-attachments';

const file = (id: number): StudyAttachment => ({
  id,
  ownerType: 8,
  ownerId: 3,
  attachmentTypeId: 1,
  attachmentTypeName: 'لوحة مخطط',
  fileName: `F-${id}.pdf`,
  contentType: 'application/pdf',
  size: 1024,
  previewable: true,
  uploadedByName: 'مهندس',
  uploadedAt: '2026-12-10T08:00:00',
  canDelete: true,
});
const KEEP = 'المخطط بانتظار المراجعة: لا يُحذف آخر ملف له.';

function open(files: StudyAttachment[], keepLastFile: string | null) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(StudyAttachments);
  fixture.componentRef.setInput('ownerType', 8);
  fixture.componentRef.setInput('ownerId', 3);
  fixture.componentRef.setInput('canWrite', true);
  fixture.componentRef.setInput('keepLastFile', keepLastFile);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/StudyLookups/AttachmentTypes/GetAll?activeOnly=true').flush([]);
  http.expectOne('/api/StudyAttachments/ByOwner?ownerType=8&ownerId=3').flush(files);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { el, deletes: () => el.querySelectorAll('button[aria-label^="حذف"]').length };
}

describe('StudyAttachments keepLastFile (مخطط بانتظار المراجعة)', () => {
  it('hides deleting the only file and explains why', () => {
    const { el, deletes } = open([file(1)], KEEP);
    expect(deletes()).toBe(0);
    expect(el.textContent).toContain(KEEP);
  });

  it('still allows deleting one of several files', () => {
    const { el, deletes } = open([file(1), file(2)], KEEP);
    expect(deletes()).toBe(2);
    expect(el.textContent).not.toContain(KEEP);
  });

  it('changes nothing without the rule', () => {
    expect(open([file(1)], null).deletes()).toBe(1);
  });
});
