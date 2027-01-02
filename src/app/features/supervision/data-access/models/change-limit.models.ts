/** ما تحمله سجلات أخرى (العقد والمقاول واللوحة) من أوامر التغيير والإنذارات؛ بلا استيراد فلا دورة */

/** ما بلغته أوامر التغيير من حدها؛ الزيادات والنواقص كلٌّ وحده، والنسب من القيمة الأصلية */
export interface SupervisionChangeLimit {
  limitPercent: number;
  limitValue: number;
  increases: number;
  increasePercent: number;
  decreases: number;
  decreasePercent: number;
  /** بلغ أحدهما أربعة أخماس الحد ولم يتجاوزه */
  isNear: boolean;
  /** تجاوزه أحدهما: يلزم قرار استثنائي معلل */
  isOver: boolean;
}

export interface SupervisionWarningSuggestion {
  reason: number;
  reasonName: string;
  why: string;
}

/** إنذارات المقاول المعتمدة من كل الأفرع */
export interface SupervisionContractorWarnings {
  count: number;
  lastDate: string;
  lastReasonName: string;
  reasons: { reason: number; reasonName: string; count: number }[];
}

/** عقد اقتربت أوامر تغييره من حدها أو تجاوزته (اللوحة) */
export interface SupervisionContractLimit {
  contractId: number;
  contractNumber: string | null;
  contractTitle: string;
  contractorName: string;
  projectCode: string;
  projectName: string;
  currencyName: string;
  value: number;
  limit: SupervisionChangeLimit;
  notice: string;
}
