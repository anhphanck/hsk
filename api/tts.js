// Vercel Serverless Function: proxy TTS.
//
// Vì sao cần: một số điện thoại không vào được Google → không tải được audio TTS của
// Google, nên trước đây chỉ nghe được từ tiếng Trung (phát qua Youdao) mà không nghe
// được nghĩa tiếng Việt và câu ví dụ. Server Vercel thì vào được Google, nên nó tải
// audio hộ rồi trả nguyên file cho trình duyệt.
//
//   /api/tts?lang=zh&text=你好      → audio đọc tiếng Trung
//   /api/tts?lang=vi&text=Xin chào  → audio đọc tiếng Việt

const https = require('https');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': UA } }, (r) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => resolve({ status: r.statusCode, type: r.headers['content-type'] || '', buf: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.setTimeout(12000, () => req.destroy(new Error('timeout')));
  });
}

async function tryFetch(url) {
  const { status, type, buf } = await httpsGet(url);
  if (status === 200 && buf.length > 256 && (type.indexOf('audio') !== -1 || type === '')) {
    return { buf: buf, type: type.indexOf('audio') !== -1 ? type : 'audio/mpeg' };
  }
  return null;
}

module.exports = async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    const text = (u.searchParams.get('text') || '').trim();
    let lang = u.searchParams.get('lang') || 'zh';
    if (!text) { res.statusCode = 400; res.end('missing text'); return; }
    if (lang !== 'zh' && lang !== 'vi' && lang !== 'en') lang = 'zh';

    const q = encodeURIComponent(text);
    const candidates = [];
    if (lang === 'vi') {
      candidates.push('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' + q);
      candidates.push('https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=vi&q=' + q);
    } else if (lang === 'en') {
      candidates.push('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=' + q);
      candidates.push('https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=en&q=' + q);
    } else {
      candidates.push('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=' + q);
      candidates.push('https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=zh-CN&q=' + q);
      candidates.push('https://dict.youdao.com/dictvoice?audio=' + q + '&le=zh');
    }

    let audio = null;
    for (let i = 0; i < candidates.length; i++) {
      try { audio = await tryFetch(candidates[i]); } catch (e) { audio = null; }
      if (audio) break;
    }
    if (!audio) { res.statusCode = 502; res.end('tts upstream failed'); return; }

    const buf = audio.buf;
    res.setHeader('Content-Type', audio.type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Accept-Ranges', 'bytes');

    // Hỗ trợ Range (iOS Safari thường gửi Range khi phát audio)
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        const total = buf.length;
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : total - 1;
        if (isNaN(start)) start = 0;
        if (isNaN(end) || end >= total) end = total - 1;
        if (start <= end && start < total) {
          const chunk = buf.slice(start, end + 1);
          res.statusCode = 206;
          res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
          res.setHeader('Content-Length', String(chunk.length));
          res.end(chunk);
          return;
        }
      }
    }

    res.statusCode = 200;
    res.setHeader('Content-Length', String(buf.length));
    res.end(buf);
  } catch (e) {
    res.statusCode = 500;
    res.end('tts error');
  }
};
