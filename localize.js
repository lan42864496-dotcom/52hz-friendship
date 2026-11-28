(function(root){
  'use strict';
  const I=root.IslandI18n;
  // Only our own dictionary tokens become elements. User content is always text.
  function rich(element,text){
    const fragment=document.createDocumentFragment();
    text.split(/(\{blank\}|\{br\})/).forEach(part=>{
      if(part==='{br}') fragment.append(document.createElement('br'));
      else if(part==='{blank}') { const span=document.createElement('span'); span.className='blank'; fragment.append(span); }
      else fragment.append(document.createTextNode(part));
    });
    element.replaceChildren(fragment);
  }
  const bindings=[
    ['.brand','brandLabel','aria-label'],['.main-nav','navLabel','aria-label'],
    ['.main-nav [data-go="welcome"]','welcome'],['.main-nav [data-go="intro"]','intro'],['.main-nav [data-go="draw"]','draw'],['.main-nav [data-go="closing"]','closing'],
    ['#manage-button','manage'],['#add-button','add','tail'],['#language-select','language','aria-label'],
    ['#welcome-title .sr-only','welcomeTitle'],['.welcome-subtitle','welcomeSubtitle'],['#start-button','start'],['#rules-button','rules'],
    ['#intro-title .sr-only','introTitle'],['.intro-copy .section-subtitle','introSubtitle'],
    ['.intro-prompts .sentence:nth-child(1)>span','intro1'],['.intro-prompts .sentence:nth-child(2)>span','intro2'],['.intro-prompts .sentence:nth-child(3)>span','intro3'],
    ['.section-actions [data-go="draw"]','beginDraw'],['.section-actions [data-go="welcome"]','backWelcome'],['.chairs-art','chairsAlt','alt'],
    ['#draw-title .sr-only','drawTitle'],['#category-buttons','choosePool','aria-label'],['#deep-question>span','deepHeading'],['#box-draw-button','boxLabel','aria-label'],
    ['#countdown-button','ready'],['#skip-animation','skipAnimation'],['#scores-title','scores'],['#edit-names-button','editNames'],['.score-note','scoreNote'],
    ['.score-labels span:nth-child(1)','nickname'],['.score-labels span:nth-child(2)','score'],['#no-names p','noNames'],['#setup-names-button','setupNames'],['.score-hint','scoreHint'],
    ['#closing-title .sr-only','closingTitle'],['.closing-page>.section-subtitle','closingSubtitle'],
    ['.closing-prompts .sentence:nth-child(1)>span','closing1'],['.closing-prompts .sentence:nth-child(2)>span','closing2'],['.closing-prompts .sentence:nth-child(3)>span','closing3'],
    ['.closing-question','closingQuestion'],['#end-button','end'],['.utility label','reduceMotion','tail'],
    ['#names-title','namesTitle'],['#names-dialog .dialog-heading p','namesHint'],['#names-dialog .close-button','closeNames','aria-label'],
    ['#rules-title','rulesTitle'],['#rules-dialog .close-button','closeRules','aria-label'],
    ['.rules-content p:nth-child(1)','rule1'],['.rules-content p:nth-child(2)','rule2'],['.rules-content p:nth-child(3)','rule3'],['.rule-footnote','ruleFootnote'],['#rules-dialog .dialog-footer button','gotIt'],
    ['#editor-bulk-button','bulk'],['#card-dialog .close-button','closeEditor','aria-label'],
    ['#card-form .field:nth-of-type(1)','cardName','lead'],['#card-form .field:nth-of-type(2)','situation','lead'],['#card-form .field:nth-of-type(3)','optionalDeep','lead'],['#card-form .field:nth-of-type(4)','category','lead'],
    ['#edit-title','cardNamePlaceholder','placeholder'],['#edit-situation','situationPlaceholder','placeholder'],['#edit-followup','followupPlaceholder','placeholder'],
    ['#card-form .check-field','enabled','tail'],['#card-form .dialog-footer [data-close]','cancel'],['#card-form button[type="submit"]','saveCard'],
    ['#library-title','manage'],['#library-dialog .close-button','closeLibrary','aria-label'],
    ['#library-search','searchPlaceholder','placeholder'],['#library-search','searchLabel','aria-label'],['#library-category','filterTopic','aria-label'],['#library-category option[value="all"]','allTopics'],
    ['option[value="light"]','light'],['option[value="daily"]','daily'],['option[value="deep"]','deep'],
    ['#library-add','add'],['#library-bulk','bulk'],['#import-file-button','import'],['#export-button','export'],['.library-bottom>span','localHint'],['#reshuffle-button','reshuffle'],
    ['#bulk-title','bulkTitle'],['#bulk-dialog .dialog-heading p','bulkHint'],['#bulk-dialog .close-button','closeBulk','aria-label'],
    ['#paste-controls>.field:nth-child(1)','fallbackCategory','lead'],['#paste-controls>.field:nth-child(2)','pasteLabel','lead'],['#bulk-text','pastePlaceholder','placeholder'],['#preview-paste','preview'],
    ['.import-mode legend','importMode'],['.import-mode label:nth-of-type(1)','append','tail'],['.import-mode label:nth-of-type(2)','replace','tail'],['#bulk-dialog .dialog-footer [data-close]','cancel'],['#confirm-import','confirmImport'],
    ['#confirm-title','confirm'],['#confirm-cancel','cancel'],['#cancel-countdown','cancelCountdown'],['.noscript','noscript']
  ];
  function apply(language){
    document.documentElement.lang=I.locale(language);
    document.title=I.t(language,'pageTitle');
    for(const [selector,key,mode] of bindings) document.querySelectorAll(selector).forEach(element=>{
      const text=I.t(language,key);
      if(mode==='lead'||mode==='tail') {
        // Preserve form controls and their live values while translating labels.
        const texts=Array.from(element.childNodes).filter(child=>child.nodeType===3);
        texts.forEach(child=>child.remove());
        const label=document.createTextNode((mode==='tail'?' ':'')+text);
        if(mode==='lead') element.prepend(label); else element.append(label);
      } else if(mode) element.setAttribute(mode,text);
      else rich(element,text);
    });
  }
  root.IslandLocalize={apply,rich};
})(window);
