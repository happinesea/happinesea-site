import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applySystemSettingsReview,
  referenceVideos,
  normalizeReviewedFigures,
} from '../../scripts/lib/rc8x-full-review.mjs';

test('legacy multiline figures keep their attributes when normalized for editing', () => {
  const original =
    '<ManualFigure\n  src="/cover.webp"\n  width={563}\n  height={134}\n  alt="原図"\n  caption="原図"\n  figureId="cover"\n/>';
  const compact = normalizeReviewedFigures(original);
  assert.equal(
    compact,
    '<ManualFigure src="/cover.webp" width={563} height={134} alt="原図" caption="原図" figureId="cover" />',
  );
  assert.equal(normalizeReviewedFigures(compact), compact);
  assert.throws(
    () =>
      normalizeReviewedFigures(
        original.replace('height={134}', 'height={unknown}'),
      ),
    /properties/,
  );
  assert.throws(
    () =>
      normalizeReviewedFigures(original.replace('height={134}', 'width={134}')),
    /properties/,
  );
});

const figure = (id) =>
  `<ManualFigure src="/sample.webp" figureId="${id}" alt="旧図注" caption="旧図注" />`;
const source = [
  '<span id="section-2.1.10"></span>',
  '### 2.1.10 校正',
  ':::note\n共通の説明\n:::',
  figure('I04'),
  figure('I05'),
  '後の説明',
].join('\n\n');
const patch = {
  text_edits: [{ before: '共通の説明', after: '原典の共通説明' }],
  figure_moves: ['I04', 'I05'].map((id) => ({
    figure_id: id,
    after_text: '共通の説明',
    caption: `原典 ${id}`,
  })),
  figure_captions: {},
};

test('a pinned legacy Web paragraph may differ from the canonical before text', () => {
  assert.throws(() =>
    applySystemSettingsReview(source, {
      ...patch,
      text_edits: [
        { before: '共通の説明', web_before: null, after: '原典の共通説明' },
      ],
    }),
  );
  const data = {
    text_edits: [
      {
        before: '正本の導入文',
        web_before: '旧Webの導入文',
        after: '原典の共通説明',
      },
    ],
    figure_moves: [
      { figure_id: 'I04', after_text: '正本の導入文', caption: '原典 I04' },
    ],
    figure_captions: {},
  };
  const result = applySystemSettingsReview(
    source.replace('共通の説明', '旧Webの導入文'),
    data,
  );
  assert.ok(result.includes('原典の共通説明'));
  assert.ok(
    result.indexOf('原典の共通説明') < result.indexOf('figureId="I04"'),
  );
  assert.throws(
    () => applySystemSettingsReview(source, data),
    /ambiguous RC8X edit boundary/,
  );
});

test('a canonical correction retains an explicit held Web projection', () => {
  const edit = {
    before: '正本の旧操作',
    after: '正本の修正操作',
    web_before: '共通の説明',
    web_after: '原典の説明。操作は保留します。',
  };
  const data = { ...patch, text_edits: [edit], figure_moves: [] };
  const result = applySystemSettingsReview(source, data);
  assert.ok(result.includes(edit.web_after));
  assert.ok(!result.includes(edit.after));
  assert.throws(() =>
    applySystemSettingsReview(source, {
      ...data,
      text_edits: [{ ...edit, web_after: null }],
    }),
  );
  const { web_before, ...unpaired } = edit;
  assert.equal(web_before, '共通の説明');
  assert.throws(() =>
    applySystemSettingsReview(source, { ...data, text_edits: [unpaired] }),
  );
  assert.throws(() =>
    applySystemSettingsReview(source, {
      ...data,
      text_edits: [{ ...edit, web_before: '不一致の保留稿' }],
    }),
  );
});

test('an example moves before its logical heading without duplication or inline insertion', () => {
  const original = source + '\n\n### 音の設定\n\n音の説明\n\nPS1の割当て例';
  const data = {
    ...patch,
    text_moves: [{ text: 'PS1の割当て例', before_text: '音の設定' }],
  };
  const result = applySystemSettingsReview(original, data);
  assert.ok(result.includes('PS1の割当て例\n\n### 音の設定'));
  assert.equal(result.split('PS1の割当て例').length, 2);
  assert.throws(
    () =>
      applySystemSettingsReview(original, {
        ...data,
        text_moves: [{ text: 'PS1の割当て例', before_text: 'の設定' }],
      }),
    /target must start a block/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(original, {
        ...data,
        text_moves: [{ text: '不明な例', before_text: '音の設定' }],
      }),
    /ambiguous RC8X block/,
  );
});

test('figures targeting different paragraphs in one note stay outside it in source order', () => {
  const text = [
    ':::note\n第1の説明\n\n第2の説明\n:::',
    figure('I04'),
    figure('I05'),
  ].join('\n\n');
  const data = {
    text_edits: [],
    figure_captions: {},
    figure_moves: ['I04', 'I05'].map((id, i) => ({
      figure_id: id,
      after_text: `第${i + 1}の説明`,
      caption: id,
    })),
  };
  const result = applySystemSettingsReview(text, data);
  assert.ok(result.indexOf('\n:::\n') < result.indexOf('figureId="I04"'));
  assert.ok(
    result.indexOf('figureId="I04"') < result.indexOf('figureId="I05"'),
  );
});

