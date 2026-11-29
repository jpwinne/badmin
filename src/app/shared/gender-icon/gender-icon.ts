import { Component, input } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';

export type GenderIconKind = 'male' | 'female' | 'mixed';

/** Small icon used to visualise a gender or competition type (S1). */
@Component({
  imports: [TranslatePipe],
  selector: 'app-gender-icon',
  styleUrl: './gender-icon.css',
  templateUrl: './gender-icon.html',
})
export class GenderIcon {
  readonly kind = input.required<GenderIconKind>();
}
