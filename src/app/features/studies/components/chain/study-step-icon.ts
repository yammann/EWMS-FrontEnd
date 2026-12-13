import { Component, ElementRef, inject, input } from '@angular/core';

/** أيقونة كل خطوة من خطوات سلسلة الدراسة (من الطلب إلى تسليم المشروع) */
export type StudyStepIconName =
  | 'request'
  | 'assignment'
  | 'response'
  | 'diwan'
  | 'start'
  | 'project'
  | 'quality'
  | 'schedule'
  | 'archive'
  | 'handover';

/**
 * أيقونة خطوة في خط السلسلة، بحركة قصيرة تعبّر عن الخطوة تُشغَّلها `play()` (عند استقرار العجلة عليها أو المرور فوقها).
 * خطية 24×24 بأسلوب أيقونات النظام، لكنها SVG داخل القالب لا من ملف الأيقونات (public/icons.svg): الحركة تحرّك أجزاءً
 * من الأيقونة (ورقة، مشبك، ختم، راية…)، وأجزاء `<use>` لا تصل إليها أنماط الصفحة. تأخذ لون النص (currentColor)،
 * ومن فعّل «تقليل الحركة» في نظامه يراها ثابتة. التصميم في docs/prototypes/study-chain-wheel.html.
 */
@Component({
  selector: 'app-study-step-icon',
  templateUrl: './study-step-icon.html',
  styleUrl: './study-step-icon.scss',
})
export class StudyStepIcon {
  name = input.required<StudyStepIconName>();
  size = input(16);

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** يشغّل حركة الأيقونة من بدايتها (ولو كانت تعمل الآن) */
  play() {
    this.host.classList.remove('play');
    void this.host.getBoundingClientRect();
    this.host.classList.add('play');
  }
}
