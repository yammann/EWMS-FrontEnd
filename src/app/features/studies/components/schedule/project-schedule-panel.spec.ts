import { StudyScheduleFileKind } from '../../data-access/studies.models';
import { MAX_SCHEDULE_XML_BYTES, scheduleFileProblem } from './project-schedule-panel';

const file = (name: string, size = 10) => ({ name, size }) as File;

describe('scheduleFileProblem (فحص ملف المخطط قبل الرفع)', () => {
  const { Pdf, Xml } = StudyScheduleFileKind;

  it('accepts a PDF in the PDF slot and an XML in the XML slot', () => {
    expect(scheduleFileProblem(Pdf, file('مخطط.pdf'))).toBeNull();
    expect(scheduleFileProblem(Xml, file('schedule.xml'))).toBeNull();
  });

  it('is case-insensitive about the extension', () => {
    expect(scheduleFileProblem(Pdf, file('PLAN.PDF'))).toBeNull();
    expect(scheduleFileProblem(Xml, file('PLAN.XML'))).toBeNull();
  });

  it('rejects an empty file', () => {
    expect(scheduleFileProblem(Pdf, file('a.pdf', 0))).toBe('الملف فارغ');
  });

  it('rejects a file whose extension does not match the slot', () => {
    expect(scheduleFileProblem(Pdf, file('a.xml'))).toBe('اختر ملف PDF');
    expect(scheduleFileProblem(Xml, file('a.pdf'))).toContain('اختر ملف XML');
  });

  it('caps the XML at the server limit but leaves the PDF uncapped', () => {
    expect(scheduleFileProblem(Xml, file('a.xml', MAX_SCHEDULE_XML_BYTES))).toBeNull();
    expect(scheduleFileProblem(Xml, file('a.xml', MAX_SCHEDULE_XML_BYTES + 1))).toContain(
      '50 ميغابايت',
    );
    expect(scheduleFileProblem(Pdf, file('a.pdf', MAX_SCHEDULE_XML_BYTES + 1))).toBeNull();
  });
});
