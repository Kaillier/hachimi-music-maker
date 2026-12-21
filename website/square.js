import { squareJson } from './square-client.mjs';

const $ = id => document.getElementById(id);
const dialog = $('publish-dialog');
const form = $('publish-form');
const list = $('score-list');
const formatFilter = $('score-format');
const categoryFilter = $('score-category');
const search = $('score-search');
let config, scores = [];

function render() {
  const query = search.value.trim().toLocaleLowerCase();
  const filtered = scores.filter(s => (!formatFilter.value || s.format === formatFilter.value)
    && (!categoryFilter.value || s.category === categoryFilter.value)
    && (s.title + ' ' + s.author).toLocaleLowerCase().includes(query));
  list.replaceChildren();
  for (const score of filtered) {
    const row = $('score-row').content.cloneNode(true);
    row.querySelector('.score-type').textContent = score.format.toUpperCase();
    row.querySelector('h3').textContent = score.title;
    row.querySelector('.score-author').textContent = score.author;
    row.querySelector('.score-category').textContent = score.category || '未分类';
    row.querySelector('time').textContent = new Date(score.createdAt).toLocaleDateString('zh-CN');
    const useLink = row.querySelector('.use-score');
    if (score.format === 'ustx') useLink.href = '/generate?score=' + encodeURIComponent(score.id);
    else useLink.hidden = true;
    row.querySelector('.download-score').href = config.api + '/scores/' + encodeURIComponent(score.id) + '/file?download';
    list.append(row);
  }
  $('square-count').textContent = filtered.length + ' 份曲谱';
  $('empty-scores').hidden = Boolean(filtered.length);
  $('empty-scores').textContent = scores.length ? '没有匹配的曲谱，请调整搜索或筛选条件。' : '还没有曲谱。可以发布你的第一份 MIDI 或 USTX。';
}

async function load() {
  $('square-error').hidden = true;
  $('refresh-scores').disabled = true;
  try {
    config = await squareJson('/api/square/config');
    document.body.classList.toggle('standalone-square', !config.studio);
    $('square-scope').textContent = config.shared ? '共享广场 · ' + new URL(config.api, location.href).host : '本机广场';
    const previousCategory = categoryFilter.value;
    categoryFilter.replaceChildren(new Option('全部类型', ''), ...config.categories.map(s => new Option(s, s)));
    categoryFilter.value = previousCategory;
    $('publish-category').replaceChildren(new Option('请选择类型', ''), ...config.categories.map(s => new Option(s, s)));
    const data = await squareJson(config.api + '/scores');
    scores = data.scores;
    render();
    $('publish-open').disabled = false;
  } catch (error) {
    $('square-error').textContent = '无法读取广场：' + error.message;
    $('square-error').hidden = false;
  } finally { $('refresh-scores').disabled = false; }
}

$('publish-open').onclick = () => { $('publish-status').textContent = ''; dialog.showModal(); };
$('publish-close').onclick = () => dialog.close();
form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(form);
  if (data.get('score').size > 16 * 1024 ** 2) { $('publish-status').textContent = '文件超过 16 MiB'; return; }
  $('publish-submit').disabled = true;
  $('publish-close').disabled = true;
  $('publish-status').textContent = '正在发布…';
  try {
    const score = await squareJson(config.api + '/scores', { method: 'POST', headers: { 'X-Hachimi-Square': '1' }, body: data });
    scores.unshift(score);
    search.value = ''; formatFilter.value = ''; categoryFilter.value = '';
    render(); form.reset(); dialog.close();
    $('square-notice').textContent = '已发布《' + score.title + '》';
  } catch (error) { $('publish-status').textContent = error.message; }
  finally { $('publish-submit').disabled = false; $('publish-close').disabled = false; }
});
dialog.addEventListener('cancel', event => { if ($('publish-submit').disabled) event.preventDefault(); });
search.addEventListener('input', render);
formatFilter.addEventListener('change', render);
categoryFilter.addEventListener('change', render);
$('refresh-scores').onclick = load;
load();
