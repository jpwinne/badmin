import { Component, input, output } from '@angular/core';

/**
 * Generic reusable "are you sure?" popup, used e.g. for the "reset all" (S1)
 * and "overwrite player" (S2.2.1) confirmations.
 */
@Component({
  imports: [],
  selector: 'app-confirm-dialog',
  styleUrl: './confirm-dialog.css',
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  readonly open = input(false);
  readonly title = input('Please confirm');
  readonly message = input('');
  readonly confirmLabel = input('Yes');
  readonly cancelLabel = input('Cancel');
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  onConfirm(): void {
    this.confirmed.emit();
  }

  onCancel(): void {
    this.cancelled.emit();
  }
}
