module.exports = async (req, res) => {
  const target = req.query.url;
  if (!target || typeof target !== 'string') {
    res.status(400).send('Fehlende URL');
    return;
  }
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(target) ? target : 'https://' + target);
    if (!/^https?:$/.test(u.protocol)) throw new Error('bad');
  } catch (e) {
    res.status(400).send('Ungültige URL');
    return;
  }
  try {
    const r = await fetch(u.href, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
        'Referer': u.origin + '/',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'cross-site',
        'Upgrade-Insecure-Requests': '1'
      },
      redirect: 'follow',
      compress: true
    });
    if (!r.ok) {
      res.status(r.status).send('Seite konnte nicht geladen werden');
      return;
    }
    const ct = r.headers.get('content-type') || 'text/html';
    if (!/^text\/html/i.test(ct)) {
      const buf = Buffer.from(await r.arrayBuffer());
      res.status(200).setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(buf);
      return;
    }
    let html = await r.text();
    html = html.replace(/<meta[^>]+http-equiv=["']?content-security-policy(-report-only)?["']?[^>]*>/gi, '');
    html = html.replace(/\sintegrity=("([^"]*)"|'([^']*)')/gi, '');
    html = html.replace(/<base[^>]*>/gi, '');
    const baseTag = '<base href="' + u.href.replace(/"/g, '&quot;') + '">';
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head([^>]*)>/i, '<head$1>' + baseTag);
    } else if (/<html[^>]*>/i.test(html)) {
      html = html.replace(/<html([^>]*)>/i, '<html$1><head>' + baseTag + '</head>');
    } else {
      html = baseTag + html;
    }
    const inject = '<script>(function(){var pb=location.origin+"/api/proxy?url=";function nav(h){if(!h||h.indexOf("#")===0)return false;try{var n=new URL(h,document.baseURI);if(n.protocol!=="http:"&&n.protocol!=="https:")return false;location.href=pb+encodeURIComponent(n.href);return true}catch(e){return false}}document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;if(a.target==="_blank"||e.ctrlKey||e.metaKey||e.shiftKey)return;if(nav(a.getAttribute("href"))){e.preventDefault();e.stopPropagation()}},true);document.addEventListener("submit",function(e){var f=e.target;if(!f||!f.tagName||f.tagName!=="FORM")return;var m=(f.method||"get").toLowerCase();if(m!=="get"){e.preventDefault();return}e.preventDefault();try{var n=new URL(f.action||document.baseURI,document.baseURI);new FormData(f).forEach(function(v,k){n.searchParams.set(k,v)});location.href=pb+encodeURIComponent(n.href)}catch(err){}},true);function rep(){try{parent.postMessage({t:"dhb",u:location.href,d:document.title||""},"*")}catch(e){}}rep();setTimeout(rep,1200);window.addEventListener("load",rep)})()</'+'script>';
    html = html.replace(/<\/body>/i, inject + '</body>');
    if (!/<\/body>/i.test(html)) html += inject;
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(html);
  } catch (e) {
    res.status(502).send('Seite konnte nicht geladen werden');
  }
};
