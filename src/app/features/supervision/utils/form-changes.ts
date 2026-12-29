import { Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { map, startWith, switchMap } from 'rxjs';

/**
 * مكوّن ابن يعرض جزءاً من نموذج أبيه: لا يُعاد رسمه بما يفعله الأب (قيم افتراضية تصل، ومحاولة حفظ تُظهر الأخطاء).
 * تُقرأ هذه الإشارة في قالبه أو في computed فيتبع كل ما يجري في النموذج كله. تُنشأ كحقل في المكوّن.
 */
export function formChanges(control: Signal<AbstractControl>): Signal<object | undefined> {
  return toSignal(
    toObservable(control).pipe(
      switchMap((c) =>
        c.root.events.pipe(
          map(() => ({})),
          startWith({}),
        ),
      ),
    ),
  );
}
