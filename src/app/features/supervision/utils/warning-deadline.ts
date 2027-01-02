import { inDays, sinceDays } from './counts';

/** «باقٍ 3 أيام»، أو «فاتت منذ يومين»، من الأيام الباقية في مهلة الإنذار */
export const deadlineText = (daysLeft: number) =>
  daysLeft < 0 ? `فاتت ${sinceDays(-daysLeft)}` : inDays(daysLeft);
