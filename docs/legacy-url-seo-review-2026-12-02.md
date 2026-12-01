# 旧URLと正規URLの監査（2026-12-02）

公開中のサイトをGETし、旧WordPressの対応には既存の `legacy-compatibility.json`、`wordpress-insight-manifest.json` と保存済みの本文を参照した。

| 実測した旧URL                                              | 現行の到達先とcanonical                                                      | 判定                                                                                                                     |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `/radiolink`                                               | 301で `/radiolink/`、到達先200。canonicalは旧URL                             | canonicalとOG URLを `/radiolink/` に変更                                                                                 |
| `/drawinglibrary`                                          | 301で `/drawinglibrary/`、到達先200。canonicalは旧URL                        | canonicalとOG URLを `/drawinglibrary/` に変更                                                                            |
| `/radiolink/index.html`、`/drawinglibrary/index.html`      | それぞれ200、同一ページ                                                      | スラッシュ付きディレクトリをcanonicalに指定                                                                              |
| `/news/202109281673.html`                                  | 200、canonicalは `/radiolink-support/byme-a-manual/202109281673.html`（200） | 既存の同一記事の正規化を維持                                                                                             |
| `/radiolink-productions-manual`                            | 301でスラッシュ付きURL、200。canonicalは旧URL                                | 旧版目次とKindleへの導線があり、`/manuals/` とは別に維持                                                                 |
| `/radiolink-productions-manual/r6dsm-manual`               | 301でスラッシュ付きURL、200。canonicalは旧URL                                | `/manuals/r6dsm/` との統合保留。旧記事独自の互換機器一覧があり、同一原典・適用範囲の裏付けがない                         |
| `/radiolink-productions-manual/pixhawk-user-manual`        | 同上                                                                         | `/manuals/pixhawk/` との統合保留。旧ページは端子配置図と対応機体案内を含み、新ページは安全注意やログを中心とする一部掲載 |
| `/radiolink-productions-manual/minipix-manual-multicopter` | 同上                                                                         | `/manuals/mini-pix/` との統合保留。旧章別目次と新ページの一部掲載で範囲・章リンクが一致しない                            |
| `/radiolink-productions-manual/byme-a-manual`              | 同上                                                                         | `/manuals/byme-a-v2/` との統合保留。旧章の参照と世代差があり、アンカーの対応が未確定                                     |
| `/radiolink-productions-manual/rc6gs-manual`               | 同上                                                                         | 独立維持。V1/V2のKindle案内とV3のPDF案内を含み、`/manuals/rc6gs-v3/` では置き換えられない                                |

`/radiolink/r12ds/`、`/manuals/cl9030/`、CMSの改ページ対象記事では、スラッシュなしが301、スラッシュ付きと `index.html` が200で、canonicalはスラッシュ付きと一致していた。旧WordPressの正本と互換URLは既存台帳の指定を維持する。転送の追加は0件。GitHub Pagesで観測した301は既存のディレクトリ正規化。保存した静的HTMLに独自のHTTP転送ステータスを設定する経路は今回使用していない。

通常サイトマップは公開中344 URL。候補ビルドも344 URLで、置換は上記2 URL。初版57ページ、Googleニュースサイトマップの条件、ファイルURLと旧WordPressの互換ページを維持する。

上記5マニュアルの旧ページに公開Web版への案内を追加した。旧本文とcanonicalを維持した。案内先と対象版は `src/data/cutover-compatibility.json` の `manual_guides` に記録した。再判定時は後継版の対象世代、全文掲載範囲、旧章アンカーと既存ダウンロード導線の対応を確認する。
