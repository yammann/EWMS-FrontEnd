import { ContractStatus, Currency, SupervisionContract } from '../data-access/supervision.models';

const { Preparing, Terminated, Cancelled } = ContractStatus;
const UNCOUNTED: readonly number[] = [Preparing, Terminated, Cancelled];

type Counted = Pick<
  SupervisionContract,
  'status' | 'currency' | 'usdToSypRate' | 'number' | 'title'
> & { followUp: Pick<SupervisionContract['followUp'], 'progressPercent'> };

/**
 * لماذا لا متوسط لإنجاز المشروع، بقاعدة الخادم نفسها: العقود الموقّعة غير المفسوخة مرجَّحة بقيمها، وعند اختلاف
 * عملاتها تُحوَّل قيم الدولار بسعر الصرف المكتوب في عقدها. فارغ = العقود لم تصل، أو سبب لا نعرفه.
 */
export function missingProgress(contracts: readonly Counted[]): string {
  if (!contracts.length) return '';
  const counted = contracts.filter((c) => !UNCOUNTED.includes(c.status));
  if (!counted.length) return 'لا عقد موقّعاً قائماً في المشروع يُحسب منه الإنجاز.';
  if (counted.every((c) => c.followUp.progressPercent === null)) return 'لا نسبة إنجاز بعد';
  if (new Set(counted.map((c) => c.currency)).size < 2) return '';
  const lacking = counted.filter((c) => c.currency === Currency.Usd && !c.usdToSypRate);
  if (!lacking.length) return '';
  const names = lacking.map((c) => c.number ?? c.title).join('، ');
  return (
    `عقوده بالدولار والليرة، ولا سعر صرف في ${lacking.length > 1 ? 'العقود' : 'العقد'} ${names}، ` +
    'فلا يُحسب متوسط واحد لها. إنجاز كل عقد في تبويب «العقود».'
  );
}
