import { Component, inject, input } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PageTab } from '../../utils/page-tabs';

/** تبويبات صفحة إشراف في ?tab= (الأول بلا معامل). تختفي إن لم يبقَ للمستخدم إلا تبويب واحد. */
@Component({
  selector: 'app-page-tabs',
  template: `
    @if (tabs().length > 1) {
      <nav class="segmented" role="tablist" [attr.aria-label]="label()">
        @for (t of tabs(); track t.id) {
          <button type="button" role="tab" [class.on]="active() === t.id" [attr.aria-selected]="active() === t.id" (click)="open(t.id)">{{ t.label }}</button>
        }
      </nav>
    }`,
  styleUrl: '../../../../shared/styles/list-tools.scss',
  styles: [
    `:host { display: contents; } .segmented { justify-self: start; flex-wrap: wrap; max-width: 100%; }`,
  ],
})
export class PageTabs {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  tabs = input.required<readonly PageTab[]>();
  active = input.required<string>();
  label = input('الأقسام');
  /** ما يبقى من معاملات الرابط عند تبديل التبويب؛ null = كلها. لتبويبات كلٌّ منها قائمة بفلاترها في الرابط (UrlFilters) */
  keeps = input<readonly string[] | null>(null);

  open(id: string) {
    const tab = id === this.tabs()[0]?.id ? null : id;
    const keeps = this.keeps();
    const params = this.route.snapshot.queryParamMap;
    this.router.navigate([], {
      queryParams: { ...Object.fromEntries((keeps ?? []).map((k) => [k, params.get(k)])), tab },
      queryParamsHandling: keeps ? 'replace' : 'merge',
    });
  }
}
