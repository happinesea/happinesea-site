# RC8X 非操作投影の公開候補

正本側の独立W3を受け入れたコミット `e21dabeac973c00b84dbb62817a6dd3397c74ded` に固定しています。公開候補の独立production W5は完了しました。最終HEADの両サイトCI、本番デプロイ全4ジョブ、独立公開後QAも完了しました。原典全文の `WEB_HOLD` と技術的な適用条件の保留は維持します。

`prepare-rc8x-qualified-release.mjs` は受け入れ済み最終map、独立QA、図の用途・依存関係inventory、元のnormal生成receipt、固定4 MDXを検証します。114番号節のうち95節の非操作投影と19節の変更不要範囲を確認し、既存のreview専用compilerへ `scope_complete=false` のコピーを渡します。元のreview専用gateは変更していません。新しいgateだけが公開候補を出力でき、production W5完了を主張しません。

再生成はローカルで `node scripts/prepare-rc8x-qualified-release.mjs <source-checkout> --write` を使用します。原典・QA・入力MDXのhashはprofileに固定し、公開用のroute/import/旧anchorを変換します。indexのMDXとregistry JSONだけをPrettierで決定的に整形します。正本の固定入力hashは変わりません。4 routeの旧anchorと章ナビゲーション、Fullから既存Quickへのリンクを維持します。

許可された39ファイルを元のbytesで保持し、操作に依存する171ファイルを公開配置から除去します。元の直URLに加えて、public内の全ファイルをサイズとSHA-256で照合し、同一bytesの別名も除去対象にします。除去済み図のanchorは説明位置に保持します。5点の原典画面（theme2点、side LED1点、calculator2点）は既存の表示用途mapでscreenと指定し、画像、alt、本文は変更していません。表示例を対象機器の設定値として確定しません。

RC8Pにも同じ除去対象bytesへの参照が3箇所ありました。`chapter-01.mdx` の `RC8P-P011-I04` と `RC8P-P013-I01`、`chapter-04.mdx` の `RC8P-P029-I01` のManualFigureタグだけを、figure IDのspanと明示的な図の保留注意へ変更しています。省略図を根拠とする取り付け・配線・通電・ファイル操作を認めません。その他のRC8P本文・原典・図・履歴を変更せず、2文書の前後hashと3図をJSON proofに記録しています。これは直接依存箇所の公開コピー修正であり、RC8P全体のQAやREADYの判定ではありません。

既存inventoryは履歴として保存し、RC8Xのpublic_projectionとRC8Pの限定dependency_projectionを別に追記しています。既存の他製品registryとrelease bindingsは保ちます。ローカルnative検証と独立W5、公開後live確認を区別します。

公開serializerは2.1.4の受入れ済みDuration文だけに適用し、UI表記 `L*1` と `L*4` のアスタリスクをMarkdownエスケープで保護します。節の境界と文が一意に一致しない場合は停止します。正本map・独立QA・固定入力MDXのraw bytesは変更せず、実際のproduction DOMとdist textでも両表記を検証します。

main `42974b91100081a5ab20fad89d1d2aaffd752ce1` の受信機公開を統合後、作者による実装検証は287 unit、Astro check（error/warning/hint各0）、lint、format、production build、44 dist、46 desktop/mobile E2EがPASSです。受信機3機種のqualified entries・proof・画像とRC8Xの変更不要な文書を保持しています。独立production W5の判定や、今回のserializer変更に対する独立コード再レビューとは別の記録です。

project base付きのstagingでも製品への戻り先を維持するため、rootの一意な旧リンクだけを既存 `withBase` helperへ変換します。4文書すべてに未変換の内部rootリンクがないことも通常生成時に検証します。この修正後は288 unit、Astro check各0、lint、format、default build＋dist（40 PASS / 4 SKIP）、stagingのdesktop/mobile戻り先2テスト、GA/Ads有効production build＋dist（44 PASS）が完了しています。production distを最終独立W5用に固定し、独立判定を作者検証と分けています。

最終公開候補の独立W5は docs/rc8x-production-qa-dec31.json に固定しています。全114番号節の本文、4ルートを1280／390／320pxで確認し、171図ファイルの404と39保持図のSHA、旧253アンカー、Full／Quick導線を検証しました。表の表示修正後の6画面と旧FWガイドの3画面を追加確認し、共有図依存3箇所の保留と旧FW画像の公開遮断を確認しています。全文WEB_HOLDは維持し、最終HEADの両CI成功後に保留制御付き範囲だけを公開しました。

2027-01-01：#103 HEAD aab87160711e756ea4aac0d3a46a480388268eb3をmain b08277e207c97e0ef901afe83ba7e39a60e8bd04へ反映。両CI成功、deploy 53106859986全4ジョブ成功。実サイト4ページ×3幅のHTML・本文・39保持図SHA・171保留図404、旧FWガイド3幅と5画像URLの404、12直接アンカーの停止後位置ずれ0px、実Analytics維持と本文広告除外を独立確認しました。証跡は docs/rc8x-post-live-qa-jan01.json。全文WEB_HOLDを維持した保留制御付き公開であり、未確認操作や技術適用条件の承認ではありません。
