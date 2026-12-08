#!/usr/bin/env python3
"""Stream whatever your Mac is playing into the Singularity wallpaper, cava-style.

    python3 scripts/music_bridge_macos.py   # Ctrl-C to stop; your audio output is put back

How it works: macOS can't record its own output, so while this runs it routes sound through a
multi-output device ("Wallrus Music" = your current output + BlackHole 2ch). You keep hearing
everything; cava listens to BlackHole and its 32 bars are sent to the wallpaper as
`audio` events over the wallrus socket (~30/s). On exit the device is removed and your previous
output restored. Needs: brew install cava blackhole-2ch switchaudio-osx
Note: macOS volume keys don't work on multi-output devices; set the volume before starting.
"""
import json, os, re, signal, socket, subprocess, sys, tempfile, time

CACHE = os.path.expanduser('~/.cache/wallrus')
TAP = os.path.join(CACHE, 'wallrus-audio-tap')
AGG_NAME, AGG_UID = 'Wallrus Music', 'com.wallrus.music'

SWIFT = r'''
import CoreAudio
import Foundation
func prop<T>(_ id: AudioObjectID, _ sel: AudioObjectPropertySelector, _ v: inout T) -> Bool {
  var a = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
  var sz = UInt32(MemoryLayout<T>.size)
  return AudioObjectGetPropertyData(id, &a, 0, nil, &sz, &v) == noErr
}
func devices() -> [(AudioObjectID, String, String)] {
  var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDevices, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
  var sz: UInt32 = 0
  AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &sz)
  var ids = [AudioObjectID](repeating: 0, count: Int(sz) / 4)
  AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, 0, nil, &sz, &ids)
  return ids.map { id in
    var n: CFString = "" as CFString, u: CFString = "" as CFString
    _ = prop(id, kAudioObjectPropertyName, &n); _ = prop(id, kAudioDevicePropertyDeviceUID, &u)
    return (id, n as String, u as String)
  }
}
let args = CommandLine.arguments
let uid = "''' + AGG_UID + r'''"
for d in devices() where d.2 == uid { AudioHardwareDestroyAggregateDevice(d.0) }
if args.count > 2 && args[1] == "create" {
  let devs = devices()
  guard let out = devs.first(where: { $0.1 == args[2] }), let bh = devs.first(where: { $0.1.hasPrefix("BlackHole") }) else {
    print("missing device"); exit(1)
  }
  let desc: [String: Any] = [
    kAudioAggregateDeviceNameKey: "''' + AGG_NAME + r'''", kAudioAggregateDeviceUIDKey: uid,
    kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: out.2], [kAudioSubDeviceUIDKey: bh.2, kAudioSubDeviceDriftCompensationKey: 1]],
    kAudioAggregateDeviceMainSubDeviceKey: out.2, kAudioAggregateDeviceIsStackedKey: 1,
  ]
  var id: AudioObjectID = 0
  let st = AudioHardwareCreateAggregateDevice(desc as CFDictionary, &id)
  print(st == noErr ? "ok" : "error \(st)"); exit(st == noErr ? 0 : 1)
}
'''


def sh(*a):
    return subprocess.run(a, capture_output=True, text=True).stdout.strip()


def tap(*a):
    if not os.path.exists(TAP):
        os.makedirs(CACHE, exist_ok=True)
        src = os.path.join(CACHE, 'wallrus-audio-tap.swift')
        open(src, 'w').write(SWIFT)
        subprocess.run(['swiftc', '-O', src, '-o', TAP], check=True)
    return subprocess.run([TAP, *a], capture_output=True, text=True).stdout.strip()


def sock_path():
    d = os.environ.get('XDG_RUNTIME_DIR')
    return os.path.join(d, 'wallrus.sock') if d else f'/tmp/wallrus-{os.getuid()}.sock'


def send(bars):
    msg = json.dumps({'cmd': 'send_event', 'name': 'audio', 'payload': {'b': bars}}) + '\n'
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
            s.settimeout(0.5)
            s.connect(sock_path())
            s.sendall(msg.encode())
            s.recv(4096)
    except OSError:
        pass  # daemon restarting / scene reloading: just drop the frame


def blackhole_index():
    with tempfile.NamedTemporaryFile('w', suffix='.conf', delete=False) as f:
        f.write('[input]\nmethod = portaudio\nsource = list\n')
    try:
        out = subprocess.run(['cava', '-p', f.name], capture_output=True, text=True, timeout=5).stdout
    except subprocess.TimeoutExpired as e:
        out = (e.stdout or b'').decode() if isinstance(e.stdout, bytes) else (e.stdout or '')
    m = re.search(r'Device #(\d+): BlackHole', out)
    if not m:
        sys.exit('BlackHole not found: brew install blackhole-2ch (then log out/in)')
    return m.group(1)


def main():
    prev = sh('SwitchAudioSource', '-c', '-t', 'output')
    if prev == AGG_NAME:
        prev = 'MacBook Air Speakers'
    if tap('create', prev) != 'ok':
        sys.exit(f'could not create multi-output device for "{prev}"')
    time.sleep(0.5)
    sh('SwitchAudioSource', '-s', AGG_NAME, '-t', 'output')
    print(f'listening: {prev} + BlackHole -> Singularity  (Ctrl-C to stop)')

    conf = tempfile.NamedTemporaryFile('w', suffix='.conf', delete=False)
    conf.write(f'''[general]
bars = 32
framerate = 30
autosens = 1
lower_cutoff_freq = 40
higher_cutoff_freq = 12000
[input]
method = portaudio
source = {blackhole_index()}
[output]
method = raw
raw_target = /dev/stdout
data_format = ascii
ascii_max_range = 1000
channels = mono
mono_option = average
[smoothing]
noise_reduction = 55
''')
    conf.close()
    cava = subprocess.Popen(['cava', '-p', conf.name], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)

    def cleanup(*_):
        cava.terminate()
        sh('SwitchAudioSource', '-s', prev, '-t', 'output')
        tap('destroy')
        send([0] * 32)
        print(f'\nrestored output: {prev}')
        sys.exit(0)

    signal.signal(signal.SIGINT, cleanup)
    signal.signal(signal.SIGTERM, cleanup)
    for line in cava.stdout:
        vals = [int(v) / 1000 for v in line.strip().split(';') if v]
        if len(vals) >= 16:
            send([round(v, 3) for v in vals])
    cleanup()


if __name__ == '__main__':
    main()
