import { SupervisionAttachment, SupervisionPerson, SupervisionPersonInput } from './records.models';

/** فرع الإشراف الهندسي — الوثائق: الرأس الموحّد، الزيارات والملاحظات، محاضر الحصر، ومطابقة المواد (نسخة من DTOs الباكاند EngineeringSupervision) */

/** عقد الوثيقة كما يُعرض معها */
export interface SupervisionDocumentContract {
  id: number;
  number: string | null;
  title: string;
  contractorName: string;
  status: number;
  statusName: string;
  contractDate: string | null;
  certifiedDate: string | null;
  durationDays: number;
  /** تمديد أوامر التغيير المعتمدة، والمدة بعده */
  extensionDays: number;
  currentDurationDays: number;
  commencementDate: string | null;
  /** المباشرة + المدة */
  plannedEndDate: string | null;
  actualEndDate: string | null;
  /** من محضر الاستلام المؤقت المؤرشف */
  warrantyStart: string | null;
  warrantyEnd: string | null;
}

export interface SupervisionCommitteeMember {
  /** null = اسم من خارج النظام */
  userId: number | null;
  name: string;
  role: number;
  roleName: string;
  jobTitle: string | null;
  /** false = يوقّع على الورق وتُرفع صورته؛ null = لجنة لا توقّع في النظام (لجنة التنفيذ) */
  signsElectronically: boolean | null;
}

/** عملية التعاقد التي تخصها وثيقة */
/** ما يُطبع من كتاب الترسية على إخطاره، ولو لم يملك قارئه عرض العمليات */
export interface SupervisionDocumentAward {
  documentId: number;
  /** رقم ورقته، وإلا رقم النظام */
  number: string;
  documentDate: string;
  winnerName: string;
  winnerCompany: string | null;
  value: number;
  currency: number;
  currencyName: string;
  durationDays: number;
}

export interface SupervisionDocumentTender {
  id: number;
  number: string;
  title: string;
  path: number;
  pathName: string;
  status: number;
  statusName: string;
  /** للإخطار بالترسية وحده: كتاب الترسية الذي يخطر به؛ null لبقية الأنواع */
  award: SupervisionDocumentAward | null;
  /** لمحضر الجلسة: 1 الوثائق، 2 الفني، 3 المالي */
  phase: number | null;
  phaseName: string | null;
  /** أُدخل سعر لأحد عروضها */
  hasPrices: boolean;
  /** لكتاب الترسية: حالة العرض الذي يرسي عليه، وحالة احتياطه، الآن */
  winnerStatus: number | null;
  reserveStatus: number | null;
  /** مهلة الفائز (لإخطار مؤرشف: فارغة إن كان لترسية انسحب فائزها) */
  awardDeadline: string | null;
}

/** توقيع إلكتروني على وثيقة: بمنصب أو بعضوية لجنة، وقد يكون مخالصة قسم بملاحظته وحسمه */
export interface SupervisionSignature {
  id: number;
  /** 1 بالمنصب، 2 بعضوية اللجنة */
  kind: number;
  /** المنصب (للنوع 1) */
  role: number | null;
  /** صفته: رئيس الفرع، المالية، رئيس اللجنة… */
  capacity: string;
  /** مخالصة قسم في محضر الاستلام المؤقت (تقبل حسماً) */
  isClearance: boolean;
  /** تواقيع الخطوة الواحدة بأي ترتيب، والتالية تنتظرها كلها */
  step: number;
  /** العضو، أو من وقّع بالمنصب (null حتى يوقّع) */
  userId: number | null;
  signerName: string | null;
  /** المسمى الوظيفي لمن وقّع بالمنصب وقت توقيعه */
  jobTitle: string | null;
  /** 1 بانتظار، 2 موافق، 3 موافق بملاحظات، 4 مرفوض */
  decision: number;
  decisionName: string;
  decidedAt: string | null;
  note: string | null;
  /** حسم القسم في مخالصته، بعملة العقد */
  deductionAmount: number | null;
  /** لصاحبه صورة توقيع محفوظة مع قراره */
  hasSignature: boolean;
  /** من يوقّعه الآن (الخطوة الحالية)؛ قائمة فارغة = لا أحد يملك الصلاحية، وnull لغير ذلك */
  holders: string[] | null;
  /** جاء دوره وهو توقيعي */
  canDecide: boolean;
}

