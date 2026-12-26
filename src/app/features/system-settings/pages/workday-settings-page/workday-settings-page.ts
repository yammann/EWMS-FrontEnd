import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { AdminHeader } from '@shared/ui/admin-header';
import { Alert } from '@shared/ui/alert';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { liveReload } from '@core/services/live-reload';
import {
  ALL_DAYS_MASK,
  AsrJuristicMethod,
  PRAYER_NAMES,
  PrayerCalcMethod,
  PrayerKey,
  WEEK_DAYS,
  WorkdayCompanion,
  WorkdaySettings,
  WorkdaySettingsBody,
  WorkdayService,
  computePrayerDay,
  minutesToTime,
  timeToMinutes,
} from '@features/workday';

import { DateInput } from '@shared/ui/date-input';
/** معاملات الطريقتين (نسخة من PrayerMethodParamsDto في الباك) لمعاينة فورية عند تغيير الطريقة قبل الحفظ */
const METHODS = [
  {
    id: PrayerCalcMethod.MuslimWorldLeague,
    label: 'رابطة العالم الإسلامي',
    hint: 'الفجر 18°، العشاء 17°',
    fajrAngle: 18,
    ishaAngle: 17 as number | null,
    ishaAfter: null as number | null,
    ishaAfterRamadan: null as number | null,
  },
  {
    id: PrayerCalcMethod.UmmAlQura,
    label: 'جامعة أم القرى',
    hint: 'الفجر 18.5°، العشاء بعد المغرب بـ 90 دقيقة (120 في رمضان)',
    fajrAngle: 18.5,
    ishaAngle: null,
    ishaAfter: 90,
    ishaAfterRamadan: 120,
  },
];

/** مراكز المحافظات لتعبئة الإحداثيات بضغطة */
const CITIES = [
  { name: 'دمشق', lat: 33.5138, lng: 36.2765 },
  { name: 'حلب', lat: 36.2021, lng: 37.1343 },
  { name: 'حمص', lat: 34.7324, lng: 36.7137 },
  { name: 'حماة', lat: 35.1318, lng: 36.7578 },
  { name: 'اللاذقية', lat: 35.5317, lng: 35.7901 },
  { name: 'طرطوس', lat: 34.889, lng: 35.8866 },
  { name: 'إدلب', lat: 35.9306, lng: 36.6339 },
  { name: 'الحسكة', lat: 36.5024, lng: 40.7477 },
  { name: 'دير الزور', lat: 35.3359, lng: 40.1408 },
  { name: 'الرقة', lat: 35.9528, lng: 39.0079 },
  { name: 'درعا', lat: 32.6189, lng: 36.1021 },
  { name: 'السويداء', lat: 32.709, lng: 36.5695 },
  { name: 'القنيطرة', lat: 33.126, lng: 35.8248 },
];

type PrayerRow = { key: PrayerKey; label: string; adjust: string; iqama: string | null };
const ROWS: PrayerRow[] = [
  { key: 'fajr', label: PRAYER_NAMES.fajr, adjust: 'fajrAdjust', iqama: 'fajrIqamaMinutes' },
  { key: 'sunrise', label: PRAYER_NAMES.sunrise, adjust: 'sunriseAdjust', iqama: null },
  { key: 'dhuhr', label: PRAYER_NAMES.dhuhr, adjust: 'dhuhrAdjust', iqama: 'dhuhrIqamaMinutes' },
  { key: 'asr', label: PRAYER_NAMES.asr, adjust: 'asrAdjust', iqama: 'asrIqamaMinutes' },
  {
    key: 'maghrib',
    label: PRAYER_NAMES.maghrib,
    adjust: 'maghribAdjust',
    iqama: 'maghribIqamaMinutes',
  },
  { key: 'isha', label: PRAYER_NAMES.isha, adjust: 'ishaAdjust', iqama: 'ishaIqamaMinutes' },
];

const hhmm = (t: string | null | undefined) => (t ?? '').slice(0, 5);
const int = (min: number, max: number) => [
  Validators.required,
  Validators.min(min),
  Validators.max(max),
];

/**
 * إعدادات الدوام ومواقيت الصلاة (2026-12-06): صف واحد للمؤسسة. أوقات الدوام وأيامه، ودوام رمضان، والموقع وطريقة الحساب،
 * وجدول الصلوات بتعديل يدوي بالدقائق ومدة الإقامة مع معاينة فورية لمواقيت اليوم، وتنبيهات رفيق الدوام.
 */
