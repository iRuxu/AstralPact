"""《长牛慢牛》手机段临时配音。时间零点是手机画面开始。
首选同目录 FLAC，重做音轨时从项目根目录运行本脚本。依赖 FFmpeg、
Python 3.13、numpy、scipy、soundfile、sherpa-onnx 2.0.4。
预先下载并解压到 .kacha/tmp/windsor/sound/
https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2
"""
from pathlib import Path
import subprocess
import numpy as np
import soundfile as sf
import sherpa_onnx as so
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

out = Path(__file__).resolve().parent
temp = Path('.kacha/tmp/windsor/sound')
model = temp / 'kokoro-multi-lang-v1_1'
rate = 48000
t = np.arange(rate*10)/rate
rng = np.random.default_rng(318)
mix = np.zeros((len(t),2))
def sec(x):
    return round(x*rate)

def norm(x):
    return x / np.sqrt(np.mean(x**2))

def band(x, low, high):
    return sosfilt(butter(2, (low,high), 'bandpass', fs=rate, output='sos'), x, axis=0)

def ramp(*points):
    return np.interp(t, *zip(*points))

def pan(x, pos):
    return np.column_stack((x*np.sqrt(1-pos),x*np.sqrt(1+pos)))

def put(dst, x, at, fade=0.008):
    offset = sec(at)
    length = min(len(dst)-offset,len(x))
    env = np.minimum(np.arange(length), np.arange(length)[::-1])
    env = np.minimum(env/sec(fade),1)
    dst[offset:offset+length] += x[:length]*(env if x.ndim==1 else env[:,None])

def space(x, decay, level):
    # 立体声早期反射和街廓混响
    z = np.zeros_like(x)
    u = np.arange(sec(decay))/rate
    for ch in range(2):
        ir = band(rng.normal(size=len(u)),220,4300)
        ir *= np.exp(-6*u/decay) * np.clip((u-.019)/.008,0,1)
        ir /= np.linalg.norm(ir)
        z[:,ch] = x[:,ch]+level*fftconvolve(x[:,ch],ir)[:len(x)]
    return z

kokoro = so.OfflineTtsKokoroModelConfig(
    model=str(model/'model.onnx'), voices=str(model/'voices.bin'),
    tokens=str(model/'tokens.txt'), lexicon=str(model/'lexicon-zh.txt'),
    data_dir=str(model/'espeak-ng-data'), lang='zh')
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=kokoro,num_threads=3)))

def speak(sid, words, speed):
    speech = tts.generate(words,sid=sid,speed=speed)
    assert speech.sample_rate == 24000
    return resample_poly(np.asarray(speech.samples),2,1)

# 温莎原对白「我们要实现长牛、慢牛！」。用“常”锁定长的 cháng 读音。
raw = speak(92,'我们要实现，常牛，慢牛！',.85)  # zm_069
assert abs(len(raw)/rate-4.037)<.04
dry = np.zeros_like(t)
for start,end,offset in [(0,1.8,.30),(2.04,2.96,.08),(2.97,3.70,.50)]:
    put(dry,raw[sec(start):sec(end)], start+offset, .018)
# 压住高峰，短反射保留录音现场。第二遍稍偏右，随镜头后撤逐渐削去高频。
dry = band(dry,100,10200)
dry += .28*band(dry,1200,3900)
dry = np.tanh(5.2*dry)
phone = band(dry,212,6900) + .19*band(dry,110,5600)
phone += .079*np.roll(phone,sec(.011))+.061*np.roll(phone,sec(.024))
phone = norm(phone[:sec(4.55)])*.134
voice = np.zeros_like(mix)
put(voice,pan(phone,0),0)
replay = np.zeros_like(t)
put(replay,phone,4.65)
fade = ramp((4.85,.78),(5.55,.69),(6.92,.61),(7.07,.51),(7.95,.41),(8.9,.24))
depth = ramp((5,0),(7,.33),(8.75,.88))
replay = ((1-depth)*replay+depth*band(replay,360,3300))*fade
voice += pan(replay,.145)
mix += space(voice,.355,.119)

# 人群配声只作碎语。对白取自下一场，切成半秒左右的短音节重叠，避免提前播出完整台词。
crowd = np.zeros_like(mix)
for i,(sid,words) in enumerate([(8,'听说了吗，最近光之星契'),(22,'没钱你买，又涨了'),
                              (65,'又涨了，最近光之星契'),(78,'听说了吗，没钱你买'),
                              (45,'又涨了，听说了吗'),(98,'最近光之星契，又涨了')]):
    a = norm(band(speak(sid,words,1.05),260,3650))
    for j in range(27):
        k = rng.integers(0,len(a)-sec(.58))
        x = a[k:k+sec(rng.uniform(.29,.58))]
        put(crowd,pan(x,rng.uniform(-.9,.9)),rng.uniform(0,9.89),.088)
crowd = norm(space(crowd,.86,.87))
mix += crowd*ramp((0,.0006),(3.9,.0012),(4.83,.0046),(5.27,.0085),(6.88,.011),
                  (7.34,.013),(8.32,.017),(9.25,.028),(10,.026))[:,None]

# 街底、缓慢驶过的车、换手时的轻擦声
street = np.zeros_like(mix)
for ch in range(2):
    street[:,ch] += norm(band(rng.normal(size=len(t)),48,328))*.82
    street[:,ch] += norm(band(rng.normal(size=len(t)),380,3800))*.4
street += pan(norm(band(rng.normal(size=len(t)),45,165)),0)
distance = np.sqrt((t-5.55)**2+.61)
tires = norm(band(rng.normal(size=len(t)),540,2450))
tires += .77*np.sin(2*np.pi*115*(t-.039*distance))
street += pan(tires/distance, .83*(t-5.55)/distance)
mix += street*ramp((0,.0017),(4.31,.0023),(5.11,.008),(6.4,.007),(8,.006),(10,.009))[:,None]
for start,pos,vol in [(4.88,-.4,.011),(5.26,.3,.006),(6.935,.25,.013)]:
    rustle = norm(band(rng.normal(size=sec(.26)),190,1200))
    rustle *= np.exp(-np.arange(len(rustle))/sec(.072))
    put(mix,pan(rustle,pos)*vol,start,.047)

# 第二集第3场的脚步和车流，无对白片段
path = Path('dist/storyboard/002-第二集-光之王/003-交易所与城市街巷·日至数日后/001上涨.mp4')
if path.exists():
    pcm = subprocess.check_output(['ffmpeg','-v','error','-ss','7.22','-i',str(path),
          '-vn','-t','2.78','-ac','2','-ar',str(rate),'-f','f32le','-'])
    steps = np.frombuffer(pcm,dtype='<f4').reshape(-1,2)
    put(mix,norm(band(steps,65,8300))*.016,7.14,.15)

mix *= ramp((0,0),(.118,1),(9.87,1),(10,0))[:,None]
mix = .91*np.tanh(1.25*mix)
mix = (np.floor(mix * 2**23).astype(np.int32) << 8)
sf.write(temp.parent/'mix.wav',mix,rate,subtype='PCM_24')
sf.write(out/'温莎的短视频-临时配音.flac',mix,rate,subtype='PCM_24')