/** رأس الوثيقة، وهو واحد لكل الأنواع: قائمة الوثائق وتفاصيل الأنواع البسيطة تعيده وحده، والزيارة ومحضر الحصر ومطابقة المواد تعيده في حقلها document ومعه تفاصيلها. */
/** وثيقة في قائمة اختيار نموذج وثيقة أخرى: ما يعرّفها فقط، لمن يُعدّ الوثيقة ولو لم يعرض ما تُبنى عليه */
export interface SupervisionDocumentPick {
  id: number;
  number: string;
  kind: number;
  kindName: string;
  documentDate: string;
  status: number;
  statusName: string;
  periodFrom: string | null;
  periodTo: string | null;
  isFinal: boolean | null;
  validUntil: string | null;
  /** ما يأخذه الخادم إن أُرسل الحقل فارغاً */
  isDefault: boolean;
}

export interface SupervisionDocument {
  id: number;
  /** بيانات المشروع فارغة لقراري لجنتي الفض (60 و61): يغطيان كل عمليات الفرع */
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  projectStatus: number | null;
  branchId: number;
  /** null = وثيقة تخص المشروع كله، أو عملية تعاقد */
  contract: SupervisionDocumentContract | null;
  /** لمحضر الجلسة وكتاب الترسية وإخطارها */
  tender: SupervisionDocumentTender | null;
  kind: number;
  kindName: string;
  /** رمز النموذج الورقي (P_02_02)؛ null = لا نموذج له */
  paperCode: string | null;
  source: number;
  sourceName: string;
  /** رقم النظام، ثم الرقم المكتوب على الورقة */
  number: string;
  paperNumber: string | null;
  documentDate: string;
  effectiveDate: string | null;
  siteHandoverDate: string | null;
  /** آخر يوم تعمل فيه لجنة الفض، أو مهلة الفائز في إخطار الترسية */
  validUntil: string | null;
  summary: string | null;
  status: number;
  statusName: string;
  /** سبب الإلغاء، أو آخر رفض، أو آخر إعادة إلى مسودة */
  statusReason: string | null;
  attachmentsCount: number;
  /** تُرسل للتوقيع الإلكتروني (وثائق الاستلام، المرحلة 3)؛ false = ورقة تُؤرشف بصورتها الموقّعة */
  isElectronic: boolean;
  /** آخر إرسال للتوقيع */
  submittedAt: string | null;
  /** التواقيع المطلوبة وما تم منها (صفر للمسودة) */
  signaturesCount: number;
  signedCount: number;
  /** أعضاء لجنة يوقّعون على الورق (تلزم صورته) */
  paperSigners: number;
  /** التواقيع بخطواتها — في التفاصيل فقط، وبعد الإرسال */
  signatures: SupervisionSignature[];
  /** رُفعت صورة الورقة الموقّعة */
  hasSignedScan: boolean;
  /** تلزمها صورة موقّعة لتُؤرشف */
  needsScan: boolean;
  /** من وقّع الورقة، أو من خرج إلى الزيارة — في التفاصيل فقط */
  people: SupervisionPerson[];
  /** أعضاء اللجنة (قرارات التشكيل، ولجنتا الجودة والحصر الفعلي، والمتممون في جلسة فض) — في التفاصيل فقط */
  members: SupervisionCommitteeMember[];
  /** تنبيهات لا تمنع: تواريخ لا تتسق، تأخر عن المدة، ملاحظات مفتوحة عند الانتهاء — في التفاصيل فقط */
  warnings: string[];
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  /** اسمي بين من عليها (زيارة خرجتُ إليها) */
  isMine: boolean;
  /** أُدخلت نتائج الزيارة (true لغير الزيارات) */
  resultsEntered: boolean;
  /** ملاحظات العقد المفتوحة لما ينتظر إغلاقها (مطابقة الكشوف والاستلام النهائي)؛ صفر لغيره */
  openFindings: number;
  /** المسودة والمرفوضة */
  canEdit: boolean;
  canDelete: boolean;
  canAttach: boolean;
  /** إرسالها للتوقيع. القوائم لا تفحص اكتمال محتواها، فالإرسال من صفحة التفاصيل وحدها */
  canSubmit: boolean;
  submitBlockedReason: string | null;
  /** للورقة، ولوثيقة اكتملت تواقيعها ونقصتها صورتها */
  canArchive: boolean;
  /** ما ينقصها حتى تُؤرشف؛ null = جاهزة، أو ليست مما يُؤرشف الآن */
  archiveBlockedReason: string | null;
  /** مؤرشفة تعود لتصحيحها، أو بانتظار التواقيع تُسحب */
  canReturnToDraft: boolean;
}

