import { inject, Pipe, PipeTransform } from '@angular/core';
import { TeamSide } from '../models/match-state.model';
import { I18nService } from './i18n.service';
import { Message, MessageParam, TranslationKey } from './message';

/**
 * Template translation: `{{ 'live.title' | t }}`, `{{ 'rules.gap' | t: { slot: 2 } }}`
 * or `{{ someMessage | t }}`. Impure, so it re-renders when the language changes.
 */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(
    value: TranslationKey | Message | null | undefined,
    params?: Record<string, MessageParam>,
  ): string {
    if (!value) {
      return '';
    }
    return typeof value === 'string' ? this.i18n.t(value, params) : this.i18n.translate(value);
  }
}

/** S2.1.1: `{{ team.name | teamName: 'home' }}` shows the translated default for an empty name. */
@Pipe({ name: 'teamName', pure: false })
export class TeamNamePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(name: string, side: TeamSide): string {
    return this.i18n.teamName(name, side);
  }
}
