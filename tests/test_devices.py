import os
import pathlib
import sqlite3
import tempfile
import threading
import unittest

from PIL import Image
from app import mounted,phone
from app.library import Library
from app.server import Runner,Job
from unittest.mock import patch


class MountedTests(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base=pathlib.Path(temp.name)
        self.lib=Library(self.base/'Gallery')
        self.camera=self.base/'USB'/'Internal'/'DCIM'
        self.camera.mkdir(parents=True)
        Image.new('RGB',(60,80),'green').save(self.camera/'sample.jpg')
        self.volumes=[(self.base/'USB',True)]
        self.roots=[k for k,_,_ in mounted.find_roots(self.volumes)]

    def test_multi_storage_and_apple(self):
        for path in ['Card/Pictures','Internal/202512__','Internal/100APPLE','Internal/.private','Internal/Android']:
            (self.base/'USB'/path).mkdir(exist_ok=True,parents=True)
        known=list(mounted.find_roots(self.volumes))
        self.assertEqual(len(known),4)
        self.assertEqual(len(set(k for k,_,_ in known)),4)
        self.assertFalse(list(mounted.find_roots([(self.base/'USB',False)])))
        with self.assertRaises(ValueError):
            list(mounted.events(self.lib,['invalid'],None,0,mounts=self.volumes))

    def test_duplicate_checks_existing_copy(self):
        for i in [0,1]:
            tmp=self.lib.stage/'new.jpg'
            tmp.write_bytes((self.camera/'sample.jpg').read_bytes())
            if not i:
                self.lib.ingest(tmp,tmp.name)
                m=next(self.lib.items())
                self.lib.original(m['id'],'jpg').write_bytes(b'corrupt')
            else:
                with self.assertRaises(ValueError):
                    self.lib.ingest(tmp,tmp.name)

    @unittest.skipIf(os.name=='nt','POSIX volume import')
    def test_mounted_copy_cancel_and_privacy(self):
        alias=self.base/'alias'
        alias.symlink_to(self.base/'USB',target_is_directory=True)
        self.assertFalse(list(mounted.find_roots([(alias,True)])))
        # Resolve a legitimate ancestor alias while rejecting symlink media.
        trusted=alias/'Internal'
        self.assertEqual([k for k,_,_ in mounted.find_roots([(trusted,True)])],self.roots)
        private=self.camera/'hiddenAlbum'
        private.mkdir()
        (private/'private.jpg').write_bytes(b'private')
        hidden=self.camera/'suppressed'
        hidden.mkdir()
        (hidden/'.nomedia').touch()
        (hidden/'media.jpg').write_bytes(b'media')
        (self.camera/'link.jpg').symlink_to(private/'private.jpg')
        flag=threading.Event()
        flag.set()
        def run():
            return [x['event'] for x in mounted.events(self.lib,self.roots,flag,20,mounts=self.volumes)]
        self.assertEqual(run(),[])
        flag.clear()
        self.assertEqual(run(),['copy','added'])
        self.assertEqual(run(),['copy','duplicate'])
        self.assertEqual(len(list(self.lib.items())),1)

    def test_probe_is_isolated(self):
        def adapter(lib,roots,stop,limit):
            self.assertEqual(limit,1)
            self.assertNotEqual(self.lib.root,lib.root)
            tmp=lib.stage/'item.jpg'
            tmp.write_bytes((self.camera/'sample.jpg').read_bytes())
            yield dict(event='copy',name='sensitive.jpg')
            yield dict(event=lib.ingest(tmp,tmp.name))
        with patch('app.phone.events',adapter):
            runner=Runner(self.lib)
            status=runner.start(Job(task='probe',roots=['test']))
            self.assertTrue(runner.lock.acquire(timeout=20))
            runner.lock.release()
            self.assertTrue(status['cleaned'])
            self.assertTrue(status['preview'])
            self.assertNotIn('sensitive',str(status))
            self.assertFalse(list(self.lib.items()))
            self.assertFalse(list(self.lib.stage.iterdir()))