export interface SupervisionDocumentFilter {
  /** رقم النظام أو رقم الورقة أو الملخص أو كود المشروع أو اسمه */
  search?: string | null;
  branchId?: number | null;
  projectId?: number | null;
  contractId?: number | null;
  contractorId?: number | null;
  tenderId?: number | null;
  kind?: number | null;
  status?: number | null;
  source?: number | null;
  /** مسودات لم تُرفع صورتها الموقّعة بعد */
  awaitingScan?: boolean | null;
  /** مؤرشفة ولم تنتهِ مدتها: قرارات لجان الفض التي تعمل الآن */
  validNow?: boolean | null;
  /** من تاريخ الورقة وإليه */
  from?: string | null;
  to?: string | null;
  page?: number | null;
  pageSize?: number | null;
}

export interface SupervisionCommitteeMemberInput {
  /** موظف من فرع الإشراف (ويُهمل name)، أو اسم كما كُتب على القرار */
  userId?: number | null;
  name?: string | null;
  /** 1 رئيس اللجنة (واحد)، 2 عضو، 3 منظم الجلسات (في 60 و61)، 4 متمم (في 62 وحده) */
  role: number;
  jobTitle?: string | null;
}

/** وثيقة برأسها فقط: لجنة، استلام موقع، أمر مباشرة، انتهاء أعمال، إخطار ترسية، أو ورقة للأرشيف */
export interface SupervisionDocumentInput {
  /** ما تخصه الوثيقة ونوعها لا يتغيران بعد الإضافة (يُهملان في التعديل). المشروع لكل الأنواع عدا 60 و61 و64 */
  projectId?: number | null;
  /** للنوع 64 */
  tenderId?: number | null;
  /** للنوعين 60 و61 ولنظرة المؤسسة فقط؛ غيرها فرعه */
  branchId?: number | null;
  /** 1 لجنة التنفيذ، 2 استلام الموقع من المالك، 3 تسليم الموقع وأمر المباشرة، 8 انتهاء الأعمال، 9 دفتر المساحة، 10 تقرير يومي، 11 محضر اجتماع، 12 كتاب أو وثيقة أخرى */
  kind: number;
  /** إلزامي للنوعين 3 و8، واختياري لغيرهما (وثيقة تخص المشروع كله) */
  contractId?: number | null;
  /** 1 من الإدارة، 2 وارد من الفرع التنفيذي */
  source: number;
  /** الرقم المكتوب على الورقة */
  paperNumber?: string | null;
  documentDate: string;
  /** المباشرة المعتمدة (النوع 3)، أو انتهاء الأعمال الفعلي (النوع 8) */
  effectiveDate?: string | null;
  /** تاريخ تسليم الموقع: إلزامي للنوع 2، واختياري للنوع 3 */
  siteHandoverDate?: string | null;
  /** آخر يوم تعمل فيه لجنة الفض (فارغ = من الإعدادات)، أو مهلة الفائز في إخطار الترسية (إلزامي) */
  validUntil?: string | null;
  /** الملاحظات، أو ملخص الورقة (إلزامي للأنواع 9–12) */
  summary?: string | null;
  /** من وقّع الورقة بترتيبهم؛ null في التعديل = بلا تغيير */
  people?: SupervisionPersonInput[] | null;
  /** أعضاء اللجنة: لقرارات التشكيل وحدها */
  members?: SupervisionCommitteeMemberInput[] | null;
  rowVersion?: string | null;
}

