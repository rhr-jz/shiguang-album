import json
from pathlib import Path
import shutil
import os
import sqlite3
import tempfile
import threading
import unittest

from PIL import Image
from app.library import Library, digest
from app.phone import events
from scripts.legacy import transfer


class AlbumTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.lib = Library(self.root / '图库')
        self.device = self.root / 'Demo Phone'
        self.camera = self.device / 'DCIM' / 'Camera'
        self.camera.mkdir(parents=True)
        self.file = self.camera / '山景_20240229.jpg'
        im = Image.new('RGB',(160,80),'#efbb92')
        exif = Image.Exif()
        exif[306] = '2023:07:19 12:35:01'
        exif[272] = 'test camera'
        im.save(self.file,exif=exif)

    def copy(self, source=None):
        path = self.lib.stage / self.file.name
        shutil.copyfile(self.file, path)
        return self.lib.ingest(path, source or self.file.name)

    def test_exact_content_not_filename(self):
        self.assertEqual(self.copy(), 'added')
        self.assertEqual(self.copy('Pictures/another.jpeg'), 'duplicate')
        item, = self.lib.items()
        self.assertEqual(item['taken'], '2023-07-19T12:35:01')
        self.assertEqual(item['model'], 'test camera')
        self.assertEqual(item['id'], digest(self.file))
        self.assertEqual(self.lib.original(item['id'],'jpg').read_bytes(), self.file.read_bytes())
        self.assertTrue(self.lib.thumb(item['id']).is_file())
        Image.new('RGB',(80,80),'red').save(self.file)
        self.assertEqual(self.copy(),'added')
        self.assertEqual(len(list(self.lib.items())),2)

    def test_private_inputs(self):
        for name in ['hiddenAlbum/a.jpg','DCIM/.thumbs/a.jpg','图片/隐藏相册/1.jpg','../other.jpg','a.cmd']:
            with self.assertRaises(ValueError):
                self.copy(name)
        self.assertEqual(list(self.lib.items()),[])
        with self.assertRaises(ValueError):
            self.lib.original('../invalid','jpg')

    def test_missing_decoder_keeps_raw(self):
        self.copy('IMG_123.dng')
        item, = self.lib.items()
        self.assertTrue(item['noPreview'])
        self.assertEqual(item['kind'],'raw')

    def test_legacy_matches_only_visible_and_keeps_edits(self):
        self.copy()
        key = digest(self.file)
        old = self.root / "old"
        (old / 'data').mkdir(parents=True)
        db = sqlite3.connect(old / 'data/photos.db')
        try:
            db.executescript("""
                CREATE TABLE public_library_v1(sha,star,pin,note,hidden);
                CREATE TABLE features(sha,model,vec);
                CREATE TABLE ocr_text(sha,content);
            """)
            db.execute('INSERT INTO public_library_v1 VALUES(?,1,0,?,1)', (key,'caption'))
            db.commit()
            self.assertEqual(transfer(old,self.lib.root,True)['matched'],0)
            db.execute('UPDATE public_library_v1 SET hidden=0')
            db.commit()
            self.assertEqual(transfer(old,self.lib.root)['matched'],1)
            self.assertNotIn('note',next(self.lib.items()))
            self.assertEqual(transfer(old,self.lib.root,True)['new_marks'],1)
            self.assertEqual(transfer(old,self.lib.root,True)['new_marks'],0)
            self.assertEqual(next(self.lib.items())['note'],'caption')
        finally:
            db.close()

    @unittest.skipUnless(os.name=='nt','Requires Windows Shell')
    def test_windows_shell_roundtrip(self):
        hidden = self.device/'DCIM'/'hiddenAlbum'
        hidden.mkdir()
        Image.new('RGB',(10,10),'blue').save(hidden/'other.jpg')
        roots = [r['id'] for r in events(self.lib,fixture=self.device) if r['event']=='root']
        self.assertEqual(len(roots),1)
        for expected in ['added','duplicate']:
            self.assertEqual([r['event'] for r in events(self.lib,roots,fixture=self.device)],['copy',expected])
        self.assertEqual(len(list(self.lib.items())),1)
        self.assertTrue(self.file.exists())
        self.assertFalse(list(self.lib.stage.iterdir()))
        with self.assertRaises(ValueError):
            list(events(self.lib,['missing'],fixture=self.device))


if __name__=='__main__':
    unittest.main()