test('partial paragraphs, soft-wrapped targets, duplicate figure IDs, and missing captions fail', () => {
  const data = {
    text_edits: [],
    figure_captions: {},
    figure_moves: [
      { figure_id: 'I04', after_text: '照合済み', caption: '原典' },
    ],
  };
  assert.throws(
    () =>
      applySystemSettingsReview('照合済みの残り。\n\n' + figure('I04'), data),
    /must end a block/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(source + '\n\n注意 PS1の例 を保持。', {
        ...patch,
        text_moves: [{ text: 'PS1の例', before_text: '後の説明' }],
      }),
    /must start a block/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(
        source + '\n\n先頭行\n移動先\n段落の続き\n\nPS1の例',
        { ...patch, text_moves: [{ text: 'PS1の例', before_text: '移動先' }] },
      ),
    /standalone block/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(
        source + '\n\n' + figure('I04').replaceAll('旧図注', '別の図注'),
        patch,
      ),
    /Duplicate RC8X figure ID/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(source.replace('caption="旧図注"', ''), patch),
    /figure caption/,
  );
  assert.throws(
    () => applySystemSettingsReview(source.replace('alt="旧図注"', ''), patch),
    /figure alt/,
  );
});

test('unverified videos become reference links and unsupported markup is rejected', () => {
  const result = referenceVideos(
    '<ManualVideo youtubeId="source-id" title="原典動画" />',
  );
  assert.ok(result.includes('https://www.youtube.com/watch?v=source-id'));
  assert.ok(result.includes('内容未確認'));
  assert.ok(!result.includes('<ManualVideo'));
  assert.throws(
    () =>
      referenceVideos('<ManualVideo title="原典動画" youtubeId="source-id" />'),
    /Unsupported RC8X review video markup/,
  );
});

test('interleaved targets at one note closing retain patch order', () => {
  const text = [
    ':::note\n説明A\n\n説明B\n:::',
    ...['I01', 'I02', 'I03'].map(figure),
  ].join('\n\n');
  const data = {
    text_edits: [],
    figure_captions: {},
    figure_moves: ['I01', 'I02', 'I03'].map((id, i) => ({
      figure_id: id,
      after_text: i === 1 ? '説明B' : '説明A',
      caption: id,
    })),
  };
  const result = applySystemSettingsReview(text, data);
  assert.ok(
    result.indexOf('figureId="I01"') < result.indexOf('figureId="I02"'),
  );
  assert.ok(
    result.indexOf('figureId="I02"') < result.indexOf('figureId="I03"'),
  );
});

test('data attributes cannot replace required props and a final LF remains a block boundary', () => {
  assert.throws(
    () =>
      applySystemSettingsReview(source.replace('alt="', 'data-alt="'), patch),
    /figure alt/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(
        source.replace('caption="', 'data-caption="'),
        patch,
      ),
    /figure caption/,
  );
  const result = applySystemSettingsReview(source + '\n\n末尾の説明\n', {
    text_edits: [],
    figure_captions: {},
    figure_moves: [
      { figure_id: 'I04', after_text: '末尾の説明', caption: '末尾図' },
    ],
  });
  assert.ok(result.indexOf('末尾の説明') < result.indexOf('figureId="I04"'));
});

test('shared figure targets preserve order outside a closed note while its text changes', () => {
  const result = applySystemSettingsReview(source, patch);
  assert.ok(
    result.includes(
      '原典の共通説明\n:::\n\n' +
        figure('I04').replaceAll('旧図注', '原典 I04'),
    ),
  );
  assert.ok(
    result.indexOf('figureId="I04"') < result.indexOf('figureId="I05"'),
  );
  assert.equal((result.match(/id="section-2.1.10"/g) ?? []).length, 1);
  assert.equal((result.match(/<ManualFigure /g) ?? []).length, 2);
});

test('review patches reject missing, duplicate, or inline figure targets', () => {
  for (const move of [
    { ...patch.figure_moves[0], figure_id: 'unknown' },
    { ...patch.figure_moves[0], after_text: 'unknown' },
    { ...patch.figure_moves[0], after_text: '通の説明' },
  ]) {
    assert.throws(() =>
      applySystemSettingsReview(source, { ...patch, figure_moves: [move] }),
    );
  }
  assert.throws(
    () =>
      applySystemSettingsReview(source, {
        ...patch,
        figure_moves: [patch.figure_moves[0], patch.figure_moves[0]],
      }),
    /duplicate RC8X figure move/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(source + '\n\n共通の説明', {
        ...patch,
        text_edits: [],
      }),
    /ambiguous RC8X block/,
  );
});

test('stale text and unsafe captions fail before emitting a revised document', () => {
  assert.throws(
    () =>
      applySystemSettingsReview(source, {
        ...patch,
        text_edits: [{ before: '不明な旧訳', after: '新訳' }],
      }),
    /edit boundary/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(source, {
        ...patch,
        figure_captions: { unknown: '原典の図' },
      }),
    /figure caption/,
  );
  assert.throws(
    () =>
      applySystemSettingsReview(source, {
        ...patch,
        figure_moves: [{ ...patch.figure_moves[0], caption: '"broken' }],
      }),
    /Invalid RC8X figure caption/,
  );
});
