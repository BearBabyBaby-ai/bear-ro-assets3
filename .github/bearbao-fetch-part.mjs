// 熊寶模式：下載屬於這個素材程式庫的那一份私服素材（只在 GitHub 自動流程中執行）
import {mkdir, writeFile, stat, readdir, unlink} from 'node:fs/promises';
import {dirname, join} from 'node:path';
const ORIGIN = 'https://ro-friends.kzsv2wygfg.workers.dev/';
const RAW = 'https://raw.githubusercontent.com/BearBabyBaby-ai/bear-ro/privserver-code/';
const PART = +process.env.GITHUB_REPOSITORY.match(/(\d+)$/)[1] - 1;
const map = await (await fetch(RAW + 'bearbao-assets-map.json?t=' + Date.now())).json();
const tsv = await (await fetch(RAW + 'mirror-files.tsv?t=' + Date.now())).text();
function part(salt, path) { let h = 2166136261 >>> 0; const s = salt + ':' + path; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h % map.parts; }
const mine = tsv.trim().split('\n').map(l => l.split('\t')).filter(([p]) => p.startsWith(map.prefix) && part(map.salt, p) === PART);
const keep = new Set(mine.map(([p]) => p));
const queue = [...mine], failed = []; let got = 0, bytes = 0;
async function worker() {
  while (queue.length) {
    const [p, size] = queue.shift();
    try { if ((await stat(p)).size === +size) { bytes += +size; continue; } } catch {}
    let ok = false;
    for (let i = 0; i < 5 && !ok; i++) {
      try {
        const r = await fetch(ORIGIN + encodeURI(p));
        if (!r.ok) throw new Error(String(r.status));
        const buf = Buffer.from(await r.arrayBuffer());
        await mkdir(dirname(p), {recursive: true}); await writeFile(p, buf);
        got++; bytes += buf.length; ok = true;
      } catch (e) { if (i === 4) failed.push(p + ' ' + e.message); else await new Promise(r => setTimeout(r, 2000 * (i + 1))); }
    }
  }
}
await Promise.all(Array.from({length: 24}, worker));
async function walk(d) { let out = []; for (const e of await readdir(d, {withFileTypes: true}).catch(() => [])) { const f = join(d, e.name); out = out.concat(e.isDirectory() ? await walk(f) : [f]); } return out; }
let removed = 0; for (const f of await walk('assets')) if (!keep.has(f)) { await unlink(f); removed++; }
await writeFile('.nojekyll', '');
const msg = `第 ${PART + 1} 份：應有 ${mine.length} 檔，新下載 ${got}，移除 ${removed}，失敗 ${failed.length}，大小 ${(bytes / 1048576).toFixed(1)} MB`;
console.log(msg); failed.slice(0, 50).forEach(f => console.log('失敗 ' + f));
await writeFile(process.env.GITHUB_STEP_SUMMARY || '/dev/null', msg + '\n');
if (failed.length > mine.length * 0.02) process.exit(1);
