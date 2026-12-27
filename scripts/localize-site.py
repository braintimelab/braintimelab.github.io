"""Render the public lab site’s static language versions from the English pages."""

import argparse
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://braintimelab.github.io'
LANGUAGES = {
    'en': ('', 'English'),
    'zh-TW': ('zh-tw', '繁體中文'),
    'ja': ('ja', '日本語'),
    'ko': ('ko', '한국어'),
    'vi': ('vi', 'Tiếng Việt'),
    'id': ('id', 'Bahasa Indonesia'),
    'hi': ('hi', 'हिन्दी'),
    'ta': ('ta', 'தமிழ்'),
}
# Keep these translations available by URL, but leave them out of the picker.
UNLISTED_LANGUAGES = {'hi'}
PUBLIC_PAGES = (
    'index.html', 'members.html', 'previous-members.html', 'publications.html',
    'lectures.html', 'resources.html', 'join.html', 'lab-notes-privacy.html',
    'posters/index.html', 'posters/sfn2026-byer/index.html',
    'posters/sfn2026-truong/index.html',
)
VOID_TAGS = set('area base br col embed hr img input link meta param source track wbr'.split())
RAW_TAGS = {'script', 'style'}
URL_ATTRIBUTES = {'href', 'src'}
TEXT_ATTRIBUTES = {
    'alt', 'aria-label', 'aria-roledescription', 'title',
    'data-play-label', 'data-pause-label', 'data-slide-announcement',
    'data-sketch-note-label', 'data-figure-note-label',
}
LETTERED_HEADING_MEDIA = re.compile(
    r'(<h3 class="research-lettered-heading">\s*)'
    r'<template data-slide-media>.*?</template>\s*',
    re.DOTALL,
)
ATTRIBUTE = re.compile(
    r'(?P<start>\s(?P<name>[\w:.-]+)\s*=\s*)(?P<quote>["\'])(?P<value>.*?)(?P=quote)',
    re.DOTALL,
)
PICKER = re.compile(r'<!-- language picker -->.*?<!-- /language picker -->\n?', re.DOTALL)
METADATA = re.compile(r'<!-- language metadata -->.*?<!-- /language metadata -->\n?|(?=</head>)', re.DOTALL | re.IGNORECASE)
SITE_NAV = re.compile(r'<nav\b(?=[^>]*\bclass="site-nav")[^>]*>.*?</nav>', re.DOTALL)
PUBLICATION_STATUS = re.compile(r'^(?:Accepted|Posted|Version) \d')
PUBLICATION_NAME_PREFIX = 'Publication name: '
JOIN_MESSAGES = {
    'day-count-one': '{days} day',
    'day-count-many': '{days} days',
    'summary-start': 'All three clocks start at the same phase.',
    'summary-elapsed': 'At {days} days, the slower clock lags by {lag} hours; the faster clock leads by {lead} hours relative to the daily reference.',
    'motion-play': 'Play motion',
    'motion-pause': 'Pause motion',
    'rhythm-play': '▶ Play',
    'rhythm-pause': 'Ⅱ Pause',
}


def public_url(page, language):
    prefix = LANGUAGES[language][0]
    path = page.removesuffix('index.html') if page.endswith('/index.html') or page == 'index.html' else page
    return '/' + (f'{prefix}/' if prefix else '') + path


def normalize(text):
    return ' '.join(text.split())


def translation(text, copy):
    key = normalize(text)
    if not key or key not in copy:
        return text
    left = text[:len(text) - len(text.lstrip())]
    right = text[len(text.rstrip()):]
    return left + copy[key] + right


def localized_link(value, page, language):
    target = urlsplit(value)
    if target.scheme or target.netloc or not target.path:
        return value
    resolved = urlsplit(urljoin('/' + page, value))
    candidate = resolved.path.lstrip('/')
    if resolved.path.endswith('/'):
        candidate += 'index.html'
    path = public_url(candidate, language) if candidate in PUBLIC_PAGES else resolved.path
    query = resolved.query
    if path == '/tools/calculator/' and not query and not resolved.fragment:
        return path + '#lang/' + language
    if path in {'/assets/site.js', '/assets/join.js'}:
        query = 'v=languages'
    return urlunsplit(('', '', path, query, resolved.fragment))


