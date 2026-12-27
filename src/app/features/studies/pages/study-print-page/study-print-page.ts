import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PRINT_HEADER } from '@core/constants/print';
import { dayText, money } from '@core/utils/format';
import { BackButton } from '@shared/ui/back-button';
import { Icon } from '@shared/ui/icon';
import { Logo } from '@shared/ui/logo';
import { StudyPrintService } from '../../data-access/study-print.service';
import {
  STUDY_PRINT_ROUTES,
  StudyPrint,
  StudyPrintSegment,
  diwanReplyNumber,
  priorityLabel,
} from '../../data-access/studies.models';
import { responseMoney } from '../../utils/response-pricing';
import { managerPrintName } from '../../utils/external-manager';
import { Alert } from '@shared/ui/alert';

/** ltr: قيمة تُقرأ من اليسار (رقم هاتف) فتُعزل عن اتجاه الصفحة كي لا تنقلب مجموعات أرقامها */
interface Field {
  label: string;
  value: string;
  wide?: boolean;
  ltr?: boolean;
}
interface Table {
  title: string;
  head: string[];
  rows: string[][];
  foot?: string[];
}

const day = (value: string | null | undefined) => dayText(value, '');
const text = (value: string | number | null | undefined) => (value == null ? '' : String(value));

/**
 * النماذج الورقية للدراسة (الطلب، التكليف، الرد، أمر البدء، CDA) على ورقة A4 بألوان ثابتة بصرف النظر عن مظهر التطبيق.
 * ترويسة (الدولة، فرع الدراسة، الرقم، التاريخ الهجري والميلادي) ثم حقول المستند وجداوله ثم التواقيع بصورتها المحفوظة
 * وقت القرار (مربع فارغ لمن لم يقرّر). صفحة خارج الإطار العام؛ الخادم يفحص PrintStudyDocuments وعرض المستند وحدّ الفرع.
 */
@Component({
  selector: 'app-study-print',
  imports: [Alert, Icon, BackButton, DatePipe, Logo],
  templateUrl: './study-print-page.html',
  styleUrl: './study-print-page.scss',
})
export class StudyPrintPage {
  header = PRINT_HEADER;
  data = signal<StudyPrint | null>(null);
  error = signal('');
  approvalNotes = computed(() => this.data()?.signatures.filter((s) => s.note?.trim()) ?? []);

