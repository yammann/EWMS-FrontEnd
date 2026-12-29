/** فرع الإشراف الهندسي — الشخص على الورقة، المرفق، سطر السجل، القوائم الثابتة، والاستيراد (نسخة من DTOs الباكاند EngineeringSupervision) */

export interface SupervisionPerson {
  /** null = اسم من خارج النظام */
  userId: number | null;
  name: string;
  title: string | null;
}

/** اسم على وثيقة: موظف من فرع الإشراف (userId، ويُهمل name)، أو اسم كما كُتب على الورقة (name) */
export interface SupervisionPersonInput {
  userId?: number | null;
  name?: string | null;
  /** الصفة: ممثل الجهة المالكة، المقاول، رئيس اللجنة… */
  title?: string | null;
}

/** موظف نشط من فرع الإشراف لاختيار متابع المشروع — بلا بريد ولا هاتف ولا دور */
export interface SupervisionEmployee {
  id: number;
  fullName: string;
  departmentName: string | null;
  officeName: string | null;
}

export interface SupervisionAttachment {
  id: number;
  /** 1 مشروع، 2 عقد، 3 مقاول، 4 كفالة، 9 وثيقة (ومنها الزيارة ومحضر الحصر وتقرير المواد) */
  ownerType: number;
  ownerId: number;
  /** الملاحظة التي توثّقها صورة في زيارة، ومرجعها */
  findingId: number | null;
  findingRefNumber: number | null;
  kind: number;
  kindName: string;
  caption: string | null;
  fileName: string;
  contentType: string;
  /** بالبايت */
  size: number;
  /** يُعرض في الصفحة (PDF والصور)، والباقي يُنزَّل */
  previewable: boolean;
  uploadedByName: string;
  uploadedAt: string;
  /** تعديل النوع والشرح */
  canEdit: boolean;
  canDelete: boolean;
}

/** نوع المرفق وشرحه والملاحظة التي يوثّقها (تُعدَّل بعد الرفع: شرح صور الزيارة مثلاً) */
export interface SupervisionAttachmentInput {
  /** 1 صورة الوثيقة الموقّعة، 2 صورة ميدانية، 3 كتاب، 4 ملف آخر */
  kind: number;
  caption?: string | null;
  /** لمرفقات الزيارة فقط: ملاحظة من عقدها (فارغ = بلا ربط) */
  findingId?: number | null;
}

export interface SupervisionActivityLog {
  id: number;
  entityType: number;
  entityTypeName: string;
  entityId: number;
  action: number;
  actionName: string;
  title: string;
  details: string | null;
  userId: number;
  userName: string;
  createdAt: string;
}

/** إجراء بسبب إلزامي (إعادة عقد إلى الإعداد، إلغاؤه، فسخه) */
export interface SupervisionReasonInput {
  reason: string;
  rowVersion?: string | null;
  /** تصنيف سبب فشل عملية تعاقد أو إلغائها؛ فارغ = يستنتجه الخادم */
  cause?: number | null;
}

export interface SupervisionItemsImportRow {
  /** رقم السطر في الملف */
  row: number;
  code: string;
  description: string;
  ok: boolean;
  /** الأخطاء، أو تنبيهات سطر صالح */
  message: string;
}

/** نتيجة استيراد من Excel (جدول كميات، بنود عقد، كميات محضر حصر، مواد مطابقة). المعاينة لا تحفظ شيئاً. الحفظ يقبل الملف كاملاً أو لا شيء: سطر واحد فيه خطأ يوقفه. */
export interface SupervisionItemsImportReport {
  dryRun: boolean;
  total: number;
  valid: number;
  /** مجموع الكمية × السعر للأسطر الصالحة (وللمواد: قيمة فروقها)؛ null = بلا أسعار أو بلا صلاحية رؤيتها */
  amount: number | null;
  rows: SupervisionItemsImportRow[];
  /** بعد الحفظ: النسخة الجديدة من جدول الكميات */
  boqId: number | null;
  versionNumber: number | null;
}