class LocalizedPage(HTMLParser):
    def __init__(self, page, language, copy):
        super().__init__(convert_charrefs=True)
        self.page = page
        self.language = language
        self.copy = copy
        self.publication_fields = []
        if page == 'publications.html':
            self.publication_fields = [
                (key.removeprefix(PUBLICATION_NAME_PREFIX), value)
                for key, value in copy.items()
                if PUBLICATION_STATUS.match(key) or key.startswith(PUBLICATION_NAME_PREFIX)
            ]
        self.tags = []
        self.output = []

    def handle_data(self, data):
        if self.tags and self.tags[-1] in RAW_TAGS:
            self.output.append(data)
            return
        home_heading = self.page == 'index.html' and 'h1' in self.tags
        if self.page == 'publications.html' and 'li' in self.tags and 'strong' not in self.tags:
            for original, localized in self.publication_fields:
                data = data.replace(original, localized)
        elif home_heading:
            # Each language controls spacing around the lab name and the time unit.
            key = normalize(data)
            if key == ',':
                key = 'Home heading separator'
            elif key == '.':
                key = 'Home heading ending'
            data = self.copy.get(key, data)
        else:
            data = translation(data, self.copy)
        self.output.append(escape(data, quote=False))

    def handle_starttag(self, tag, attrs):
        if tag not in VOID_TAGS:
            self.tags.append(tag)
        self.start_tag(tag, dict(attrs))

    def handle_startendtag(self, tag, attrs):
        self.start_tag(tag, dict(attrs))

    def start_tag(self, tag, attrs):
        def rewrite(match):
            name = match['name'].lower()
            value = unescape(match['value'])
            if name in URL_ATTRIBUTES:
                updated = localized_link(value, self.page, self.language)
            elif name == 'srcset':
                updated = ', '.join(
                    ' '.join([localized_link(parts[0], self.page, self.language), *parts[1:]])
                    for candidate in value.split(',') if (parts := candidate.split())
                )
            elif tag == 'html' and name == 'lang':
                updated = self.language
            elif name in TEXT_ATTRIBUTES or name == 'content' and attrs.get('name') == 'description':
                updated = translation(value, self.copy)
            else:
                updated = value
            if updated == value:
                return match[0]
            return f'{match["start"]}{match["quote"]}{escape(updated, quote=True)}{match["quote"]}'

        raw = ATTRIBUTE.sub(rewrite, self.get_starttag_text())
        classes = (attrs.get('class') or '').split()
        extra = {}
        if tag == 'button' and 'menu-button' in classes:
            extra = {
                'menu-open-label': 'Open main navigation',
                'menu-close-label': 'Close main navigation',
            }
        elif tag == 'main' and 'join-page' in classes:
            extra = JOIN_MESSAGES
        if extra:
            data = ''.join(f' data-{key}="{escape(self.copy.get(message, message), quote=True)}"'
                           for key, message in extra.items())
            raw = raw[:-1] + data + '>'
        self.output.append(raw)

    def handle_endtag(self, tag):
        if tag in self.tags:
            while self.tags.pop() != tag:
                pass
        self.output.append(f'</{tag}>')

    def handle_comment(self, data):
        self.output.append(f'<!--{data}-->')

    def handle_decl(self, decl):
        self.output.append(f'<!{decl}>')


