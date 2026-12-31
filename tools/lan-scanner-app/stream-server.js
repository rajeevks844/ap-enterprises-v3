/* A.P. Enterprises — Local Loopback Live RTSP Stream Bridge (FFmpeg + GStreamer + VLC + ODM)
 * Transcodes RTSP (H.264 / H.265 / MJPEG) -> low-latency MJPEG over 127.0.0.1 with per-session token.
 * Supports bundled ffmpeg-static (zero manual setup!) plus system FFmpeg, GStreamer, FFplay, VLC & ODM.
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');

const MAX_STREAMS = 4;
const streams = new Map(); // id -> { proc, token, resSet, engine, rtspUrl, startedAt }
let server = null;
let serverPort = 0;

function findOnPath(bin) {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(cmd, [bin], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] });
    const first = String(out || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    return first && fs.existsSync(first) ? first : '';
  } catch {
    return '';
  }
}

function findFirstExisting(candidates) {
  for (const c of candidates) {
    if (!c) continue;
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return '';
}

function getBundledFfmpeg() {
  try {
    const raw = require('ffmpeg-static');
    if (!raw) return '';
    // Inside packaged Electron ASAR, executable sits in app.asar.unpacked
    const unpacked = String(raw).replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) return unpacked;
    if (fs.existsSync(raw)) return raw;
  } catch {}
  return '';
}

function detectEngines() {
  const win = process.platform === 'win32';
  const ffmpeg = getBundledFfmpeg()
    || findOnPath(win ? 'ffmpeg.exe' : 'ffmpeg')
    || findFirstExisting([
      'C:\\ffmpeg\\bin\\ffmpeg.exe',
      'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
      '/usr/bin/ffmpeg',
      '/usr/local/bin/ffmpeg',
      '/opt/homebrew/bin/ffmpeg'
    ]);
  const gstreamer = findOnPath(win ? 'gst-launch-1.0.exe' : 'gst-launch-1.0')
    || findFirstExisting([
      'C:\\gstreamer\\1.0\\msvc_x86_64\\bin\\gst-launch-1.0.exe',
      'C:\\gstreamer\\1.0\\mingw_x86_64\\bin\\gst-launch-1.0.exe',
      '/usr/bin/gst-launch-1.0',
      '/opt/homebrew/bin/gst-launch-1.0'
    ]);
  const ffplay = findOnPath(win ? 'ffplay.exe' : 'ffplay')
    || (ffmpeg ? path.join(path.dirname(ffmpeg), win ? 'ffplay.exe' : 'ffplay') : '');
  const vlc = findOnPath(win ? 'vlc.exe' : 'vlc')
    || findFirstExisting([
      'C:\\Program Files\\VideoLAN\\VLC\\vlc.exe',
      'C:\\Program Files (x86)\\VideoLAN\\VLC\\vlc.exe',
      '/Applications/VLC.app/Contents/MacOS/VLC',
      '/usr/bin/vlc'
    ]);
  const mpv = findOnPath(win ? 'mpv.exe' : 'mpv')
    || findFirstExisting([
      'C:\\Program Files\\mpv\\mpv.exe',
      'C:\\mpv\\mpv.exe',
      '/usr/bin/mpv',
      '/opt/homebrew/bin/mpv'
    ]);
  const go2rtc = findOnPath(win ? 'go2rtc.exe' : 'go2rtc')
    || findFirstExisting([
      'C:\\go2rtc\\go2rtc.exe',
      '/usr/local/bin/go2rtc',
      '/usr/bin/go2rtc'
    ]);
  const odm = findFirstExisting([
    'C:\\Program Files (x86)\\Synesis\\ONVIF Device Manager\\odm.exe',
    'C:\\Program Files\\Synesis\\ONVIF Device Manager\\odm.exe',
    'C:\\Program Files (x86)\\ONVIF Device Manager\\odm.exe',
    'C:\\Program Files\\ONVIF Device Manager\\odm.exe'
  ]);

  return {
    ffmpeg: ffmpeg && fs.existsSync(ffmpeg) ? ffmpeg : '',
    gstreamer: gstreamer && fs.existsSync(gstreamer) ? gstreamer : '',
    ffplay: ffplay && fs.existsSync(ffplay) ? ffplay : '',
    vlc: vlc && fs.existsSync(vlc) ? vlc : '',
    mpv: mpv && fs.existsSync(mpv) ? mpv : '',
    go2rtc: go2rtc && fs.existsSync(go2rtc) ? go2rtc : '',
    odm: odm && fs.existsSync(odm) ? odm : ''
  };
}

function validateRtspUrl(raw) {
  const s = String(raw || '').trim();
  if (!/^rtsps?:\/\/.+/i.test(s)) throw new Error('Invalid RTSP URL (must start with rtsp:// or rtsps://)');
  const u = new URL(s);
  const h = u.hostname.toLowerCase();
  if (h === 'metadata.google.internal' || h.startsWith('169.254.')) {
    throw new Error('Blocked stream host');
  }
  return s;
}

function buildCommands(rtspUrl) {
  const safe = String(rtspUrl || '').trim();
  const q = `"${safe.replace(/"/g, '')}"`;
  return {
    vlc: `vlc ${q} --rtsp-tcp`,
    mpv: `mpv --rtsp-transport=tcp --profile=low-latency --untimed ${q}`,
    ffplay: `ffplay -rtsp_transport tcp -fflags nobuffer -flags low_delay ${q}`,
    ffmpeg: `ffmpeg -rtsp_transport tcp -i ${q} -f mjpeg -q:v 5 -r 15 http://127.0.0.1:8090/stream.mjpg`,
    gstreamer: `gst-launch-1.0 rtspsrc location=${q} protocols=tcp latency=100 ! decodebin ! videoconvert ! autovideosink sync=false`,
    hls: `ffmpeg -rtsp_transport tcp -i ${q} -c:v copy -f hls -hls_time 1 -hls_list_size 3 -hls_flags delete_segments live.m3u8`,
    go2rtc: `go2rtc -config "{streams: {cam: ${safe}}}"`
  };
}

function ensureServer() {
  if (server && serverPort) return Promise.resolve(serverPort);
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url || '/', `http://127.0.0.1:${serverPort}`);
        if (u.pathname !== '/stream') {
          res.statusCode = 404;
          return res.end('not found');
        }
        const id = u.searchParams.get('id') || '';
        const token = u.searchParams.get('token') || '';
        const entry = streams.get(id);
        if (!entry || !token || token.length !== entry.token.length ||
          !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(entry.token))) {
          res.statusCode = 403;
          return res.end('forbidden');
        }
        res.writeHead(200, {
          'Content-Type': 'multipart/x-mixed-replace; boundary=apframe',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          Pragma: 'no-cache',
          Connection: 'close',
          'X-Content-Type-Options': 'nosniff'
        });
        entry.resSet.add(res);
        req.on('close', () => {
          entry.resSet.delete(res);
        });
      } catch {
        res.statusCode = 400;
        res.end('bad request');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      serverPort = server.address().port;
      resolve(serverPort);
    });
  });
}

function broadcastJpegFrame(entry, jpegBuf) {
  if (!entry.resSet.size) return;
  const header = Buffer.from(
    `--apframe\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpegBuf.length}\r\n\r\n`
  );
  const tail = Buffer.from('\r\n');
  for (const res of entry.resSet) {
    try {
      res.write(header);
      res.write(jpegBuf);
      res.write(tail);
    } catch {
      entry.resSet.delete(res);
    }
  }
}

function stopStream(id) {
  const entry = streams.get(id);
  if (!entry) return false;
  streams.delete(id);
  try { entry.proc.kill('SIGKILL'); } catch {}
  for (const res of entry.resSet) {
    try { res.end(); } catch {}
  }
  entry.resSet.clear();
  return true;
}

function stopAllStreams() {
  for (const id of [...streams.keys()]) stopStream(id);
  if (server) {
    try { server.close(); } catch {}
    server = null;
    serverPort = 0;
  }
}

async function startStream({ rtspUrl, engine = 'ffmpeg', quality = 'auto' } = {}) {
  const cleanUrl = validateRtspUrl(rtspUrl);
  const eng = detectEngines();
  const useEngine = (engine === 'gstreamer' && eng.gstreamer)
    ? 'gstreamer'
    : (eng.ffmpeg ? 'ffmpeg' : (eng.gstreamer ? 'gstreamer' : ''));

  if (!useEngine) {
    return {
      ok: false,
      error: 'Neither FFmpeg nor GStreamer binary was found on this device. Install FFmpeg or VLC, or copy the RTSP command below.',
      engines: eng,
      commands: buildCommands(cleanUrl)
    };
  }

  // Keep max concurrent streams bounded to prevent CPU/RAM overload
  if (streams.size >= MAX_STREAMS) {
    const oldest = streams.keys().next().value;
    if (oldest) stopStream(oldest);
  }

  const port = await ensureServer();
  const id = crypto.randomBytes(8).toString('hex');
  const token = crypto.randomBytes(16).toString('hex');

  const q = String(quality || 'auto').toLowerCase();
  const vf = q === 'sd' ? 'scale=640:-2'
    : q === 'hd' ? 'scale=1280:-2'
    : 'scale=min(1280\\,iw):-2';
  const fps = q === 'sd' ? '10' : q === 'hd' ? '15' : '12';
  const qv = q === 'sd' ? '8' : '5';

  let proc;
  let lastErr = '';
  let detectedRes = '';
  let detectedCodec = '';
  if (useEngine === 'ffmpeg') {
    proc = spawn(eng.ffmpeg, [
      '-hide_banner',
      '-loglevel', 'info',
      '-rtsp_transport', 'tcp',
      '-fflags', 'nobuffer',
      '-flags', 'low_delay',
      '-analyzeduration', '1500000',
      '-probesize', '1500000',
      '-i', cleanUrl,
      '-vf', vf,
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-q:v', qv,
      '-r', fps,
      'pipe:1'
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
  } else {
    proc = spawn(eng.gstreamer, [
      '-q',
      'rtspsrc', `location=${cleanUrl}`, 'protocols=tcp', 'latency=100',
      '!', 'decodebin',
      '!', 'videoconvert',
      '!', 'videorate',
      '!', `video/x-raw,framerate=${fps}/1`,
      '!', 'jpegenc', 'quality=75',
      '!', 'fdsink', 'fd=1'
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
  }

  const entry = { proc, token, resSet: new Set(), engine: useEngine, quality: q, startedAt: Date.now() };
  streams.set(id, entry);

  // Parse concatenated JPEG stream (SOI 0xFF 0xD8 .. EOI 0xFF 0xD9)
  let buf = Buffer.alloc(0);
  const SOI = Buffer.from([0xff, 0xd8]);
  const EOI = Buffer.from([0xff, 0xd9]);
  proc.stdout.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (buf.length > 4 * 1024 * 1024) buf = buf.subarray(buf.length - 512 * 1024);
    while (true) {
      const start = buf.indexOf(SOI);
      if (start < 0) { buf = Buffer.alloc(0); break; }
      const end = buf.indexOf(EOI, start + 2);
      if (end < 0) { if (start > 0) buf = buf.subarray(start); break; }
      const frame = buf.subarray(start, end + 2);
      buf = buf.subarray(end + 2);
      broadcastJpegFrame(entry, frame);
    }
  });
  proc.stderr.on('data', (c) => {
    const s = c.toString('utf8');
    lastErr = (lastErr + s).slice(-1200);
    const rm = lastErr.match(/Video:\s*([a-z0-9_]+)[^,\n]*,[^,\n]*,\s*(\d{2,5}x\d{2,5})/i);
    if (rm) { detectedCodec = rm[1].toUpperCase(); detectedRes = rm[2]; }
  });
  proc.on('exit', () => {
    stopStream(id);
  });

  await new Promise((r) => setTimeout(r, 650));
  if (!streams.has(id)) {
    return {
      ok: false,
      error: lastErr.trim().split(/\r?\n/).slice(-3).join(' ') || `${useEngine} exited immediately (check RTSP URL, camera IP, username & password).`,
      engine: useEngine,
      commands: buildCommands(cleanUrl)
    };
  }

  return {
    ok: true,
    streamId: id,
    streamUrl: `http://127.0.0.1:${port}/stream?id=${id}&token=${token}`,
    engine: useEngine,
    quality: q,
    resolution: detectedRes,
    codec: detectedCodec,
    binary: eng[useEngine],
    commands: buildCommands(cleanUrl)
  };
}

// ── FFprobe / FFmpeg Stream Metadata Probe (Resolution, Codec, FPS) ──
function probeStream(rtspUrl, timeoutMs = 6000) {
  return new Promise((resolve) => {
    let cleanUrl;
    try { cleanUrl = validateRtspUrl(rtspUrl); } catch (e) { return resolve({ ok: false, error: e.message }); }
    const eng = detectEngines();
    if (!eng.ffmpeg) return resolve({ ok: false, error: 'FFmpeg binary not available for probe.' });
    const t0 = Date.now();
    let stderr = '';
    const proc = spawn(eng.ffmpeg, [
      '-hide_banner',
      '-rtsp_transport', 'tcp',
      '-analyzeduration', '2500000',
      '-probesize', '2500000',
      '-i', cleanUrl,
      '-t', '1',
      '-f', 'null',
      '-'
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    const timer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} }, timeoutMs);
    proc.stderr.on('data', (c) => { stderr = (stderr + c.toString('utf8')).slice(-4000); });
    proc.on('close', () => {
      clearTimeout(timer);
      const vm = stderr.match(/Video:\s*([a-z0-9_]+)([^\n]*)/i);
      const resM = vm ? vm[2].match(/(\d{3,5}x\d{3,5})/) : null;
      const fpsM = vm ? vm[2].match(/(\d+(?:\.\d+)?)\s*(?:fps|tbr)/i) : null;
      const ok = Boolean(vm && resM);
      resolve({
        ok,
        codec: vm ? vm[1].toUpperCase() : '',
        resolution: resM ? resM[1] : '',
        fps: fpsM ? `${fpsM[1]} fps` : '',
        latencyMs: Date.now() - t0,
        error: ok ? '' : (stderr.trim().split(/\r?\n/).slice(-2).join(' ') || 'No video stream detected')
      });
    });
    proc.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: e.message }); });
  });
}

// ── Local NVR Recorder (records RTSP channels directly to laptop MP4) ──
const recordings = new Map(); // id -> { id, proc, filePath, label, rtspUrl, channel, startedAt }
const MAX_RECORDINGS = 8;

function getDefaultRecDir() {
  const os = require('node:os');
  const dir = path.join(os.homedir(), 'Videos', 'AP-NVR-Recordings');
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}

function startRecording({ rtspUrl, channel = 1, label = '', outDir = '', quality = 'auto' } = {}) {
  const cleanUrl = validateRtspUrl(rtspUrl);
  const eng = detectEngines();
  if (!eng.ffmpeg) return { ok: false, error: 'FFmpeg binary not available for recording.' };
  if (recordings.size >= MAX_RECORDINGS) {
    return { ok: false, error: `Maximum ${MAX_RECORDINGS} simultaneous NVR recordings reached.` };
  }
  const dir = outDir && fs.existsSync(outDir) ? outDir : getDefaultRecDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeCh = String(channel || 1).replace(/[^0-9]/g, '') || '1';
  const safeLbl = String(label || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const q = String(quality || 'auto').toLowerCase();
  const fileName = `AP-CH${safeCh}${safeLbl ? '-' + safeLbl : ''}${q !== 'auto' ? '-' + q.toUpperCase() : ''}-${stamp}.mp4`;
  const filePath = path.join(dir, fileName);
  const id = crypto.randomBytes(6).toString('hex');

  const encodeArgs = q === 'sd'
    ? ['-vf', 'scale=640:-2', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28']
    : q === 'hd'
      ? ['-vf', 'scale=1280:-2', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23']
      : ['-c:v', 'copy'];

  const proc = spawn(eng.ffmpeg, [
    '-hide_banner',
    '-loglevel', 'error',
    '-rtsp_transport', 'tcp',
    '-i', cleanUrl,
    ...encodeArgs,
    '-an',
    '-movflags', '+frag_keyframe+empty_moov+default_base_moof',
    '-y',
    filePath
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const startedAtMs = Date.now();
  const rec = { id, proc, filePath, fileName, channel: Number(safeCh), label: safeLbl || `CH ${safeCh}`, quality: q, startedAt: new Date(startedAtMs).toISOString(), startedAtMs };
  recordings.set(id, rec);
  let lastErr = '';
  proc.stderr.on('data', (c) => { lastErr = (lastErr + c.toString('utf8')).slice(-400); });
  proc.on('exit', () => {
    recordings.delete(id);
  });

  return { ok: true, id, filePath, fileName, dir, quality: q, startedAt: rec.startedAt, startedAtMs, channel: rec.channel, label: rec.label, lastErr };
}

function stopRecording(id) {
  const rec = recordings.get(id);
  if (!rec) return { ok: false, error: 'Recording not found' };
  recordings.delete(id);
  try { rec.proc.kill('SIGTERM'); } catch {}
  return { ok: true, id, filePath: rec.filePath, durationSec: Math.max(0, Math.round((Date.now() - rec.startedAtMs) / 1000)) };
}

function stopAllRecordings() {
  for (const id of [...recordings.keys()]) stopRecording(id);
}

function listActiveRecordings() {
  return [...recordings.values()].map((r) => {
    let bytes = 0;
    try { bytes = fs.statSync(r.filePath).size; } catch {}
    return {
      id: r.id, fileName: r.fileName, filePath: r.filePath,
      channel: r.channel, label: r.label, quality: r.quality || 'auto',
      startedAt: r.startedAt, startedAtMs: r.startedAtMs,
      durationSec: Math.max(0, Math.round((Date.now() - r.startedAtMs) / 1000)),
      bytes
    };
  });
}

function listRecordings(outDir = '') {
  const dir = outDir && fs.existsSync(outDir) ? outDir : getDefaultRecDir();
  try {
    return {
      ok: true,
      dir,
      active: listActiveRecordings(),
      files: fs.readdirSync(dir)
        .filter((f) => /\.(mp4|mkv|ts)$/i.test(f))
        .map((f) => {
          const fp = path.join(dir, f);
          const st = fs.statSync(fp);
          return { fileName: f, filePath: fp, bytes: st.size, mtime: st.mtime.toISOString() };
        })
        .sort((a, b) => b.mtime.localeCompare(a.mtime))
    };
  } catch (e) {
    return { ok: false, dir, active: listActiveRecordings(), files: [], error: e.message };
  }
}

function deleteRecordingFile(filePath, outDir = '') {
  const dir = path.resolve(outDir && fs.existsSync(outDir) ? outDir : getDefaultRecDir());
  const target = path.resolve(String(filePath || ''));
  if (!target.startsWith(dir + path.sep)) return { ok: false, error: 'Invalid path' };
  try { fs.unlinkSync(target); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
}

// ── Cross-Platform Ping Tool ──
function pingHost(hostRaw, count = 4) {
  return new Promise((resolve) => {
    const host = String(hostRaw || '').trim();
    if (!host || !/^[a-z0-9.\-:]+$/i.test(host) || host.toLowerCase().includes('metadata.google')) {
      return resolve({ ok: false, host, alive: false, lossPct: 100, avgMs: null, error: 'Invalid host' });
    }
    const n = String(Math.max(1, Math.min(8, Number(count) || 4)));
    const args = process.platform === 'win32' ? ['-n', n, '-w', '1000', host] : ['-c', n, '-W', '1', host];
    const { execFile } = require('node:child_process');
    execFile('ping', args, { timeout: 9000 }, (err, stdout, stderr) => {
      const out = String(stdout || '') + String(stderr || '');
      const lossM = out.match(/(\d+(?:\.\d+)?)\s*%\s*(?:packet\s*)?loss/i);
      const lossPct = lossM ? Number(lossM[1]) : (err ? 100 : 0);
      const avgWin = out.match(/Average\s*=\s*(\d+)\s*ms/i);
      const avgUnix = out.match(/=\s*[\d.]+\/([\d.]+)\//);
      const avgMs = avgWin ? Number(avgWin[1]) : (avgUnix ? Number(avgUnix[1]) : null);
      const alive = !err && lossPct < 100;
      resolve({ ok: true, host, alive, lossPct, avgMs, output: out.trim().slice(0, 600) });
    });
  });
}

function launchExternalPlayer({ player, rtspUrl } = {}) {
  const eng = detectEngines();
  if (player === 'odm') {
    if (!eng.odm) return { ok: false, error: 'ONVIF Device Manager (ODM) is not installed on this PC. Download it from SourceForge (Synesis ODM).' };
    spawn(eng.odm, [], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, launched: eng.odm };
  }
  const cleanUrl = validateRtspUrl(rtspUrl);
  if (player === 'vlc') {
    if (!eng.vlc) return { ok: false, error: 'VLC is not installed on this PC. Copy the RTSP URL and open in VLC Media Player.' };
    spawn(eng.vlc, [cleanUrl, '--rtsp-tcp'], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, launched: eng.vlc };
  }
  if (player === 'mpv') {
    if (!eng.mpv) return { ok: false, error: 'MPV is not installed on this PC. Install mpv or use built-in FFmpeg live stream!' };
    spawn(eng.mpv, ['--rtsp-transport=tcp', '--profile=low-latency', '--untimed', cleanUrl], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, launched: eng.mpv };
  }
  if (player === 'ffplay') {
    if (!eng.ffplay) return { ok: false, error: 'FFplay is not installed on this PC. Use the built-in FFmpeg live stream instead!' };
    spawn(eng.ffplay, ['-rtsp_transport', 'tcp', '-fflags', 'nobuffer', '-flags', 'low_delay', cleanUrl], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, launched: eng.ffplay };
  }
  if (player === 'gstreamer') {
    if (!eng.gstreamer) return { ok: false, error: 'GStreamer (gst-launch-1.0) is not installed on this PC.' };
    spawn(eng.gstreamer, ['rtspsrc', `location=${cleanUrl}`, 'protocols=tcp', 'latency=100', '!', 'decodebin', '!', 'videoconvert', '!', 'autovideosink', 'sync=false'], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, launched: eng.gstreamer };
  }
  return { ok: false, error: 'Unknown player' };
}

module.exports = {
  detectEngines,
  buildCommands,
  startStream,
  stopStream,
  stopAllStreams,
  probeStream,
  getDefaultRecDir,
  startRecording,
  stopRecording,
  stopAllRecordings,
  listActiveRecordings,
  listRecordings,
  deleteRecordingFile,
  pingHost,
  launchExternalPlayer
};
