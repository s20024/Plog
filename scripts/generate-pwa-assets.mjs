#!/usr/bin/env node
// Web App Manifest (public/manifest.webmanifest) が参照する画像を作る。
//
//   npm run pwa-assets                 … アイコンとスクリーンショットの両方
//   npm run pwa-assets -- icons        … アイコンだけ (public/images/logo@1024.png から)
//   npm run pwa-assets -- screenshots  … スクリーンショットだけ (dist/ のトップページから)
//
// アイコン: sharp (astro の依存に入っている) で団子のロゴを並べ直す。
//   public/icons/icon-{192,512}.png      … purpose "any"。透過背景で余白少なめ
//   public/icons/maskable-{192,512}.png  … purpose "maskable"。白背景 + セーフゾーン(中心から半径 40% の円)内に収める
//   public/icons/apple-touch-icon.png    … iOS のホーム画面用 180px。不透明背景(透過部分は黒くなるため)
//
// スクリーンショット: インストール時の画面 (Chrome のリッチインストール UI) に出るサムネイル。
//   public/screenshots/wide.jpg    … PC 1280x720 (記事以外のページの OGP 画像も兼ねる)
//   public/screenshots/narrow.jpg  … スマホ 390x844 @2x
//   npm run build 済みの dist/ をローカルで配信して Playwright で撮る。
//   Playwright は依存に入れていないので、無ければ `npm i -D playwright && npx playwright install chromium`。
//   トップの見た目が大きく変わったら撮り直す。
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const publicDir = path.join(repoRoot, 'public');
const distDir = path.join(repoRoot, 'dist');
const logo = path.join(publicDir, 'images', 'logo@1024.png');

// manifest.webmanifest の background_color と揃える(サイトの背景色 --bg-color)
const BACKGROUND = '#ffffff';

// dist/ を配信する簡易サーバー用
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const target = process.argv[2] ?? 'all';
if (!['all', 'icons', 'screenshots'].includes(target)) {
  console.error(`不明な対象: ${target} (icons / screenshots のどちらか、または省略)`);
  process.exit(1);
}

if (target === 'all' || target === 'icons') await generateIcons();
if (target === 'all' || target === 'screenshots') await generateScreenshots();

async function generateIcons() {
  const outDir = path.join(publicDir, 'icons');
  mkdirSync(outDir, { recursive: true });

  // 余白を落とした団子本体
  const { data: mark, info } = await sharp(logo).trim().png().toBuffer({ resolveWithObject: true });
  // 団子は斜めに並んでいるので、外接矩形ではなく「中心から一番遠い不透明ピクセルまでの距離」で大きさを決める
  const reach = await farthestOpaquePixel(mark);

  /**
   * 団子を size 四方のキャンバスの中央に置く
   * @param {number} size
   * @param {{ box?: number, radius?: number }} fit box: 外接矩形をキャンバスの何割に収めるか / radius: 中心から何割の円に収めるか
   * @param {string | null} background
   */
  const render = async (size, { box, radius }, background) => {
    const scale = box ? (size * box) / Math.max(info.width, info.height) : (size * (radius ?? 0)) / reach;
    const inner = await sharp(mark)
      .resize(Math.round(info.width * scale), Math.round(info.height * scale))
      .toBuffer();
    return sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: background ?? { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: inner, gravity: 'centre' }])
      .png({ compressionLevel: 9 });
  };

  const jobs = [
    // any: 透過。ランチャー側で切り抜かれない前提なので大きめ
    ['icon-192.png', 192, { box: 0.9 }, null],
    ['icon-512.png', 512, { box: 0.9 }, null],
    // maskable: セーフゾーンは半径 40%。少し内側(38%)に収める
    ['maskable-192.png', 192, { radius: 0.38 }, BACKGROUND],
    ['maskable-512.png', 512, { radius: 0.38 }, BACKGROUND],
    // iOS は角丸で切り抜くだけなので、角に掛からない程度に大きめ
    ['apple-touch-icon.png', 180, { radius: 0.44 }, BACKGROUND],
  ];
  for (const [name, size, fit, background] of /** @type {const} */ (jobs)) {
    await (await render(size, fit, background)).toFile(path.join(outDir, name));
    console.log(`icons/${name} (${size}x${size})`);
  }
}

/**
 * 画像の中心から、一番遠い不透明ピクセルまでの距離(px)
 * @param {Buffer} png
 */
async function farthestOpaquePixel(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const cx = info.width / 2;
  const cy = info.height / 2;
  let max = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] < 16) continue;
      max = Math.max(max, Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
    }
  }
  return max;
}

async function generateScreenshots() {
  if (!existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html がありません。先に npm run build してください');
    process.exit(1);
  }

  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error(
      'スクリーンショットには Playwright が必要です: npm i -D playwright && npx playwright install chromium',
    );
    process.exit(1);
  }

  const outDir = path.join(publicDir, 'screenshots');
  mkdirSync(outDir, { recursive: true });

  const server = await serveDist();
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const browser = await chromium.launch();
  try {
    const shots = [
      { name: 'wide.jpg', viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
      {
        name: 'narrow.jpg',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    ];
    for (const { name, ...options } of shots) {
      const page = await browser.newPage(options);
      // Google Analytics は撮影に関係ないので止める
      await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => route.abort());
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      // 画面内の画像と Web フォントを待ち、背景の丸のアニメーションが落ち着くまで少し置く
      await page.evaluate(async () => {
        for (const img of document.images) img.loading = 'eager';
        await Promise.all(
          [...document.images].map((img) =>
            img.complete
              ? null
              : new Promise((resolve) => {
                  img.addEventListener('load', resolve, { once: true });
                  img.addEventListener('error', resolve, { once: true });
                }),
          ),
        );
        await document.fonts.ready;
      });
      await page.waitForTimeout(1500);
      const { width, height } = await sharp(await page.screenshot())
        .jpeg({ quality: 85, mozjpeg: true })
        .toFile(path.join(outDir, name));
      console.log(`screenshots/${name} (${width}x${height})`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

/** dist/ を配信するだけの簡易サーバー (ランダムなポート) */
function serveDist() {
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    let file = path.join(distDir, pathname);
    if (!file.startsWith(distDir)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}
