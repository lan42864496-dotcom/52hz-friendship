(function () {
  'use strict';
  const C = window.IslandCore;
  const I = window.IslandI18n, L = window.IslandLocalize;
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
  let language = I.locale(read('language','zh-CN'));
  const T = (key,params) => I.t(language,key,params);
  const viewOf = card => I.card(card,language);
  const errorText = error => I.error(language,error);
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
    catch (_) { if (!storageWarning) toast(T('storageError')); storageWarning = true; }
  }
  function node(tag, className, text) {
    const item = document.createElement(tag); if (className) item.className = className;
    if (text !== undefined) item.textContent = text; return item;
  }
  function labelOf(id) { return T(id); }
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
      input.placeholder = T('nickname'); input.autocomplete = 'off'; input.name = 'nickname-' + i;
      input.setAttribute('aria-label',T('participantName',{n:i+1}));
      label.append(input); $('name-fields').append(label);
    });
    $('save-names-button').textContent = T(mode === 'start' ? 'saveStart' : 'saveNames');
    $('skip-names').textContent = T(mode === 'start' ? 'later' : 'cancel');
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
    if (namesMode === 'start') beginSession(); else toast(T('namesSaved'));
  });
  $('rules-button').addEventListener('click',() => showDialog('rules-dialog'));
  $('end-button').addEventListener('click',() => { go('welcome'); toast(T('thankYou')); });
  document.querySelectorAll('.intro-prompts .sentence').forEach(button => button.addEventListener('click',() => {
    const selected = button.getAttribute('aria-pressed') !== 'true';
    document.querySelectorAll('.intro-prompts .sentence').forEach(other => { other.classList.remove('selected'); other.setAttribute('aria-pressed','false'); });
    button.classList.toggle('selected',selected); button.setAttribute('aria-pressed',String(selected));
  }));
  function renderCategories() {
    $('category-buttons').replaceChildren();
    C.categories.forEach(group => {
      const count = cards.filter(card => card.category === group.id && card.enabled).length;
      const button = node('button','category-button' + (session.category === group.id ? ' active' : ''),labelOf(group.id));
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
    $('remaining-status').textContent = T('remaining',{category:labelOf(session.category),count:left});
  }
  function renderQuestion(preserveDeep = false) {
    const deepOpen = preserveDeep && !$('deep-question').hidden;
    $('deep-question').hidden = !deepOpen; $('deep-button').setAttribute('aria-expanded',String(deepOpen)); $('deep-button').textContent = T(deepOpen ? 'hideDeep' : 'optionalDeep');
    if (currentCard) {
      const view = viewOf(currentCard);
      $('card-title').textContent = view.title;
      $('card-situation').textContent = view.situation;
      $('card-situation').classList.remove('waiting');
      $('rating-prompt').textContent = T('ratingPrompt');
      $('deep-text').textContent = view.followup;
      $('draw-button').textContent = T('nextDraw');
    } else {
      $('card-title').textContent = T('waitingTitle');
      L.rich($('card-situation'),T('waitingSituation'));
      $('card-situation').classList.add('waiting');
      $('rating-prompt').textContent = T('waitingRating');
      $('deep-text').textContent = ''; $('draw-button').textContent = T('firstDraw');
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
      nameInput.setAttribute('aria-label',T('nameLabel',{n:i+1})); nameInput.autocomplete = 'off'; nameInput.tabIndex = -1;
      nameInput.addEventListener('change',() => {
        const next = nameInput.value.trim().slice(0,24);
        if (!next) { nameInput.value = names[i]; toast(T('removeNameHint')); return; }
        names[i] = next; persist('names',names); scoreInput.setAttribute('aria-label',T('scoreLabel',{name:next}));
      });
      const scoreInput = node('input'); scoreInput.type = 'number'; scoreInput.min = '0'; scoreInput.max = '10'; scoreInput.step = 'any';
      scoreInput.inputMode = 'decimal'; scoreInput.placeholder = T('pending'); scoreInput.value = session.scores[i];
      scoreInput.dataset.score = String(i); scoreInput.setAttribute('aria-label',T('scoreLabel',{name})); scoreInput.disabled = !currentCard || isDrawing;
      scoreInput.addEventListener('input',() => {
        try {
          if (scoreInput.validity.badInput) throw new Error(T('scoreError'));
          C.setScore(session,i,scoreInput.value); scoreInput.classList.remove('invalid'); scoreInput.removeAttribute('aria-invalid');
        } catch (_) { scoreInput.classList.add('invalid'); scoreInput.setAttribute('aria-invalid','true'); }
      });
      scoreInput.addEventListener('blur',() => {
        if (scoreInput.classList.contains('invalid')) {
          scoreInput.value = session.scores[i]; scoreInput.classList.remove('invalid'); scoreInput.removeAttribute('aria-invalid'); toast(T('scoreError'));
        }
      });
      row.append(nameInput,scoreInput); $('score-rows').append(row);
    });
    $('no-names').hidden = count !== 0; document.querySelector('.score-labels').hidden = count === 0;
  }
  function ask(message,acceptText) {
    return new Promise(resolve => {
      const dialog = $('confirm-dialog'); $('confirm-message').textContent = message; $('confirm-accept').textContent = acceptText || T('accept');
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
      if (!cards.some(card => card.category === session.category && card.enabled)) { toast(T('emptyPool')); return; }
      if (await ask(T('poolFinished'),T('reshuffle'))) {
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
    $('deep-button').textContent = T(open ? 'hideDeep' : 'optionalDeep');
  });
  $('countdown-button').addEventListener('click',async () => {
    if (!currentCard || isDrawing || !$('countdown-overlay').hidden) return;
    const token = ++countdownToken; $('countdown-overlay').hidden = false;
    for (const text of ['3','2','1','scores']) {
      if (token !== countdownToken) return;
      $('countdown-value').textContent = text === 'scores' ? T('scores') : text;
      if (!reduced()) $('countdown-value').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
      await new Promise(resolve => setTimeout(resolve, text === 'scores' ? 850 : 1000));
    }
    if (token !== countdownToken) return;
    $('countdown-overlay').hidden = true;
    const first = $('score-rows').querySelector('input[data-score]'); if (first) first.focus();
  });
  $('cancel-countdown').addEventListener('click',stopCountdown);
  document.addEventListener('keydown',event => { if (event.key === 'Escape' && !$('countdown-overlay').hidden) { stopCountdown(); event.preventDefault(); } });
  function openEditor(card) {
    const view = card ? viewOf(card) : null;
    $('card-form').reset(); $('card-error').textContent = '';
    $('editing-id').value = card ? card.id : ''; $('card-editor-title').textContent = T(card ? 'editCard' : 'add');
    $('edit-title').value = view ? view.title : ''; $('edit-situation').value = view ? view.situation : '';
    $('edit-followup').value = view ? view.followup : ''; $('edit-category').value = card ? card.category : session.category;
    $('edit-enabled').checked = card ? card.enabled : true; showDialog('card-dialog');
    setTimeout(() => $('edit-title').focus(),30);
  }
  $('add-button').addEventListener('click',() => openEditor());
  $('library-add').addEventListener('click',() => openEditor());
  $('card-form').addEventListener('submit',event => {
    event.preventDefault();
    try {
      const id = $('editing-id').value;
      const source = cards.find(card => card.id === id);
      const draft = {id:id || undefined,title:$('edit-title').value.trim(),situation:$('edit-situation').value.trim(),followup:$('edit-followup').value.trim(),category:$('edit-category').value,enabled:$('edit-enabled').checked};
      const item = C.normalizeCards([I.originalFields(source,draft,language)])[0];
      const index = cards.findIndex(card => card.id === id);
      if (index >= 0) cards[index] = item; else cards.push(item);
      persist('cards',cards);
      if (currentCard && currentCard.id === item.id) { currentCard = {...item}; renderQuestion(); }
      renderCategories(); renderLibrary(); closeDialog($('card-dialog')); toast(T(index >= 0 ? 'cardUpdated' : 'cardAdded'));
    } catch (error) { $('card-error').textContent = errorText(error); }
  });
  function renderLibrary() {
    $('library-summary').textContent = T('librarySummary',{total:cards.length,enabled:cards.filter(card => card.enabled).length});
    const keyword = $('library-search').value.trim().toLowerCase(), group = $('library-category').value;
    const filtered = cards.filter(card => {
      const view = viewOf(card);
      return (group === 'all' || card.category === group) && [view.title,view.situation,view.followup,card.title,card.situation,card.followup].join(' ').toLowerCase().includes(keyword);
    });
    $('library-list').replaceChildren();
    if (!filtered.length) $('library-list').append(node('p','empty-library',T('emptyLibrary')));
    filtered.forEach(card => {
      const view = viewOf(card);
      const row = node('article','library-card' + (card.enabled ? '' : ' disabled'));
      const copy = node('div'); const title = node('h3','',view.title); title.append(node('span','card-meta',labelOf(card.category))); copy.append(title,node('p','',view.situation));
      if (view.followup) copy.append(node('p','',T('followupPrefix',{text:view.followup})));
      const actions = node('div','library-card-actions');
      const edit = node('button','',T('edit')); edit.addEventListener('click',() => openEditor(card));
      const toggle = node('button','',T(card.enabled ? 'disable' : 'enable')); toggle.addEventListener('click',() => {
        card.enabled = !card.enabled; persist('cards',cards); renderLibrary(); renderCategories();
      });
      const remove = node('button','danger',T('delete')); remove.addEventListener('click',async () => {
        if (!await ask(T('deletePrompt',{title:view.title}),T('deleteCard'))) return;
        cards = cards.filter(item => item.id !== card.id); persist('cards',cards); renderLibrary(); renderCategories(); toast(T('cardDeleted'));
      });
      actions.append(edit,toggle,remove); row.append(copy,actions); $('library-list').append(row);
    });
  }
  $('manage-button').addEventListener('click',() => { renderLibrary(); showDialog('library-dialog'); });
  $('library-search').addEventListener('input',renderLibrary); $('library-category').addEventListener('change',renderLibrary);
  $('reshuffle-button').addEventListener('click',async () => {
    if (!await ask(T('reshufflePrompt'),T('reshuffle'))) return;
    session.used = []; renderRemaining(); toast(T('reshuffled'));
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
    $('import-summary').textContent = T('importSummary',{count:list.length}); $('preview-list').replaceChildren();
    list.slice(0,20).forEach(card => {
      const view = viewOf(card);
      const row = node('div','preview-row'); row.append(node('strong','',view.title),node('span','',labelOf(card.category)),node('p','',view.situation)); $('preview-list').append(row);
    });
    if (list.length > 20) $('preview-list').append(node('p','preview-row',T('previewMore',{count:list.length})));
  }
  function invalidatePreview() {
    pendingImport = null; $('import-preview').hidden = true; $('confirm-import').disabled = true; $('bulk-error').textContent = '';
  }
  $('bulk-text').addEventListener('input',invalidatePreview); $('bulk-category').addEventListener('change',invalidatePreview);
  $('preview-paste').addEventListener('click',() => {
    try { previewImport(C.parseTable($('bulk-text').value,$('bulk-category').value)); }
    catch (error) { invalidatePreview(); $('bulk-error').textContent = errorText(error); }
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
    } catch (error) { $('bulk-error').textContent = T('notImported',{error:errorText(error)}); }
  });
  $('confirm-import').addEventListener('click',() => {
    if (!pendingImport) return;
    try {
      const replace = document.querySelector('input[name="import-mode"]:checked').value === 'replace';
      const next = C.normalizeCards(replace ? pendingImport : cards.concat(pendingImport));
      cards = next; persist('cards',cards); renderLibrary(); renderCategories(); closeDialog($('bulk-dialog'));
      toast(T('imported',{count:pendingImport.length})); pendingImport = null;
    } catch (error) { $('bulk-error').textContent = errorText(error); }
  });
  $('export-button').addEventListener('click',() => {
    const blob = new Blob([JSON.stringify({format:'52hz-friendship-deck',version:1,cards},null,2)],{type:'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob), link = node('a');
    link.href = url; link.download = '52Hz-friendship-cards-' + new Date().toISOString().slice(0,10) + '.json'; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url),10000); toast(T('exported'));
  });
  $('reduce-motion').addEventListener('change',() => {
    document.body.classList.toggle('reduced-motion',$('reduce-motion').checked);
    persist('reduced-motion',$('reduce-motion').checked); if (reduced() && settleDraw) settleDraw();
  });
  $('fullscreen-button').addEventListener('click',async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); }
    catch (_) { toast(T('fullscreenError')); }
  });
  document.addEventListener('fullscreenchange',() => { $('fullscreen-button').textContent = T(document.fullscreenElement ? 'exitFullscreen' : 'fullscreen'); });
  function applyLanguage() {
    L.apply(language); $('language-select').value = language;
    $('fullscreen-button').textContent = T(document.fullscreenElement ? 'exitFullscreen' : 'fullscreen');
    $('save-names-button').textContent = T(namesMode === 'start' ? 'saveStart' : 'saveNames');
    $('skip-names').textContent = T(namesMode === 'start' ? 'later' : 'cancel');
    $('card-editor-title').textContent = T($('editing-id').value ? 'editCard' : 'add');
    renderCategories(); renderScores(); renderQuestion(true); renderLibrary();
    if (pendingImport) previewImport(pendingImport);
  }
  $('language-select').addEventListener('change',() => {
    if (settleDraw) settleDraw();
    stopCountdown(); language = I.locale($('language-select').value); persist('language',language);
    $('toast').hidden = true; applyLanguage();
  });
  applyLanguage();
  if (storageWarning) setTimeout(() => toast(T('storageWarning')),600);
})();
