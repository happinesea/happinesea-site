# Pages CMSから通常記事を公開する

## 操作

1. Pages CMSで`happinesea/happinesea-site`を開き、**記事編集用の作業ブランチ**を選ぶ。mainを選ばない。
2. 「一般記事」でMarkdown・画像・タグを編集してSaveする。編集を続ける間は`draft`を使う。
3. 希望公開日時（`publish_at`）をタイムゾーン付きで入力し、公開を予約するときは`published`にして保存する。希望日時は未来でも入力できる。
4. 作業ブランチからmainへのPRを作り、差分とCIを確認してレビュー後にmergeする。
5. 定期公開workflowがmain上の公開待ち記事を確認する。希望日時に達した記事に実公開日時（`published_at`）を記録し、記事だけのコミットをmainにpushする。このpushで既存の「Deploy to GitHub Pages」が起動する。Actionsのdeploy成功と実際の記事・画像を確認する。

**mainへ直接Saveすると、PRレビューを経ずに公開処理が起動する。** 記事は `published` かつ `published_at` が設定済みの場合に公開される。希望日時が過ぎても、定期公開workflowが実公開日時を確定するまでは公開HTMLもサイトマップ項目も生成されない。確定済みの記事は本文や希望日時を編集しても実公開日時を保持する。

## 定期公開workflow

- `Publish scheduled CMS articles` はmainで毎時7、17、27、37、47、57分に公開処理を行う。mainから手動起動した場合は、対象記事の有無にかかわらず、push用secret、対象リポジトリへのAPIアクセス、トークン所有者のpush権限を読み取り専用で確認する。手動起動では原稿・Git履歴を変更しない。実公開日時は公開確定処理の時刻をUTC秒単位で記録する。Pages deploymentの完了時刻とは別に管理する。
- push用に `CMS_PUBLICATION_PUSH_TOKEN` が必要。fine-grained PATのリポジトリアクセスは `happinesea/happinesea-site` のみに限定し、ContentsのRead and writeを付与する。手動チェックは、Contentsのread/write権限がある場合だけ返るマージ設定も確認する。PATの対象がこのリポジトリだけであることは発行時に確認する。ブランチ保護を含むmainへの実際のpush可否は、手動チェックの対象外。GitHub標準の `GITHUB_TOKEN` によるpushでは後続workflowが起動しないため、定期公開はpush専用の認証を使う。 [GitHubのworkflow起動仕様](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs)
- 対象がなければコミットもpushも行わない。対象がある場合に認証が未設定、またはmainが先に進んだ場合、pushは失敗する。次の実行は最新mainからやり直す。
- 定期公開のpushは記事だけの変更として分類される。最後に成功した本番デプロイ以降に記事以外の変更がある場合は、従来のcutover承認が優先される。
- 原稿のfrontmatterはPages CMSが保存するブロック形式を使う。実公開日時の書き込みが他の項目にも影響するYAMLは公開確定時に拒否する。

Pages CMSのGUI操作は[編集ガイド](pages-cms-articles.md)、本文画像は[画像挿入手順](pages-cms-body-images.md)を参照。

## 変更の種類と実行内容

| 変更                                                                                                          | PRのCI                                                   | main更新後                                                                                              |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `src/content/articles/*.md`、`src/content/article-tags/*.{yml,yaml}`、`public/images/articles/`の対応画像だけ | 既存production build＋公開状態・Googleサービスの限定検証 | production build＋既存成果物検証→既存github-pages環境へ自動deploy。全Unit／型検査／lint／Playwrightなし |
| コード・記事モデル・`.pages.yml`・workflow・その他データを含む                                                | ローカル整合性検証＋`npm run validate`を維持             | 全ソース検証＋production-cutoverのowner承認＋build／成果物検証／deploy／既存browser-check               |
| 手動workflow_dispatch                                                                                         | 全ソース検証                                             | 従来どおり明示productionはmain＋production-cutover承認。stagingはcustom domainが残っていれば拒否        |

軽量扱いにする画像はPNG/JPG/JPEG/WebP/GIF。MDX、SVG、実行コード、未対応pathは通常の開発変更として扱う。混在・削除・renameもGit全差分で判定する。GitHubのイベントpath filterやAPIの変更ファイル上限には依存しない。差分不明・履歴不足・空差分・最初のpushは開発用へ戻す。

