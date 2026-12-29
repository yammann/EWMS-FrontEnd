import { countAr, daysAr } from '@core/utils/arabic-count';

/** أعداد سجلات الإشراف بصياغتها العربية: عقد واحد، عقدان، 3 عقود… */
export const contractsAr = (n: number) =>
  countAr(n, { zero: 'لا عقود', one: 'عقد واحد', two: 'عقدان', few: 'عقود', many: 'عقداً' });
export const tendersAr = (n: number) =>
  countAr(n, {
    zero: 'لا عمليات',
    one: 'عملية واحدة',
    two: 'عمليتان',
    few: 'عمليات',
    many: 'عملية',
  });
export const bidsAr = (n: number) =>
  countAr(n, { zero: 'لا عروض', one: 'عرض واحد', two: 'عرضان', few: 'عروض', many: 'عرضاً' });
export const guaranteesAr = (n: number) =>
  countAr(n, {
    zero: 'لا كفالات',
    one: 'كفالة واحدة',
    two: 'كفالتان',
    few: 'كفالات',
    many: 'كفالة',
  });
export const visitsAr = (n: number) =>
  countAr(n, {
    zero: 'لا زيارات',
    one: 'زيارة واحدة',
    two: 'زيارتان',
    few: 'زيارات',
    many: 'زيارة',
  });
export const surveysAr = (n: number) =>
  countAr(n, {
    zero: 'لا حصر',
    one: 'محضر حصر واحد',
    two: 'محضرا حصر',
    few: 'محاضر حصر',
    many: 'محضر حصر',
  });

/** المثنى مجرور بعد «منذ» و«بعد»: يومين، لا يومان */
const daysAfter = (word: string, n: number) =>
  n === 0 ? 'اليوم' : `${word} ${n === 2 ? 'يومين' : daysAr(n)}`;
/** اليوم، منذ يومين، منذ 12 يوماً */
export const sinceDays = (n: number) => daysAfter('منذ', n);
/** اليوم، بعد يومين، بعد 12 يوماً */
export const inDays = (n: number) => daysAfter('بعد', n);
