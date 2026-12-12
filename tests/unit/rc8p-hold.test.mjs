import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = (name) =>
  readFileSync(`src/content/docs/manuals/rc8p/${name}.mdx`, 'utf8');
const section = (text, id) =>
  text
    .split(`<span id="section-${id}"></span>`)[1]
    ?.split('<span id="section-')[0];
test('RC8P source procedures retain documented conditions and manufacturer warnings without inherited blanket holds', () => {
  const receiver = read('chapter-01'),
    settings = read('chapter-02');
  for (const id of ['1.3.1', '1.3.2', '1.3.4', '1.3.5', '1.3.7']) {
    assert(section(receiver, id));
    assert.doesNotMatch(section(receiver, id), /:::caution\[原典確認待ち\]/);
  }
  for (const id of ['2.5', '2.7', '2.8', '2.11', '2.15']) {
    assert.match(section(settings, id), /<ManualFigure/);
    assert.doesNotMatch(section(settings, id), /:::caution\[原典確認待ち\]/);
  }
  assert.match(section(settings, '2.5'), /音声ファイルを送信機にコピー/);
  assert.match(section(settings, '2.8'), /Sub IDは16組/);
  assert.match(section(settings, '2.7'), /アナログサーボ/);
  assert.match(section(settings, '2.7'), /デジタルサーボ/);
  assert.match(section(settings, '2.15'), /R8FG V2\.1/);
  assert.match(section(settings, '2.15'), /2023年4月26日/);
  assert.match(section(settings, '2.11'), /制御不能に前進または後退/);
  assert.match(receiver, /入力電圧は5 Vを超えない/);
  assert.match(receiver, /受信機アンテナを点検/);
  assert.match(receiver, /受信機のアンテナを交換/);
  assert.match(
    section(receiver, '1.3.5'),
    /電源投入時は自己チェックのためR8FGを動かさないでください/,
  );
  assert.match(receiver, /先に受信機と制御機器の電源を切り/);
  assert.doesNotMatch(section(settings, '2.3'), /RC8P-P017-I01/);
  assert.match(section(settings, '2.4'), /RC8P-P017-I01/);
  // Values are source quotations; missing units and odd source units are not invented or corrected.
  assert.match(section(receiver, '1.2.1'), /875～2125/);
  assert.match(section(receiver, '1.2.1'), />36 dBm/);
  assert.match(receiver, /16色/);
  const firmware = read('chapter-03');
  assert.match(firmware, /USB接続を外したり、RC8Pの電源を切ったりしない/);
  assert.match(firmware, /ユーザー作成音声をPCへバックアップ/);
  assert.match(firmware, /<ManualFigure/);
  const sounds = read('chapter-04');
  assert.match(sounds, /WAV形式/);
  assert.match(sounds, /Include markers and other metadata/);
  assert.match(sounds, /フォルダーへコピーします/);
  assert.match(sounds, /RC8P-P031/);
  for (const name of [
    'index',
    'chapter-01',
    'chapter-02',
    'chapter-03',
    'chapter-04',
    'back-matter',
  ]) {
    assert.match(read(name), /^status: manufacturer_review$/m);
    assert.match(read(name), /noindex, nofollow/);
  }
});
