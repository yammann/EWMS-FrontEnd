import { StatusTone } from '@shared/ui/status-chip';

/** أنواع الحالات في الإشراف (القيم من Domain/Enums/EngineeringSupervision) */
export type SupervisionStatusKind =
  | 'project'
  | 'contract'
  | 'contractor'
  | 'guarantee'
  | 'document'
  | 'visit'
  | 'check'
  | 'qualityCheck'
  | 'decision'
  | 'acceptance'
  | 'priority'
  | 'finding'
  | 'followUp';

/** لون كل حالة: الأزرق جارٍ، والبرتقالي ينتظر فعلاً، والأخضر منجز، والأحمر مشكلة */
export const SUPERVISION_TONES: Record<SupervisionStatusKind, Record<number, StatusTone>> = {
  project: { 1: 'noted', 2: 'pending', 3: 'approved', 4: 'cancelled' },
  contract: {
    1: 'draft',
    2: 'pending',
    3: 'pending',
    4: 'noted',
    5: 'approved',
    6: 'approved',
    7: 'approved',
    8: 'rejected',
    9: 'cancelled',
  },
  contractor: { 1: 'approved', 2: 'pending', 3: 'rejected' },
  guarantee: { 1: 'noted', 2: 'approved', 3: 'rejected' },
  document: { 1: 'draft', 2: 'pending', 3: 'approved', 4: 'rejected', 5: 'cancelled' },
  visit: { 1: 'noted', 2: 'pending', 3: 'pending', 4: 'approved', 5: 'cancelled' },
  check: { 1: 'approved', 3: 'rejected', 5: 'pending' },
  qualityCheck: { 1: 'approved', 2: 'noted', 3: 'pending', 4: 'rejected' },
  decision: { 1: 'pending', 2: 'approved', 3: 'noted', 4: 'rejected' },
  acceptance: { 1: 'approved', 2: 'noted', 3: 'rejected' },
  priority: { 1: 'rejected', 2: 'draft' },
  finding: { 1: 'pending', 2: 'approved' },
  followUp: { 1: 'approved', 2: 'pending' },
};