export interface SupervisionFindingFollowUp {
  id: number;
  findingId: number;
  /** مرجع الملاحظة ونصها (في تفاصيل الزيارة) */
  refNumber: number;
  description: string;
  documentId: number;
  documentNumber: string;
  visitedAt: string;
  treatment: string | null;
  evidence: string | null;
  result: number;
  resultName: string;
  dueDate: string | null;
}

/** ملاحظة ميدانية بمرجعها الثابت، تُرحَّل من زيارة إلى زيارة حتى تُغلق بدليل */
export interface SupervisionFinding {
  id: number;
  /** 1، 2، 3… داخل العقد */
  refNumber: number;
  projectId: number;
  projectCode: string;
  projectName: string;
  contractId: number;
  contractNumber: string | null;
  contractTitle: string;
  contractorName: string;
  /** الزيارة التي فُتحت فيها */
  openedInDocumentId: number;
  openedInNumber: string;
  openedAt: string;
  contractItemId: number | null;
  contractItemCode: string | null;
  description: string;
  location: string | null;
  priority: number;
  priorityName: string;
  correctiveAction: string | null;
  responsibleParty: string | null;
  /** الموعد الأول، والموعد المعمول به بعد المتابعات */
  firstDueDate: string | null;
  dueDate: string | null;
  status: number;
  statusName: string;
  /** مفتوحة وفات موعدها، وكم يوماً */
  isOverdue: boolean;
  overdueDays: number;
  closedInDocumentId: number | null;
  closedInNumber: string | null;
  closedAt: string | null;
  followUpsCount: number;
  photosCount: number;
  /** في التفاصيل فقط: متابعاتها بترتيب زياراتها، وصورها من كل الزيارات */
  followUps: SupervisionFindingFollowUp[];
  photos: SupervisionAttachment[];
}

export interface SupervisionFindingFilter {
  /** نص الملاحظة أو موقعها أو المسؤول عنها أو كود المشروع أو اسمه */
  search?: string | null;
  branchId?: number | null;
  projectId?: number | null;
  contractId?: number | null;
  /** 1 مفتوحة، 2 مغلقة */
  status?: number | null;
  /** 1 عاجلة، 2 عادية */
  priority?: number | null;
  /** المفتوحة التي فات موعد معالجتها */
  overdue?: boolean | null;
  page?: number | null;
  pageSize?: number | null;
}

export interface SupervisionVisitCheck {
  id: number;
  contractItemId: number | null;
  contractItemCode: string | null;
  subject: string;
  reference: string | null;
  result: number;
  resultName: string;
  findingId: number | null;
  findingRefNumber: number | null;
}

