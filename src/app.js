(function () {
  var data = JSON.parse(document.getElementById('app-data').textContent);
  var app = document.getElementById('app');
  var state = { filter: 'all', tab: null };

  var ICON_CHEV = '<svg class="arw" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  var ICON_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function league(slug) {
    for (var i = 0; i < data.leagues.length; i++) if (data.leagues[i].slug === slug) return data.leagues[i];
    return null;
  }

  function shiftDate(key, days) {
    var p = key.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function dayLabel(key) {
    var p = key.split('-');
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    return WEEKDAYS[d.getUTCDay()] + ' ' + (+p[2]) + ' ' + MONTHS[+p[1] - 1];
  }

  function teamLogo(id, cls) {
    var t = data.teams[id];
    if (!t) return '';
    var c = (cls || 'tl') + (t.plate ? ' plate' : '');
    if (t.logo) return '<img class="' + c + '" src="assets/logos/' + t.logo + '" alt="" loading="lazy">';
    return '<span class="badge">' + esc(t.mono || (t.abbr || '').slice(0, 3)) + '</span>';
  }
  function teamName(id) {
    var t = data.teams[id];
    return t ? t.ar : '';
  }

  function matchRow(m) {
    var done = m.state === 'post';
    var hWin = done && m.home.winner, aWin = done && m.away.winner;
    var mid;
    if (m.state === 'pre') {
      mid = '<div class="t">' + esc(m.time) + '</div>';
    } else {
      mid = '<div class="sc"><span>' + esc(m.home.score) + '</span><span class="dash">-</span><span>' + esc(m.away.score) + '</span></div>' +
        (m.live ? '<div class="live"><i></i>' + esc(m.statusLabel) + '</div>' : '<div class="fin">انتهت</div>');
    }
    return '<div class="m ' + (done ? 'done' : '') + (m.live ? ' live' : '') + '">' +
      '<div class="side home ' + (hWin ? 'win' : aWin ? 'lose' : '') + '">' + teamLogo(m.home.id) + '<span class="tn">' + esc(teamName(m.home.id)) + '</span></div>' +
      '<div class="mid">' + mid + '</div>' +
      '<div class="side away ' + (aWin ? 'win' : hWin ? 'lose' : '') + '"><span class="tn">' + esc(teamName(m.away.id)) + '</span>' + teamLogo(m.away.id) + '</div>' +
      '</div>';
  }

  function leagueGroup(lg, list, opts) {
    opts = opts || {};
    var head = '<button class="lg-head" data-go="' + lg.slug + '">' +
      (lg.hasLogo ? '<img src="assets/leagues/' + lg.slug + '.png" alt="">' : '') +
      '<span class="nm">' + esc(lg.ar) + '</span>' +
      '<span class="n">' + list.length + ' مباراة</span>' + ICON_CHEV + '</button>';
    return '<div class="lg">' + (opts.hideHead ? '' : head) +
      '<div class="matches">' + list.map(matchRow).join('') + '</div></div>';
  }

  function groupByLeague(list) {
    var out = [];
    data.leagues.forEach(function (lg) {
      var ms = list.filter(function (m) { return m.league === lg.slug; });
      if (ms.length) out.push({ lg: lg, matches: ms });
    });
    return out;
  }

  function section(title, list, more) {
    if (!list.length) return '';
    var body = groupByLeague(list).map(function (g) { return leagueGroup(g.lg, g.matches); }).join('');
    return '<section class="sec"><div class="sec-head"><span class="bar"></span><h2>' + esc(title) +
      '</h2><span class="cnt">' + list.length + '</span>' +
      (more ? '<button class="more" data-go="' + more + '">الكل' + ICON_CHEV + '</button>' : '') +
      '</div>' + body + '</section>';
  }

  function header(opts) {
    opts = opts || {};
    var side = opts.back
      ? '<a class="back" href="#/" aria-label="رجوع">' + ICON_BACK + '</a>'
      : '<div class="today-chip"><b>' + esc(data.generatedWeekday) + '</b>' + esc(data.generatedDateCairo) + '</div>';
    return '<header class="top"><div class="top-row">' +
      '<div class="brand"><img class="mark" src="assets/icons/icon-96.png" width="48" height="48" alt="">' +
      '<h1>صوت الملعب <small>مباريات ونتائج</small></h1></div>' +
      side +
      '</div></header>';
  }

  function chips() {
    var html = '<div class="chips-wrap"><div class="chips">';
    html += '<button class="chip ' + (state.filter === 'all' ? 'on' : '') + '" data-filter="all">الكل</button>';
    data.leagues.forEach(function (lg) {
      html += '<button class="chip ' + (state.filter === lg.slug ? 'on' : '') + '" data-filter="' + lg.slug + '">' + esc(lg.ar) + '</button>';
    });
    return html + '</div></div>';
  }

  function footer() {
    return '<footer><b>صوت الملعب</b> · بيانات المباريات والنتائج والترتيب من ESPN<br>' +
      'آخر تحديث للبيانات: ' + esc(data.generatedWeekday) + ' ' + esc(data.generatedDateCairo) + ' الساعة ' + esc(data.generatedAtCairo) + ' بتوقيت القاهرة' +
      '<div class="foot-note">الصفحة ملف ثابت: الأرقام بتتحدّث لما تتحدّث البيانات، مش لحظة بلحظة.</div></footer>';
  }

  function home() {
    var t0 = data.todayKey, y0 = shiftDate(t0, -1), tm = shiftDate(t0, 1);
    var f = state.filter;
    function pick(list) { return f === 'all' ? list : list.filter(function (m) { return m.league === f; }); }

    var today = pick(data.matches.filter(function (m) { return m.dateKey === t0 && !m.live; }));
    var yest = pick(data.matches.filter(function (m) { return m.dateKey === y0; }));
    var tomo = pick(data.matches.filter(function (m) { return m.dateKey === tm; }));
    var later = data.matches.filter(function (m) {
      if (m.dateKey <= tm) return false;
      return f === 'all' ? (m.league === 'tur.1' || m.league === 'ksa.1') : m.league === f;
    });

    var html = '<div class="topwrap">' + header() + chips() + '</div>' + '<main>';
    var live = data.matches.filter(function (m) { return m.live; });
    html += section('مباشر دلوقتي', pick(live));
    html += section('مباريات اليوم', today);
    if (!today.length) {
      html += '<section class="sec"><div class="sec-head"><span class="bar"></span><h2>مباريات اليوم</h2></div>' +
        '<div class="empty"><b>مفيش مباريات النهارده</b>' + (f === 'all' ? 'شوف نتائج أمس أو مباريات بكرة' : 'شوف الجولة الجاية تحت') + '</div></section>';
    }
    html += section('نتائج أمس', yest);
    html += section('مباريات بكرة', tomo);
    if (later.length) {
      var head = f === 'all' ? 'الجولة الجاية: تركيا والسعودية' : 'الجولة الجاية';
      html += section(head, later, f === 'all' ? null : f);
    }
    return html + '</main>' + footer();
  }

  function legend(rows) {
    var order = [
      ['u', '#2fd07d', 'دوري أبطال أوروبا'],
      ['u2', 'rgba(47,208,125,.45)', 'تصفيات الأبطال'],
      ['e', '#4b8cf5', 'الدوري الأوروبي'],
      ['c', '#3fc8c0', 'دوري المؤتمر'],
      ['rp', '#f0a24b', 'ملحق الهبوط'],
      ['r', '#ff5f6d', 'الهبوط']
    ];
    var have = {};
    rows.forEach(function (r) { var m = noteMeta(r.note); if (m) have[m.cls] = 1; });
    var items = order.filter(function (o) { return have[o[0]]; });
    if (!items.length) return '';
    return '<div class="legend">' + items.map(function (o) {
      return '<span><i style="background:' + o[1] + '"></i>' + o[2] + '</span>';
    }).join('') + '</div>';
  }

  function noteMeta(note) {
    if (!note) return null;
    var n = String(note).toLowerCase();
    if (n.indexOf('relegation playoff') >= 0) return { cls: 'rp', label: 'ملحق الهبوط' };
    if (n.indexOf('relegat') >= 0) return { cls: 'r', label: 'الهبوط' };
    if (n.indexOf('champions league qualifying') >= 0) return { cls: 'u2', label: 'تصفيات الأبطال' };
    if (n.indexOf('champions league') >= 0) return { cls: 'u', label: 'دوري أبطال أوروبا' };
    if (n.indexOf('conference') >= 0) return { cls: 'c', label: 'دوري المؤتمر' };
    if (n.indexOf('europa') >= 0) return { cls: 'e', label: 'الدوري الأوروبي' };
    return null;
  }

  function standingsTable(rows) {
    var body = rows.map(function (r) {
      var meta = noteMeta(r.note);
      var cls = meta ? meta.cls : '';
      return '<tr class="' + cls + '">' +
        '<td class="rk">' + esc(r.rank) + '</td>' +
        '<td class="tm"><div class="team">' + teamLogo(r.team, '') .replace('class=""', '') + '<span>' + esc(teamName(r.team)) + '</span></div></td>' +
        '<td>' + esc(r.played) + '</td><td>' + esc(r.wins) + '</td><td>' + esc(r.ties) + '</td><td>' + esc(r.losses) + '</td>' +
        '<td dir="ltr">' + (r.gd > 0 ? '+' : '') + esc(r.gd) + '</td><td class="pts">' + esc(r.pts) + '</td></tr>';    }).join('');
    return '<div class="tbl-wrap"><table class="st"><thead><tr>' +
      '<th>#</th><th class="tm">الفريق</th><th>لعب</th><th>ف</th><th>ت</th><th>خ</th><th>+/-</th><th>نقاط</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div>' + legend(rows);
  }

  function leaguePage(slug) {
    var lg = league(slug);
    if (!lg) return home();
    var list = data.matches.filter(function (m) { return m.league === slug; });
    var tab = state.tab || (lg.standings ? 'st' : 'ms');

    var hero = '<div class="lg-hero">' +
      '<div class="crest">' + (lg.hasLogo ? '<img src="assets/leagues/' + lg.slug + '.png" alt="">' : '') + '</div>' +
      '<div><h1>' + esc(lg.ar) + '</h1><p>' + esc(lg.country) + ' · ' + list.length + ' مباراة في الفترة المعروضة</p></div>' +
      '</div>';

    var tabs = lg.standings
      ? '<div class="tabs">' +
        '<button class="tab ' + (tab === 'st' ? 'on' : '') + '" data-tab="st">الترتيب</button>' +
        '<button class="tab ' + (tab === 'ms' ? 'on' : '') + '" data-tab="ms">المباريات</button></div>'
      : '';

    var body = '';
    if (tab === 'st' && lg.standings) {
      body = '<section class="sec" style="margin-top:12px">' + standingsTable(lg.standings) + '</section>';
    } else {
      var days = [];
      list.forEach(function (m) { if (days.indexOf(m.dateKey) < 0) days.push(m.dateKey); });
      days.sort();
      var t0 = data.todayKey, y0 = shiftDate(t0, -1), tm = shiftDate(t0, 1);
      body = days.map(function (d) {
        var label = d === t0 ? 'اليوم' : d === y0 ? 'أمس' : d === tm ? 'بكرة' : dayLabel(d);
        var ms = list.filter(function (m) { return m.dateKey === d; });
        return '<div class="day"><b>' + esc(label) + '</b><span>' + (d === t0 || d === y0 || d === tm ? dayLabel(d) : '') + '</span><span class="ln"></span><span>' + ms.length + ' مباراة</span></div>' +
          '<div class="lg" style="margin-bottom:6px"><div class="matches">' + ms.map(matchRow).join('') + '</div></div>';
      }).join('');
      body = '<section class="sec" style="margin-top:4px">' + body + '</section>';
    }
    return header({ back: true }) + hero + tabs + '<main>' + body + '</main>' + footer();
  }

  function render() {
    var h = location.hash || '';
    var m = h.match(/^#\/l\/([^\/]+)(?:\/(st|ms))?/);
    if (m) {
      state.tab = m[2] || null;
      app.innerHTML = leaguePage(m[1]);
    } else {
      state.tab = null;
      app.innerHTML = home();
    }
    window.scrollTo(0, 0);
  }

  document.addEventListener('click', function (e) {
    var chip = e.target.closest('[data-filter]');
    if (chip) { state.filter = chip.getAttribute('data-filter'); app.innerHTML = home(); window.scrollTo(0, 0); return; }
    var go = e.target.closest('[data-go]');
    if (go) { location.hash = '#/l/' + go.getAttribute('data-go'); return; }
    var tab = e.target.closest('[data-tab]');
    if (tab) {
      var mm = (location.hash || '').match(/^#\/l\/([^\/]+)/);
      if (mm) { location.hash = '#/l/' + mm[1] + '/' + tab.getAttribute('data-tab'); }
    }
  });

  window.addEventListener('hashchange', render);
  render();
})();
