import { supervisionTest } from '../../testing/supervision-testing';
import { FindingPhotos } from './finding-photos';

describe('FindingPhotos', () => {
  const inputs = { photos: [], findingId: 90, refNumber: 3 };

  it('الصورة تُرفع إلى الزيارة بنوعها الميداني ورقم ملاحظتها', () => {
    const { create, http } = supervisionTest();
    const { c } = create(FindingPhotos, { ...inputs, visitId: 30 });
    const added = vi.fn();
    c.added.subscribe(added);
    const file = new File(['x'], 'crack.jpg', { type: 'image/jpeg' });
    c.picked({ files: [file], value: 'x' } as unknown as HTMLInputElement);
    const request = http.expectOne((r) => r.url.includes('/SupervisionAttachments/Upload'));
    const url = request.request.urlWithParams;
    for (const part of ['ownerType=9', 'ownerId=30', 'kind=2', 'findingId=90'])
      expect(url).toContain(part);
    request.flush({ id: 5 });
    expect(added).toHaveBeenCalledOnce();
    expect(c.progress()).toBeNull();
  });

  it('خارج الزيارة عرض فقط', () => {
    expect(supervisionTest().create(FindingPhotos, inputs).button('صورة')).toBeUndefined();
  });
});