@Component({
  selector: 'app-workday-settings-page',
  imports: [
    DateInput,
    ReactiveFormsModule,
    AdminHeader,
    Alert,
    Icon,
    DatePipe,
    UtcPipe,
    SearchSelect,
    SelectOption,
  ],
  templateUrl: './workday-settings-page.html',
  styleUrl: './workday-settings-page.scss',
})
export class WorkdaySettingsPage {
  private api = inject(WorkdayService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private companion = inject(WorkdayCompanion);
  private destroyRef = inject(DestroyRef);

  canEdit = computed(() => this.auth.hasPermission(AppPermission.EditWorkdaySettings));
  readonly methods = METHODS;
  readonly cities = CITIES;
  readonly weekDays = WEEK_DAYS;
  readonly rows = ROWS;
  readonly AsrJuristicMethod = AsrJuristicMethod;

  loading = signal(true);
  saving = signal(false);
  loadError = signal('');
  saveError = signal('');
  current = signal<WorkdaySettings | null>(null);

  form = inject(FormBuilder).nonNullable.group({
    workStart: ['08:00', Validators.required],
    workEnd: ['15:30', Validators.required],
    workDays: [31],
    ramadanEnabled: [true],
    ramadanStart: [''],
    ramadanEnd: [''],
    ramadanWorkStart: ['09:00'],
    ramadanWorkEnd: ['14:00'],
    city: ['دمشق', [Validators.required, Validators.maxLength(100)]],
    latitude: [33.5138, int(-90, 90)],
    longitude: [36.2765, int(-180, 180)],
    utcOffsetMinutes: [180, int(-720, 840)],
    calcMethod: [PrayerCalcMethod.MuslimWorldLeague as PrayerCalcMethod],
    asrMethod: [AsrJuristicMethod.Standard as AsrJuristicMethod],
    fajrAdjust: [0, int(-30, 30)],
    sunriseAdjust: [0, int(-30, 30)],
    dhuhrAdjust: [0, int(-30, 30)],
    asrAdjust: [0, int(-30, 30)],
    maghribAdjust: [0, int(-30, 30)],
    ishaAdjust: [0, int(-30, 30)],
    fajrIqamaMinutes: [20, int(0, 60)],
    dhuhrIqamaMinutes: [15, int(0, 60)],
    asrIqamaMinutes: [10, int(0, 60)],
    maghribIqamaMinutes: [5, int(0, 60)],
    ishaIqamaMinutes: [10, int(0, 60)],
    prayerReminderMinutes: [15, int(0, 60)],
    prayerRemindersEnabled: [true],
    healthRemindersEnabled: [true],
    healthReminderEveryMinutes: [120, int(30, 480)],
    endOfDaySummaryEnabled: [true],
  });

  private value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private dirtyTick = signal(0);
  dirty = computed(() => {
    this.dirtyTick();
    this.value();
    return this.form.dirty;
  });

  /** أخطاء تمنع الحفظ (نفس قواعد الـ Validator في الباك) */
  problems = computed(() => {
    const v = { ...this.form.getRawValue(), ...this.value() };
    const out: string[] = [];
    const start = timeToMinutes(v.workStart),
      end = timeToMinutes(v.workEnd);
    if (start == null || end == null || start >= end) out.push('بداية الدوام يجب أن تسبق نهايته.');
    if (!v.workDays) out.push('اختر يوم دوام واحداً على الأقل.');
    if (!!v.ramadanStart !== !!v.ramadanEnd) out.push('أدخل بداية رمضان ونهايته معاً.');
    if (v.ramadanStart && v.ramadanEnd && v.ramadanStart > v.ramadanEnd)
      out.push('بداية رمضان يجب ألا تتأخر عن نهايته.');
    const rs = timeToMinutes(v.ramadanWorkStart),
      re = timeToMinutes(v.ramadanWorkEnd);
    if (rs != null && re != null && rs >= re) out.push('بداية دوام رمضان يجب أن تسبق نهايته.');
    return out;
  });

  /** مواقيت اليوم من قيم النموذج الحالية (قبل الحفظ) */
  preview = computed(() => {
    const v = { ...this.form.getRawValue(), ...this.value() };
    const method = METHODS.find((m) => m.id === Number(v.calcMethod)) ?? METHODS[0];
    const lat = Number(v.latitude),
      lng = Number(v.longitude),
      offset = Number(v.utcOffsetMinutes);
    if (![lat, lng, offset].every(Number.isFinite)) return null;
    const d = new Date(Date.now() + offset * 60_000);
    const adjust = Object.fromEntries(
      ROWS.map((r) => [r.key, Number((v as Record<string, unknown>)[r.adjust]) || 0]),
    );
    const raw = computePrayerDay(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), {
      latitude: lat,
      longitude: lng,
      utcOffsetMinutes: offset,
      fajrAngle: method.fajrAngle,
      ishaAngle: method.ishaAngle,
      ishaMinutesAfterMaghrib: method.ishaAfter,
      asrFactor: Number(v.asrMethod) || 1,
    });
    const work = { start: timeToMinutes(v.workStart) ?? 0, end: timeToMinutes(v.workEnd) ?? 0 };
    return ROWS.map((r) => {
      const adhan = raw[r.key] + (adjust[r.key] ?? 0);
      const iq = r.iqama ? Number((v as Record<string, unknown>)[r.iqama]) || 0 : null;
      return {
        ...r,
        computed: raw[r.key],
        adhan,
        iqamaAt: iq == null ? null : adhan + iq,
        inWork: adhan >= work.start && adhan <= work.end,
      };
    });
  });

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('settings', () => {
      if (!this.form.dirty) this.load();
    });
    this.load();
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.saveError.set(''));
  }

  load() {
    this.loading.set(true);
    this.loadError.set('');
    this.api.settings().subscribe({
      next: (s) => {
        this.current.set(s);
        this.fill(s);
        this.loading.set(false);
      },
      error: (e) => {
        this.loadError.set(e?.message ?? 'تعذّر تحميل الإعدادات');
        this.loading.set(false);
      },
    });
  }

  private fill(s: WorkdaySettings) {
    this.form.reset({
      ...s,
      workStart: hhmm(s.workStart),
      workEnd: hhmm(s.workEnd),
      ramadanStart: s.ramadanStart ?? '',
      ramadanEnd: s.ramadanEnd ?? '',
      ramadanWorkStart: hhmm(s.ramadanWorkStart),
      ramadanWorkEnd: hhmm(s.ramadanWorkEnd),
    });
    if (!this.canEdit()) this.form.disable();
    this.dirtyTick.update((n) => n + 1);
  }

  /* أيام الدوام */
  hasDay(bit: number) {
    return (this.form.controls.workDays.value & bit) !== 0;
  }
  toggleDay(bit: number) {
    if (!this.canEdit()) return;
    const c = this.form.controls.workDays;
    c.setValue(c.value ^ bit);
    c.markAsDirty();
  }

  pickCity(name: string) {
    const city = CITIES.find((c) => c.name === name);
    if (!city) return;
    this.form.patchValue({ city: city.name, latitude: city.lat, longitude: city.lng });
    this.form.markAsDirty();
  }

  method(id: number) {
    return METHODS.find((m) => m.id === Number(id));
  }

  clock(minutes: number | null): string {
    if (minutes == null || !Number.isFinite(minutes)) return '—';
    const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
    const h = Math.floor(m / 60);
    return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
  }

  step(control: string, delta: number, min: number, max: number) {
    const c = this.form.get(control);
    if (!c || c.disabled) return;
    c.setValue(Math.min(max, Math.max(min, (Number(c.value) || 0) + delta)));
    c.markAsDirty();
  }

  reset() {
    const s = this.current();
    if (s) this.fill(s);
  }

  save() {
    if (!this.canEdit() || this.form.invalid || this.problems().length) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body: WorkdaySettingsBody = {
      ...v,
      workStart: minutesToTime(timeToMinutes(v.workStart)!),
      workEnd: minutesToTime(timeToMinutes(v.workEnd)!),
      workDays: v.workDays & ALL_DAYS_MASK,
      ramadanStart: v.ramadanStart || null,
      ramadanEnd: v.ramadanEnd || null,
      ramadanWorkStart: v.ramadanWorkStart
        ? minutesToTime(timeToMinutes(v.ramadanWorkStart)!)
        : null,
      ramadanWorkEnd: v.ramadanWorkEnd ? minutesToTime(timeToMinutes(v.ramadanWorkEnd)!) : null,
      city: v.city.trim(),
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      utcOffsetMinutes: Number(v.utcOffsetMinutes),
      calcMethod: Number(v.calcMethod),
      asrMethod: Number(v.asrMethod),
    };
    this.saving.set(true);
    this.api.updateSettings(body).subscribe({
      next: (s) => {
        this.saving.set(false);
        this.current.set(s);
        this.fill(s);
        this.companion.settings.set(s); // رفيق الدوام يأخذ القيم الجديدة فوراً
        this.toast.success('تم حفظ إعدادات الدوام ومواقيت الصلاة');
      },
      error: (e) => {
        this.saving.set(false);
        this.saveError.set(e?.message ?? 'تعذّر الحفظ');
      },
    });
  }
}
