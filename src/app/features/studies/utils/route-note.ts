import {
  DIWAN_STAGES,
  StudyApproval,
  StudyChain,
  StudyDecision,
  StudyDiwanStage,
  StudyDocumentKind,
  StudyPerson,
  StudyRecommendation,
} from '../data-access/studies.models';

export type RouteTone = 'info' | 'wait' | 'done';

/** أين وصل المستند وإلى أين يتجه: عنوان، شرح، ورابط إلى المستند التالي إن صدر */
export interface RouteNote {
  tone: RouteTone;
  title: string;
  text: string;
  link?: string;
  linkLabel?: string;
}

export interface RouteDoc {
  status: number;
  approvals: StudyApproval[];
  chain: StudyChain | null;
  followingDepartmentName?: string;
  recommendation?: number;
  nextSigners?: StudyPerson[] | null;
  nextSignersTotal?: number;
  nextIssuers?: StudyPerson[] | null;
  nextIssuersTotal?: number;
}

/** «فلان (القسم)، فلانة (القسم) و3 آخرين» */
export function peopleText(people: readonly StudyPerson[], total = people.length): string {
  const names = people.map(
    (p) => p.fullName + (p.departmentName ? ' (' + p.departmentName + ')' : ''),
  );
  const more = total - people.length;
  return names.join('، ') + (more > 0 ? ` و${more} آخرين` : '');
}

/** من يوقّع كل مستند بالترتيب (يطابق StudyRules.RequiredSigners في الخادم) */
const SIGNERS: Partial<Record<StudyDocumentKind, string>> = {
  assignments: 'رئيس الفرع',
  responses: 'القسم المتابع ثم التخطيط وإدارة المشاريع ثم رئيس الفرع',
  startOrders: 'رئيس الفرع',
};

/** المرحلة التالية بعد كل مستند وصلاحية من يصدرها (الخادم لا يرسل إشعاراً لهم، فتُذكر هنا) */
const NEXT: Record<StudyDocumentKind, { name: string; who: (d: RouteDoc) => string }> = {
  requests: {
    name: 'التكليف الداخلي',
    who: (d) =>
      'يُصدره من يملك صلاحية «إصدار تكليف داخلي» في الفرع (إدارة المشاريع)' +
      (regional(d) ? '، وقسمه المتابع قسم التنسيق والارتباط' : ''),
  },
  assignments: {
    name: 'إشعار الرد',
    who: (d) =>
      `يكتبه القسم المتابع${d.followingDepartmentName ? ' (' + d.followingDepartmentName + ')' : ''}`,
  },
  responses: { name: 'معاملة الديوان', who: () => 'يسجّلها ديوان فرع الدراسات' },
  startOrders: {
    name: 'مشروع الدراسة',
    who: (d) =>
      regional(d)
        ? 'يُنشئه موظفو قسم التنسيق والارتباط'
        : 'يُنشئه من يملك صلاحية «إنشاء مشروع» (إدارة المشاريع)',
  },
};

/** ما يحدث باعتماد المستند: أمر البدء يُنشأ مشروعه تلقائياً (2026-12-20)، وما سواه ينتقل إلى مستنده التالي */
const onApproval = (kind: StudyDocumentKind) =>
  kind === 'startOrders' ? 'يُنشأ مشروع الدراسة تلقائياً' : `تنتقل الدراسة إلى «${NEXT[kind].name}»`;

/** دراسة فرع جغرافي: سلسلتها كالمركزية ويعبّئها التنسيق والارتباط */
const regional = (d: RouteDoc) => d.chain?.track === 2;

/** المستند التالي إن صدر: رقمه أو اسمه ورابطه */
function nextIssued(
  kind: StudyDocumentKind,
  c: StudyChain | null,
): { label: string; link: string } | null {
  if (!c) return null;
  switch (kind) {
    case 'requests':
      return c.assignmentId
        ? {
            label: c.assignmentNumber ?? 'التكليف الداخلي',
            link: `/studies/assignments/${c.assignmentId}`,
          }
        : null;
    case 'assignments':
      return c.responseId
        ? { label: 'إشعار الرد', link: `/studies/responses/${c.responseId}` }
        : null;
    case 'responses':
      return c.startOrderId
        ? {
            label: c.startOrderNumber ?? 'أمر البدء',
            link: `/studies/start-orders/${c.startOrderId}`,
          }
        : null;
    case 'startOrders':
      return c.projectId
        ? { label: c.projectCode ?? 'المشروع', link: `/studies/projects/${c.projectId}` }
        : null;
  }
}

/**
 * مسار المستند للقارئ، من حالته وتواقيعه وسلسلته: مسودة ← بانتظار توقيع فلان ← معتمد وانتقل إلى كذا.
 * الرفض والإلغاء لهما تنبيههما الخاص في الصفحة (يرجع null).
 */
