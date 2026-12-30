import { dayText } from '@core/utils/format';
import {
  DocumentStatus,
  SupervisionCommitteeMember,
  SupervisionDocumentPrint,
  SupervisionPrintSignature,
} from '../data-access/supervision.models';

/** خانة في الورقة بعنوانها وقيمتها؛ wide = تأخذ السطر كله */
export interface PaperField {
  label: string;
  value: string;
  wide?: boolean;
}

/** جدول في الورقة؛ وصف من خلية واحدة عنوانٌ لما تحته */
export interface PaperTable {
  head: string[];
  rows: string[][];
  /** عنوان وقيمته آخر السطر، أو خلية لكل عمود */
  foot?: string[];
  /** بند وعلامته، مرتين في السطر (بطاقة التقييم) */
  paired?: boolean;
}

/** خيار في الورقة، وهل هو المختار */
export interface PaperCheck {
  text: string;
  checked: boolean;
}

/** ملاحظة تُطبع صورها في ورقة تقرير الجودة */
export interface PaperPhotos {
  findingId: number;
  item: string;
  action: string;
}

/** قسم من الورقة: نص أو نقاط أو خانات أو جدول أو خيارات، أو مراجع تقرير الجودة وصوره */
export interface PaperBlock {
  title?: string;
  text?: string;
  bullets?: string[];
  /** نقاط مرقمة */
  steps?: string[];
  fields?: PaperField[];
  table?: PaperTable;
  checks?: PaperCheck[];
  /** كم خياراً في السطر (2 ما لم يُذكر) */
  columns?: number;
  references?: number[];
  photos?: PaperPhotos[];
}

/** مربع توقيع؛ بلا صورة = فارغ يُوقَّع باليد */
export interface PaperSigner {
  label: string;
  name: string;
  jobTitle?: string | null;
  image?: string | null;
  decidedAt?: string | null;
}

/** عضو لجنة: حسابه في النظام (null = من خارجه) واسمه ودوره */
export type PaperMember = Pick<SupervisionCommitteeMember, 'userId' | 'name' | 'roleName'>;

/** كتاب من قسم التعاقد: ترويسته بلغتين، وبعد عنوانه المخاطَب والتحية، وتاريخه فوق توقيع رئيس الفرع */
export interface PaperLetter {
  /** ما قبل التحية: المخاطَب، ثم الموضوع والمرجع إن وُجدا */
  to: string[];
  /** القسم الذي أصدره */
  from?: string;
  copies: string[];
}

/** ورقة وثيقة كما في نموذجها: كل نوع يملؤها من سجله، وصفحة الطباعة ترسمها كلها بالطريقة نفسها */
export interface Paper {
  title: string;
  letter?: PaperLetter;
  /** أسطر الترويسة إن خالفت المعتاد (الدولة والفرع) */
  heading?: string[];
  /** سطر يسبق بيانات المشروع */
  intro?: string;
  fields: PaperField[];
  blocks: PaperBlock[];
  /** أعضاء اللجنة الذين يوقّعون هذه الورقة نفسها (قرار تشكيلهم يسمّيهم ولا يوقّعونه) */
  members?: PaperMember[];
  /** من يوقّع على الورق وحده: المقاول، مندوب المالك، المسلّم والمستلم */
  outside?: PaperSigner[];
}

export const field = (label: string, value: string | number | null | undefined): PaperField => ({
  label,
  value: value == null ? '' : String(value),
});
export const wide = (label: string, value: string | null | undefined): PaperField => ({
  ...field(label, value),
  wide: true,
});
export const day = (value: string | null | undefined) => dayText(value, '');
export const period = (from: string | null | undefined, to: string | null | undefined) =>
  from ? `من ${day(from)}${to ? ` إلى ${day(to)}` : ''}` : '';

/**
 * قيمة وسط جملة: معزولة الاتجاه (وإلا انقلب المبلغ أو الرقم بين الكلمات)، ولا ينكسر السطر عند شرطة رقمها. والفارغة
 * نقاط تُملأ باليد
 */
export const put = (value: string | null | undefined) =>
  value ? `\u2068${value.replaceAll('-', '-\u2060')}\u2069` : '……………';

