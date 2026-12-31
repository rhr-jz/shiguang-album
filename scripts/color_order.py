"""Sort an exported Shiguang palette. Python 3.10+, no network or model required."""
import argparse
import colorsys
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.director import selection, plan


def key(frame):
    rgb = bytes.fromhex(frame['color'][1:])
    hue, saturation, value = colorsys.rgb_to_hsv(*(x/255 for x in rgb))
    # Start just before red and keep neutrals together at the end.
    return (1, -value) if saturation < .14 else (0, (hue + .05)%1)


def order(data):
    frames = sorted(selection(data),key=key)
    return plan({'title':'七色小展','order':[f['id'] for f in frames],
                 'reason':'按色相从暖到冷排列。低饱和色放在最后，按明度从亮到暗。'}, data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    if args.input.stat().st_size>32768:
        sys.exit('文件过大')
    answer = order(json.loads(args.input.read_text(encoding='utf-8-sig')))
    with args.output.open('x',encoding='utf-8') as out:
        json.dump(answer,out,ensure_ascii=False,indent=2)
