import { inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import {
  SupervisionBidsService,
  SupervisionTendersService,
} from '../data-access/supervision-tenders.service';
import { SupervisionBid, SupervisionTender } from '../data-access/supervision.models';

/** العرض ومعه عمليته: منها عملته وتأمينه المطلوب ومعاييره وحدود نجاحها */
export interface BidRecord {
  bid: SupervisionBid;
  tender: SupervisionTender;
}

/** قراءة العرض وعمليته معاً. تُنشأ كحقل في المكوّن (تحتاج سياق الحقن) */
export function bidRecords(): (id: number) => Observable<BidRecord> {
  const bids = inject(SupervisionBidsService);
  const tenders = inject(SupervisionTendersService);
  return (id) =>
    bids
      .get(id)
      .pipe(switchMap((bid) => tenders.get(bid.tenderId).pipe(map((tender) => ({ bid, tender })))));
}
