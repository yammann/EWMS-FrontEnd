// رسائل الدوام ومواقيت الصلاة: الواجهة العامة للميزة
export { WorkdayTicker } from './components/workday-ticker';
export { WorkdayPrayerChip } from './components/workday-prayer-chip';
export { WorkdayCompanion } from './data-access/workday-companion.service';
export type { TickerItem, TickerKind } from './data-access/workday-companion.service';
export { WorkdayService } from './data-access/workday.service';
export * from './data-access/workday.models';
export { computePrayerDay, PRAYER_NAMES } from './utils/prayer-times';
export type { PrayerDay, PrayerKey } from './utils/prayer-times';
