import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { Icon } from '@shared/ui/icon';
import { WorkdayCompanion } from '../data-access/workday-companion.service';
import { arabicClock, arabicAfter, dateLine } from './workday-format';

/**
 * زر مواقيت الصلاة في بداية الشريط العلوي (مكان «مرحباً»، طلب المستخدم 2026-12-06): الصلاة القادمة والوقت الباقي لها
 * (أو الإفطار في رمضان، أو المرحلة الجارية: الأذان/الإقامة). الضغط يفتح نافذة مواقيت اليوم وحدها.
 */
@Component({
  selector: 'app-workday-prayer-chip',
  imports: [Icon],
  templateUrl: './workday-prayer-chip.html',
  styleUrls: ['./workday-prayer-chip.scss', './workday-panel.scss'],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'open.set(false)',
  },
})
export class WorkdayPrayerChip {
  protected c = inject(WorkdayCompanion);
  private host = inject(ElementRef<HTMLElement>);
  protected open = signal(false);
  protected schedule = this.c.schedule;
  protected settings = this.c.settings;
  protected clock = arabicClock;
  protected after = arabicAfter;
  protected date = computed(() => dateLine(this.c.orgNow()));

  /** ما يُعرض على الزر: المرحلة الجارية إن وُجدت، وإلا القادمة */
  protected chip = computed(() => {
    const p = this.c.phase();
    const names: Record<string, string> = {
      fajr: 'الفجر',
      dhuhr: 'الظهر',
      asr: 'العصر',
      maghrib: 'المغرب',
      isha: 'العشاء',
    };
    if (p) {
      const label =
        p.kind === 'iqama'
          ? `أُقيمت ${names[p.prayer]}`
          : p.kind === 'soon'
            ? names[p.prayer]
            : `إقامة ${names[p.prayer]}`;
      return {
        kind: p.kind,
        label,
        remaining: p.kind === 'iqama' ? null : p.target - this.c.minutes(),
        tomorrow: false,
        live: true,
      };
    }
    const n = this.c.nextChip();
    return n
      ? { kind: n.kind, label: n.label, remaining: n.remaining, tomorrow: n.tomorrow, live: false }
      : null;
  });

  protected onDocumentClick(event: Event) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node))
      this.open.set(false);
  }
}
