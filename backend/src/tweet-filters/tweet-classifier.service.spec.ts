import { TweetClassifierService } from './tweet-classifier.service.js';

describe('TweetClassifierService', () => {
  const classifier = new TweetClassifierService();

  it.each([
    ['ライブチケットの先行抽選受付は12/7まで', ['live_ticket']],
    ['東京公演の一般発売は明日10時からです', ['live_ticket']],
    ['NEW GOODSの予約販売は12月7日まで', ['goods']],
    ['12/1の会場物販のラインナップを公開します', ['goods']],
    [
      '12/1よりライブ会場限定グッズの先行販売を開始します',
      ['live_ticket', 'goods'],
    ],
  ])('classifies announcement text: %s', (text, expected) => {
    expect(classifier.classify(text)).toEqual(expected);
  });

  it.each([
    '昨日のライブは楽しかったです',
    '新しい衣装を公開しました',
    'おはようございます',
    'チケットを持って会場へ向かいます',
    'ライブチケットの先行抽選受付を開始します',
    'NEW GOODSの予約販売を開始しました',
    '会場物販のラインナップを公開します',
    'グッズ購入はこちら https://example.com/12/7',
    'チケット先行受付は13月1日まで',
    '12/1のライブは楽しかったです',
  ])('does not classify ordinary posts: %s', (text) => {
    expect(classifier.classify(text)).toEqual([]);
  });

  it('normalizes full-width latin text before classification', () => {
    expect(
      classifier.classify('ＬＩＶＥ ＴＩＣＫＥＴ 先行受付は１２／７まで'),
    ).toEqual(['live_ticket']);
  });

  it('does not use a date from the account name as a post deadline', () => {
    expect(
      classifier.classify('チケットの先行受付開始', '12/1ライブ公式'),
    ).toEqual([]);
  });

  it('can use the account name for the category while requiring a date in the body', () => {
    expect(classifier.classify('先行抽選は12/7まで', 'ライブ公式')).toEqual([
      'live_ticket',
    ]);
  });
});