  fields = computed<Field[]>(() => {
    const d = this.data();
    if (!d) return [];
    const r = d.request,
      a = d.assignment,
      s = d.response,
      o = d.startOrder,
      c = d.designApproval,
      w = d.diwanTransaction;
    if (w)
      return [
        { label: 'الجهة المستفيدة', value: w.mainBeneficiary },
        { label: 'الجهة الفرعية', value: text(w.subBeneficiary) },
        { label: 'إشعار الرد', value: w.responseNumber },
        { label: 'كود المشروع', value: text(w.projectCode) },
        { label: 'التوصية الفنية', value: w.recommendationName },
        { label: 'رقم الصادر', value: w.dispatchNumber },
        { label: 'تاريخ الصادر', value: day(w.dispatchDate) },
        { label: 'رقم الرد المركزي', value: text(diwanReplyNumber(w)) },
        { label: 'تاريخ الرد المركزي', value: day(w.replyDate) },
        { label: 'قرار الديوان المركزي', value: text(w.centralDecisionName) },
        { label: 'المرحلة', value: w.stageName },
        { label: 'ملاحظات', value: text(w.notes), wide: true },
      ];
    if (r)
      return [
        { label: 'الجهة المستفيدة الرئيسية', value: r.mainBeneficiary },
        { label: 'الجهة الفرعية', value: text(r.subBeneficiary) },
        { label: 'رقم الطلب من الديوان المركزي', value: r.requestNumber },
        { label: 'رمز الجهة', value: text(r.entityCode) },
        { label: 'رقم أرشيف ديوان الوزارة', value: text(r.ministryArchiveNumber) },
        { label: 'تاريخ أرشيف ديوان الوزارة', value: day(r.ministryArchiveDate) },
        { label: 'رقم أرشيف ديوان الإدارة', value: text(r.adminArchiveNumber) },
        { label: 'تاريخ أرشيف ديوان الإدارة', value: day(r.adminArchiveDate) },
        { label: 'رقم أرشيف الجهة المستفيدة', value: text(r.beneficiaryArchiveNumber) },
        { label: 'تاريخ الإضافة', value: day(r.addedDate) },
        { label: 'المحافظة', value: r.governorateName },
        { label: 'المنطقة', value: text(r.area) },
        { label: 'المدينة / القرية', value: text(r.cityOrVillage) },
        { label: 'طبيعة العقار', value: text(r.propertyNature) },
        { label: 'نوع العمل', value: r.workTypeName },
        { label: 'الاستعجال', value: r.urgencyName },
        { label: 'فرع الدراسة', value: text(r.studyBranchName) },
        { label: 'المتابع لدى الجهة', value: text(r.followerName) },
        { label: 'رقم المتابع', value: text(r.followerPhone) },
        { label: 'الموقع', value: text(r.siteName), wide: true },
        { label: 'ملاحظات عامة', value: text(r.notes), wide: true },
      ];
    if (a)
      return [
        { label: 'الجهة المستفيدة', value: a.mainBeneficiary },
        { label: 'الجهة الفرعية', value: text(a.subBeneficiary) },
        { label: 'القسم المتابع', value: a.followingDepartmentName },
        { label: 'الطلب المرجعي', value: a.requestNumber },
        { label: 'كود المشروع', value: text(a.projectCode) },
        { label: 'تاريخ التكليف', value: day(a.assignmentDate) },
        { label: 'درجة الأهمية', value: priorityLabel(a) },
        {
          label: 'ميزانية مرصودة للجهة المستفيدة',
          value: a.beneficiaryBudget != null ? money(a.beneficiaryBudget) : '',
        },
        { label: 'تاريخ الإحالة الداخلي', value: day(a.referralDate) },
        // بجانب تاريخ الإحالة: بعد حذف «الميزانية المخصصة» صار عدد الحقول القصيرة فردياً
        { label: 'الحد الأقصى للرد', value: day(a.responseDeadline) },
        { label: 'ملخص نطاق العمل والمتطلبات', value: a.scopeSummary, wide: true },
        {
          label: 'المخرجات المطلوبة',
          wide: true,
          value: [
            a.needsTechnicalEvaluation && 'التقييم الفني الأولي وقابلية التنفيذ',
            a.needsResourceEstimate && 'تقدير الموارد والكوادر الهندسية والمدة',
            a.needsPreliminaryBudget && 'الميزانية التقديرية المبدئية للمشروع',
            a.needsFinalRecommendation && 'التوصية الفنية النهائية للقسم',
          ]
            .filter(Boolean)
            .join('، '),
        },
      ];
    if (s)
      return [
        ...(s.mainBeneficiary
          ? [
              { label: 'الجهة المستفيدة', value: s.mainBeneficiary },
              { label: 'الجهة الفرعية', value: text(s.subBeneficiary) },
            ]
          : []),
        { label: 'التكليف المرجعي', value: s.assignmentNumber },
        { label: 'كود المشروع', value: text(s.projectCode) },
        { label: 'القسم المتابع', value: s.followingDepartmentName },
        { label: 'تاريخ الرد', value: day(s.responseDate) },
        {
          label: 'منسق المشروع المقترح',
          value: managerPrintName(s.proposedManagerName, s.proposedExternalManagerName),
        },
        { label: 'التوصية الفنية النهائية', value: s.recommendationName },
        { label: 'مساحة الموقع العام', value: s.siteArea != null ? s.siteArea + ' م²' : '' },
        ...(s.siteNote ? [{ label: 'ملاحظة الموقع العام', value: s.siteNote, wide: true }] : []),
        {
          label: 'التكلفة المبدئية',
          value: s.initialCost != null ? responseMoney(s.initialCost, s.costsInUsd) : '',
        },
        {
          label: 'تقدير المدة اللازمة لإعداد الدراسة',
          value: s.requiredDays ? s.requiredDays + ' يوم تقويمي' : '',
        },
        {
          label: 'المدة اللازمة لإعداد الدراسة (تقدير مكتب التخطيط)',
          value: s.planningOfficeDays ? s.planningOfficeDays + ' يوم تقويمي' : '',
        },
      ];
    if (o)
      return [
        ...(o.projectName ? [{ label: 'اسم المشروع', value: o.projectName, wide: true }] : []),
        { label: 'أمر التكليف المرجعي', value: o.assignmentNumber },
        { label: 'كود المشروع', value: text(o.projectCode) },
        ...(o.diwanTransactionNumber
          ? [{ label: 'معاملة الديوان', value: o.diwanTransactionNumber }]
          : []),
        { label: 'تاريخ الأمر', value: day(o.orderDate) },
        { label: 'القسم المختص', value: o.competentDepartmentName },
        {
          label: 'منسق المشروع',
          value: managerPrintName(o.projectManagerName, o.externalManagerName),
        },
        { label: 'تاريخ بدء الدراسة', value: day(o.studyStartDate) },
        { label: 'الحد الأقصى للإنهاء', value: day(o.studyDeadline), wide: true },
      ];
    if (c)
      return [
        { label: 'أمر البدء', value: text(d.startOrderNumber) },
        { label: 'كود المشروع', value: c.projectCode },
        { label: 'المخطط المعماري', value: c.drawingName },
        { label: 'النسخة', value: c.versionLabel },
        { label: 'تاريخ الاعتماد', value: day(c.cdaDate) },
        { label: 'القرار', value: c.decisionName },
        { label: 'المحتوى', value: text(c.content), wide: true },
        { label: 'الملاحظات الفنية', value: text(c.technicalNotes), wide: true },
      ];
    return [];
  });

