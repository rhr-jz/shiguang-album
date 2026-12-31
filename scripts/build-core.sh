#!/bin/bash
# Use an isolated Python 3.12 venv with only requirements-core.txt and PyInstaller.
set -euo pipefail
cd "$(dirname "$0")/.."
python -m PyInstaller --noconfirm --clean --onedir --noupx --name Shiguang \
  --workpath .build --distpath dist --add-data 'docs:docs' \
  --hidden-import uvicorn.loops.asyncio --hidden-import uvicorn.protocols.http.h11_impl \
  --hidden-import uvicorn.lifespan.on --exclude-module tkinter --exclude-module numpy \
  --exclude-module cv2 --exclude-module rapidocr_onnxruntime --exclude-module tokenizers \
  --exclude-module onnxruntime start.py
python scripts/notices.py
cp README.md TESTING.md LOCAL_AI.md PROMPTS.md preview.jpg dist/Shiguang/
mkdir -p dist/Shiguang/app dist/Shiguang/scripts
cp app/director.py app/__init__.py dist/Shiguang/app/
cp scripts/color_order.py dist/Shiguang/scripts/
python tests/packaged.py dist/Shiguang/Shiguang
os=$(uname -s)
cpu=$(uname -m)
case "$cpu" in
    x86_64) cpu=x64 ;;
    arm64|aarch64) cpu=arm64 ;;
    *) exit 2 ;;
esac
if [[ "$os" == Darwin ]]; then
    os=macOS
    printf '#!/bin/bash\ncd "$(dirname "$0")"\nexec ./Shiguang\n' > dist/Shiguang/Open.command
    chmod 755 dist/Shiguang/Open.command
fi
tar -C dist -czf "dist/Shiguang-$os-$cpu.tar.gz" Shiguang
