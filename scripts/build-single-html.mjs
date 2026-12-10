import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();
const indexOutPath = path.resolve(root, 'index.html');
const publicOutPath = path.resolve(root, 'public', 'Street_Blaze_HTML5.html');
const zipOutPath = path.resolve(root, 'public', 'Street_Blaze_GitHub.zip');
const iconPngPath = path.resolve(root, 'public', 'assets', 'aistudio', 'street_blaze_golden_car_80x80_1e9dfaaf.png');
const iconDataUri = fs.existsSync(iconPngPath)
  ? 'data:image/png;base64,' + fs.readFileSync(iconPngPath).toString('base64')
  : '';

const STANDALONE_CSS = `html,body{margin:0;width:100%;height:100%;background:#000;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#app{width:100%;height:100%;display:flex;align-items:center;justify-content:center;position:relative}
#app.pt,#app.ls{display:grid;align-items:stretch;justify-items:center}
#app.pt{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto 1fr;grid-template-areas:"c c" "l r"}
#app.pt.lh{grid-template-areas:"c c" "r l"}
#app.ls{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);grid-template-areas:"l c r";align-items:center}
#app.ls.lh{grid-template-areas:"r c l"}
#app.ls .pg{height:100%}
#c{grid-area:c;display:block;image-rendering:pixelated;image-rendering:crisp-edges;background:#000;touch-action:none;outline:none;align-self:start}
#app.ls #c{align-self:center}
.pg{display:none;gap:3vmin;padding:2.5vmin;box-sizing:border-box;width:100%;align-items:center;justify-content:center}
#app.pt .pg,#app.ls .pg{display:flex}
#pL{grid-area:l}#pR{grid-area:r}
#app.ls .pg{flex-direction:row;align-items:center;justify-content:center}
.pg b{flex:1 1 0;aspect-ratio:1/1;max-width:150px;min-height:0;display:flex;align-items:center;justify-content:center;background:#8c9199;box-shadow:inset 0 6px 0 #d2d6db,inset 6px 0 0 #b4b9c0,inset 0 -6px 0 #4a4e56,inset -6px 0 0 #60646c;border:6px solid #15171b;border-radius:0;clip-path:polygon(0 12px,6px 12px,6px 6px,12px 6px,12px 0,calc(100% - 12px) 0,calc(100% - 12px) 6px,calc(100% - 6px) 6px,calc(100% - 6px) 12px,100% 12px,100% calc(100% - 12px),calc(100% - 6px) calc(100% - 12px),calc(100% - 6px) calc(100% - 6px),calc(100% - 12px) calc(100% - 6px),calc(100% - 12px) 100%,12px 100%,12px calc(100% - 6px),6px calc(100% - 6px),6px calc(100% - 12px),0 calc(100% - 12px));touch-action:none;-webkit-user-select:none;user-select:none;min-width:0;box-sizing:border-box;cursor:pointer}
.pg b canvas{image-rendering:pixelated;display:block;pointer-events:none}
.pg b.on{background:#666b73;box-shadow:inset 0 6px 0 #40444b,inset 6px 0 0 #50545b,inset 0 -6px 0 #82878f,inset -6px 0 0 #7a7f87;transform:translateY(3px)}
.pg b.on canvas{filter:brightness(1.3)}
#ld{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#ffe040;font:bold 14px monospace;letter-spacing:.14em;background:#000;z-index:30;pointer-events:none}
.dl-bar{position:fixed;top:8px;left:8px;z-index:25;display:none;flex-direction:column;align-items:flex-start;gap:5px}
.dl-html-btn{appearance:none;min-width:86px;text-align:center;background:#10192b;color:#ffe040;border:1px solid #ffe040;font:bold 10px monospace;letter-spacing:.05em;padding:5px 8px;cursor:pointer;touch-action:manipulation}
.dl-zip-btn{color:#60ff80;border-color:#60ff80}
.dl-copy-btn{color:#40f0ff;border-color:#40f0ff}
.dl-html-btn:hover,.dl-html-btn:active{background:#ffe040;color:#0b1020}
.dl-zip-btn:hover,.dl-zip-btn:active{background:#60ff80;color:#0b1020}
.dl-copy-btn:hover,.dl-copy-btn:active{background:#40f0ff;color:#0b1020}
@media (max-width:280px){.dl-bar{display:none!important}}`;

