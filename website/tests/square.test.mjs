import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSquareService } from '../square-service.mjs';

test('published MIDI and USTX keep their bytes, credits and availability across studio clients', async t => {
  const storage = await mkdtemp(join(tmpdir(), 'hachimi-square-'));
  let service = createSquareService({ storage, shared: true });
  const server = createServer((req, res) => service(req, res, new URL(req.url, 'http://local').pathname));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/square';
  t.after(async () => { await new Promise(done => server.close(done)); await rm(storage, { recursive: true, force: true }); });
  const midi = Buffer.from('4d546864000000060000000100604d54726b0000000c00903c4060803c0000ff2f00','hex');
  const ustx = Buffer.from('ustx_version: "0.7"\nvoice_parts: []\n');
  function post(filename, data, category = '纯音乐') {
    const form = new FormData();
    form.set('title', '本地测试曲谱'); form.set('author', '测试作者');
    if (category) form.set('category', category);
    form.set('score', new Blob([data]), filename);
    return fetch(base + '/scores', { method: 'POST', headers: { 'X-Hachimi-Square': '1' }, body: form });
  }
  for (const [file,data,category] of [['score.mid',midi,'有人声'],['score.ustx',ustx,'纯音乐']]) {
    const response = await post(file, data, category);
    assert.equal(response.status, 201);
    const created = await response.json();
    service = createSquareService({ storage, shared: true });
    const meta = await (await fetch(base + '/scores/' + created.id)).json();
    assert.equal(meta.author,'测试作者'); assert.equal(meta.category, category);
    assert.ok(!Object.hasOwn(meta, 'license'));
    const download = await fetch(base + '/scores/' + created.id + '/file?download');
    assert.match(download.headers.get('content-disposition'), /attachment/);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()),data);
    if (file.endsWith('.ustx')) {
      const { category: unused, ...legacy } = meta;
      await writeFile(join(storage, meta.id, 'meta.json'), JSON.stringify({ ...legacy, license: 'CC0 1.0' }));
      const older = await (await fetch(base + '/scores/' + meta.id)).json();
      assert.equal(older.category, null);
      assert.ok(!Object.hasOwn(older, 'license'));
    }
  }
  assert.equal((await post('broken.mid', ustx)).status,400);
  assert.equal((await post('broken.ustx', midi)).status,400);
  assert.equal((await post('test.wav', midi)).status,400);
  assert.equal((await post('test.mid',midi,'unknown')).status,400);
  assert.equal((await post('test.mid',midi,'')).status,400);
  const config = await (await fetch(base + '/config')).json();
  assert.equal(config.studio,false);
  assert.deepEqual(config.categories, ['纯音乐', '有人声']);
  assert.equal((await (await fetch(base + '/scores')).json()).scores.length,2);
  service = createSquareService({ storage, remoteUrl: base.replace('/api/square','') });
  assert.equal((await (await fetch(base + '/config')).json()).api, base);
  assert.equal((await fetch(base + '/scores')).status,404);
});
