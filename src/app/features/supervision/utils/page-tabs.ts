import { Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

export interface PageTab {
  id: string;
  label: string;
}

/** التبويب المفتوح من ?tab= إن كان من تبويبات المستخدم، وإلا أولها (من له تبويب واحد يفتح عليه مباشرة) */
export function activeTab(tabs: Signal<readonly PageTab[]>): Signal<string> {
  const params = toSignal(inject(ActivatedRoute).queryParamMap);
  return computed(() => {
    const wanted = params()?.get('tab');
    return tabs().find((t) => t.id === wanted)?.id ?? tabs()[0]?.id ?? '';
  });
}
