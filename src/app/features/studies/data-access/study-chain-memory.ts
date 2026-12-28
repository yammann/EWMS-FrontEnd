import { Injectable } from '@angular/core';
import { StudyChain } from './studies.models';

/** صفحة تُعرض فيها السلسلة، ومعرّف سجلها في السلسلة (الطباعة والأرشفة والتسليم صفحتان للمشروع نفسه) */
type ChainPage =
  | 'requests'
  | 'assignments'
  | 'responses'
  | 'startOrders'
  | 'diwan'
  | 'project'
  | 'archive'
  | 'handover';
const PAGE_ID: Record<ChainPage, (c: StudyChain) => number | null | undefined> = {
  requests: (c) => c.requestId,
  assignments: (c) => c.assignmentId,
  responses: (c) => c.responseId,
  startOrders: (c) => c.startOrderId,
  diwan: (c) => c.diwanId,
  project: (c) => c.projectId,
  archive: (c) => c.projectId,
  handover: (c) => c.projectId,
};

/**
 * ذاكرة سلسلة الدراسة بين صفحاتها (2026-12-06): كل خطوة صفحة مستقلة فتُنشأ الصفحة والعجلة من جديد عند الانتقال.
 * - آخر سلسلة عُرضت: تعرضها الصفحة التالية فوراً أثناء تحميل بياناتها (متى كانت الصفحة من السلسلة نفسها) ثم تحدّثها،
 *   فتبقى العجلة في مكانها ولا تختفي الصفحة كلها.
 * - (الخطوة التي كانت في وسط العجلة عند مغادرتها تحفظها العجلة نفسها: app-step-chain.)
 * - أرقام الردود RSP المعروفة (السلسلة من الخادم لا تحملها) فلا تومض «إشعار الرد» قبل جلبها.
 */
@Injectable({ providedIn: 'root' })
export class StudyChainMemory {
  private chain: StudyChain | null = null;
  private responseNumbers = new Map<number, string>();

  remember(chain: StudyChain) {
    this.chain = chain;
  }

  /** آخر سلسلة عُرضت إن كانت هذه الصفحة منها، وإلا null */
  chainFor(page: ChainPage, id: number): StudyChain | null {
    const c = this.chain;
    return c && id && PAGE_ID[page](c) === id ? c : null;
  }

  rememberResponseNumber(responseId: number, number: string) {
    this.responseNumbers.set(responseId, number);
  }
  responseNumber(responseId: number | null | undefined) {
    return responseId ? (this.responseNumbers.get(responseId) ?? null) : null;
  }
}
