(() => {
  const container = document.querySelector('.members-current');
  const base = new URL('./', document.currentScript.src);
  const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/i.test(value);
  if (!container) return;

  async function read(name) {
    const response = await fetch(new URL(name, base), {cache:'no-cache', redirect:'error'});
    if (!response.ok) throw new Error('Profile unavailable');
    return response.json();
  }

  function paragraph(text, className) {
    const element = document.createElement('p');
    if (className) element.className = className;
    element.textContent = text;
    return element;
  }

  function applyProfile(id, profile) {
    if (typeof profile.name !== 'string' || !profile.name.trim() ||
        typeof profile.position !== 'string' || !profile.position.trim() ||
        typeof profile.biography !== 'string') return;
    let article = [...container.querySelectorAll('article.member')].find(card => card.id.toLowerCase() === id.toLowerCase());
    if (!article) {
      article = document.createElement('article');
      article.className = 'member';
      article.id = id;
      const header = document.createElement('div');
      header.className = 'member-heading';
      header.append(document.createElement('h2'), paragraph('', 'role'));
      const biography = document.createElement('div');
      biography.className = 'member-bio';
      article.append(header, biography);
      container.append(article);
    }
    const header = article.querySelector('.member-heading');
    const name = header?.querySelector('h2');
    const role = header?.querySelector('.role');
    if (!name || !role) return;
    name.textContent = profile.name;
    role.textContent = profile.position;
    if (typeof profile.photo === 'string' && profile.photo.length <= 100000 && /^[A-Za-z0-9+/]+={0,2}$/.test(profile.photo)) {
      const body = Uint8Array.from(atob(profile.photo), value => value.charCodeAt(0));
      if (body[0] === 255 && body[1] === 216 && body[2] === 255) {
        const image = document.createElement('img');
        image.className = 'member-portrait';
        image.alt = profile.name;
        image.loading = 'lazy';
        const url = URL.createObjectURL(new Blob([body], {type:'image/jpeg'}));
        image.addEventListener('load', () => URL.revokeObjectURL(url), {once:true});
        image.addEventListener('error', () => URL.revokeObjectURL(url), {once:true});
        image.src = url;
        const existing = header.querySelector('.member-portrait');
        if (existing) existing.replaceWith(image);
        else header.prepend(image);
      }
    }
    const bio = article.querySelector('.member-bio');
    if (bio && profile.biography.trim()) {
      for (const previous of bio.querySelectorAll(':scope > p:not([class])')) previous.remove();
      const paragraphs = profile.biography.trim().split(/\n\s*\n/).map(text => paragraph(text));
      bio.prepend(...paragraphs);
    }
  }

  async function update() {
    const {slugs} = await read('roster.json');
    if (!Array.isArray(slugs) || slugs.some(id => !validId(id))) return;
    const profiles = await Promise.allSettled(slugs.map(id => read(id + '.json')));
    profiles.forEach((result, index) => {
      if (result.status === 'fulfilled') applyProfile(slugs[index], result.value);
    });
  }
  void update().catch(() => {});
})();