export function routeNote(kind: StudyDocumentKind, d: RouteDoc): RouteNote | null {
  if (kind === 'requests' && regional(d) && d.chain?.projectId && !d.chain.assignmentId)
    return legacyReferralNote(d.chain);
  const next = NEXT[kind];
  switch (d.status) {
    case 1:
      return kind === 'requests'
        ? {
            tone: 'info',
            title: 'مسودة لم تُسجَّل بعد',
            text: `عند التسجيل النهائي يُعتمد الطلب فوراً بلا توقيعات، ثم تنتقل الدراسة إلى مرحلة «${next.name}».`,
          }
        : {
            tone: 'info',
            title: 'مسودة لم تُرسل بعد',
            text: `بعد الإرسال يوقّعه بالترتيب: ${SIGNERS[kind]}. وباعتماده ${onApproval(kind)}.`,
          };
    case 2: {
      const rows = [...d.approvals].sort((a, b) => a.sortOrder - b.sortOrder);
      const waiting = rows.find((r) => r.decision === StudyDecision.Pending);
      const done = rows.filter((r) => r.decision !== StudyDecision.Pending).length;
      const progress = `اكتمل ${done} من ${rows.length} تواقيع، وباكتمالها يُعتمد المستند و${onApproval(kind)}.`;
      const who =
        d.nextSigners == null
          ? ''
          : d.nextSigners.length
            ? ` يوقّعه: ${peopleText(d.nextSigners, d.nextSignersTotal)}.`
            : ` لا موظف يملك صلاحية «توقيع بصفة ${waiting?.signerRoleName ?? ''}» في الحد المطلوب — راجع مدير النظام.`;
      return {
        tone: 'wait',
        title: waiting ? `بانتظار توقيع «${waiting.signerRoleName}»` : 'بانتظار الاعتماد',
        text: progress + who,
      };
    }
    case 3: {
      const issued = nextIssued(kind, d.chain);
      if (kind === 'responses') {
        if (issued)
          return {
            tone: 'done',
            title: 'صدر أمر بدء الدراسة',
            text: 'أمر البدء:',
            link: issued.link,
            linkLabel: issued.label,
          };
        return diwanRouteNote(d);
      }
      if (kind === 'startOrders') return projectRouteNote(d, issued, next.who(d));
      return issued
        ? {
            tone: 'done',
            title:
              kind === 'requests'
                ? `سُجّل الطلب وانتقل إلى «${next.name}»`
                : `اعتُمد وانتقل إلى «${next.name}»`,
            text: 'المستند التالي:',
            link: issued.link,
            linkLabel: issued.label,
          }
        : {
            tone: 'wait',
            title:
              kind === 'requests'
                ? `سُجّل الطلب، والخطوة التالية: «${next.name}»`
                : `اعتُمد، والخطوة التالية: «${next.name}»`,
            text: issuersText(next.name, next.who(d), d),
          };
    }
    default:
      return null;
  }
}

/** طلب فرع جغرافي أُحيل مباشرة قبل 2026-11-29 (حُذفت الإحالة): مشروعه بلا تكليف */
function legacyReferralNote(c: StudyChain): RouteNote {
  return {
    tone: 'done',
    title: 'أُحيلت الدراسة إلى الفرع',
    text: 'المشروع:',
    link: `/studies/projects/${c.projectId}`,
    linkLabel: c.projectCode ?? 'المشروع',
  };
}

/** بعد اعتماد أمر البدء: مشروعه الذي أُنشئ تلقائياً، أو من ينشئه يدوياً إن تعذّر ذلك أو كان الأمر أقدم */
function projectRouteNote(
  d: RouteDoc,
  issued: { label: string; link: string } | null,
  generic: string,
): RouteNote {
  if (issued)
    return {
      tone: 'done',
      title: 'اعتُمد وأُنشئ مشروع الدراسة',
      text: 'المشروع:',
      link: issued.link,
      linkLabel: issued.label,
    };
  const who =
    d.nextIssuers == null
      ? generic
      : d.nextIssuers.length
        ? `يُنشئه يدوياً: ${peopleText(d.nextIssuers, d.nextIssuersTotal)}`
        : 'ولا موظف في الفرع يملك صلاحية «إنشاء مشروع» — راجع مدير النظام';
  return {
    tone: 'wait',
    title: 'اعتُمد، ولم يُنشأ المشروع تلقائياً',
    text: `الخطوة التالية: إنشاء المشروع من هذه الصفحة — ${who}.`,
  };
}

/** من يصدر المستند التالي: أسماؤهم من الخادم، أو تنبيه إن لم يملك الصلاحية أحد، أو الوصف العام للخوادم التي لا ترسل الأسماء */
function issuersText(nextName: string, generic: string, d: RouteDoc): string {
  if (d.nextIssuers == null) return `لم يصدر بعد — ${generic}.`;
  return d.nextIssuers.length
    ? `لم يصدر بعد — يُصدره: ${peopleText(d.nextIssuers, d.nextIssuersTotal)}.`
    : `لم يصدر بعد، ولا موظف في الفرع يملك صلاحية إصدار «${nextName}» — راجع مدير النظام.`;
}

/** بعد اعتماد الرد: أين معاملة الديوان */
function diwanRouteNote(d: RouteDoc): RouteNote {
  const c = d.chain;
  const people = d.nextIssuers?.length
    ? ` الخطوة لدى: ${peopleText(d.nextIssuers, d.nextIssuersTotal)}.`
    : d.nextIssuers?.length === 0
      ? ' لا يوجد موظف مكلّف بهذه الخطوة في الفرع.'
      : '';
  if (!c?.diwanId) {
    return {
      tone: 'wait',
      title: 'اعتُمد إشعار الرد، والخطوة التالية: «معاملة الديوان»',
      text: 'يسجّل ديوان فرع الدراسات الصادر من هذه الصفحة.' + people,
    };
  }
  const link = {
    link: `/studies/diwan/${c.diwanId}`,
    linkLabel: c.diwanNumber ?? 'معاملة الديوان',
  };
  const stage = c.diwanStage;
  if (
    stage === StudyDiwanStage.CentralApproved &&
    d.recommendation === StudyRecommendation.NotAvailable
  ) {
    return {
      tone: 'done',
      title: 'أُغلقت الدراسة',
      text: 'وافق الديوان المركزي والتوصية الفنية «غير متاح»: لا يصدر أمر بدء.',
      ...link,
    };
  }
  return {
    tone: 'wait',
    title: stage ? DIWAN_STAGES[stage] : 'معاملة الديوان',
    text: 'المعاملة:' + people,
    ...link,
  };
}
