import { withBase } from './urls';

export const SITE_NAME = 'happinesea hobby';
export const SITE_TAGLINE = '夢を現実に！';
export const SITE_DESCRIPTION =
  'ラジコン・ドローン・航空の話題から、電子工作や関連技術、Radiolink製品の使い方まで。';
export const OPERATOR_NAME = 'happinesea';
export const OPERATOR_TYPE = '個人事業主';
export const OPERATOR_REPRESENTATIVE = '郝 春利';
export const OPERATOR_POSTAL_CODE = '274-0825';
export const OPERATOR_ADDRESS = '千葉県船橋市前原西4-33-13';
export const CONTACT_EMAIL = 'info@happinesea.com';
export const LINE_ACCOUNT_ID = '@322jbbxg';
export const LINE_URL = `https://line.me/R/ti/p/${LINE_ACCOUNT_ID}`;
export const LINE_QR_PATH = '/assets/brands/happinesea-line-qr.png';
export const EDUCATION_TITLE = 'ドローン教育・法人向け支援';

export function getNavigation(base = import.meta.env.BASE_URL) {
  return [
    { label: 'Radiolink製品', href: withBase('/radiolink/', base) },
    { label: 'サポート情報', href: withBase('/support/', base) },
    { label: EDUCATION_TITLE, href: withBase('/education/', base) },
    { label: 'ニュース・航空知識', href: withBase('/insights/', base) },
    {
      label: '設計図ライブラリ',
      href: withBase('/drawinglibrary/', base),
    },
    { label: '基本用語集', href: withBase('/drone-rc-glossary/', base) },
  ] as const;
}
