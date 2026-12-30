# AT10 II 操作保留版の公開候補

`at10ii-guarded-release-dec30.json` に原典、正本、レイアウト、全冊QA、生成パケットと公開用MDXのSHAを記録しています。原典88頁の操作保留版です。21件の技術保留は継続しています。公開承認は付与されていません。

旧公開ディレクトリには原典画像1,335点がありました。保留対象1,332点の旧画像URLは、この候補では取得できなくなります。表示3点を残し、元画像は原典リポジトリとGit履歴に保存します。旧説明書URLと1,496件の移動先アンカーは維持します。他製品が独自に参照する共通の画面部品画像は変更しません。

## 再生成

原典リポジトリの固定コミット `11d7d6ba6f4c61eaa86b6a95ed18689a65ce25f1` を別のチェックアウトに用意します。以下のパスは各環境のチェックアウト先に置き換えてください。生成パケットはサイト側の無視対象ディレクトリに置きます。

```powershell
$source = 'C:/path/to/RadiolinkManual'
$packet = (Join-Path (Get-Location) '.superpowers/at10ii-guarded-packet')
Push-Location $source
python -B -m tools.web_edition at10ii --withhold-operations --output $packet
Pop-Location
node scripts/prepare-at10ii-guarded-release.mjs $source $packet
node scripts/prepare-at10ii-guarded-release.mjs $source $packet --write
```

生成器は原典、関連入力、生成ツール、パケットのSHAを検証します。`--write` はローカルで公開用ファイルを更新し、指定された保留画像を公開ディレクトリから除去します。独立した本番表示QAと公開承認は別工程です。
