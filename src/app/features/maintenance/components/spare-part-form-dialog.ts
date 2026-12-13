import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MaintenanceService } from '../data-access/maintenance.service';
import { MaintenanceLookup } from '../data-access/maintenance.models';
import { NamedRef, SparePart, decimal2 } from '../data-access/spare-part.models';
import { Modal } from '@shared/ui/modal';
import { Alert } from '@shared/ui/alert';
import { trackRequest } from '@shared/ui/track-request';
import { FormActions } from '@shared/ui/form-actions';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

/** إضافة قطعة أو تعديل بياناتها — الكمية والسعر لا يُدخلان هنا (إدخال/تسوية فقط) */
@Component({
  selector: 'app-spare-part-form-dialog',
  imports: [SearchSelect, SelectOption, FormActions, Alert, ReactiveFormsModule, Modal],
  styleUrl: '../../../shared/styles/data-tools.scss',
  templateUrl: './spare-part-form-dialog.html',
  styles: [
    `
    .compat { border: 0; padding: 0; margin: 16px 0 0; min-width: 0; }
    .compat legend { padding: 0; margin-bottom: 8px; font-size: var(--text-base); font-weight: 700; color: var(--brand-700); }
    .compat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .checks { display: flex; flex-wrap: wrap; gap: 6px 14px; max-height: 150px; overflow: auto; padding: 8px 10px; border-radius: var(--radius-lg); background: var(--fill); }
    .checks label { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-base); cursor: pointer; }
    @media (max-width: 640px) { .compat-grid { grid-template-columns: 1fr; } }
  `,
  ],
})
export class SparePartFormDialog implements OnInit {
  private service = inject(MaintenanceService);

  part = input<SparePart | null>(null);
  departments = input<NamedRef[]>([]);
  deviceTypes = input<MaintenanceLookup[]>([]);
  companies = input<MaintenanceLookup[]>([]);
  saved = output<SparePart>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  typeIds = signal(new Set<number>());
  companyIds = signal(new Set<number>());

  form = inject(FormBuilder).nonNullable.group({
    departmentId: [0],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    partNumber: ['', Validators.maxLength(100)],
    unit: ['قطعة', [Validators.required, Validators.maxLength(30)]],
    description: ['', Validators.maxLength(1000)],
    minQuantity: [0, [Validators.required, Validators.min(0), decimal2]],
  });

  needsDepartment = () =>
    !this.part() && this.departments().length > 1 && !this.form.controls.departmentId.value;

  ngOnInit() {
    const p = this.part();
    if (p) {
      this.form.reset({
        departmentId: p.departmentId,
        name: p.name,
        partNumber: p.partNumber,
        unit: p.unit,
        description: p.description,
        minQuantity: p.minQuantity,
      });
      this.typeIds.set(new Set(p.deviceTypes.map((t) => t.id)));
      this.companyIds.set(new Set(p.deviceCompanies.map((c) => c.id)));
    }
  }

  toggle(target: typeof this.typeIds, id: number) {
    target.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  save() {
    if (this.form.invalid || this.needsDepartment() || this.saving()) return;
    const v = this.form.getRawValue();
    const departments = this.departments();
    const body = {
      departmentId: this.part()
        ? null
        : v.departmentId || (departments.length === 1 ? departments[0].id : null),
      name: v.name.trim(),
      partNumber: v.partNumber.trim(),
      unit: v.unit.trim(),
      description: v.description.trim(),
      minQuantity: Number(v.minQuantity) || 0,
      deviceTypeIds: [...this.typeIds()],
      deviceCompanyIds: [...this.companyIds()],
    };
    const p = this.part();
    trackRequest(
      p ? this.service.updatePart(p.id, body) : this.service.createPart(body),
      this.saving,
      this.error,
      (r) => {
        this.saved.emit(r);
      },
    );
  }
}
