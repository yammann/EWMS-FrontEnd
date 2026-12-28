import { DatePipe } from '@angular/common';
import { Component, booleanAttribute, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  DocumentStatus,
  SupervisionContract,
  SupervisionDocument,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { documentLink, isProjectOpen, takesDocuments } from '../../utils/document-kinds';
import { orgBranches } from '../../utils/org-branches';
import { PagedList } from '../../utils/paged-list';
import { SupervisionChip } from '../common/supervision-chip';
import { DocumentFormDialog } from './document-form-dialog';

/**
 * ملف الوثائق بكل أنواعها التي يعرضها المستخدم (ومنها الزيارات والحصر والمواد): في صفحتها بكل الفلاتر، وفي صفحة
 * المشروع والعقد بوثائقهما وحدها. النقر يفتح صفحة نوعها.
 */
@Component({
  selector: 'app-documents-list',
  imports: [
    DatePipe,
    RouterLink,
    Alert,
    DateInput,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    DocumentFormDialog,
    SupervisionChip,
  ],
  templateUrl: './documents-list.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class DocumentsList {
  private service = inject(SupervisionDocumentsService);
  private lookups = inject(SupervisionLookupsService);
  private router = inject(Router);

  /** وثائق مشروع أو عقد واحد؛ بلا أي منهما = صفحة الوثائق */
  project = input<SupervisionProject | null>(null);
  contract = input<SupervisionContract | null>(null);
  heading = input('');
  /** «تنتظر الصورة»: مسودات لم تُرفع صورتها الموقّعة */
  awaitingScan = input(false, { transform: booleanAttribute });

  can = inject(SupervisionAccess).can;
  kinds = this.lookups.enum('documentKind');
  statuses = this.lookups.enum('documentStatus');
  sources = this.lookups.enum('documentSource');
  branches = orgBranches();
  link = documentLink;
  draft = DocumentStatus.Draft;
  signing = DocumentStatus.PendingSignatures;
  scoped = computed(() => !!(this.project() || this.contract()));
  adding = signal(false);
  canAdd = computed(() => {
    const [project, contract] = [this.project(), this.contract()];
    if (!this.can().createDocument) return false;
    if (contract) return takesDocuments(contract);
    return !!project && isProjectOpen(project.status);
  });

  search = signal('');
  kind = signal(0);
  status = signal(0);
  source = signal(0);
  branchId = signal(0);
  from = signal('');
  to = signal('');
  private filter = computed(() => ({
    search: this.search().trim() || null,
    kind: this.kind() || null,
    status: this.status() || null,
    source: this.source() || null,
    branchId: this.branchId() || null,
    from: this.from() || null,
    to: this.to() || null,
  }));
  hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  list = new PagedList<SupervisionDocument>({
    filter: () => ({
      ...this.filter(),
      projectId: this.project()?.id ?? null,
      contractId: this.contract()?.id ?? null,
      awaitingScan: this.awaitingScan() || null,
    }),
    fetch: (q) => this.service.list(q),
    keys: () => {
      const id = this.project()?.id ?? this.contract()?.projectId;
      return id ? [`SupervisionProject:${id}`] : [];
    },
  });

  clear() {
    this.search.set('');
    this.kind.set(0);
    this.status.set(0);
    this.source.set(0);
    this.branchId.set(0);
    this.from.set('');
    this.to.set('');
  }

  /** الخطوة التالية رفع الصورة الموقّعة: في صفحة الوثيقة */
  added(doc: SupervisionDocument) {
    this.adding.set(false);
    this.router.navigate(documentLink(doc));
  }
}