/** زيارة ميدانية: رأس الوثيقة (وفيه من خرج) وموعدها ونتائجها */
export interface SupervisionVisit {
  document: SupervisionDocument;
  visitType: number;
  visitTypeName: string;
  plannedAt: string;
  visitedAt: string | null;
  /** متى أُدخلت النتائج أول مرة ومن أدخلها (قد تتأخر عن الزيارة نفسها) */
  enteredAt: string | null;
  enteredByName: string | null;
  /** 1 مخططة، 2 تنتظر النتائج، 3 تنتظر الأرشفة، 4 مؤرشفة، 5 ملغاة */
  state: number;
  stateName: string;
  /** مضت مهلة إدخال النتائج (من الإعدادات) ولم تُدخل */
  resultsOverdue: boolean;
  contractorRepresentative: string | null;
  siteEngineer: string | null;
  worksInProgress: string | null;
  workProgressPercent: number | null;
  recommendations: string | null;
  referredTo: string | null;
  nextVisitDate: string | null;
  /** فحوص غير مطابقة، وملاحظات فُتحت فيها، وملاحظات سابقة أغلقتها */
  nonConformingCount: number;
  findingsCount: number;
  closedFindingsCount: number;
  /** آخر زيارة للعقد قبلها */
  previousVisitAt: string | null;
  checks: SupervisionVisitCheck[];
  /** ملاحظات فُتحت في هذه الزيارة */
  findings: SupervisionFinding[];
  /** ما تابعته هذه الزيارة من ملاحظات سابقة */
  followUps: SupervisionFindingFollowUp[];
  /** ملاحظات العقد المفتوحة التي لم تتابعها هذه الزيارة (تُعرض في نموذج النتائج للمتابعة) */
  pendingFindings: SupervisionFinding[];
  /** إدخال النتائج وتعديلها: من يعدّل الزيارات، أو من خرج إليها وله إدخال نتائج زياراته */
  canEnterResults: boolean;
  /** إلغاء زيارة لم تتم */
  canCancel: boolean;
}

export interface SupervisionVisitFilter {
  /** رقم الزيارة أو رقم الورقة أو كود المشروع أو اسمه أو اسم من خرج */
  search?: string | null;
  branchId?: number | null;
  projectId?: number | null;
  contractId?: number | null;
  /** 1 دورية، 2 نهائية، 3 طارئة */
  visitType?: number | null;
  /** 1 مخططة، 2 تنتظر النتائج، 3 تنتظر الأرشفة، 4 مؤرشفة، 5 ملغاة */
  state?: number | null;
  /** موظف خرج أو يخرج إليها */
  userId?: number | null;
  /** زياراتي (ومن يُدخل نتائج زياراته وحدها لا يرى غيرها) */
  mine?: boolean | null;
  /** من تاريخ الزيارة (أو موعدها) وإليه */
  from?: string | null;
  to?: string | null;
  page?: number | null;
  pageSize?: number | null;
}

/** تسجيل زيارة قبل الخروج إليها (أو بعده لزيارة تمت)؛ ونتائجها في نموذج منفصل بعد العودة */
export interface SupervisionVisitInput {
  /** عقد موقّع؛ لا يتغير بعد الإضافة */
  contractId: number;
  /** 1 دورية، 2 نهائية، 3 طارئة */
  visitType: number;
  /** 1 زيارة كادر الإشراف (من الإدارة)، 2 تقرير زيارة وارد من الفرع التنفيذي */
  source: number;
  /** موعد الخروج بالتاريخ والوقت */
  plannedAt: string;
  paperNumber?: string | null;
  /** الغرض من الزيارة أو ملاحظات لمن يخرج */
  summary?: string | null;
  /** من يخرج إلى الزيارة (واحد على الأقل)؛ null في التعديل = بلا تغيير */
  people?: SupervisionPersonInput[] | null;
  rowVersion?: string | null;
}

/** نموذج الزيارة P_03 يُطبع قبل الخروج: بيانات المشروع والعقد معبّأة، والملاحظات المفتوحة بمراجعها ليتابعها من يخرج */
export interface SupervisionVisitSheet {
  document: SupervisionDocument;
  visitTypeName: string;
  plannedAt: string;
  /** التاريخ الهجري ليوم الموعد (yyyy/MM/dd) */
  plannedAtHijri: string;
  previousVisitAt: string | null;
  ownerName: string;
  subOwnerName: string | null;
  executingBranchName: string;
  siteName: string | null;
  governorateName: string;
  area: string | null;
  /** طبيعة المشروع */
  workTypeName: string;
  /** المنقضي من مدة العقد (قد يتجاوز 100)؛ null قبل المباشرة */
  elapsedPercent: number | null;
  /** ملاحظات العقد المفتوحة بترتيب مراجعها */
  openFindings: SupervisionFinding[];
}

