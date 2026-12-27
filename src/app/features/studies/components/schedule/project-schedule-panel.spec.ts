import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { StudyAccess } from '../../data-access/study-access';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import {
  StudyProject,
  StudyScheduleFile,
  StudyScheduleFileKind,
} from '../../data-access/studies.models';
import {
  MAX_SCHEDULE_XML_BYTES,
  StudyProjectSchedulePanel,
  scheduleFileProblem,
} from './project-schedule-panel';

const file = (name: string, size = 10) => ({ name, size }) as File;

describe('schedule state (الملفان PDF وXML مطلوبان، 2026-12-20)', () => {
  const uploaded = (kind: StudyScheduleFileKind) =>
    ({ id: kind, kind, fileName: 'f', size: 1, uploadedAt: '2026-12-26' }) as StudyScheduleFile;
  const open = (over: Partial<StudyProject>) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: StudyProjectsService, useValue: { scheduleTimeline: () => NEVER } },
        { provide: StudyAccess, useValue: { can: () => ({}) } },
      ],
    });
    const fixture = TestBed.createComponent(StudyProjectSchedulePanel);
    fixture.componentRef.setInput('project', {
      id: 7,
      code: 'ST-007',
      status: 1,
      qualityPhase: 3,
      canUploadSchedule: true,
      canSubmitSchedule: false,
      scheduleFiles: [],
      ...over,
    });
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it('asks for both files, then names the one still missing', () => {
    expect(open({}).stateText()).toContain('بملفيه PDF وXML');
    TestBed.resetTestingModule();
    const pdfOnly = open({ scheduleFiles: [uploaded(StudyScheduleFileKind.Pdf)] });
    expect(pdfOnly.stateText()).toContain('بقي ملف XML');
    TestBed.resetTestingModule();
    const both = open({
      canSubmitSchedule: true,
      scheduleFiles: [uploaded(StudyScheduleFileKind.Pdf), uploaded(StudyScheduleFileKind.Xml)],
    });
    expect(both.stateText()).toContain('رُفع الملفان');
  });

  it('shows the first version schedule as a record in a reopened project', () => {
    const panel = open({
      version: 2,
      versionLabel: 'V2',
      qualityPhase: 1,
      canUploadSchedule: false,
      scheduleApprovedAt: '2026-11-01T08:00:00',
      scheduleFiles: [uploaded(StudyScheduleFileKind.Pdf)],
    });
    expect(panel.stateText()).toContain('الجدول الزمني من الإصدار الأول');
    expect(panel.approved()).toBe(true);
    expect(panel.slots().map((s) => s.kind)).toEqual([StudyScheduleFileKind.Pdf]);
  });
});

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
