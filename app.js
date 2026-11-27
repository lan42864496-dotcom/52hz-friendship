(function () {
  'use strict';
  const C = window.IslandCore;
  const $ = id => document.getElementById(id);
  const STORAGE = '52hz-friendship-v1-';
  let storageWarning = false, toastTimer, currentPage = 'welcome', currentCard = null;
  let isDrawing = false, settleDraw = null, namesMode = 'edit', pendingImport = null, countdownToken = 0;
  let session = C.createSession();
  const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function read(key, fallback) {
    try { const value = localStorage.getItem(STORAGE + key); return value === null ? fallback : JSON.parse(value); }
    catch (_) { storageWarning = true; return fallback; }
  }
  let names, cards;
  try { names = C.normalizeNames(read('names', [])); } catch (_) { names = C.normalizeNames([]); storageWarning = true; }
  try { const saved = read('cards', window.ISLAND_SEED); cards = Array.isArray(saved) && !saved.length ? [] : C.normalizeCards(saved); }
  catch (_) { cards = C.normalizeCards(window.ISLAND_SEED); storageWarning = true; }
  $('reduce-motion').checked = read('reduced-motion', systemMotion.matches) === true;
  document.body.classList.toggle('reduced-motion', $('reduce-motion').checked);
  function reduced() { return $('reduce-motion').checked; }
  function toast(message) {
    clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
  }
  function persist(key, value) {
    try { localStorage.setItem(STORAGE + key, JSON.stringify(value)); }
    catch (_) { if (!storageWarning) toast('浏览器暂时无法保存到本机。题库仍可使用，请通过“导出题库”备份。'); storageWarning = true; }
  }
  function node(tag, className, text) {
    const item = document.createElement(tag); if (className) item.className = className;
    if (text !== undefined) item.textContent = text; return item;
  }
  function labelOf(id) { return C.categories.find(x => x.id === id).label; }
  function stopCountdown() { countdownToken++; $('countdown-overlay').hidden = true; }
  function go(page) {
    if (!['welcome','intro','draw','closing'].includes(page)) return;
    if (settleDraw) settleDraw();
    stopCountdown();
    currentPage = page; document.body.dataset.page = page;
    document.querySelectorAll('.page').forEach(section => {
      const active = section.id === 'page-' + page;
      section.hidden = !active; section.classList.toggle('active',active);
    });
    document.querySelectorAll('.main-nav button').forEach(button => {
      const active = button.dataset.go === page;
      button.classList.toggle('active',active);
      if (active) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current');
    });
    if (page === 'draw') { renderCategories(); renderScores(); }
    window.scrollTo({top:0,behavior:'instant'});
  }
  function showDialog(id) {
    if (settleDraw) settleDraw();
    const dialog = $(id);
    if (!dialog.open) dialog.showModal();
    return dialog;
  }
  function closeDialog(dialog) { if (dialog && dialog.open) dialog.close(); }
  document.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => go(button.dataset.go)));
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => closeDialog(button.closest('dialog'))));
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click',event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }));
  function beginSession() {
    session = C.createSession(); currentCard = null; renderQuestion(); renderCategories(); renderScores(); go('intro');
  }
  function openNames(mode) {
    namesMode = mode; $('name-fields').replaceChildren();
    names.forEach((value,i) => {
      const label = node('label','name-field');
      label.append(node('span','',String(i+1).padStart(2,'0')));
      const input = node('input'); input.value = value; input.maxLength = 24;
      input.placeholder = '昵称'; input.autocomplete = 'off'; input.name = 'nickname-' + i;
      input.setAttribute('aria-label','第 ' + (i+1) + ' 位参与者昵称');
      label.append(input); $('name-fields').append(label);
    });
    $('save-names-button').textContent = mode === 'start' ? '保存并开始' : '保存昵称';
    $('skip-names').textContent = mode === 'start' ? '稍后填写' : '取消';
    showDialog('names-dialog');
    setTimeout(() => $('name-fields').querySelector('input').focus(),30);
  }
  $('start-button').addEventListener('click',() => openNames('start'));
  $('edit-names-button').addEventListener('click',() => openNames('edit'));
  $('setup-names-button').addEventListener('click',() => openNames('edit'));
  $('skip-names').addEventListener('click',() => { closeDialog($('names-dialog')); if (namesMode === 'start') beginSession(); });
  $('names-form').addEventListener('submit',event => {
    event.preventDefault();
    names = C.normalizeNames(Array.from($('name-fields').querySelectorAll('input'),input => input.value));
    persist('names',names); renderScores(); closeDialog($('names-dialog'));
    if (namesMode === 'start') beginSession(); else toast('昵称已保存');
  });
  $('rules-button').addEventListener('click',() => showDialog('rules-dialog'));
  $('end-button').addEventListener('click',() => { go('welcome'); toast('谢谢你，今晚又多认识了彼此一点。'); });
  document.querySelectorAll('.intro-prompts .sentence').forEach(button => button.addEventListener('click',() => {
    const selected = button.getAttribute('aria-pressed') !== 'true';
    document.querySelectorAll('.intro-prompts .sentence').forEach(other => { other.classList.remove('selected'); other.setAttribute('aria-pressed','false'); });
    button.classList.toggle('selected',selected); button.setAttribute('aria-pressed',String(selected));
  }));
  function renderCategories() {
    $('category-buttons').replaceChildren();
    C.categories.forEach(group => {
      const count = cards.filter(card => card.category === group.id && card.enabled).length;
      const button = node('button','category-button' + (session.category === group.id ? ' active' : ''),group.label);
      button.append(node('span','',String(count))); button.setAttribute('aria-pressed',String(session.category === group.id));
      button.disabled = isDrawing; button.addEventListener('click',() => {
        C.setCategory(session,group.id); renderCategories(); renderRemaining();
      });
      $('category-buttons').append(button);
    });
    renderRemaining();
  }
  function renderRemaining() {
    const pool = cards.filter(card => card.category === session.category && card.enabled);
    const left = pool.filter(card => !session.used.includes(card.id)).length;
    $('remaining-status').textContent = '下一签 · ' + labelOf(session.category) + ' · 还有 ' + left + ' 张未抽';
  }
  function renderQuestion() {
    $('deep-question').hidden = true; $('deep-button').setAttribute('aria-expanded','false'); $('deep-button').textContent = '可选深聊';
    if (currentCard) {
      $('card-title').textContent = currentCard.title;
      $('card-situation').textContent = currentCard.situation;
      $('card-situation').classList.remove('waiting');
      $('rating-prompt').textContent = '这样的相处方式，你会给几分？';
      $('deep-text').textContent = currentCard.followup;
      $('draw-button').textContent = '再抽一签';
    } else {
      $('card-title').textContent = '一张友情签，一点新认识';
      $('card-situation').replaceChildren(document.createTextNode('选一个话题，'),document.createElement('br'),document.createTextNode('抽出第一张友情签。'));
      $('card-situation').classList.add('waiting');
      $('rating-prompt').textContent = '分数表达你的相处偏好，凭第一感觉就好。';
      $('deep-text').textContent = ''; $('draw-button').textContent = '抽一签';
    }
    renderRemaining(); updateDrawControls();
  }
  function updateDrawControls() {
    $('countdown-button').disabled = isDrawing || !currentCard;
    $('deep-button').disabled = isDrawing || !currentCard || !currentCard.followup;
    $('draw-button').disabled = isDrawing; $('box-draw-button').disabled = isDrawing;
    $('score-rows').querySelectorAll('input[data-score]').forEach(input => { input.disabled = isDrawing || !currentCard; });
    $('category-buttons').querySelectorAll('button').forEach(button => { button.disabled = isDrawing; });
  }
  function renderScores() {
    $('score-rows').replaceChildren(); let count = 0;
    names.forEach((name,i) => {
      if (!name) return; count++;
      const row = node('div','score-row');
      const nameInput = node('input'); nameInput.type = 'text'; nameInput.value = name; nameInput.maxLength = 24;
      nameInput.setAttribute('aria-label','参与者昵称 ' + (i+1)); nameInput.autocomplete = 'off'; nameInput.tabIndex = -1;
      nameInput.addEventListener('change',() => {
        const next = nameInput.value.trim().slice(0,24);
        if (!next) { nameInput.value = names[i]; toast('需要移除参与者时，请使用“编辑昵称”。'); return; }
        names[i] = next; persist('names',names); scoreInput.setAttribute('aria-label',next + '的分数');
      });
      const scoreInput = node('input'); scoreInput.type = 'number'; scoreInput.min = '0'; scoreInput.max = '10'; scoreInput.step = 'any';
      scoreInput.inputMode = 'decimal'; scoreInput.placeholder = '待填'; scoreInput.value = session.scores[i];
      scoreInput.dataset.score = String(i); scoreInput.setAttribute('aria-label',name + '的分数'); scoreInput.disabled = !currentCard || isDrawing;
      scoreInput.addEventListener('input',() => {
        try {
          if (scoreInput.validity.badInput) throw new Error('请输入 0—10 分');
          C.setScore(session,i,scoreInput.value); scoreInput.classList.remove('invalid'); scoreInput.removeAttribute('aria-invalid');
        } catch (_) { scoreInput.classList.add('invalid'); scoreInput.setAttribute('aria-invalid','true'); }
      });
      scoreInput.addEventListener('blur',() => {
        if (scoreInput.classList.contains('invalid')) {
          scoreInput.value = session.scores[i]; scoreInput.classList.remove('invalid'); scoreInput.removeAttribute('aria-invalid'); toast('分数需在 0—10 之间，也可以留空。');
        }
      });
      row.append(nameInput,scoreInput); $('score-rows').append(row);
    });
    $('no-names').hidden = count !== 0; document.querySelector('.score-labels').hidden = count === 0;
  }
  function ask(message,acceptText) {
    return new Promise(resolve => {
      const dialog = $('confirm-dialog'); $('confirm-message').textContent = message; $('confirm-accept').textContent = acceptText || '确定';
      let result = false;
      const accept = () => { result = true; dialog.close(); };
      const cancel = () => dialog.close();
      const done = () => {
        $('confirm-accept').removeEventListener('click',accept); $('confirm-cancel').removeEventListener('click',cancel); dialog.removeEventListener('close',done); resolve(result);
      };
      $('confirm-accept').addEventListener('click',accept); $('confirm-cancel').addEventListener('click',cancel); dialog.addEventListener('close',done); showDialog('confirm-dialog');
    });
  }
  async function draw() {
    if (isDrawing) return;
    stopCountdown();
    const draft = { ...session, used:[...session.used], scores:[...session.scores] };
    const selected = C.drawCard(draft,cards);
    if (!selected) {
      if (!cards.some(card => card.category === session.category && card.enabled)) { toast('这个题池还没有启用的题卡，可以切换题池或添加题卡。'); return; }
      if (await ask('这一组题已经抽完了。重新洗签后，可以再次抽取本组题目。','重新洗签')) {
        session.used = session.used.filter(id => !cards.some(card => card.id === id && card.category === session.category)); renderRemaining(); draw();
      }
      return;
    }
    let finished = false, flying, animation, fallback;
    function reveal() {
      if (finished) return; finished = true;
      clearTimeout(fallback); if (animation) animation.cancel(); if (flying) flying.remove();
      session.currentId = draft.currentId; session.used = draft.used; session.scores = draft.scores;
      currentCard = {...selected}; isDrawing = false; settleDraw = null;
      $('question-card').classList.remove('is-drawing'); $('box-draw-button').classList.remove('box-wiggle'); $('skip-animation').hidden = true;
      renderQuestion(); renderScores(); renderCategories();
      if (!reduced()) $('question-content').animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:220,easing:'ease-out'});
    }
    if (reduced() || typeof Element.prototype.animate !== 'function') { reveal(); return; }
    isDrawing = true; settleDraw = reveal; updateDrawControls();
    $('question-card').classList.add('is-drawing'); $('box-draw-button').classList.add('box-wiggle'); $('skip-animation').hidden = false;
    const box = $('box-draw-button').getBoundingClientRect(), target = $('question-card').getBoundingClientRect();
    const startX = box.left + box.width*.4, startY = box.top - 30;
    flying = node('div','flying-slip'); flying.setAttribute('aria-hidden','true'); document.body.append(flying);
    animation = flying.animate([
      {offset:0,transform:'translate(' + startX + 'px,' + startY + 'px) rotate(-6deg)',width:'45px',height:'115px',opacity:0},
      {offset:.12,transform:'translate(' + startX + 'px,' + (startY-20) + 'px) rotate(-6deg)',width:'45px',height:'115px',opacity:1},
      {offset:.4,transform:'translate(' + (startX+30) + 'px,' + (startY-140) + 'px) rotate(4deg)',width:'55px',height:'135px',opacity:1},
      {offset:.69,transform:'translate(' + (target.left+target.width*.4) + 'px,' + (target.top+target.height*.2) + 'px) rotate(0deg)',width:'80px',height:'150px',opacity:1},
      {offset:1,transform:'translate(' + target.left + 'px,' + target.top + 'px) rotate(0deg)',width:target.width+'px',height:target.height+'px',opacity:1}
    ],{duration:1700,easing:'cubic-bezier(.2,.65,.3,1)',fill:'forwards'});
    animation.finished.then(reveal,reveal); fallback = setTimeout(reveal,2000);
  }
  $('draw-button').addEventListener('click',draw); $('box-draw-button').addEventListener('click',draw);
  $('skip-animation').addEventListener('click',() => { if (settleDraw) settleDraw(); });
  $('deep-button').addEventListener('click',() => {
    if (!currentCard || !currentCard.followup || isDrawing) return;
    const open = $('deep-question').hidden;
    $('deep-question').hidden = !open; $('deep-button').setAttribute('aria-expanded',String(open));
    $('deep-button').textContent = open ? '收起深聊' : '可选深聊';
  });
  $('countdown-button').addEventListener('click',async () => {
    if (!currentCard || isDrawing || !$('countdown-overlay').hidden) return;
    const token = ++countdownToken; $('countdown-overlay').hidden = false;
    for (const text of ['3','2','1','一起亮分']) {
      if (token !== countdownToken) return;
      $('countdown-value').textContent = text;
      if (!reduced()) $('countdown-value').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
      await new Promise(resolve => setTimeout(resolve, text === '一起亮分' ? 850 : 1000));
    }
    if (token !== countdownToken) return;
    $('countdown-overlay').hidden = true;
    const first = $('score-rows').querySelector('input[data-score]'); if (first) first.focus();
  });
  $('cancel-countdown').addEventListener('click',stopCountdown);
  document.addEventListener('keydown',event => { if (event.key === 'Escape' && !$('countdown-overlay').hidden) { stopCountdown(); event.preventDefault(); } });
  function openEditor(card) {
    $('card-form').reset(); $('card-error').textContent = '';
    $('editing-id').value = card ? card.id : ''; $('card-editor-title').textContent = card ? '编辑题卡' : '添加题卡';
    $('edit-title').value = card ? card.title : ''; $('edit-situation').value = card ? card.situation : '';
    $('edit-followup').value = card ? card.followup : ''; $('edit-category').value = card ? card.category : session.category;
    $('edit-enabled').checked = card ? card.enabled : true; showDialog('card-dialog');
    setTimeout(() => $('edit-title').focus(),30);
  }
  $('add-button').addEventListener('click',() => openEditor());
  $('library-add').addEventListener('click',() => openEditor());
  $('card-form').addEventListener('submit',event => {
    event.preventDefault();
    try {
      const id = $('editing-id').value;
      const item = C.normalizeCards([{id:id || undefined,title:$('edit-title').value,situation:$('edit-situation').value,followup:$('edit-followup').value,category:$('edit-category').value,enabled:$('edit-enabled').checked}])[0];
      const index = cards.findIndex(card => card.id === id);
      if (index >= 0) cards[index] = item; else cards.push(item);
      persist('cards',cards);
      if (currentCard && currentCard.id === item.id) { currentCard = {...item}; renderQuestion(); }
      renderCategories(); renderLibrary(); closeDialog($('card-dialog')); toast(index >= 0 ? '题卡已更新' : '题卡已加入题库');
    } catch (error) { $('card-error').textContent = error.message; }
  });
  function renderLibrary() {
    $('library-summary').textContent = '共 ' + cards.length + ' 张题卡，' + cards.filter(card => card.enabled).length + ' 张已启用';
    const keyword = $('library-search').value.trim().toLowerCase(), group = $('library-category').value;
    const filtered = cards.filter(card => (group === 'all' || card.category === group) && [card.title,card.situation,card.followup].join(' ').toLowerCase().includes(keyword));
    $('library-list').replaceChildren();
    if (!filtered.length) $('library-list').append(node('p','empty-library','没有找到题卡，可以添加一张新的。'));
    filtered.forEach(card => {
      const row = node('article','library-card' + (card.enabled ? '' : ' disabled'));
      const copy = node('div'); const title = node('h3','',card.title); title.append(node('span','card-meta',labelOf(card.category))); copy.append(title,node('p','',card.situation));
      if (card.followup) copy.append(node('p','', '可选深聊：' + card.followup));
      const actions = node('div','library-card-actions');
      const edit = node('button','','编辑'); edit.addEventListener('click',() => openEditor(card));
      const toggle = node('button','',card.enabled ? '停用' : '启用'); toggle.addEventListener('click',() => {
        card.enabled = !card.enabled; persist('cards',cards); renderLibrary(); renderCategories();
      });
      const remove = node('button','danger','删除'); remove.addEventListener('click',async () => {
        if (!await ask('删除题卡“' + card.title + '”？其他题卡不受影响。','删除题卡')) return;
        cards = cards.filter(item => item.id !== card.id); persist('cards',cards); renderLibrary(); renderCategories(); toast('题卡已删除');
      });
      actions.append(edit,toggle,remove); row.append(copy,actions); $('library-list').append(row);
    });
  }
  $('manage-button').addEventListener('click',() => { renderLibrary(); showDialog('library-dialog'); });
  $('library-search').addEventListener('input',renderLibrary); $('library-category').addEventListener('change',renderLibrary);
  $('reshuffle-button').addEventListener('click',async () => {
    if (!await ask('重新洗签后，本场所有题目都可以再次抽取。当前题目和分数会保留到下一次抽题。','重新洗签')) return;
    session.used = []; renderRemaining(); toast('已重新洗签');
  });
  function openBulk() {
    pendingImport = null; $('bulk-text').value = ''; $('bulk-error').textContent = ''; $('import-preview').hidden = true; $('paste-controls').hidden = false;
    $('confirm-import').disabled = true; $('bulk-category').value = session.category;
    document.querySelector('input[name="import-mode"][value="append"]').checked = true;
    showDialog('bulk-dialog');
  }
  $('library-bulk').addEventListener('click',openBulk); $('editor-bulk-button').addEventListener('click',openBulk);
  function previewImport(list) {
    pendingImport = list; $('import-preview').hidden = false; $('bulk-error').textContent = ''; $('confirm-import').disabled = false;
    $('import-summary').textContent = '将导入 ' + list.length + ' 张题卡'; $('preview-list').replaceChildren();
    list.slice(0,20).forEach(card => {
      const row = node('div','preview-row'); row.append(node('strong','',card.title),node('span','',labelOf(card.category)),node('p','',card.situation)); $('preview-list').append(row);
    });
    if (list.length > 20) $('preview-list').append(node('p','preview-row','预览前 20 张，全部 ' + list.length + ' 张将在确认后导入。'));
  }
  function invalidatePreview() {
    pendingImport = null; $('import-preview').hidden = true; $('confirm-import').disabled = true; $('bulk-error').textContent = '';
  }
  $('bulk-text').addEventListener('input',invalidatePreview); $('bulk-category').addEventListener('change',invalidatePreview);
  $('preview-paste').addEventListener('click',() => {
    try { previewImport(C.parseTable($('bulk-text').value,$('bulk-category').value)); }
    catch (error) { invalidatePreview(); $('bulk-error').textContent = error.message; }
  });
  $('import-file-button').addEventListener('click',() => { $('import-file').value = ''; $('import-file').click(); });
  $('import-file').addEventListener('change',async () => {
    const file = $('import-file').files[0]; if (!file) return;
    openBulk(); $('paste-controls').hidden = true;
    try {
      if (file.size > 2000000) throw new Error('文件过大，请导入小于 2MB 的题库');
      const text = (await file.text()).replace(/^\uFEFF/,'');
      if (/\.json$/i.test(file.name) || /^[\s]*[\[{]/.test(text)) {
        const raw = JSON.parse(text); previewImport(C.normalizeCards(Array.isArray(raw) ? raw : raw.cards));
      } else previewImport(C.parseTable(text,session.category));
    } catch (error) { $('bulk-error').textContent = '未导入：' + error.message; }
  });
  $('confirm-import').addEventListener('click',() => {
    if (!pendingImport) return;
    try {
      const replace = document.querySelector('input[name="import-mode"]:checked').value === 'replace';
      const next = C.normalizeCards(replace ? pendingImport : cards.concat(pendingImport));
      cards = next; persist('cards',cards); renderLibrary(); renderCategories(); closeDialog($('bulk-dialog'));
      toast('已导入 ' + pendingImport.length + ' 张题卡'); pendingImport = null;
    } catch (error) { $('bulk-error').textContent = error.message; }
  });
  $('export-button').addEventListener('click',() => {
    const blob = new Blob([JSON.stringify({format:'52hz-friendship-deck',version:1,cards},null,2)],{type:'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob), link = node('a');
    link.href = url; link.download = '52Hz-友情题库-' + new Date().toISOString().slice(0,10) + '.json'; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url),10000); toast('题库备份已导出');
  });
  $('reduce-motion').addEventListener('change',() => {
    document.body.classList.toggle('reduced-motion',$('reduce-motion').checked);
    persist('reduced-motion',$('reduce-motion').checked); if (reduced() && settleDraw) settleDraw();
  });
  $('fullscreen-button').addEventListener('click',async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch (_) { toast('此浏览器暂不支持网页全屏，可以使用 F11。'); }
  });
  document.addEventListener('fullscreenchange',() => { $('fullscreen-button').textContent = document.fullscreenElement ? '退出全屏' : '全屏'; });
  renderCategories(); renderScores(); renderQuestion();
  if (storageWarning) setTimeout(() => toast('本机保存设置暂不可用，已载入初始题库；可以通过导入、导出来备份题目。'),600);
})();