/** ملاحظة فُتحت في هذه الزيارة */
export interface SupervisionVisitFindingInput {
  /** فارغ = ملاحظة جديدة تأخذ المرجع التالي في العقد */
  id?: number | null;
  contractItemId?: number | null;
  /** التحدي أو الملاحظة */
  description: string;
  location?: string | null;
  /** 1 عاجلة، 2 عادية */
  priority: number;
  /** الإجراء التصحيحي المطلوب */
  correctiveAction?: string | null;
  /** المسؤول أو القسم */
  responsibleParty?: string | null;
  /** موعد المعالجة */
  dueDate?: string | null;
}

export interface SupervisionVisitCheckInput {
  /** بند العقد الذي يخصه الفحص (اختياري) */
  contractItemId?: number | null;
  /** العمل أو المادة وموقعها */
  subject: string;
  /** الفحص أو المستند المرجعي */
  reference?: string | null;
  /** 1 مطابق، 3 غير مطابق، 5 يلزم فحص */
  result: number;
  /** الملاحظة التي تعالجه: ترتيبها في findings من هذا النموذج (يبدأ من 0)، أو رقم ملاحظة سابقة على العقد */
  findingIndex?: number | null;
  findingId?: number | null;
}

/** متابعة ملاحظة من زيارة سابقة */
export interface SupervisionVisitFollowUpInput {
  findingId: number;
  /** المعالجة المنفذة فعلياً */
  treatment?: string | null;
  /** دليل الإغلاق ومن تحقق منه — إلزامي للإغلاق */
  evidence?: string | null;
  /** 1 مغلقة، 2 متابعة مطلوبة */
  result: number;
  /** موعد معالجة جديد لما بقي مفتوحاً (فارغ = يبقى الموعد) */
  dueDate?: string | null;
}

/** نتائج الزيارة كما كُتبت على الورقة، تُدخل بعد العودة وتُعدَّل حتى الأرشفة. القوائم الثلاث كاملة: ما غاب عن القائمة يُحذف، وقائمة null = بلا تغيير. */
export interface SupervisionVisitResultsInput {
  /** تاريخ الزيارة ووقتها الفعلي */
  visitedAt: string;
  /** ممثل الجهة المنفذة */
  contractorRepresentative?: string | null;
  siteEngineer?: string | null;
  /** الأعمال الجاري تنفيذها ومواقعها */
  worksInProgress?: string | null;
  /** نسبة الإنجاز التقديرية بحجم العمل (0–100) */
  workProgressPercent?: number | null;
  /** التوصيات والقرارات المطلوبة */
  recommendations?: string | null;
  /** جهة الإحالة أو التنسيق */
  referredTo?: string | null;
  nextVisitDate?: string | null;
  /** من خرج فعلاً؛ null = كما سُجّل */
  people?: SupervisionPersonInput[] | null;
  findings?: SupervisionVisitFindingInput[] | null;
  checks?: SupervisionVisitCheckInput[] | null;
  followUps?: SupervisionVisitFollowUpInput[] | null;
  rowVersion?: string | null;
}

export interface SupervisionQuantityLine {
  /** 0 = سطر قالب لبند لم يُكتب في المحضر */
  id: number;
  contractItemId: number;
  code: string;
  description: string;
  unit: string;
  /** كمية البند في العقد */
  contractQuantity: number;
  executionQuantity: number | null;
  supervisionQuantity: number | null;
  /** قياس فريق المساحة (الحصر الفعلي وحده) */
  surveyQuantity: number | null;
  contractorQuantity: number | null;
  note: string | null;
  /** المعتمدة في الحساب: كمية المساحة وإلا الإشراف وإلا التنفيذ؛ null = كتبها المقاول وحده */
  measuredQuantity: number | null;
  /** المنفَّذ من البند قبل هذا المحضر (من المحاضر المؤرشفة الأقدم فترةً) وبعده */
  previousQuantity: number;
  totalQuantity: number;
  /** ما زاد على كمية العقد بعد هذا المحضر */
  overrunQuantity: number;
}

