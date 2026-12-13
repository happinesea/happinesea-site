import assert from 'node:assert/strict';
import test from 'node:test';
import { readerManualVideoLabel } from '../../scripts/lib/manual-public-copy.mjs';

test('video link labels omit only the known editorial review suffix and retain the source title', () => {
  const title = 'T16D/T12D Trainer Function with Wireless Trainer Cable';
  const suffix = '（原典の関連動画。動画内容の検証は未実施）';
  assert.equal(
    readerManualVideoLabel(
      title + suffix,
      'https://www.youtube.com/embed/zvdeMWUikUM',
    ),
    title,
  );
  for (const href of ['https://example.com/manual', undefined])
    assert.equal(readerManualVideoLabel(title + suffix, href), title + suffix);
  for (const sourceText of [
    '注意：PPM受信機には、バッテリーや電源装置を接続しないでください。',
    '対応機器を確認してから操作してください。',
    'The manufacturer has not verified this procedure.',
  ])
    assert.equal(
      readerManualVideoLabel(
        sourceText,
        'https://www.youtube.com/embed/zvdeMWUikUM',
      ),
      sourceText,
    );
});
