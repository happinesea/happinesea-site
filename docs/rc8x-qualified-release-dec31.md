# RC8X 非操作投影の公開候補

正本側の独立W3を受け入れたコミット `e21dabeac973c00b84dbb62817a6dd3397c74ded` に固定しています。公開候補の独立production W5は別工程で、未完了です。原典全文の `WEB_HOLD` と技術的な適用条件の保留は維持します。

`prepare-rc8x-qualified-release.mjs` は受け入れ済み最終map、独立QA、図の用途・依存関係inventory、元のnormal生成receipt、固定4 MDXを検証します。114番号節のうち95節の非操作投影と19節の変更不要範囲を確認し、既存のreview専用compilerへ `scope_complete=false` のコピーを渡します。元のreview専用gateは変更していません。新しいgateだけが公開候補を出力でき、production W5完了を主張しません。

再生成はローカルで `node scripts/prepare-rc8x-qualified-release.mjs <source-checkout> --write` を使用します。原典・QA・入力MDXのhashはprofileに固定し、公開用のroute/import/旧anchorを変換します。indexのMDXとregistry JSONだけをPrettierで決定的に整形します。正本の固定入力hashは変わりません。4 routeの旧anchorと章ナビゲーション、Fullから既存Quickへのリンクを維持します。

許可された39ファイルを元のbytesで保持し、操作に依存する171ファイルを公開配置から除去します。元の直URLに加えて、public内の全ファイルをサイズとSHA-256で照合し、同一bytesの別名も除去対象にします。除去済み図のanchorは説明位置に保持します。5点の原典画面（theme2点、side LED1点、calculator2点）は既存の表示用途mapでscreenと指定し、画像、alt、本文は変更していません。表示例を対象機器の設定値として確定しません。

RC8Pにも同じ除去対象bytesへの参照が3箇所ありました。`chapter-01.mdx` の `RC8P-P011-I04` と `RC8P-P013-I01`、`chapter-04.mdx` の `RC8P-P029-I01` のManualFigureタグだけを、figure IDのspanと明示的な図の保留注意へ変更しています。省略図を根拠とする取り付け・配線・通電・ファイル操作を認めません。その他のRC8P本文・原典・図・履歴を変更せず、2文書の前後hashと3図をJSON proofに記録しています。これは直接依存箇所の公開コピー修正であり、RC8P全体のQAやREADYの判定ではありません。

既存inventoryは履歴として保存し、RC8Xのpublic_projectionとRC8Pの限定dependency_projectionを別に追記しています。既存の他製品registryとrelease bindingsは保ちます。ローカルnative検証と独立W5、公開後live確認を区別します。