/** محضر حصر الكميات: رأس الوثيقة وتفاصيله */
export interface SupervisionQuantityReport {
  document: SupervisionDocument;
  stageNumber: number | null;
  isFinal: boolean;
  isCumulative: boolean;
  periodFrom: string;
  periodTo: string;
  /** المكتوبة في الورقة */
  progressPercent: number | null;
  /** نسبة الإنجاز وقيمة المنفَّذ التراكميتان بعد هذا المحضر، محسوبتان من البنود وأسعار العقد. للمسودة: ما ستكونان عليه إن أُرشفت الآن (في التفاصيل فقط). null = بلا بنود */
  measuredPercent: number | null;
  executedValue: number | null;
  linesCount: number;
  /** في التفاصيل فقط */
  lines: SupervisionQuantityLine[];
}

/** كميات بند من العقد كما كتبها كل طرف؛ واحدة منها على الأقل */
export interface SupervisionQuantityLineInput {
  contractItemId: number;
  /** كمية فريق التنفيذ */
  executionQuantity?: number | null;
  /** كمية فريق الإشراف — هي المعتمدة في الحساب إن كُتبت، وإلا كمية فريق التنفيذ */
  supervisionQuantity?: number | null;
  /** قياس فريق المساحة: في الحصر الفعلي وحده، وهو المعتمد فيه */
  surveyQuantity?: number | null;
  /** كمية المقاول: للمقارنة، ولا تُحسب وحدها */
  contractorQuantity?: number | null;
  note?: string | null;
}

/** محضر حصر الكميات (P_04)، أو الحصر الفعلي للاستلام (PC_03_02) */
export interface SupervisionQuantityReportInput {
  /** 5 محضر حصر (الافتراضي)، 42 الحصر الفعلي؛ لا يتغير بعد الإضافة */
  kind?: number | null;
  /** عقد موقّع، وللحصر الفعلي عقد انتهت أعماله؛ لا يتغير بعد الإضافة */
  contractId: number;
  /** 1 من الإدارة، 2 وارد من الفرع التنفيذي */
  source: number;
  paperNumber?: string | null;
  documentDate: string;
  /** رقم التقرير المرحلي كما في الورقة */
  stageNumber?: number | null;
  /** محضر نهائي لا مرحلي */
  isFinal: boolean;
  /** كمياته من بداية العقد؛ false = كميات الفترة وحدها وتُضاف إلى ما قبلها */
  isCumulative: boolean;
  periodFrom: string;
  periodTo: string;
  /** نسبة الإنجاز المكتوبة في الورقة (0–100) */
  progressPercent?: number | null;
  /** ملاحظات إضافية */
  summary?: string | null;
  people?: SupervisionPersonInput[] | null;
  /** لجنة الحصر الفعلي برئيسها؛ null في التعديل = بلا تغيير */
  members?: SupervisionCommitteeMemberInput[] | null;
  /** قائمة البنود كاملة: ما غاب عنها يُحذف؛ null = بلا تغيير (أُدخلت من Excel) */
  lines?: SupervisionQuantityLineInput[] | null;
  rowVersion?: string | null;
}

export interface SupervisionQuantitySummaryItem {
  contractItemId: number;
  code: string;
  description: string;
  unit: string;
  contractQuantity: number;
  unitPrice: number;
  executedQuantity: number;
  /** الباقي من كمية العقد (0 بعد بلوغها)، وما زاد عليها */
  remainingQuantity: number;
  overrunQuantity: number;
  /** نسبة المنفَّذ إلى كمية العقد (قد تتجاوز 100) */
  executedPercent: number;
  executedValue: number;
}

