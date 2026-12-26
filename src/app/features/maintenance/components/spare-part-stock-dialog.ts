import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MaintenanceService } from '../data-access/maintenance.service';
import { SparePart, decimal2 } from '../data-access/spare-part.models';
import { qty, localDateInput } from '@core/utils/format';
import { Modal } from '@shared/ui/modal';
import { MoneyPipe, QtyPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';

import { DateInput } from '@shared/ui/date-input';
/** إدخال (استلام كمية بسعرها وتاريخها ومصدرها) أو تسوية (جرد / تالف) */
@Component({
  selector: 'app-spare-part-stock-dialog',
  imports: [DateInput, FormActions, Alert, QtyPipe, MoneyPipe, ReactiveFormsModule, Modal],
  templateUrl: './spare-part-stock-dialog.html',
  styles: [`.segmented { justify-self: start; }`],
})
export class SparePartStockDialog implements OnInit {
  private service = inject(MaintenanceService);
  today = localDateInput();

  part = input.required<SparePart>();
  mode = input.required<'receive' | 'adjust'>();
  saved = output<SparePart>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  adjustKind = signal<'count' | 'damaged'>('count');

  form = inject(FormBuilder).group({
    quantity: [null as number | null, [Validators.required, Validators.min(0), decimal2]],
    unitCost: [null as number | null, [Validators.min(0), decimal2]],
    date: [localDateInput()],
    note: ['', Validators.maxLength(500)],
  });
  private values = signal(this.form.getRawValue());

  delta = computed(() => {
    const q = Number(this.values().quantity ?? 0);
    return this.adjustKind() === 'count' ? Math.round((q - this.part().quantity) * 100) / 100 : -q;
  });
  deltaText = computed(() => {
    const d = this.delta();
    return d > 0 ? '+' + qty(d) : qty(d);
  });
  newAverage = computed(() => {
    const p = this.part(),
      q = Number(this.values().quantity ?? 0),
      c = Number(this.values().unitCost ?? 0);
    return p.quantity <= 0 || q <= 0
      ? c
      : Math.round(((p.quantity * p.averageCost + q * c) / (p.quantity + q)) * 100) / 100;
  });

  ngOnInit() {
    this.form.valueChanges.subscribe(() => this.values.set(this.form.getRawValue()));
    if (this.mode() === 'adjust') this.form.patchValue({ quantity: this.part().quantity });
  }

  setKind(kind: 'count' | 'damaged') {
    this.adjustKind.set(kind);
    this.form.patchValue({ quantity: kind === 'count' ? this.part().quantity : null });
  }

  valid() {
    const v = this.values();
    if (this.form.invalid || v.quantity == null) return false;
    if (this.mode() === 'receive')
      return (
        v.quantity > 0 && v.unitCost != null && v.unitCost >= 0 && !!v.date && v.date <= this.today
      );
    const d = this.delta();
    return d !== 0 && this.part().quantity + d >= 0 && !!v.note?.trim();
  }

  save() {
    if (!this.valid() || this.saving()) return;
    const v = this.form.getRawValue();
    const p = this.part();
    this.saving.set(true);
    this.error.set('');
    const request$ =
      this.mode() === 'receive'
        ? this.service.receivePart(p.id, {
            quantity: Number(v.quantity),
            unitCost: Number(v.unitCost),
            date: v.date || null,
            source: (v.note ?? '').trim(),
          })
        : this.service.adjustPart(p.id, { delta: this.delta(), reason: (v.note ?? '').trim() });
    request$.subscribe({
      next: (r) => {
        this.saving.set(false);
        this.saved.emit(r);
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e.message);
      },
    });
  }
}
