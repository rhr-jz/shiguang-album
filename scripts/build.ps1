param([string]$Python='python')
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
& $Python -m PyInstaller --noconfirm --clean --onedir --name Shiguang --workpath .build --distpath dist --noupx --add-data "docs:docs" --add-data "app/phone.ps1:app" --collect-data rapidocr_onnxruntime --collect-all onnxruntime --hidden-import uvicorn.loops.asyncio --hidden-import uvicorn.protocols.http.h11_impl --hidden-import uvicorn.lifespan.on --exclude-module huggingface_hub --exclude-module matplotlib --exclude-module scipy --exclude-module tkinter --exclude-module pytest --exclude-module imageio_ffmpeg start.py
if ($LASTEXITCODE) { throw 'Build failed' }
& $Python scripts/notices.py
if ($LASTEXITCODE) { throw 'License collection failed' }
Copy-Item README.md,TESTING.md,LOCAL_AI.md,PROMPTS.md dist/Shiguang/
New-Item -ItemType Directory -Force -Path dist/Shiguang/app,dist/Shiguang/scripts | Out-Null
Copy-Item app/director.py,app/__init__.py dist/Shiguang/app/
Copy-Item scripts/color_order.py dist/Shiguang/scripts/
Copy-Item preview.jpg dist/Shiguang/preview.jpg
Compress-Archive -Path dist/Shiguang -DestinationPath dist/Shiguang-Windows-x64.zip -Force