function buildHtml(jsCode, includeDownloadBar) {
  const dlBarMarkup = includeDownloadBar ? '\n<div class="dl-bar" id="dlBar" aria-label="Export game files"></div>' : '';
  const favMarkup = iconDataUri ? `\n<link rel="icon" type="image/png" href="${iconDataUri}">` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<title>Street Blaze HTML5</title>${favMarkup}
<meta name="description" content="Street Blaze — retro 240x320 HTML5 arcade street racer featuring 20-Level Career Mode, Ghost Time Trial, Knockout, Checkpoint, No-Brakes, Police &amp; Ambulance traffic, Day/Night/Rain driving, Full Car Style Shop for single &amp; free multiplayer, Daily Rewards, and 240x360 Keypad/Touch/Tilt/Haptic controls.">
<meta property="og:title" content="Street Blaze HTML5">
<meta property="og:description" content="Street Blaze — retro 240x320 HTML5 arcade street racer with 20-Level Career, Ghost Time Trial, Knockout, Checkpoint, Weather, Full Car Style Shop, and Keypad/Mobile controls.">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<style>${STANDALONE_CSS}</style>
</head>
<body>
<div id="ld">LOADING...</div>
<div id="app" class="off">
<div class="pg" id="pL" aria-label="Steering controls"><b data-k="l" class="ar" aria-label="Steer left"></b><b data-k="r" class="ar rt" aria-label="Steer right"></b></div>
<canvas id="c" width="240" height="320" tabindex="0" data-testid="game-canvas" aria-label="Street Blaze racing canvas"></canvas>
<div class="pg" id="pR" aria-label="Pedal and nitro controls"><b data-k="b" aria-label="Brake"></b><b data-k="n" aria-label="Nitro boost"></b></div>
</div>${dlBarMarkup}
<script>${jsCode}</script>
</body>
</html>
`;
}

// Standard IEEE 802.3 CRC-32 table for ZIP archive entries
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const raw = entry.data;
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(raw);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHdr.writeUInt16LE(method, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0x5821, 12);
    localHdr.writeUInt32LE(checksum, 14);
    localHdr.writeUInt32LE(payload.length, 18);
    localHdr.writeUInt32LE(raw.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    localParts.push(localHdr, nameBuf, payload);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0x0800, 8);
    centralHdr.writeUInt16LE(method, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0x5821, 14);
    centralHdr.writeUInt32LE(checksum, 16);
    centralHdr.writeUInt32LE(payload.length, 20);
    centralHdr.writeUInt32LE(raw.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);

    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function collectFiles(dirAbs, baseRel, out) {
  if (!fs.existsSync(dirAbs)) return;
  for (const item of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const abs = path.join(dirAbs, item.name);
    const rel = path.posix.join(baseRel, item.name);
    if (item.isDirectory()) {
      collectFiles(abs, rel, out);
    } else if (item.isFile()) {
      out.push({ name: rel, data: fs.readFileSync(abs) });
    }
  }
}

async function main() {
  const result = await esbuild.build({
    entryPoints: [path.resolve(root, 'src', 'standalone.ts')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2020'],
    write: false,
    legalComments: 'none',
  });

  const jsCode = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

  const previewHtml = buildHtml(jsCode, true);
  const pureDownloadHtml = buildHtml(jsCode, false);

  fs.mkdirSync(path.dirname(publicOutPath), { recursive: true });
  fs.writeFileSync(indexOutPath, previewHtml, 'utf8');
  fs.writeFileSync(publicOutPath, pureDownloadHtml, 'utf8');

  // Build complete GitHub Pages-ready ZIP containing every source file + clean standalone index.html
  const zipEntries = [
    { name: 'index.html', data: Buffer.from(pureDownloadHtml, 'utf8') },
    { name: 'public/Street_Blaze_HTML5.html', data: Buffer.from(pureDownloadHtml, 'utf8') },
  ];
  const rootFiles = [
    'README.md',
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'server.ts',
    'metadata.json',
    '.gitignore',
    '.env.example',
  ];
  for (const rf of rootFiles) {
    const abs = path.resolve(root, rf);
    if (fs.existsSync(abs)) {
      zipEntries.push({ name: rf, data: fs.readFileSync(abs) });
    }
  }
  if (fs.existsSync(iconPngPath)) {
    zipEntries.push({
      name: 'public/assets/aistudio/street_blaze_golden_car_80x80_1e9dfaaf.png',
      data: fs.readFileSync(iconPngPath),
    });
  }
  collectFiles(path.resolve(root, 'scripts'), 'scripts', zipEntries);
  collectFiles(path.resolve(root, 'src'), 'src', zipEntries);

  const zipBuf = createZipBuffer(zipEntries);
  fs.writeFileSync(zipOutPath, zipBuf);

  console.log(
    `Built Street Blaze bundles:\n  index.html (${(Buffer.byteLength(previewHtml) / 1024).toFixed(1)} KB)\n  public/Street_Blaze_HTML5.html (${(Buffer.byteLength(pureDownloadHtml) / 1024).toFixed(1)} KB)\n  public/Street_Blaze_GitHub.zip (${(zipBuf.length / 1024).toFixed(1)} KB, ${zipEntries.length} files)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
