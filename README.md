# [Plog(Plograming-blog)](https://plog.s20024.com)

s20024(やら)のプログラミングログです。  
github-copilotのアシスタントは、「ずんだもん」人格にしている。w  
　　→たまに、ブログの内容に補完で入ってくるから気を付けないと。w

## 環境構築

- node:v22
- その他:[package.json](package.json)参照

1. Nodeのバージョンを22に変更 (例:nodebrew)

   ```shell
   nodebrew install 22
   nodebrew use 22
   ```

2. npmのパッケージをインストール

   ```shell
   npm install
   ```

3. 開発サーバーを起動
   ```shell
   npm run dev
   ```

## Astro / Prettier

| Command                   | Action                                                     |
| :------------------------ | :--------------------------------------------------------- |
| `npm run dev`             | Starts local dev server at `localhost:4321`                |
| `npm run build`           | Build your production site to `./dist/` (+ Pagefind index) |
| `npm run preview`         | Preview your build locally, before deploying               |
| `npm run deploy`          | Build and deploy to Cloudflare Workers (`wrangler deploy`) |
| `npm run astro ...`       | Run CLI commands like `astro add`, `astro check`           |
| `npm run astro -- --help` | Get help using the Astro CLI                               |
| `npx prettier --write .`  | Format your code                                           |
| `npm run pwa-assets`      | Regenerate PWA icons / screenshots (see below)             |

## デプロイ (Cloudflare Workers)

- `dist/` を Cloudflare Workers の静的アセットとして配信している(独自ドメイン `plog.s20024.com`、設定は [wrangler.jsonc](wrangler.jsonc))。
- `main` への push で Workers Builds がビルド・デプロイする(Build command: `npm run build` / Deploy command: `npx wrangler deploy`)。
- 手元からデプロイする場合は `npm run deploy`(要 `npx wrangler login`)。
- 末尾スラッシュなしの URL は `worker/index.js` で 301 リダイレクトにしている(静的アセットだけだと 307 になるため)。
- 以前は GitHub Pages で配信していた。

## サイト内検索 (Pagefind)

- [astro-pagefind](https://github.com/shishkin/astro-pagefind) を利用し、`npm run build` 時に [Pagefind](https://pagefind.app/) が `dist/pagefind/` に検索インデックスを生成する。
- 検索対象は `data-pagefind-body` を付けた記事本文(`PostContainer.astro`)のみ。プログ・ニュース・メモが対象。
- 検索ページの検索欄・件数表示・検索結果は、Pagefind公式の [Component UI](https://pagefind.app/docs/ui/) を利用している(デザインは `--pf-*` 変数と結果テンプレートでサイトに合わせている)。
- 検索ページ(`/search/`)は、キーワード(`?q=`)・カテゴリ(`?category=`)・タグ(`?tag=`)で検索でき、検索条件はURLと同期する。キーワード未入力時はタグ一覧を表示する。
- Footer と、プログ・ニュース・メモの各一覧、プログ詳細の検索欄(`SearchForm`)から、検索ページ(`/search/?q=キーワード`)に遷移する。
  - Footer 以外の検索欄からは、そのカテゴリで絞り込んだ状態(`&category=plog` など)で遷移する。
- 記事のタグは、そのタグで絞り込んだ検索ページ(`/search/?tag=タグ名`)にリンクする(タグごとのページ `/tag/` は廃止)。
- `npm run dev` では、前回のビルドで生成したインデックス(`dist/pagefind/`)を配信する(astro-pagefind の機能)。
  - 開発中に検索するには、先に一度 `npm run build` を実行しておく。
  - 開発中に追加・変更した記事は、再度 `npm run build` するまで検索結果に反映されない。

## Web App Manifest (PWA)

- `public/manifest.webmanifest` でホーム画面への追加・インストールに対応している(Service Worker は無いのでオフラインでは動かない)。
- アイコンとスクリーンショットは `npm run pwa-assets` で作る([scripts/generate-pwa-assets.mjs](scripts/generate-pwa-assets.mjs))。
  - `public/icons/` … `public/images/logo@1024.png`(団子)から、透過の `icon-*`、白背景でセーフゾーンに収めた `maskable-*`、iOS 用の `apple-touch-icon.png` を作る
  - `public/screenshots/` … `npm run build` 済みの `dist/` のトップを Playwright で撮る(PC 1280x720 / スマホ 390x844@2x)。インストール画面に出るほか、`wide.jpg` は記事以外のページの OGP 画像も兼ねる
  - `npm run pwa-assets -- icons` / `npm run pwa-assets -- screenshots` で片方だけ作り直せる。Playwright は依存に入れていないので、無ければ `npm i -D playwright && npx playwright install chromium`

## Todoメモ

- Junksの作成
- Productsの作成
