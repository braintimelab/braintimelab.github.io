;(() => {
  const labels = /*DICT*/;
  const menu = document.getElementById('tool-language');
  const main = document.querySelector('main');
  const links = document.querySelector('.tool-top a');
  const originals = new WeakMap();
  const languages = Array.from(menu.options, option => option.value);
  let language = 0;
  const t = key => labels[key]?.[language-1] ?? key;
  const format = (key, ...args) => t(key).replace(/\{(\d+)\}/g, (_, index) => args[index-1]);

  // Only translate presentation strings. Never parse a translated number or date.
  function translate(key) {
    if (!language) return key;
    if (Object.hasOwn(labels, key)) return t(key);
    if (key === 'Final volume unit') return t('Volume unit');
    if (key === 'ZT (h)' || key === 'DL ZT (h)') return key.replace('ZT (h)', t('ZT (hours)'));
    if (key === 'Phase (0–24)') return t('Phase') + ' (0–24)';
    let m = key.match(/^Take (.+) stock \+ (.+) diluent$/);
    if (m) return format('Take {1} stock + {2} diluent', m[1], m[2]);
    m = key.match(/^Weigh (.+) for (.+) final volume$/);
    if (m) return format('Weigh {1} for {2} final volume', m[1], m[2]);
    m = key.match(/^Condition (\d+) must start after condition (\d+)\.$/);
    if (m) return format('Condition {1} must start after condition {2}.', m[1], m[2]);
    m = key.match(/^Remove condition (\d+)$/);
    if (m) return [t('Remove'), t('Condition'), m[1]].join(' ');
    m = key.match(/^Condition (\d+) · (.+)$/);
    if (m && Object.hasOwn(labels, m[2])) return t('Condition')+' '+m[1]+' · '+t(m[2]);
    // Timeline annotations, screen reader summaries, and the timetable.
    return key
      .replace(/^Rows for (.+)\.$/, t('Date') + ' $1')
      .replace(/(\d{4}-\d\d-\d\d) to (?=\d{4}-)/g, '$1 – ')
      .replace(/(\S+) hours of light and (\S+) hours of dark per cycle\./g,
        t('Light (h)')+' $1 · '+t('Dark (h)')+' $2.')
      .replace(/No light state is assumed before the schedule\./g, t('No light state is assumed before the schedule.'))
      .replace(/ starts /g, ' · ' + t('Condition starts') + ' ')
      .replace(/\b(?:Condition|Custom \/ T cycle|Next condition|Cycle lights-on|Next lights-on|Lights-off|Sampling|Light|Dark|Phase|No further change scheduled|planned|total|at sample)\b/g, t);
  }

  // The calculator replaces its result rows after edits. Remember the English
  // source per node so language changes preserve focus, inputs, and the current plot.
  function update(node, attr) {
    const current = attr ? node.getAttribute(attr) : node.data;
    if (!current?.trim()) return;
    const record = originals.get(node) || {};
    const prev = record[attr];
    const source = prev?.shown === current ? prev.source : current;
    const shown = source.replace(/\S[\s\S]*\S|\S/, translate);
    record[attr] = {source, shown};
    originals.set(node, record);
    if (shown === current) return;
    if (attr) node.setAttribute(attr, shown);
    else node.data = shown;
  }

  function render(root) {
    if (root.nodeType === Node.TEXT_NODE) return update(root, '');
    if (root.nodeType !== Node.ELEMENT_NODE || root.tagName === 'NOSCRIPT') return;
    for (const attr of ['aria-label','title']) if (root.hasAttribute(attr)) update(root, attr);
    for (const child of root.childNodes) render(child);
  }

  const changes = new MutationObserver(records => {
    if (!language) return;
    for (const record of records) {
      if (record.type === 'attributes') update(record.target, record.attributeName);
      else if (record.type === 'characterData') update(record.target, '');
      else for (const child of record.addedNodes) render(child);
    }
    changes.takeRecords();
  });
  function setLanguage() {
    const requested = location.hash.startsWith('#lang/') ? location.hash.slice(6) : 'en';
    language = Math.max(0, languages.indexOf(requested));
    const code = languages[language];
    menu.value = code;
    document.documentElement.lang = code;
    links.setAttribute('href', '/' + (language ? code.toLowerCase() + '/' : '') + 'resources.html');
    document.title = 'Braintime ' + t('Tools');
    render(main);
    changes.takeRecords();
  }
  setLanguage();
  changes.observe(main, {subtree:true, childList:true, characterData:true,
    attributes:true, attributeFilter:['aria-label','title']});
  menu.addEventListener('change', () => { location.hash = 'lang/' + menu.value; });
  window.addEventListener('hashchange', setLanguage);
})();
