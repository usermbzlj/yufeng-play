/* 语音合成线程：引擎是 sherpa-onnx（WASM）。中文两个嗓音各一个模型，英文一个模型里 904 个嗓音；用到哪个才下载哪个。 */
self.Module = { locateFile: (p) => p.replace('sherpa-onnx-wasm-main-tts', 'engine'), print() {}, printErr() {}, onRuntimeInitialized: () => ready() };
let ready;
const up = new Promise((r) => { ready = r; });
importScripts('engine.js');
const V = { noiseScale: 0.6, noiseScaleW: 0.7, lengthScale: 1, dataDir: '' };
const PACKS = {
  m: { files: ['zh-m.onnx', 'zh-tokens.txt', 'zh-lexicon.txt', 'number.fst'], lang: 'zh' },
  f: { files: ['zh-f.onnx', 'zh-tokens.txt', 'zh-lexicon.txt', 'number.fst'], lang: 'zh' },
  en: { files: ['en.onnx', 'en-tokens.txt', 'en-lexicon.txt'], lang: 'en' },
};
const have = new Map(), live = new Map();
const put = (f) => {
  if (!have.has(f)) have.set(f, fetch(f).then(async (r) => { if (!r.ok) throw new Error(f + ' ' + r.status); FS.writeFile('/' + f, new Uint8Array(await r.arrayBuffer())); }));
  return have.get(f);
};
const model = (id) => {
  if (!live.has(id)) live.set(id, (async () => {
    const p = PACKS[id];
    await up; await Promise.all(p.files.map(put));
    const tts = new OfflineTts({
      offlineTtsModelConfig: { offlineTtsVitsModelConfig: { ...V, model: '/' + p.files[0], tokens: '/' + p.files[1], lexicon: '/' + p.files[2] }, numThreads: 1, debug: 0, provider: 'cpu' },
      ruleFsts: p.lang === 'zh' ? '/number.fst' : '', ruleFars: '', maxNumSentences: 1, silenceScale: 0.2,
    }, Module);
    try { FS.unlink('/' + p.files[0]); } catch {}
    return tts;
  })());
  return live.get(id);
};
let chain = Promise.resolve();
self.onmessage = ({ data: q }) => {
  chain = chain.then(async () => {
    try {
      const tts = await model(q.model);
      if (!q.text) return self.postMessage({ id: q.id });
      const a = tts.generate({ text: q.text, sid: q.sid, speed: q.speed });
      self.postMessage({ id: q.id, samples: a.samples, rate: a.sampleRate }, [a.samples.buffer]);
    } catch (e) { self.postMessage({ id: q.id, error: String(e && e.message || e) }); }
  });
};
