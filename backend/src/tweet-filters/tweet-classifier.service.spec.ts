import { TweetClassifierService } from './tweet-classifier.service.js';
import { tweetFilterCatalog } from './tweet-filter-categories.generated.js';

describe('TweetClassifierService', () => {
  const classifier = new TweetClassifierService();

  it.each(tweetFilterCatalog)(
    'recognizes $title, including without a date',
    (category) => {
      expect(classifier.classify(category.example)).toContain(category.id);
      expect(
        classifier.matchesSettings(category.example, '', {
          filteringEnabled: true,
          requireDate: false,
          categories: [category.id],
        }),
      ).toBe(true);
      expect(
        classifier.matchesSettings(
          `${category.example}。日程は12月7日です`,
          '',
          {
            filteringEnabled: true,
            requireDate: true,
            categories: [category.id],
          },
        ),
      ).toBe(true);
    },
  );

  it.each([
    '昨日のライブは楽しかったです',
    '新しい衣装を公開しました',
    'おはようございます',
    'チケットを持って会場へ向かいます',
    '12/1のライブは楽しかったです',
    '新曲を聴きました',
    'ゲームで遊びました',
    'イベントへ行ってきました',
    '公開しました https://example.com/mv/12/7',
  ])(
    'does not classify ordinary posts or URL-only subject terms: %s',
    (text) => {
      expect(classifier.classify(text)).toEqual([]);
    },
  );

  it('can match multiple categories with OR selection semantics', () => {
    const text = 'テレビ番組出演とトークショー開催決定';
    expect(classifier.classify(text)).toEqual(
      expect.arrayContaining(['media_appearance', 'event']),
    );
    expect(
      classifier.matchesSettings(text, '', {
        filteringEnabled: true,
        requireDate: false,
        categories: ['goods', 'event'],
      }),
    ).toBe(true);
    expect(
      classifier.matchesSettings(text, '', {
        filteringEnabled: true,
        requireDate: false,
        categories: ['goods'],
      }),
    ).toBe(false);
  });

  it('keeps the legacy date-only condition when the date setting is omitted', () => {
    const settings = { filteringEnabled: true, categories: ['goods'] as const };
    expect(
      classifier.matchesSettings('グッズ予約受付開始', '', {
        ...settings,
        categories: [...settings.categories],
      }),
    ).toBe(false);
    expect(
      classifier.matchesSettings('グッズ予約受付は12/7まで', '', {
        ...settings,
        categories: [...settings.categories],
      }),
    ).toBe(true);
  });

  it.each(['12/1ライブ公式', '公式 https://example.com/12/1'])(
    'does not use account/URL dates to satisfy the date condition: %s',
    (name) => {
      expect(
        classifier.matchesSettings(
          'グッズ購入はこちら https://example.com/12/7',
          name,
          {
            filteringEnabled: true,
            requireDate: true,
            categories: ['goods'],
          },
        ),
      ).toBe(false);
    },
  );

  it('normalizes full-width latin text and uses the account name only for subject context', () => {
    expect(
      classifier.classify('ＬＩＶＥ ＴＩＣＫＥＴ 先行受付は１２／７まで'),
    ).toContain('live_ticket');
    expect(classifier.classify('先行抽選受付開始', 'ライブ公式')).toContain(
      'live_ticket',
    );
    expect(
      classifier.classify('おはようございます', '重要なお知らせ・番組出演公式'),
    ).toEqual([]);
  });

  it('allows all posts when filtering is off', () => {
    expect(
      classifier.matchesSettings('おはようございます', '', {
        filteringEnabled: false,
        requireDate: true,
        categories: ['goods'],
      }),
    ).toBe(true);
  });
});
