"""Refresh the self-contained language and responsive layers of the public tool."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
PAGE = HERE.parents[1] / 'tools/calculator/index.html'
LANG = {'en': 'English', 'zh-TW': '繁體中文', 'ja': '日本語', 'ko': '한국어',
        'vi': 'Tiếng Việt', 'id': 'Bahasa Indonesia', 'hi': 'हिन्दी', 'ta': 'தமிழ்'}
BACK = '<a href="/resources.html" rel="noreferrer">← Resources</a>'
MARK = '/* Public calculator interface */'


def dictionary():
    lines = (HERE / 'labels.txt').read_text(encoding='utf-8').splitlines()
    if lines.pop(0).split('|')[1:] != list(LANG)[1:]:
        raise ValueError('Language order changed')
    labels = {}
    for row in lines:
        key, *values = row.split('|')
        if len(values) != len(LANG)-1 or not all(values) or key in labels:
            raise ValueError(key)
        for value in values:
            if sorted(re.findall(r'{\d+}', key)) != sorted(re.findall(r'{\d+}', value)):
                raise ValueError(value)
        labels[key] = values
    return json.dumps(labels, ensure_ascii=False, indent=None).replace('<', r'\u003c')


def build(html):
    options = ''.join(f'<option lang="{code}" value="{code}">{name}</option>'
                      for code, name in LANG.items())
    # Match the site's unlisted Hindi edition while supporting its direct links.
    options = options.replace('<option lang="hi"', '<option hidden lang="hi"')
    bar = (f'<div class="tool-top">{BACK}\n'
           f'    <select id="tool-language" aria-label="Language">{options}</select></div>')
    html = re.sub(r'<div class="tool-top">.*?</div>', BACK, html, flags=re.S)
    if html.count(BACK) != 1:
        raise ValueError('Expected one Resources link')
    html = html.replace(BACK, bar).replace('Scrollable 48-hour plot', '48-hour plot')
    # The exported label must be independent of the user's display language.
    html = html.replace('label:i.selectedOptions[0].textContent,light:',
                        'label:i.value==="T"?"Custom / T cycle":i.selectedOptions[0].textContent,light:')
    if 'label:i.value==="T"?"Custom / T cycle"' not in html:
        raise ValueError('Check custom cycle export label')
    for kind, src in [('style', 'layout.css'), ('script', 'language.js')]:
        old = re.search(f'<{kind}>(.*?)</{kind}>', html, re.S).group(1)
        base = old.split('\n' + MARK)[0]
        extra = (HERE / src).read_text(encoding='utf-8').replace('/*DICT*/', dictionary())
        body = base + '\n' + MARK + '\n' + extra
        digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
        html = html.replace(f'<{kind}>{old}</{kind}>', f'<{kind}>{body}</{kind}>')
        html = re.sub(kind + r"-src 'sha256-[^']+'", kind + "-src 'sha256-" + digest + "'", html)
    return html


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    original = PAGE.read_text(encoding='utf-8')
    output = build(original)
    if parser.parse_args().check:
        if output != original:
            raise SystemExit('Rebuild the public tool with scripts/calculator/build.py')
    elif output != original:
        PAGE.write_text(output, encoding='utf-8')
