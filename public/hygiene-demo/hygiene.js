(() => {
  const byId = id => document.getElementById(id);
  const site = byId('hy-site');
  const dialog = byId('hy-dialog');
  const form = byId('hy-form');
  const fields = byId('hy-fields');
  const feedback = byId('hy-feedback');
  const key = 'maison-oddos-hygiene-demo-v1';
  const timezone = 'Europe/Paris';
  const day = date => new Intl.DateTimeFormat('fr-FR',{timeZone:timezone,dateStyle:'short'}).format(date);
  const timestamp = date => new Intl.DateTimeFormat('fr-FR',{timeZone:timezone,dateStyle:'short',timeStyle:'short'}).format(date);
  const villa = 'Villa Valleyre';
  const villaFridges = ['Frigo 1', 'Frigo 2', 'Frigo 3', 'Frigo 4'];
  const villaEquipment = [...villaFridges, 'Chambre froide positive', 'Chambre froide négative'];
  const fridgeRange = { minimum: 1, maximum: 6 };
  const temperatureRange = (restaurant, equipment) =>
    restaurant === villa && villaFridges.includes(equipment) ? fridgeRange : null;
  const outsideRange = (value, maximum, minimum) =>
    Number(value) > Number(maximum) || (minimum != null && Number(value) < Number(minimum));
  const templates = {
    Température: '<label>Équipement<input name="item" required placeholder="Ex. chambre froide"></label><label>Température relevée (°C)<input name="value" type="number" inputmode="decimal" step="0.1" required></label><label>Limite haute prévue dans le PMS (°C)<input name="limit" type="number" inputmode="decimal" step="0.1" required></label>',
    Nettoyage: '<label>Zone ou tâche<input name="item" required placeholder="Ex. plan de travail cuisine"></label><label>Résultat<select name="result"><option>Effectué</option><option>Anomalie</option></select></label>',
    Livraison: '<label>Fournisseur<input name="item" required></label><label>Bon de livraison ou produits<input name="reference" required></label><label>Décision<select name="result"><option>Acceptée</option><option>Refusée</option></select></label>',
    Traçabilité: '<label>Produit ou préparation<input name="item" required></label><label>Numéro de lot<input name="reference" required></label><label>Fournisseur ou référence de réception<input name="supplier"></label>'
  };
  let type;
  let closing;
  const read = () => JSON.parse(localStorage.getItem(key) || '[]');
  const add = (parent, tag, content) => {
    const element = document.createElement(tag);
    element.textContent = content;
    parent.append(element);
    return element;
  };
  function render() {
    const now = new Date();
    byId('hy-date').textContent = new Intl.DateTimeFormat('fr-FR',{timeZone:timezone,dateStyle:'full'}).format(now);
    byId('hy-actions').querySelectorAll('button').forEach(button => {button.disabled = site.value === 'all';});
    const summary = byId('hy-summary');
    const log = byId('hy-log');
    summary.replaceChildren();
    log.replaceChildren();
    let visible;
    try {
      visible = read().filter(entry => site.value === 'all' || entry.site === site.value);
    } catch {
      add(log,'p','Le registre local est inaccessible.');
      return;
    }
    const today = visible.filter(entry => day(new Date(entry.time)) === day(now));
    Object.keys(templates).forEach(label => add(summary,'p',label + ' · ' + today.filter(entry => entry.type === label).length + ' saisie(s)'));
    if (site.value === villa || site.value === 'all') {
      const measured = new Set(today.filter(entry =>
        entry.site === villa && entry.type === 'Température'
      ).map(entry => entry.item));
      const completed = villaEquipment.filter(item => measured.has(item)).length;
      add(summary,'h4',villa + ' · Températures · ' + completed + '/' + villaEquipment.length);
      const list = add(summary,'ul','');
      villaEquipment.forEach(item => add(list,'li',item + ' · ' + (measured.has(item) ? 'Relevé saisi' : 'À relever')));
    }
    if (!visible.length) add(log,'p','Aucune saisie pour cet établissement.');
    visible.reverse().forEach(entry => {
      const article = document.createElement('article');
      log.append(article);
      add(article,'strong',entry.type + ' · ' + entry.item);
      add(article,'p',entry.site + ' · ' + timestamp(new Date(entry.time)) + ' · ' + entry.author);
      const details = [entry.result, entry.reference, entry.supplier, entry.note];
      if (entry.type === 'Température') {
        const range = entry.minimum == null ? 'limite ' + entry.limit + ' °C' :
          'plage ' + entry.minimum + ' à ' + entry.limit + ' °C';
        details.unshift(entry.value + ' °C (' + range + ')');
      }
      add(article,'p',details.filter(Boolean).join(' · '));
      if (!entry.issue) return;
      if (entry.close) {
        add(article,'p','Anomalie clôturée · ' + timestamp(new Date(entry.close.time)) + ' · ' + entry.close.author + ' · ' + entry.close.note);
        return;
      }
      add(article,'strong','Anomalie ouverte');
      const button = add(article,'button','Clôturer l’anomalie');
      button.addEventListener('click', () => open('Clôturer l’anomalie',entry.id));
    });
  }
  function open(label,id) {
    type = label;
    closing = id;
    form.reset();
    feedback.textContent = '';
    byId('hy-title').textContent = label;
    fields.innerHTML = id ? '<label>Action corrective vérifiée<textarea name="note" required></textarea></label>' :
      templates[label] + '<label>Commentaire ou action prise<textarea name="note"></textarea></label>';
    if (!id && label === 'Température' && site.value === villa) {
      const equipment = document.createElement('select');
      equipment.name = 'item';
      equipment.required = true;
      equipment.add(new Option('Choisir un équipement', ''));
      villaEquipment.forEach(item => equipment.add(new Option(item, item)));
      fields.querySelector('input[name="item"]').replaceWith(equipment);
      const maximum = fields.querySelector('[name="limit"]');
      const rangeNote = add(fields,'p','');
      rangeNote.setAttribute('aria-live','polite');
      equipment.addEventListener('change', () => {
        const range = temperatureRange(site.value,equipment.value);
        maximum.readOnly = Boolean(range);
        maximum.value = range?.maximum ?? '';
        rangeNote.textContent = range ? 'Plage configurée : ' + range.minimum + ' à ' + range.maximum + ' °C inclus.' : '';
      });
    }
    dialog.showModal();
  }
  byId('hy-actions').addEventListener('click', event => {
    const button = event.target.closest('button[data-type]');
    if (button && !button.disabled) open(button.dataset.type);
  });
  byId('hy-cancel').onclick = () => dialog.close();
  byId('hy-print').onclick = () => window.print();
  site.addEventListener('change',render);
  window.addEventListener('storage',render);
  form.addEventListener('submit',event => {
    event.preventDefault();
    const data = Object.fromEntries([...new FormData(form)].map(([name,value]) => [name,value.trim()]));
    if ([...form.querySelectorAll('[required]')].some(field => !data[field.name])) {
      feedback.textContent = 'Renseignez les champs obligatoires.';
      return;
    }
    const time = new Date().toISOString();
    try {
      const entries = read();
      if (closing) {
        const entry = entries.find(record => record.id === closing);
        if (!entry || entry.close) {
          feedback.textContent = 'Cette anomalie a déjà été traitée ou est inaccessible.';
          return;
        }
        entry.close = {...data,time};
      } else {
        const range = type === 'Température' ? temperatureRange(site.value,data.item) : null;
        if (range) {
          data.minimum = range.minimum;
          data.limit = range.maximum;
        }
        const issue = (type === 'Température' && outsideRange(data.value,data.limit,data.minimum)) ||
          ['Anomalie','Refusée'].includes(data.result);
        if (issue && !data.note) {
          feedback.textContent = 'Indiquez l’action prise ou le motif de l’écart.';
          fields.querySelector('textarea').focus();
          return;
        }
        entries.push({...data,type,site:site.value,issue,time,id:crypto.randomUUID()});
      }
      localStorage.setItem(key,JSON.stringify(entries));
    } catch {
      feedback.textContent = 'Enregistrement impossible sur cet appareil.';
      return;
    }
    dialog.close();
    render();
  });
  render();
})();