/** المنفَّذ من بنود العقد حتى آخر محضر حصر مؤرشف */
export interface SupervisionQuantitySummary {
  contractId: number;
  contractNumber: string | null;
  contractTitle: string;
  contractorName: string;
  currency: number;
  currencyName: string;
  /** مجموع بنود العقد بأسعارها */
  itemsValue: number;
  measuredPercent: number | null;
  executedValue: number | null;
  /** محاضر الحصر المؤرشفة، وآخرها */
  reportsCount: number;
  lastReportId: number | null;
  lastReportNumber: string | null;
  lastPeriodTo: string | null;
  /** أُرشف محضر نهائي */
  hasFinalReport: boolean;
  items: SupervisionQuantitySummaryItem[];
}

export interface SupervisionMaterialLine {
  id: number;
  sortOrder: number;
  materialCode: string | null;
  material: string;
  unit: string;
  withdrawnQuantity: number;
  executedQuantity: number;
  returnedQuantity: number;
  /** المسحوبة − المنفذة − المعادة (سالب = نُفّذ وأُعيد أكثر مما سُحب) */
  differenceQuantity: number;
  unitPrice: number | null;
  /** الفرق × السعر الإفرادي؛ null بلا سعر */
  differenceValue: number | null;
  proposedAction: string | null;
}

/** تقرير مطابقة مواد المستودع: رأس الوثيقة وتفاصيله */
export interface SupervisionMaterialReport {
  document: SupervisionDocument;
  warehouseName: string | null;
  receivedByName: string | null;
  receivedDate: string | null;
  withdrawalReportNumber: string | null;
  withdrawalReportDate: string | null;
  controlReportNumber: string | null;
  controlReportDate: string | null;
  quantityReportId: number | null;
  quantityReportNumber: string | null;
  quantityReportDate: string | null;
  /** كتاب انتهاء أعمال العقد إن أُرشف (رقم ورقته وإلا رقم النظام) */
  endOfWorksNumber: string | null;
  endOfWorksDate: string | null;
  linesCount: number;
  /** مواد فيها فرق، ومجموع قيمة الفروق بأسعارها */
  differencesCount: number;
  differencesValue: number;
  /** في التفاصيل فقط */
  lines: SupervisionMaterialLine[];
}

export interface SupervisionMaterialLineInput {
  materialCode?: string | null;
  material: string;
  unit: string;
  /** المسحوبة من المستودع، والمنفذة، والمعادة إليه */
  withdrawnQuantity: number;
  executedQuantity: number;
  returnedQuantity: number;
  unitPrice?: number | null;
  /** الإجراء المقترح في الفرق */
  proposedAction?: string | null;
}

/** تقرير مطابقة كميات مواد المستودع (P_05)، أو مطابقتها عند الاستلام (PC_04_02) */
export interface SupervisionMaterialReportInput {
  /** 7 التقرير الدوري (الافتراضي)، 44 مطابقة الاستلام؛ لا يتغير بعد الإضافة */
  kind?: number | null;
  /** عقد موقّع، ولمطابقة الاستلام عقد انتهت أعماله؛ لا يتغير بعد الإضافة */
  contractId: number;
  /** 1 من الإدارة، 2 وارد من الفرع التنفيذي */
  source: number;
  paperNumber?: string | null;
  documentDate: string;
  warehouseName?: string | null;
  /** مستلم المواد وتاريخ الاستلام */
  receivedByName?: string | null;
  receivedDate?: string | null;
  /** تقرير إجمالي المواد المسحوبة من المستودع */
  withdrawalReportNumber?: string | null;
  withdrawalReportDate?: string | null;
  /** تقرير لجنة رقابة المستودع */
  controlReportNumber?: string | null;
  controlReportDate?: string | null;
  /** تقرير الكميات المنفذة المعتمد: محضر حصر من العقد نفسه */
  quantityReportId?: number | null;
  /** ملاحظات إضافية */
  summary?: string | null;
  people?: SupervisionPersonInput[] | null;
  /** المواد كاملة بترتيبها؛ null = بلا تغيير (أُدخلت من Excel) */
  lines?: SupervisionMaterialLineInput[] | null;
  rowVersion?: string | null;
}
