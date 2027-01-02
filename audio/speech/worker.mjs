// 语音跑在画面以外。两种语言共用一份 WASM，不要求网页开启跨域隔离。
import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, Math.floor(navigator.hardwareConcurrency / 2))) : 1;
ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;

const read = async name => {
  const r = await fetch(new URL(name, import.meta.url));
  if (!r.ok) throw Error(name + ' ' + r.status);
  return r;
};
const file = async name => (await read(name)).arrayBuffer();
async function words(lang) {
  const bytes = await file(lang + '.dict.gz');
  const data = new Uint8Array(bytes);
  // 有些静态服务器按扩展名自动解压。
  if (data[0] !== 31) return JSON.parse(new TextDecoder().decode(data));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
const packs = new Map();
async function load(lang) {
  if (!packs.has(lang)) packs.set(lang, Promise.all([
    file(lang + '.onnx').then(data => ort.InferenceSession.create(data, {executionProviders:['wasm'], enableCpuMemArena:false})),
    words(lang),
    lang === 'en' ? file('en.styles').then(b => new Float32Array(b)) : null,
  ]).catch(e => { packs.delete(lang); throw e; }));
  return packs.get(lang);
}
const floats = v => new ort.Tensor('float32', Float32Array.of(v), [1]);
const ids = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [a.length]);
const sequence = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1,a.length]);

// 中文保留多音词，如长沙、着陆。声母、韵母和四声之间插入模型要求的空位。
const stops = { '，':1, '。':2, '！':3, '？':4, '：':1, '；':1, ',':1, '.':2, '!':3, '?':4 };
function chinese(text, dict, sid, speed) {
  const x = [0];
  for (let i=0;i<text.length;) {
    const c=text[i];
    if (stops[c]) { x.push(stops[c],0); i++; continue; }
    let n=Math.min(6,text.length-i);
    while (n>1 && !dict[text.slice(i,i+n)]) n--;
    const word=text.slice(i,i+n);
    i+=n;
    for(const phone of dict[word] ?? []) x.push(phone,0);
  }
  if(x.length<4) throw Error('没有能朗读的汉字');
  return {x:sequence(x),x_length:ids([x.length]),noise_scale:floats(.49),length_scale:floats(1/speed),
    noise_scale_w:floats(.46),sid:ids([sid])};
}

// 机场、航司与飞行术语补读音。未知代码逐个拼字母，避免把滑行道或呼号吞掉。
const letters='ˈA bˈi sˈi dˈi ˈi ˈɛf ʤˈi ˈAʧ ˈI ʤˈA kˈA ˈɛl ˈɛm ˈɛn ˈO pˈi kjˈu ˈɑɹ ˈɛs tˈi jˈu vˈi dˈʌbəljˌu ˈɛks wˈI zˈi'.split(' ');
const special={wind:'wˈɪnd', yufeng:'jˈu fˈəŋ',pushback:'pˈʊʃbˌæk',xray:'ˈɛks ɹˌA',kunming:'kˈʊnmˌɪŋ',lijiang:'lˈiʤjˌɑŋ',
 kathmandu:'kˌætmændˈu',lukla:'lˈuklə',pudong:'pˈudˌɔŋ',changsha:'ʧˈɑŋʃˌɑ',zhangjiajie:'ʤˈɑŋ ʤjˈɑ ʤjˈɛ',shuangliu:'ʃwˈɑŋljˌu',
 squawking:'skwˈɔkɪŋ',taxiways:'tˈæksiwˌAz',lineup:'lˈInˌʌp',readback:'ɹˈidbˌæk',toga:'tˈOɡə',wilco:'wˈɪlkO'};
function english(text,[vocab,dict],styles,sid,speed) {
  const phonemes=text.replace(/[a-z']+/g, word => special[word] ?? (word.length===1 && word!=='a' ? letters[word.charCodeAt(0)-97] : dict[word]) ??
    [...word].map(c=>letters[c.charCodeAt(0)-97]).join(' '));
  const tokens=Array.from(phonemes,c=>vocab[c]).filter(n=>n!=null);
  if(!tokens.length || tokens.length>509) throw Error('英文分句长度不合适');
  const offset=(sid*64+Math.min(63,Math.round(tokens.length/8)))*256;
  return {input_ids:sequence([0,...tokens,0]),speed:floats(speed),
    style:new ort.Tensor('float32',styles.subarray(offset,offset+256),[1,256])};
}
self.onmessage=async ({data:{lang,sid,speed,text}})=>{
  try{
    const [engine,dict,styles]=await load(lang);
    const en=lang==='en';
    const inputs=en?english(text,dict,styles,sid,speed):chinese(text,dict,sid,speed);
    const audio=(await engine.run(inputs))[en?'waveform':'y'].data;
    const rate=en?24000:16000;
    // 去掉句首留白，保留弱辅音。按句校平说话声，避免有的席位只剩静噪声。
    let start=0,end=audio.length;
    while(start<end && Math.abs(audio[start])<.006) start++;
    while(end>start && Math.abs(audio[end-1])<.006) end--;
    if(end<=start) throw Error('空白录音');
    const samples=audio.slice(Math.max(0,start-Math.round(rate*.035)),end+Math.round(rate*.085));
    let sum=0,peak=0;
    for(const v of samples){sum+=v*v;peak=Math.max(peak,Math.abs(v));}
    const level=Math.min(.115/Math.sqrt(sum/samples.length),.93/peak,6);
    for(let i=0;i<samples.length;i++) samples[i]*=level*Math.min(1,i/48,(samples.length-1-i)/96);
    self.postMessage({samples,rate},[samples.buffer]);
  }catch(e){self.postMessage({error:String(e),lang,missing:/ 404/.test(String(e))});}
};