  tables = computed<Table[]>(() => {
    const d = this.data();
    const s = d?.response,
      o = d?.startOrder,
      w = d?.diwanTransaction;
    if (w)
      return [
        {
          title: 'الجولات',
          head: ['الجولة', 'الصادر', 'الرد المركزي', 'القرار', 'ملاحظة رئيس الفرع', 'تعديل الرد'],
          rows: w.rounds.map((x) => [
            text(x.roundNumber),
            x.dispatchNumber + ' — ' + day(x.dispatchDate),
            text(diwanReplyNumber(x)) + ' — ' + day(x.replyDate),
            x.centralDecisionName,
            text(x.referralNote),
            [x.revisionKindName, x.revisionReason].filter(Boolean).join(': '),
          ]),
        },
      ].filter((t) => t.rows.length);
    if (s)
      return [
        {
          title: 'المباني',
          head: ['نوع البناء', 'عدد المباني', 'المساحة الإجمالية للمباني (م²)'],
          rows: s.buildings.map((b) => [
            b.buildingTypeName,
            text(b.totalRepetitions ?? b.buildingCount),
            text(b.buildingsArea),
          ]),
        },
        {
          title: 'تفاصيل المباني',
          head: [
            'نوع البناء',
            'رمز المبنى',
            'وظيفة المبنى',
            'مساحة الواحد (م²)',
            'التكرار',
            'المساحة الكلية (م²)',
            'ملاحظة',
          ],
          rows: s.buildings.flatMap((b) =>
            (b.details ?? []).map((d) => [
              b.buildingTypeName,
              d.code,
              d.function,
              text(d.area),
              text(d.repetitions ?? 1),
              text(d.totalArea ?? d.area),
              text(d.note),
            ]),
          ),
        },
        {
          title: 'الجدول التفصيلي للتكلفة المبدئية',
          head: ['البند', 'الوحدة', 'الكمية', 'سعر الوحدة', 'التكرار', 'المجموع'],
          rows: s.costItems.map((c) => [
            c.description,
            c.unit,
            text(c.quantity),
            responseMoney(c.unitPrice, s.costsInUsd),
            text(c.repetitions ?? 1),
            responseMoney(c.total, s.costsInUsd),
          ]),
          foot: s.costItems.length
            ? ['الإجمالي', '', '', '', '', responseMoney(s.totalCost, s.costsInUsd)]
            : undefined,
        },
        {
          title: 'الكوادر الهندسية المقترحة',
          head: ['الاختصاص', 'العدد'],
          rows: s.staffEstimates.map((x) => [x.disciplineName, text(x.staffCount)]),
        },
        {
          title: 'الموارد اللوجستية اللازمة',
          head: ['المورد', 'الكمية', 'ملاحظة'],
          rows: s.logisticItems.map((x) => [x.item, text(x.quantity), text(x.note)]),
        },
      ].filter((t) => t.rows.length);
    if (o)
      return [
        {
          title: 'الكوادر الهندسية المخصصة',
          head: ['الاختصاص', 'العدد'],
          rows: (o.staff ?? []).map((x) => [x.disciplineName, text(x.staffCount)]),
        },
        {
          title: 'الموارد المخصصة',
          head: ['المورد', 'الكمية', 'ملاحظة'],
          rows: o.resources.map((x) => [x.item, text(x.quantity), text(x.note)]),
        },
      ].filter((t) => t.rows.length);
    return [];
  });

  constructor() {
    const params = inject(ActivatedRoute).snapshot.paramMap;
    const segment = params.get('segment') as StudyPrintSegment;
    const id = Number(params.get('id'));
    if (!(segment in STUDY_PRINT_ROUTES)) {
      this.error.set('نوع النموذج غير معروف');
      return;
    }
    inject(StudyPrintService)
      .get(segment, id)
      .subscribe({
        next: (d) => this.data.set(d),
        error: (e) => this.error.set(e.message),
      });
  }

  print() {
    window.print();
  }
}
