const store =
  /https?:\/\/store\.shopping\.yahoo\.co\.jp\/happinesea(?:[/?#]|(?=["'<\s]|$))/i;

export function retireYahooStoreLinks(html: string) {
  if (!store.test(html)) return html;
  const historical = html.replace(
    /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (anchor, href: string, label: string) =>
      store.test(href) ? label : anchor,
  );
  return (
    '<p><strong>出店終了のお知らせ：</strong>happineseaは2026年11月30日をもってYahoo!ショッピングへの出店を終了しました。以下の出店先や商品案内は公開当時の情報です。</p>' +
    historical
  );
}
