import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { readMultipart, safeFileName } from './uploads.mjs';
import { sendFile } from './file-response.mjs';

const MAX_FILE = 16 * 1024 * 1024;
const categories = ['纯音乐', '有人声'];
const uuid = '[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}';
const itemPath = new RegExp('^/api/square/scores/(' + uuid + ')(/file)?$');
const validId = new RegExp('^' + uuid + '$');

async function readScoreMeta(dir) {
  const { id, title, author, category, format, bytes, createdAt } =
    JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'));
  return { id, title, author, category: categories.includes(category) ? category : null, format, bytes, createdAt };
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function textField(parts, key, limit, label) {
  const field = parts.get(key);
  const value = field?.data.toString('utf8').trim();
  if (!value || field.filename || value.length > limit || /[\u0000-\u001f\u007f]/u.test(value))
    throw new Error('请填写有效的' + label);
  return value;
}

function scoreFormat(file) {
  if (!file?.filename || !file.data.length || file.data.length > MAX_FILE)
    throw new Error('请选择 16 MiB 以内的 MIDI 或 USTX 文件');
  const ext = extname(file.filename).toLowerCase();
  const data = file.data;
  if (ext === '.mid' || ext === '.midi') {
    if (data.length >= 22 && data.toString('ascii', 0, 4) === 'MThd' && data.readUInt32BE(4) === 6
        && data.readUInt16BE(8) <= 2 && data.readUInt16BE(12) !== 0) {
      let pos = 14;
      const count = data.readUInt16BE(10);
      for (let i = 0; i < count; i++) {
        if (pos + 8 > data.length || data.toString('ascii', pos, pos + 4) !== 'MTrk') break;
        pos += 8 + data.readUInt32BE(pos + 4);
        if (i === count - 1 && pos === data.length) return 'midi';
      }
    }
    throw new Error('无法识别 MIDI 文件头或音轨');
  }
  if (ext === '.ustx') {
    let yaml;
    try { yaml = new TextDecoder('utf-8', { fatal: true }).decode(data); }
    catch { throw new Error('USTX 文件需要使用 UTF-8 编码'); }
    if (!yaml.includes('\0') && /^ustx_version\s*:/m.test(yaml) && /^voice_parts\s*:/m.test(yaml)) return 'ustx';
    throw new Error('请选择带有歌声轨道的 USTX 曲谱');
  }
  throw new Error('仅支持 .mid、.midi 和 .ustx');
}

// The standalone registry exposes only score catalogue routes. Local studio APIs stay on loopback.
export function createSquareService({ storage, remoteUrl = '', shared = false }) {
  const remote = remoteUrl ? new URL(remoteUrl) : null;
  if (remote && (!['https:', 'http:'].includes(remote.protocol) || remote.username || remote.password))
    throw new Error('广场地址需要使用 HTTP 或 HTTPS');
  const api = remote ? new URL('api/square', remote.href.replace(/\/?$/, '/')).href : '/api/square';
  return async function handle(req, res, pathname) {
    if (!pathname.startsWith('/api/square/')) return false;
    if (shared) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'X-Hachimi-Square');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return true; }
    }
    try {
      if (pathname === '/api/square/config' && req.method === 'GET') {
        json(res, 200, { api, shared: shared || Boolean(remote), studio: !shared, categories });
      } else if (remote) {
        json(res, 404, { error: '此工作室已连接共享广场' });
      } else if (pathname === '/api/square/scores' && req.method === 'GET') {
        await mkdir(storage, { recursive: true });
        const dirs = await readdir(storage, { withFileTypes: true });
        const scores = await Promise.all(dirs.filter(d => d.isDirectory() && validId.test(d.name))
          .map(d => readScoreMeta(join(storage, d.name))));
        scores.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
        json(res, 200, { scores });
      } else if (pathname === '/api/square/scores' && req.method === 'POST') {
        if (req.headers['x-hachimi-square'] !== '1') { json(res, 403, { error: '请从工程广场发布' }); return true; }
        const parts = await readMultipart(req, MAX_FILE + 65536);
        const title = textField(parts, 'title', 120, '曲谱名称');
        const author = textField(parts, 'author', 80, '作者署名');
        const category = textField(parts, 'category', 16, '音乐类型');
        if (!categories.includes(category)) throw new Error('音乐类型请选择纯音乐或有人声');
        const file = parts.get('score');
        const format = scoreFormat(file);
        const id = randomUUID();
        const meta = { id, title, author, category, format, bytes: file.data.length, createdAt: new Date().toISOString() };
        await mkdir(storage, { recursive: true });
        const stage = join(storage, '.upload-' + id);
        await mkdir(stage);
        try {
          await writeFile(join(stage, 'score.' + (format === 'midi' ? 'mid' : 'ustx')), file.data);
          await writeFile(join(stage, 'meta.json'), JSON.stringify(meta));
          await rename(stage, join(storage, id));
        } finally { await rm(stage, { recursive: true, force: true }); }
        json(res, 201, meta);
      } else {
        const match = itemPath.exec(pathname);
        if (!match || !['GET', 'HEAD'].includes(req.method)) { json(res, 404, { error: '没有这个广场资源' }); return true; }
        const dir = join(storage, match[1]);
        const meta = await readScoreMeta(dir);
        if (!match[2]) { json(res, 200, meta); return true; }
        const ext = meta.format === 'midi' ? '.mid' : '.ustx';
        await sendFile(req, res, join(dir, 'score' + ext), safeFileName(meta.title, 'score').toWellFormed() + ext);
      }
    } catch (error) {
      if (error.code === 'ENOENT') json(res, 404, { error: '曲谱不存在' });
      else if (error.code) json(res, 500, { error: '广场存储暂时不可用' });
      else json(res, 400, { error: error.message });
    }
    return true;
  };
}
