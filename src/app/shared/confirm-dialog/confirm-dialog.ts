import { Component, input, output } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';

/**
 * Generic reusable "are you sure?" popup, used e.g. for the "reset all" (S1)
 * and "overwrite player" (S2.2.1) confirmations.
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-confirm-dialog',
  styleUrl: './confirm-dialog.css',
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  readonly open = input(false);
  /** Texts are passed already translated; empty ones fall back to translated defaults. */
  readonly title = input('');
  readonly message = input('');
  readonly confirmLabel = input('');
  readonly cancelLabel = input('');
  /** False for an information popup with only the confirm (OK) button. */
  readonly showCancel = input(true);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  onConfirm(): void {
    this.confirmed.emit();
  }

  onCancel(): void {
    this.cancelled.emit();
  }
}
