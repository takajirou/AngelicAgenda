import { Injectable } from '@nestjs/common';
import type {
  TweetFilterCategory,
  TweetFilterSettings,
} from './tweet-filter.model.js';
import { tweetFilterCatalog } from './tweet-filter-categories.generated.js';
import { extractAnnouncementDates } from './announcement-dates.js';

@Injectable()
export class TweetClassifierService {
  classify(text: string, authorDisplayName = ''): TweetFilterCategory[] {
    const body = this.normalize(text);
    const subject = `${this.normalize(authorDisplayName)}\n${body}`;
    return tweetFilterCatalog
      .filter(
        (rule) =>
          this.containsAny(subject, rule.subjectTerms) &&
          (rule.actionTerms.length === 0
            ? this.containsAny(body, rule.subjectTerms)
            : this.containsAny(body, rule.actionTerms)),
      )
      .map((rule) => rule.id);
  }

  matchesSettings(
    text: string,
    authorDisplayName: string,
    settings: TweetFilterSettings,
  ): boolean {
    if (!settings.filteringEnabled) return true;
    if (
      (settings.requireDate ?? true) &&
      extractAnnouncementDates(text).length === 0
    )
      return false;
    return this.classify(text, authorDisplayName).some((category) =>
      settings.categories.includes(category),
    );
  }

  private normalize(text: string): string {
    return text
      .normalize('NFKC')
      .toLocaleLowerCase('ja-JP')
      .replace(/https?:\/\/[^\s<>「」]+/giu, ' ');
  }

  private containsAny(text: string, terms: readonly string[]): boolean {
    return terms.some((term) =>
      /^[a-z0-9]+$/u.test(term)
        ? new RegExp(`(?<![a-z0-9])${term}(?![a-z0-9])`, 'u').test(text)
        : text.includes(term),
    );
  }
}
