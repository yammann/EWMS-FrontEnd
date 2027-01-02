import { computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { SelectItem, SelectSearch } from '@shared/ui/search-select';
import { SupervisionAccess } from '../data-access/supervision-access';
import { SupervisionContractorsService } from '../data-access/supervision-contractors.service';
import { SupervisionProjectsService } from '../data-access/supervision-projects.service';
import { projectLabel } from './supervision-format';

type Named = { id: number; name: string };

/**
 * فلتر سجل من قائمة طويلة: بحث في الخادم بـ `<app-select [searchWith]="x.search" [selectedLabel]="x.label()">`.
 * والرقم الآتي من رابط الصفحة يُطلب اسمه مرة، فلا يظهر الفلتر فارغاً وهو يعمل. يُنشأ كحقل في المكوّن.
 */
class PickFilter {
  /** 0 = الكل */
  readonly id = signal(0);
  private names = signal<Record<number, string>>({});
  readonly label = computed(() => this.names()[this.id()] ?? null);
  readonly search: SelectSearch;

  constructor(
    find: (term: string) => Observable<Named[]>,
    get: (id: number) => Observable<Named>,
    /** لمن يقرأ خياراته؛ غيره لا يظهر له الفلتر */
    readonly shown: () => boolean,
  ) {
    this.search = (term) =>
      find(term).pipe(
        tap((list) => this.remember(list)),
        map((list): SelectItem[] => list.map((x) => ({ value: x.id, label: x.name }))),
      );
    effect(() => {
      const id = this.id();
      if (!id || !shown() || untracked(this.names)[id]) return;
      get(id).subscribe({
        next: (x) => this.remember([x]),
        error: () => this.remember([{ id, name: `رقم ${id}` }]),
      });
    });
  }

  private remember(list: Named[]) {
    const found = Object.fromEntries(list.map((x) => [x.id, x.name]));
    this.names.update((names) => ({ ...names, ...found }));
  }
}

/** كل المشاريع، ومنها ما انتهى. يظهر لصاحب اللوحة أو المؤشرات وحدها أيضاً */
export function projectFilter() {
  const service = inject(SupervisionProjectsService);
  const can = inject(SupervisionAccess).can;
  const named = (p: { id: number; code: string; name: string }) => ({
    id: p.id,
    name: projectLabel(p),
  });
  return new PickFilter(
    (term) => service.options(term || null).pipe(map((list) => list.map(named))),
    // رقم آتٍ من الرابط: من يرى المشاريع يقرأ اسمه، وغيره من أول القائمة إن كان فيها
    (id) =>
      can().viewProjects
        ? service.get(id).pipe(map(named))
        : service
            .options()
            .pipe(
              map((list) => list.map(named).find((p) => p.id === id) ?? { id, name: `رقم ${id}` }),
            ),
    () => can().viewProjects || can().viewDashboard || can().viewIndicators,
  );
}

/** كل المقاولين، ومنهم الموقوف */
export function contractorFilter() {
  const service = inject(SupervisionContractorsService);
  const can = inject(SupervisionAccess).can;
  return new PickFilter(
    (term) => service.options(term),
    (id) => service.get(id),
    () => can().viewContractors,
  );
}
