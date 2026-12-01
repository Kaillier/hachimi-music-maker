export async function squareJson(url, options) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '广场请求失败');
  return result;
}

export async function getSharedFile(id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('无效的曲谱编号');
  const { api } = await squareJson('/api/square/config');
  const url = api + '/scores/' + id;
  const score = await squareJson(url);
  const response = await fetch(url + '/file?download');
  if (!response.ok) throw new Error('读取广场曲谱失败');
  const blob = await response.blob();
  if (blob.size !== score.bytes || blob.size > 16 * 1024 ** 2) throw new Error('曲谱文件大小不符');
  const file = new File([blob], score.title + (score.format === 'midi' ? '.mid' : '.ustx'));
  return { score, file };
}