def navigation(page, language, copy):
    label = escape(copy.get('Language', 'Language'), quote=True)
    items = []
    for code, (_, name) in LANGUAGES.items():
        if code in UNLISTED_LANGUAGES:
            continue
        current = ' aria-current="page"' if code == language else ''
        items.append(f'  <li><a href="{public_url(page, code)}" lang="{code}" hreflang="{code}"{current}>{name}</a></li>')
    return '\n'.join([
        '<!-- language picker -->',
        '<details class="language-picker">',
        f'<summary aria-label="{label}" title="{label}">',
        '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">',
        '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
        '</svg></summary>',
        '<ul>',
        *items,
        '</ul>',
        '</details>',
        '<!-- /language picker -->',
    ])


def with_chrome(html, page, language, copy):
    metadata = '\n'.join([
        '<!-- language metadata -->',
        '<link rel="stylesheet" href="/assets/languages.css">',
        '<script src="/assets/languages.js" defer></script>',
        f'<link rel="canonical" href="{ORIGIN}{public_url(page, language)}">',
        *(f'<link rel="alternate" hreflang="{code}" href="{ORIGIN}{public_url(page, code)}">'
          for code in LANGUAGES),
        f'<link rel="alternate" hreflang="x-default" href="{ORIGIN}{public_url(page, "en")}">',
        '<!-- /language metadata -->',
    ])
    # Replace the block in place so any later scripts keep their loading order.
    html, replaced = METADATA.subn(lambda _: metadata + '\n', html, count=1)
    if replaced != 1:
        raise ValueError(f'Missing head on {page}')
    html, replaced = SITE_NAV.subn(lambda match: match[0] + '\n' + navigation(page, language, copy), html, count=1)
    if replaced != 1:
        raise ValueError(f'Missing navigation on {page}')
    return html


def render_site(check):
    translations = {'en': {}}
    for language in LANGUAGES.keys() - {'en'}:
        translations[language] = json.loads((ROOT / 'locales' / f'{language}.json').read_text())
    stale = []
    for page in PUBLIC_PAGES:
        # The English HTML remains the source for structure, links, and citations.
        source = PICKER.sub('', (ROOT / page).read_text())
        source = re.sub(r'(</nav>)\n(?=</div></header>)', r'\1', source)
        # Keep the whole sketch note as one translation. The name moves between languages.
        credit = re.search(r'<a class="sketch-credit" href="[^"]+">([^<]+)</a>', source)
        for language, copy in translations.items():
            html = source
            if language != 'en':
                # The profile feed writes English roles and bios over the translated text.
                if page == 'members.html':
                    html = html.replace('<script defer src="assets/people/people.js"></script>\n', '')
                elif page == 'index.html':
                    # Only the English heading has matching lettered artwork.
                    html = LETTERED_HEADING_MEDIA.sub(lambda match: match[1], html)
                if credit:
                    html = html.replace(credit[0], credit[1], 1)
                renderer = LocalizedPage(page, language, copy)
                renderer.feed(html)
                renderer.close()
                html = ''.join(renderer.output)
                if credit:
                    html = html.replace(credit[1], credit[0], 1)
                if language in {'zh-TW', 'ja'} and page in {'index.html', 'join.html'}:
                    # English word spaces also occur as nonbreaking spaces around emphasis.
                    html = re.sub(r'[ \u00a0]*(</?(?:em|strong|q)>)[ \u00a0]*', r'\1', html)
            result = with_chrome(html, page, language, copy)
            # Link straight to sign-in, including with JS off. Replace only the exact
            # English preference, leaving unrelated URLs and app deep links alone.
            workspace = 'https://workspace.braintime.science/workspace/'
            pref = '' if language in UNLISTED_LANGUAGES else f'#lang/{language}'
            result = result.replace(f'href="{workspace}#lang/en"', f'href="{workspace}{pref}"')
            destination = ROOT / LANGUAGES[language][0] / page
            if check:
                if not destination.exists() or destination.read_text() != result:
                    stale.append(destination.relative_to(ROOT))
            else:
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_text(result)
    if stale:
        raise SystemExit('Regenerate outdated pages: ' + ', '.join(map(str, stale)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify the committed HTML matches the sources')
    render_site(parser.parse_args().check)
