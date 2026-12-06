import { Component, ElementRef, inject, input } from '@angular/core';

/** أيقونة كل خطوة من خطوات سلسلة الدراسة (من الطلب إلى تسليم المشروع) */
export type StudyStepIconName =
  | 'request' | 'assignment' | 'response' | 'diwan' | 'start' | 'project' | 'quality' | 'schedule' | 'archive' | 'handover';

/**
 * أيقونة خطوة في خط السلسلة، بحركة قصيرة تعبّر عن الخطوة تُشغَّلها `play()` (عند استقرار العجلة عليها أو المرور فوقها).
 * خطية 24×24 بأسلوب أيقونات النظام، لكنها SVG داخل القالب لا من ملف الأيقونات (public/icons.svg): الحركة تحرّك أجزاءً
 * من الأيقونة (ورقة، مشبك، ختم، راية…)، وأجزاء `<use>` لا تصل إليها أنماط الصفحة. تأخذ لون النص (currentColor)،
 * ومن فعّل «تقليل الحركة» في نظامه يراها ثابتة. التصميم في docs/prototypes/study-chain-wheel.html.
 */
@Component({
  selector: 'app-study-step-icon',
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="size()" [attr.height]="size()" aria-hidden="true" focusable="false">
      @switch (name()) {
        @case ('request') {
          <!-- طلب تجهيز الدراسة: تنثني زاوية الورقة ثم تُكتب أسطره -->
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
          <path class="fold" d="M14 3v5h5" />
          <path class="draw d2" pathLength="1" d="M8.5 13h7" />
          <path class="draw d3" pathLength="1" d="M8.5 16.5h4.5" />
        }
        @case ('assignment') {
          <!-- التكليف الداخلي: يرتدّ المشبك وتُرسم علامة الإسناد والسطر -->
          <rect x="5" y="4.5" width="14" height="17" rx="2" />
          <path class="clip" d="M9 6.5V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5v2Z" />
          <path class="draw d2" pathLength="1" d="m8.5 12.2 1.6 1.6 2.6-2.8" />
          <path class="draw d3" pathLength="1" d="M14.6 12.8H16" />
          <path class="draw d4" pathLength="1" d="M8.5 17.2h7" />
        }
        @case ('response') {
          <!-- إشعار الرد: يرتفع الظرف كأنه يُرسَل ويُغلق لسانه -->
          <g class="env"><rect x="3" y="5.5" width="18" height="13" rx="2" /><path class="flap" d="m3.6 6.6 8.4 6 8.4-6" /></g>
        }
        @case ('diwan') {
          <!-- معاملة الديوان: يُرفع الختم ثم يُضغط فيظهر أثره -->
          <g class="press"><circle cx="12" cy="5" r="2.2" /><path d="M10.6 7.1 10 11h4l-.6-3.9" /><rect x="5" y="11" width="14" height="4.2" rx="1.4" /></g>
          <path class="ink" d="M5.5 20h13" />
        }
        @case ('start') {
          <!-- أمر البدء: ترفرف الراية -->
          <path d="M5 21V3.5" />
          <path class="flag" d="M5 4.5c2.5-1.3 4.5-1.3 7 0s4.5 1.3 7 0v8c-2.5 1.3-4.5 1.3-7 0s-4.5-1.3-7 0" />
        }
        @case ('project') {
          <!-- المشروع: تهبط الطبقات واحدة فوق الأخرى -->
          <path class="ly ly3" d="m3 16.5 9 4.5 9-4.5" />
          <path class="ly ly2" d="m3 12 9 4.5 9-4.5" />
          <path class="ly ly1" d="m12 3 9 4.5-9 4.5-9-4.5Z" />
        }
        @case ('quality') {
          <!-- ضبط الجودة: تمسح العدسة ثم تُرسم علامة الصح -->
          <g class="lens"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.3 15.3 5.2 5.2" />
            <path class="draw tick" pathLength="1" d="m7.8 10.7 1.9 1.9 3.5-3.6" /></g>
        }
        @case ('schedule') {
          <!-- مخطط التنفيذ الزمني: تمتد أشرطة المخطط (Gantt) واحداً بعد الآخر من جهة البداية -->
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path class="bar draw d2" pathLength="1" d="M16.5 9H10.5" />
          <path class="bar draw d3" pathLength="1" d="M14 12.5H7.5" />
          <path class="bar draw d4" pathLength="1" d="M17 16h-5" />
        }
        @case ('archive') {
          <!-- الطباعة والأرشفة: تهتز الطابعة وتخرج الورقة منها -->
          <g class="printer"><path d="M7 9V3.5h10V9" />
            <path d="M7 16.5H5.5a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3.5a2 2 0 0 1-2 2H17" /><path d="M16.5 11.8h.01" /></g>
          <path class="sheet" d="M7.5 13.5h9V21h-9Z" />
        }
        @case ('handover') {
          <!-- تسليم المشروع: يهبط الصندوق على يد مبسوطة، ثم تنخفض اليد قليلاً وهي تستلمه -->
          <g class="parcel"><rect x="9" y="3.5" width="8.5" height="7.5" rx="1.3" /><path d="M9 6.8h8.5M13.25 3.5v3.3" /></g>
          <g class="hand"><path d="M3 15.5h3.8l2.6 1.5h5.1a1.5 1.5 0 0 0 0-3H11.4" /><path d="M3 20h10.8l6.3-3.6a1.45 1.45 0 0 0-1.5-2.5L15 16" /></g>
        }
      }
    </svg>
  `,
  styles: [`
    :host { display: inline-grid; place-items: center; line-height: 0; }
    svg { overflow: visible; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    svg * { transform-box: fill-box; }
    .bar { stroke-width: 2.6; }

    /* خط يرسم نفسه من أوله إلى آخره (pathLength=1)، متتابعاً بحسب d2/d3/d4 */
    :host(.play) .draw { stroke-dasharray: 1; animation: draw .5s cubic-bezier(.65, 0, .35, 1) both; }
    :host(.play) .d2 { animation-delay: .15s; } :host(.play) .d3 { animation-delay: .3s; } :host(.play) .d4 { animation-delay: .45s; }
    @keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

    :host(.play) .fold { animation: fold .45s cubic-bezier(.34, 1.56, .64, 1) both; transform-origin: 100% 0; }
    @keyframes fold { from { transform: scale(0); } to { transform: scale(1); } }

    :host(.play) .clip { animation: clip .5s cubic-bezier(.34, 1.56, .64, 1); transform-origin: 50% 100%; }
    @keyframes clip { 0% { transform: translateY(-3px) scaleY(1.2); } 60% { transform: translateY(1px); } 100% { transform: none; } }

    :host(.play) .env { animation: send .7s cubic-bezier(.34, 1.56, .64, 1); }
    @keyframes send { 35% { transform: translate(1.5px, -2.5px) rotate(-7deg); } 100% { transform: none; } }
    :host(.play) .flap { animation: flap .55s ease both; transform-origin: 50% 0; }
    @keyframes flap { from { transform: scaleY(-1); } to { transform: scaleY(1); } }

    :host(.play) .press { animation: press .7s cubic-bezier(.5, 0, .3, 1.4); }
    @keyframes press { 40% { transform: translateY(-3.5px); } 70% { transform: translateY(1.2px); } 100% { transform: none; } }
    :host(.play) .ink { animation: ink .75s ease both; transform-origin: 50% 50%; }
    @keyframes ink { 0%, 60% { transform: scaleX(0); opacity: 0; } 100% { transform: scaleX(1); opacity: 1; } }

    :host(.play) .flag { animation: wave 1s ease-in-out; transform-origin: 0 50%; }
    @keyframes wave { 20% { transform: skewY(-8deg) scaleX(.9); } 45% { transform: skewY(6deg) scaleX(1.03); } 70% { transform: skewY(-3deg); } 100% { transform: none; } }

    :host(.play) .ly { animation: drop .5s cubic-bezier(.34, 1.56, .64, 1) both; }
    :host(.play) .ly2 { animation-delay: .12s; } :host(.play) .ly1 { animation-delay: .24s; }
    @keyframes drop { from { transform: translateY(-6px); opacity: 0; } to { transform: none; opacity: 1; } }

    :host(.play) .lens { animation: scan .8s ease-in-out; }
    @keyframes scan { 30% { transform: translate(-1.6px, -1px); } 60% { transform: translate(1.6px, .6px); } 100% { transform: none; } }
    :host(.play) .tick { animation-delay: .5s; }

    :host(.play) .printer { animation: hum .8s ease; }
    @keyframes hum { 20%, 60% { transform: translateY(.6px); } 40%, 80% { transform: translateY(-.4px); } 100% { transform: none; } }
    :host(.play) .sheet { animation: feed .8s cubic-bezier(.34, 1.3, .64, 1) both; }
    @keyframes feed { from { transform: translateY(-5px); opacity: .2; } to { transform: none; opacity: 1; } }

    :host(.play) .parcel { animation: parcel .6s cubic-bezier(.34, 1.56, .64, 1) both; }
    @keyframes parcel { from { transform: translateY(-6px); opacity: 0; } to { transform: none; opacity: 1; } }
    :host(.play) .hand { animation: catch .45s ease .45s; }
    @keyframes catch { 40% { transform: translateY(1.3px); } 100% { transform: none; } }

    @media (prefers-reduced-motion: reduce) { svg, svg * { animation: none !important; } }
  `]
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
