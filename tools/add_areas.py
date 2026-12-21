"""Writes areas/<id>.json for areas the app downloads, from the app repository's areas/<id>/meta.json.

    add_areas.py <app repo's areas dir> <id> [<id> ...]

Keeps only what the map builder needs (id, name, box, w and h), so the maps match the app's own map of each area.
Then build them with the Build maps workflow (a push to main builds the areas whose files changed).
"""
import json, os, sys

src, ids = sys.argv[1], sys.argv[2:]
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'areas')
for i in ids:
    m = json.load(open(os.path.join(src, i, 'meta.json'), encoding='utf-8'))
    out = {k: m[k] for k in ('id', 'name', 'south', 'west', 'north', 'east', 'w', 'h')}
    assert out['id'] == i, (i, out['id'])
    with open(os.path.join(here, i + '.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    sys.stdout.reconfigure(encoding="utf-8"); print(i, out['name'], out['w'], 'x', out['h'])