/** نسختا كل كتاب من قسم التعاقد */
export const COPIES = ['الديوان والأرشيف', 'ديوان إدارة الإنشاءات العسكرية'];
export const toBranchHead = (p: SupervisionDocumentPrint) => `إلى رئيس ${p.branchName}`;

export const placeOf = (p: SupervisionDocumentPrint) =>
  [p.governorateName, p.area, p.siteName].filter(Boolean).join('، ');

/** بيانات المشروع في رأس الورقة، بترتيب النماذج */
export const placeFields = (p: SupervisionDocumentPrint): PaperField[] => [
  field('رقم / كود المشروع', p.document.projectCode),
  field('اسم المشروع', p.document.projectName),
  field('موقع المشروع / المحافظة', placeOf(p)),
  field('الجهة المنفذة للمشروع', p.executingBranchName),
  field('الجهة الفرعية', p.subOwnerName),
  field('الجهة المالكة للمشروع', p.ownerName),
  field('طبيعة المشروع', p.workTypeName),
];

/** ومعها المقاول، في أوراق العقد */
export const projectFields = (p: SupervisionDocumentPrint): PaperField[] => [
  ...placeFields(p),
  field('المقاول', p.document.contract?.contractorName),
];

export const endOfWorksFields = (p: SupervisionDocumentPrint): PaperField[] => [
  field('رقم كتاب انتهاء الأعمال', p.endOfWorksNumber),
  field('تاريخ كتاب انتهاء الأعمال', day(p.endOfWorksDate)),
];

/** ملاحظات الوثيقة إن كُتبت، في آخر الورقة */
export const summaryBlock = (
  p: SupervisionDocumentPrint,
  title = 'ملاحظات إضافية',
): PaperBlock[] => (p.document.summary ? [{ title, text: p.document.summary }] : []);

/** الخانات أسطراً: اثنتان في السطر، والعريضة وحدها */
export function fieldRows(fields: readonly PaperField[]): PaperField[][] {
  const rows: PaperField[][] = [];
  for (const f of fields) {
    const last = rows.at(-1);
    if (!f.wide && last?.length === 1 && !last[0].wide) last.push(f);
    else rows.push([f]);
  }
  return rows;
}

const signed = (s: SupervisionPrintSignature | undefined) => ({
  jobTitle: s?.signature.jobTitle,
  image: s?.image,
  decidedAt: s?.decidedAtHijri,
});

/** أعضاء اللجنة بترتيبهم: من وقّع في النظام بتوقيعه، وغيره مربع فارغ باسمه */
export const memberSigners = (
  p: SupervisionDocumentPrint,
  members: readonly PaperMember[],
): PaperSigner[] =>
  members.map((m) => ({
    label: m.roleName,
    name: m.name,
    ...signed(
      p.signatures.find(
        ({ signature: s }) => s.kind === 2 && m.userId !== null && s.userId === m.userId,
      ),
    ),
  }));

/** أعضاء اللجنة من سطور تواقيعهم، ومعهم مربعات بلا أسماء لمن يوقّع على الورق: لمن لا يرى قرار تشكيلها */
export const signingMembers = (p: SupervisionDocumentPrint): PaperMember[] => [
  ...p.signatures
    .filter(({ signature: s }) => s.kind === 2)
    .map(({ signature: s }) => ({
      userId: s.userId,
      name: s.signerName ?? '',
      roleName: s.capacity,
    })),
  ...Array.from({ length: p.document.paperSigners }, () => ({
    userId: null,
    name: '',
    roleName: 'عضو اللجنة',
  })),
];

/** المناصب بترتيب توقيعها؛ ومخالصات الأقسام في جدولها لا هنا */
export const roleSigners = (p: SupervisionDocumentPrint): PaperSigner[] =>
  p.signatures
    .filter(({ signature: s }) => s.kind === 1 && !s.isClearance)
    .map((s) => ({
      label: s.signature.capacity,
      name: s.signature.signerName ?? '',
      ...signed(s),
    }));

/** لم تُرسل للتوقيع بعد (أو رُفضت أو أُلغيت): لا يعرف أحد موقّعيها، وتُطبع معلَّمة */
export const isUnsent = (p: SupervisionDocumentPrint) =>
  p.document.status !== DocumentStatus.PendingSignatures &&
  p.document.status !== DocumentStatus.Archived;
