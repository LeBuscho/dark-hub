const ADS=['doubleclick.net','googlesyndication.com','googleadservices.com','adsbygoogle','/pagead/','amazon-adsystem.com','adnxs.com','taboola.com','outbrain.com','criteo.net','criteo.com','rubiconproject.com','pubmatic.com','casalemedia.com','adform.net','smartadserver.com','media.net','sharethrough.com','teads.tv','moatads.com','adsrvr.org','33across.com','adroll.com','yieldmo.com','lijit.com','sovrn.com','gumgum.com','districtm.io','servedbyadbutler.com','zedo.com','advertising.com','openx.net','1rx.io','360yield.com','emxdgt.com','triplelift.com','inmobi.com','spotxchange.com','springserve.com','aniview.com','betweendigital.com','stickyadstv.com','zergnet.com','plista.com','revcontent.com','mgid.com','adskeeper','ligatus','adition','xaxis'];
const TRACK=['google-analytics.com','googletagmanager.com','analytics.google','facebook.com/tr','hotjar.com','clarity.ms','mixpanel.com','segment.com','segment.io','amplitude.com','fullstory.com','mouseflow','luckyorange','quantserve.com','scorecardresearch.com','chartbeat','parsely','newrelic.com','nr-data.net','snowplow','statcounter','mc.yandex','plausible.io'];
const PIXEL='R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const GT='window.googletag=window.googletag||{cmd:[],pubads:function(){return{addEventListener:function(){},refresh:function(){},getSlots:function(){return[]},setTargeting:function(){}}},defineSlot:function(){return{addService:function(){return this}}},defineOutOfPageSlot:function(){return{addService:function(){return this}}},enableServices:function(){},sizeMapping:function(){return{addSize:function(){return this}}},display:function(){}};';
const CSS='.adsbygoogle,ins.adsbygoogle,[id^="google_ads"],[id^="div-gpt-ad"],.ad-container,.ad-slot,.ad-wrapper,.ad-banner,.advertisement,.adsbox,[class*="advert-"],[class*="advert_"],[id*="banner-ad"],.taboola,.OUTBRAIN,[id^="taboola"],.trc_related_container,#onetrust-banner-sdk,.fc-consent-root,#CybotCookiebotDialog,.qc-cmp2-container,#didomi-host,.cmp-container,[id^="sp_message_container"],.cc-window,.cookie-banner,.gdpr-banner{display:none!important}';
const attrSrc=/<[a-z]+\b[^>]*?\b(?:src|data-src)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i;
module.exports = async (req, res) => {
  const target = req.query.url;
  const ab = req.query.ab !== '0';
  const tr = ab && req.query.tr !== '0';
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
  const hits = raw => {
    let abs;
    try {
      abs = new URL(raw, u.href);
    } catch (e) {
      return 0;
    }
    const hay = (abs.hostname + abs.pathname).toLowerCase();
    if (ADS.some(t => hay.includes(t))) return 1;
    if (tr && TRACK.some(t => hay.includes(t))) return 2;
    return 0;
  };
  const dest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
  const mark = hits(u.href);
  if (mark && (dest === 'script' || dest === 'image' || dest === 'style' || dest === 'font')) {
    if (dest === 'script') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send('window.__dhbBlocked=1;');
      return;
    }
    if (dest === 'image') {
      res.setHeader('Content-Type', 'image/gif');
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.send(Buffer.from(PIXEL, 'base64'));
      return;
    }
    if (dest === 'style') {
      res.setHeader('Content-Type', 'text/css; charset=utf-8');
      res.send('');
      return;
    }
    res.status(204).end();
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
    let n = 0;
    html = html.replace(/<meta[^>]+http-equiv=["']?content-security-policy(-report-only)?["']?[^>]*>/gi, '');
    html = html.replace(/\sintegrity=("([^"]*)"|'([^']*)')/gi, '');
    html = html.replace(/<base[^>]*>/gi, '');
    if (ab) {
      html = html.replace(/<link\b[^>]*rel=["']?(preconnect|dns-prefetch)["']?[^>]*>/gi, m => {
        const s = attrSrc.exec(m);
        if (!s) return m;
        return hits(s[1].replace(/^["']|["']$/g, '')) ? '' : m;
      });
      html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, at) => {
        const s = attrSrc.exec(m);
        if (!s) return m;
        const raw = s[1].replace(/^["']|["']$/g, '');
        if (!hits(raw)) return m;
        n++;
        if (/adsbygoogle/i.test(raw)) return '<script>window.adsbygoogle=window.adsbygoogle||{push:function(){}}</' + 'script>';
        if (/googletag/i.test(raw)) return '<script>' + GT + '</' + 'script>';
        return '';
      });
      html = html.replace(/<iframe\b([^>]*)>([\s\S]*?)<\/iframe>/gi, (m, at) => {
        const s = attrSrc.exec(m);
        const raw = s ? s[1].replace(/^["']|["']$/g, '') : '';
        if (!raw || !hits(raw)) return m;
        n++;
        return '<div class="dh-ab"></div>';
      });
      html = html.replace(/<img\b([^>]*)>/gi, m => {
        const s = attrSrc.exec(m);
        if (!s) return m;
        const raw = s[1].replace(/^["']|["']$/g, '');
        if (!hits(raw)) return m;
        n++;
        return m.replace(s[1], 'data:image/gif;base64,' + PIXEL);
      });
    }
    const baseTag = '<base href="' + u.href.replace(/"/g, '&quot;') + '">';
    const styleTag = ab ? '<style id="dhb-ab">' + CSS + '</style>' : '';
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head([^>]*)>/i, '<head$1>' + baseTag + styleTag);
    } else if (/<html[^>]*>/i.test(html)) {
      html = html.replace(/<html([^>]*)>/i, '<html$1><head>' + baseTag + styleTag + '</head>');
    } else {
      html = baseTag + styleTag + html;
    }
    const flags = (ab ? '&ab=1' : '&ab=0') + (tr ? '&tr=1' : '&tr=0');
    const inject = '<script>(function(){var pb=location.origin+"/api/proxy?url=";var fl="' + flags + '";function nav(h){if(!h||h.indexOf("#")===0)return false;try{var n=new URL(h,document.baseURI);if(n.protocol!=="http:"&&n.protocol!=="https:")return false;location.href=pb+encodeURIComponent(n.href)+fl;return true}catch(e){return false}}document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;if(a.target==="_blank"||e.ctrlKey||e.metaKey||e.shiftKey)return;if(nav(a.getAttribute("href"))){e.preventDefault();e.stopPropagation()}},true);document.addEventListener("submit",function(e){var f=e.target;if(!f||!f.tagName||f.tagName!=="FORM")return;var m=(f.method||"get").toLowerCase();if(m!=="get"){e.preventDefault();return}e.preventDefault();try{var n=new URL(f.action||document.baseURI,document.baseURI);new FormData(f).forEach(function(v,k){n.searchParams.set(k,v)});nav(n.href)}catch(err){}},true);function rep(){try{parent.postMessage({t:"dhb",u:location.href,d:document.title||"",ab:' + n + '},"*")}catch(e){}}rep();setTimeout(rep,1200);window.addEventListener("load",rep)})()</' + 'script>';
    html = html.replace(/<\/body>/i, inject + '</body>');
    if (!/<\/body>/i.test(html)) html += inject;
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-DHB-Blocked', String(n));
    res.send(html);
  } catch (e) {
    res.status(502).send('Seite konnte nicht geladen werden');
  }
};
