import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { SupervisionProjectFormDialog } from '../../components/projects/project-form-dialog';
import { SupervisionProjectsList } from '../../components/projects/projects-list';
import { ReadyStudiesList } from '../../components/projects/ready-studies-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionProject, SupervisionReadyStudy } from '../../data-access/supervision.models';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** مشاريع الإشراف، والدراسات المسلَّمة الجاهزة للتنفيذ (?tab=ready، ويفتحها إشعار التسليم) */
@Component({
  selector: 'app-supervision-projects-page',
  imports: [
    PageHeader,
    PageTabs,
    ReadyStudiesList,
    SupervisionProjectFormDialog,
    SupervisionProjectsList,
  ],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="مشاريع الإشراف" subtitle="من أمر التنفيذ حتى انتهاء الأعمال">
        @if (can().createProject) { <button class="btn btn-ghost" type="button" (click)="form.set({ study: null })">+ مشروع قائم بلا دراسة</button> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('projects') { <app-supervision-projects-list /> }
        @case ('ready') { <app-ready-studies-list (opened)="form.set({ study: $event })" /> }
      }
    </div>
    @if (form(); as f) { <app-supervision-project-form-dialog [study]="f.study" (saved)="created($event)" (closed)="form.set(null)" /> }`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class SupervisionProjectsPage {
  private router = inject(Router);
  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    ...(this.can().viewProjects ? [{ id: 'projects', label: 'المشاريع' }] : []),
    ...(this.can().viewReadyStudies ? [{ id: 'ready', label: 'جاهز للتنفيذ' }] : []),
  ]);
  tab = activeTab(this.tabs);
  form = signal<{ study: SupervisionReadyStudy | null } | null>(null);

  created(project: SupervisionProject) {
    this.form.set(null);
    if (this.can().viewProjects) this.router.navigate(['/supervision/projects', project.id]);
  }
}
