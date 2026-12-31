import argparse
import os
import secrets
import socket
import sys
import threading
import webbrowser
from pathlib import Path
import uvicorn
from app.server import create_app


def main():
    if os.name != 'nt':
        os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', type=Path, default=Path(os.getenv('LOCALAPPDATA', Path.home())) / 'ShiguangAlbum')
    parser.add_argument('--port', type=int, default=17654)
    parser.add_argument('--no-browser',action='store_true')
    args = parser.parse_args()
    token = secrets.token_urlsafe(32)
    address = f'http://127.0.0.1:{args.port}/start/{token}'
    sock = socket.socket()
    try:
        sock.bind(('127.0.0.1', args.port))
    except OSError:
        print('端口被占用。请使用已打开的拾光窗口，或用 --port 指定其他端口。')
        if sys.stdin.isatty():
            input('按回车键退出')
        return
    app = create_app(args.data, args.port, token, lambda: setattr(server,'should_exit', True))
    server = uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=args.port,loop='asyncio',
                             http='h11',ws='none',log_level='warning',access_log=False,proxy_headers=False))
    print('拾光相册  |  仅此电脑  |  请保留此窗口，按 Ctrl+C 退出')
    print('本地资料库', args.data)
    print('若未自动打开，请将下方临时链接复制到浏览器，请勿分享。')
    print(address,flush=True)
    if not args.no_browser:
        threading.Timer(.85,lambda:webbrowser.open(address)).start()
    server.run(sockets=[sock])


if __name__=='__main__':
    import multiprocessing
    multiprocessing.freeze_support()
    main()
