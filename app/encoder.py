import os

class Encoder:
    def __init__(self, MODEL):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=3
        import hashlib,sys
        def digest(path):
            with path.open('rb') as f:
                return hashlib.file_digest(f,'sha256').hexdigest()
        model=next((p for p in [MODEL/'verified.onnx',MODEL/'model_quantized.onnx'] if p.exists() and p.stat().st_size==190842404 and digest(p)=='a2c2849329eafb24100acec5a9421a39f8cb445296444c5c98855b69e5e7a751'),None)
        if not model:raise RuntimeError("模型未下载完整或校验失败")
        providers=['CPUExecutionProvider']
        units=os.getenv('PHOTO_COREML','')
        if sys.platform=='darwin' and units in ('ALL','CPUAndGPU') and 'CoreMLExecutionProvider' in ort.get_available_providers():
            providers.insert(0,('CoreMLExecutionProvider',{'ModelFormat':'MLProgram','MLComputeUnits':units}))
        try:
            self.session=ort.InferenceSession(str(model),opt,providers=providers)
        except Exception:
            if len(providers)==1: raise
            print('Core ML 初始化失败，切换 CPU',flush=True)
            self.session=ort.InferenceSession(str(model),opt,providers=['CPUExecutionProvider'])
        self.options=ort.RunOptions()
        self.options.only_execute_path_to_fetches=True
        self.tok=Tokenizer.from_file(str(MODEL/'tokenizer.json'))
        if not hasattr(self.tok,'encode'):self.tok=self.tok.compile()
        self.keys=[i.name for i in self.session.get_inputs()]
    def encode(self,query=None,path=None):
        import numpy as np
        from PIL import Image
        t=self.tok.encode((query or '照片')[:50])
        args={'input_ids':np.array([t.ids],dtype='int64'),'attention_mask':np.array([t.attention_mask],dtype='int64'),'token_type_ids':np.array([t.type_ids],dtype='int64')}
        x=np.zeros((1,3,224,224),dtype='float32')
        if path:
            with Image.open(path) as im:
                arr=np.asarray(im.convert('RGB').resize((224,224),Image.Resampling.BICUBIC))/255.
            x[0]=((arr-[.48145466,.4578275,.40821073])/[.26862954,.26130258,.27577711]).transpose(2,0,1)
        args['pixel_values']=x
        vector=self.session.run(['image_embeds' if path else 'text_embeds'],{k:args[k] for k in self.keys},self.options)[0][0].astype('float32')
        return vector/max(np.linalg.norm(vector),1e-9)

