import { Component, computed, input } from '@angular/core';
import { StudyProject } from '../../data-access/studies.models';
import { versionBadge } from '../../utils/project-steps';

/** شارة إصدار المشروع بجانب كوده («V2») بعد إعادة فتحه؛ لا شيء للإصدار الأول */
@Component({
  selector: 'app-study-version-badge',
  template: `@if (label(); as v) { <span class="version" title="أُعيد فتح المشروع بعد تسليمه">{{ v }}</span> }`,
  styles: [
    `
    /* contents: لا يترك فراغاً في الترويسة حين لا شارة */
    :host { display: contents; }
    .version { padding: 1px 10px; border-radius: var(--radius-full); font-size: var(--text-sm); font-weight: 700; color: var(--info-700); background: var(--info-100); }
  `,
  ],
})
export class StudyVersionBadge {
  project = input.required<Pick<StudyProject, 'version' | 'versionLabel'>>();
  label = computed(() => versionBadge(this.project()));
}
