"""Build the small landing-page webfont with fonttools. Keep the full WOFF for albums."""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

docs = Path(__file__).resolve().parents[1] / 'docs'
sources = ['index.html', 'prompts.json', *[p.name for p in sorted(docs.glob('*.js'))]]
characters = ''.join((docs / file).read_text(encoding='utf8') for file in sources)
font = TTFont(docs / 'font/wenkai.woff', recalcTimestamp=False)
options = subset.Options()
options.name_IDs = ['*']
options.name_languages = ['*']
builder = subset.Subsetter(options)
builder.populate(text=characters, unicodes=range(32, 127))
builder.subset(font)
font.flavor = 'woff'
font.save(docs / 'font/portal.woff')
