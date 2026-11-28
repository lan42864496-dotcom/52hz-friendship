(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IslandCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const categories = [
    { id:'light', label:'轻松聊聊' }, { id:'daily', label:'相处日常' }, { id:'deep', label:'边界与期待' }
  ];
  const aliases = { light:'light', daily:'daily', deep:'deep', '轻松聊聊':'light', '破冰':'light', '相处日常':'daily', '中间':'daily', '边界与期待':'deep', '敏感':'deep', 'Easy chat':'light', 'Everyday friendship':'daily', 'Boundaries & hopes':'deep', '気軽な話':'light', '日々の付き合い':'daily', '境界線と期待':'deep', '가벼운 이야기':'light', '일상의 우정':'daily', '경계와 기대':'deep' };
  function category(value) {
    const result = aliases[String(value || '').trim()];
    if (!result) throw new Error('请选择有效的话题分区');
    return result;
  }
  function createSession() { return { category:'light', currentId:null, used:[], scores:Array(11).fill('') }; }
  function setCategory(state, value) { state.category = category(value); }
  function drawCard(state, cards, random = Math.random) {
    const available = cards.filter(card => card.enabled !== false && card.category === state.category && !state.used.includes(card.id));
    if (!available.length) return null;
    const selected = available[Math.min(available.length - 1, Math.max(0, Math.floor(random() * available.length)))];
    state.currentId = selected.id;
    state.used.push(selected.id);
    state.scores = Array(11).fill('');
    return selected;
  }
  function setScore(state, index, raw) {
    if (!Number.isInteger(index) || index < 0 || index > 10) throw new Error('无效的参与者');
    const text = String(raw ?? '').trim();
    if (text !== '' && (!/^\d+(\.\d+)?$/.test(text) || !Number.isFinite(Number(text)) || Number(text) < 0 || Number(text) > 10)) throw new Error('请输入 0—10 分，也可以留空');
    state.scores[index] = text;
  }
  function normalizeNames(list) {
    if (!Array.isArray(list) || list.length > 11) throw new Error('最多填写 11 位参与者昵称');
    return Array.from({length:11}, (_,i) => String(list[i] ?? '').trim().slice(0,24));
  }
  function normalizeCards(list) {
    if (!Array.isArray(list) || list.length < 1 || list.length > 500) throw new Error('题库需要包含 1—500 张题卡');
    const ids = new Set();
    return list.map((raw,i) => {
      if (!raw || typeof raw !== 'object') throw new Error(`第 ${i+1} 行格式不正确`);
      const title = String(raw.title ?? raw.name ?? '').trim();
      const situation = String(raw.situation ?? raw.content ?? '').trim();
      const followup = String(raw.followup ?? raw.question ?? '').trim();
      if (!title || !situation) throw new Error(`第 ${i+1} 行需要填写卡牌名称和友情情境`);
      if (title.length > 80 || situation.length > 1000 || followup.length > 1000) throw new Error(`第 ${i+1} 行文字过长`);
      const group = category(raw.category);
      let id = String(raw.id ?? '').trim();
      if (!id || ids.has(id)) id = 'card-' + Date.now().toString(36) + '-' + i + '-' + Math.random().toString(36).slice(2,8);
      ids.add(id);
      return { id, title, situation, followup, category:group, enabled:raw.enabled !== false };
    });
  }
  function delimitedRows(text, delimiter) {
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i=0; i<text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i+1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (c === delimiter && !quoted) { row.push(cell); cell = ''; }
      else if ((c === '\n' || c === '\r') && !quoted) {
        if (c === '\r' && text[i+1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (quoted) throw new Error('引号未闭合，请检查表格内容');
    row.push(cell); rows.push(row); return rows;
  }
  function parseTable(text, fallback = 'daily') {
    if (typeof text !== 'string' || text.length > 1000000) throw new Error('请粘贴有效的表格内容');
    const rows = delimitedRows(text.replace(/^\uFEFF/,''), text.includes('\t') ? '\t' : ',');
    let group = category(fallback); const list = [];
    for (const cells of rows) {
      const row = cells.map(x=>x.trim());
      if (row.every(x=>!x)) continue;
      if (aliases[row[0]] && row.slice(1).every(x=>!x)) { group = category(row[0]); continue; }
      if (/^(卡牌|卡牌名称|名称|标题|title|card title|カード名|카드 제목)$/i.test(row[0]) && /情境|内容|situation|scenario|場面|シチュエーション|상황/i.test(row[1] || '')) continue;
      list.push({title:row[0].replace(/^\d{1,3}[\s、.．-]+/,''), situation:row[1] || '', followup:row[2] || '', category:row[3] || group});
    }
    return normalizeCards(list);
  }
  return { categories, category, createSession, setCategory, drawCard, setScore, normalizeNames, normalizeCards, parseTable };
});