mainの通常公開では、直前pushだけでなく、**成功した正式デプロイのソースSHAからの差分も記事だけか**確認する。先にmainへ入った未公開コードを、後の記事変更でowner承認なしに公開しない。直近20 deploymentから、正式サイトのURLを持つ有効なsuccessを確認する。承認だけのジョブ・staging・失敗・inactiveは公開済みの根拠にしない。根拠なし／Git履歴不足は開発用へ戻し、APIエラーは停止する。build前とdeploy前にも再確認する。

**このworkflow変更の初回mergeはコード変更なので軽量経路にはならない。** 従来のowner承認を通して最初の正式公開を行った後、そのコードのままの記事更新が自動経路を使う。未公開コードやworkflow変更が残っている場合も承認が必要。

## 維持する公開ゲート

- 同じ`deploy.yml`に1つのbuildと1つのdeployを維持する。`concurrency: pages`で手動実行を含むPages公開を直列化し、実行中deployを中断しない。
- main pushはproductionを選ぶ。以前はstagingを選び、正式custom domainにstagingを配置しない既存ゲートで失敗していた。
- 記事だけの場合は**PR mergeを公開承認とする**。既存`github-pages`環境（main許可・required reviewersなし）を再利用する。`production-cutover`のrequired reviewersはコード／手動productionに残し、環境設定自体は変更しない。
- production通常公開はPagesのcustom domainが`happinesea.com`、公開方式がActionsであることも確認する。
- 通常buildはGit保存済みコンテンツだけを使用する。`wordpress:verify`で保存済みWordPressの契約・ID・manifest・canonical・画像を検証する。公式画像hash、legacy alias、download、sitemapの既存検証も維持し、ライブWordPress APIには接続しない。
- build後に既存の公開状態検証を使い、published HTML・画像・sitemapとdraft非生成を確認する。Googleサービスゲートも維持する。
- 既存の`verify-publication-origin.mjs`によるローカルHTTP検証を残す。HTML canonical、画像・CSS・JSを含むリンク、CMS参照、download hash、manual aliasを検査してからartifactをuploadする。
- build／検証／upload失敗ならdeployは起動しない。通常記事でbrowser-checkは実行しない。開発／手動公開では従来のbrowser-checkを維持する。

通常公開で検査を省くのは、全件Unit・型検査・lint・format・公開後Playwright。buildが必要とする検証や既存の公開成果物ゲートは省略しない。通常公開にLighthouseや独立レビューの自動ジョブは追加しない。

## 検証範囲

この変更はDraft PRで検証する。production形式のローカルbuild、一時published／draft原稿と画像、未来の公開日時、失敗する原稿、既存商品・マニュアル・WordPress・設計図・sitemapを検証する。実際のmain merge／GitHub Pages deployはこの作業では行わない。実運用の初回確認はownerがPRを承認・mergeした後に行う。

2026-10-22の検証では、外部fetch／HTTP通信を遮断し（ローカルテスト用HTTPのみ許可）、Astro telemetryを無効にしてproduction `npm run build`と`npm run validate`がPASS。Unit 196件、build-output 37件、Astro診断0件、lint／format／actionlintもPASSした。通常sitemapは226件、一時published原稿を含めると227件。draft HTML・専用画像は生成されず、当時は未来日時のpublished原稿も生成された。現行契約では希望日時に達しても実公開日時が確定するまで公開されない。画像欠落の原稿はbuild失敗となった。

既存HTTP成果物検証は1,453参照・28 download hash・23 manual aliasを確認し、リンク／canonical／CMS参照の不整合は0件。同じ保存済みデータとGoogleサービス設定で、従来のAstro＋alias／finalizer／sitemap生成処理と新しいオフラインbuildを比較し、HTML／XML 401ファイルがバイト一致した。稼働中productionとの比較やdeployは実行していない。

## WordPress同期は明示的なメンテナンス操作

通常のbuild、validate、PR CI、記事公開は旧WordPress APIに依存しない。旧APIの302／404／503／接続不能は通常公開のblockerではない。

再取得が必要な場合だけ、作業ブランチで `npm run wordpress:test:live` と `npm run wordpress:sync` を明示実行する。同期時は従来のsource hash・manifest検証を維持する。JSONと画像の差分をレビューし、通常のコード／データ変更として承認する。通常workflowでは実行しない。
