# happinesea-site

happinesea.com の公開Webサイトです。

製品情報、技術マニュアル、サポート、航空・RC・ドローン分野の業界・技術情報を、static siteとして提供します。Radiolink製品を最初の実運用ケースとします。

## Technology

- Astro
- AstroWind-based UI
- Starlight
- Tailwind CSS
- Static Site Generation
- GitHub Pages

## Public-data policy

このリポジトリには、公開可能と確認された情報のみを保存します。内部運用情報、認証情報、未公開情報、内部AI設定は含みません。

製造・小売分野の商品情報、manual、support、related knowledgeをstatic publishingへ接続するreference implementationです。

## 公開前の SEO・表示 QA

- 公開URLの最終HTTPレスポンス、canonical、内部リンク、通常 sitemap の表記を照合する。末尾スラッシュの変更は既存URLの挙動を確認して判断する。Googleニュース用 sitemap は既存の採用条件に従う。
- ページ固有の title・description・H1、見出し階層、リンクと操作ボタンのアクセシブル名を確認する。画像のみのリンクには行き先が分かる名前を付ける。
- 画像の実寸を `width`・`height` に指定し、実表示幅に合わせて `srcset`・`sizes` を設定する。最初に表示する LCP 候補は優先取得し、画面外や非表示スライドの画像は必要になるまで取得を遅らせる。
- 共通コンポーネントを変更した場合は PC・スマートフォンの表示とキーボード操作を確認する。比較は同一条件の複数回測定を使い、CrUX の実ユーザーデータと Lighthouse のラボ測定を区別する。
- Google AdSense は広告収益化を優先し、現行の自動広告設定を維持する。停止、除外設定、手動配置への変更は行わない。広告込みで測定し、広告由来の CLS とスコア低下は記録する。広告由来の低下だけで公開を止めたり、追加改修を起こしたりしない。
- CLS の QA では広告の挿入・再配置と、サイトの画像・CSS・DOM・JavaScript による移動を分けて記録する。サイト由来の CLS は引き続き改善対象とする。原因が特定できない場合は未判定として記録する。

## License

ソースコードはMIT Licenseです。記事、マニュアル、商品説明、データ、画像などのコンテンツは、別途明記がない限りAll Rights Reservedです。詳細は[LICENSE](./LICENSE)を参照してください。
