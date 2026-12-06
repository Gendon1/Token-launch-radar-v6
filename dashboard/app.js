// Launch Radar v6 dashboard — renders the board from window.RADAR (data.js).
// Plain script, no dependencies. State lives in S; every paint reads S, so a
// filter, sort or hash change is one paint() call. Screenshot modes (?shot=)
// are honoured here: detail opens the top row, filtered pins the Risk
// Curators category, method adds a body class that hides everything above
// the methodology (headless screenshots do not repaint a scrolled viewport,
// so hiding beats scrolling).
(function () {
  'use strict';

  var R = window.RADAR;
  if (!R || !R.rows || !R.meta) {
    document.getElementById('app').innerHTML =
      '<div class="error-state"><h2>Data not loaded</h2>' +
      '<p>window.RADAR is missing. Ensure data.js loads before app.js.</p></div>';
    return;
  }
  var rows = R.rows;
  var meta = R.meta;
  var ratios = R.ratios;
  var globalRatio = R.global_ratio;

  // -- state ---------------------------------------------------------------
  var S = { sort: 'rank', dir: 1, cat: '', q: '', wl: false, tab: 'board', detail: null };

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  // -- formatting -----------------------------------------------------------
  function money(n, dec) {
    if (n == null) return '—';
    var d = dec == null ? 2 : dec;
    if (n >= 1e12) return '$' + (n / 1e12).toFixed(d) + 'T';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(d) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(d) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(d) + 'K';
    return '$' + n.toLocaleString();
  }
  function pct(n) {
    if (n == null) return '—';
    var cls = n >= 0 ? 'pct-pos' : 'pct-neg';
    return '<span class="' + cls + '">' + (n >= 0 ? '+' : '') + n.toFixed(2) + '%</span>';
  }
  function pctPlain(n) {
    if (n == null) return '—';
    return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function yrs(n) { return n == null ? '—' : n.toFixed(2) + 'y'; }
  function num4(n) { return n == null ? '—' : n.toFixed(4); }
  function oddsPct(n) { return n == null ? '—' : (n * 100).toFixed(1) + '%'; }
  function perHour(n) { return n == null ? '—' : '$' + n.toFixed(2) + '/hr'; }
  function perK(n) {
    if (n == null) return '—';
    return '$' + n.toLocaleString(undefined, { maximumFractionDigits: 0 }) + ' / $1k';
  }

  // -- filtering / sorting ---------------------------------------------------
  function visibleRows() {
    var arr = rows.slice();
    if (S.tab === 'wl' || S.wl) arr = arr.filter(function (r) { return r.watchlist; });
    if (S.cat) arr = arr.filter(function (r) { return r.category === S.cat; });
    if (S.q) {
      var q = S.q.toLowerCase();
      arr = arr.filter(function (r) {
        return (r.name || '').toLowerCase().indexOf(q) !== -1 ||
               (r.slug || '').toLowerCase().indexOf(q) !== -1;
      });
    }
    var key = S.sort, dir = S.dir;
    arr.sort(function (a, b) {
      var va = a[key], vb = b[key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      var d = (typeof va === 'string') ? va.localeCompare(vb) : (va - vb);
      return dir * d;
    });
    return arr;
  }

  function rowHtml(r) {
    var star = r.watchlist ? '<span class="watchlist-star" title="Watchlist">★</span>' : '';
    var warn = r.collapsing
      ? '<span class="collapse-badge" title="TVL collapsing — verify before farming">⚠</span>'
      : '';
    var range = (r.rank_low != null && r.rank_high != null) ? r.rank_low + '–' + r.rank_high : '—';
    return '<tr data-slug="' + r.slug + '">' +
      '<td class="num">' + r.rank + '</td>' +
      '<td class="name-cell">' + (r.name || r.slug) + star + warn + '</td>' +
      '<td>' + (r.category || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + pct(r.change_7d) + '</td>' +
      '<td class="num">' + yrs(r.age_years) + '</td>' +
      '<td class="num">' + money(r.implied_value_usd) +
        ' <span class="muted" style="font-size:11px">(' + money(r.implied_low_usd) + ' – ' + money(r.implied_high_usd) + ')</span></td>' +
      '<td class="num">' + range + '</td>' +
      '<td class="num">' + oddsPct(r.odds_mid) +
        ' <span class="muted" style="font-size:11px">(' + oddsPct(r.odds_low) + ' – ' + oddsPct(r.odds_high) + ')</span></td>' +
      '<td class="num">' + perK(r.expected_per_1000_usd) + '</td>' +
      '<td class="num">' + perHour(r.usd_per_hour) + '</td>' +
      '</tr>';
  }

  function paintTable() {
    $('#board tbody').innerHTML = visibleRows().map(rowHtml).join('');
    var heads = $$('#board th[data-sort]');
    heads.forEach(function (th) {
      var active = th.dataset.sort === S.sort;
      th.classList.toggle('sort-asc', active && S.dir === 1);
      th.classList.toggle('sort-desc', active && S.dir === -1);
    });
  }

  // -- detail panel ------------------------------------------------------------
  function detailRow(label, value) {
    return '<div class="detail-row"><span class="label">' + label + '</span>' +
      '<span class="value">' + value + '</span></div>';
  }

  function paintDetail(slug) {
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].slug === slug) { row = rows[i]; break; }
    if (!row) return;
    S.detail = slug;
    writeHash();
    var panel = $('#detail');
    panel.hidden = false;
    var info = null;
    for (var j = 0; j < ratios.length; j++) if (ratios[j].category === row.category) { info = ratios[j]; break; }
    var chains = (row.chains || []).join(', ') || '—';
    var range = (row.rank_low != null && row.rank_high != null) ? row.rank_low + '–' + row.rank_high : '—';
    var expected = row.implied_value_usd * row.odds_mid * 0.00002;
    var net = expected - (row.farm_cost_usd || 0);
    var catNote = info
      ? 'Category geomean (n=' + info.n + ' fit comps' +
        (info.n < 3 ? '; n&lt;3 so the global geomean is used' : '') + ')'
      : 'Category geomean';
    var warnHtml = row.collapsing
      ? '<div class="collapse-warning">⚠ TVL collapsing (' + row.change_7d.toFixed(2) +
        '% in 7d) — implied value cut by 15%. Verify before farming.</div>'
      : '';
    var stepsHtml = (row.farm_steps || []).map(function (s, k) {
      return '<li>' + (k + 1) + '. ' + s + '</li>';
    }).join('');
    panel.innerHTML =
      '<button class="close-detail" aria-label="Close detail">×</button>' + warnHtml +
      '<div class="detail-grid">' +
      '<div class="detail-section"><h4>Protocol</h4>' +
        detailRow('Name', row.name || row.slug) +
        detailRow('Category', row.category || '—') +
        detailRow('Chains', chains) +
        detailRow('Watchlist', row.watchlist ? 'Yes' : 'No') +
        detailRow('Coverage', row.coverage_note || '—') +
        detailRow('Rank range (bootstrap p10–p90)', range) +
      '</div>' +
      '<div class="detail-section"><h4>Model Inputs</h4>' +
        detailRow('TVL', money(row.tvl_usd)) +
        detailRow('Ratio used (geomean, shrunk k=2)', num4(row.ratio_used)) +
        detailRow(catNote, num4(info ? info.geomean : globalRatio.geomean)) +
        detailRow('Log-ratio σ used', num4(row.sigma_used)) +
        detailRow('Growth mult', num4(row.growth_mult) + ' (change_7d: ' + pctPlain(row.change_7d) + ')') +
        detailRow('Maturity mult', num4(row.maturity_mult) + ' (age: ' + yrs(row.age_years) + ')') +
      '</div>' +
      '<div class="detail-section"><h4>Implied Value</h4>' +
        detailRow('Base', money(row.implied_value_usd)) +
        detailRow('Low (central-50% band)', money(row.implied_low_usd)) +
        detailRow('High (central-50% band)', money(row.implied_high_usd)) +
        detailRow('Band', 'implied × exp(±0.6745σ)') +
      '</div>' +
      '<div class="detail-section"><h4>Token Odds</h4>' +
        detailRow('Mid (cohort share)', oddsPct(row.odds_mid)) +
        detailRow('Low (Wilson 95%)', oddsPct(row.odds_low)) +
        detailRow('High (Wilson 95%)', oddsPct(row.odds_high)) +
        detailRow('Method', 'Peer cohort (category × age band), fallback to category/all-ages, then age-band/all-cats, then global') +
      '</div>' +
      '<div class="detail-section"><h4>Farm Plan</h4>' +
        '<ul class="farm-steps">' + stepsHtml + '</ul>' +
        '<div style="margin-top:8px;border-top:1px solid var(--border);padding-top:8px">' +
        detailRow('Total cost (gas+bridge)', money(row.farm_cost_usd)) +
        detailRow('Capital deployed', money(row.deploy_usd)) +
        detailRow('Total hours', (row.farm_hours || 0) + 'h') +
        '</div>' +
      '</div>' +
      '<div class="detail-section"><h4>Verdict</h4>' +
        detailRow('Implied × odds_mid × haircut', money(Math.round(expected))) +
        detailRow('Net (expected − cost)', money(Math.round(net))) +
        '<div class="detail-row"><span class="label">Expected per $1,000 deployed</span>' +
        '<span class="value" style="color:var(--accent);font-weight:600;font-size:16px">' + perK(row.expected_per_1000_usd) + '</span></div>' +
        detailRow('Formula', '(implied × odds_mid × 0.00002 − cost) / hours') +
        detailRow('$/hour', perHour(row.usd_per_hour)) +
      '</div>' +
      '</div>';
    panel.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  function hideDetail() {
    S.detail = null;
    $('#detail').hidden = true;
    writeHash();
  }

  // -- categories, hash, query -------------------------------------------------
  function paintCats() {
    var cats = [];
    rows.forEach(function (r) { if (cats.indexOf(r.category) === -1) cats.push(r.category); });
    cats.sort();
    var sel = $('#cat-filter');
    sel.innerHTML = '<option value="">All categories</option>' + cats.map(function (c) {
      return '<option value="' + c + '">' + c + '</option>';
    }).join('');
  }

  function writeHash() {
    var parts = [];
    if (S.tab !== 'board') parts.push('tab=' + S.tab);
    if (S.cat) parts.push('cat=' + encodeURIComponent(S.cat));
    if (S.q) parts.push('q=' + encodeURIComponent(S.q));
    if (S.wl) parts.push('wl=1');
    if (S.detail) parts.push('detail=' + encodeURIComponent(S.detail));
    var next = parts.length ? '#' + parts.join('&') : '';
    if (window.location.hash !== next) history.replaceState(null, '', next);
  }

  function readHash() {
    var hash = window.location.hash.slice(1);
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.has('tab')) S.tab = params.get('tab');
    if (params.has('cat')) S.cat = params.get('cat');
    if (params.has('q')) S.q = params.get('q');
    if (params.has('wl')) S.wl = params.get('wl') === '1';
    if (params.has('detail')) S.detail = params.get('detail');
  }

  function readQuery() {
    var params = new URLSearchParams(window.location.search);
    var shot = params.get('shot');
    if (shot === 'detail' && rows[0]) S.detail = rows[0].slug;
    else if (shot === 'filtered') S.cat = 'Risk Curators';
    if (shot === 'detail') document.body.classList.add('shot-detail');
    if (shot === 'method') document.body.classList.add('shot-method');
  }

  function syncUi() {
    $('#search').value = S.q;
    $('#cat-filter').value = S.cat;
    $('#wl-only').checked = S.wl;
    $$('.tabs button').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.dataset.tab === S.tab);
    });
    if (S.detail) paintDetail(S.detail);
    paintTable();
  }

  // -- boot --------------------------------------------------------------------
  function boot() {
    paintCats();
    readQuery();
    readHash();
    syncUi();
    $('#search').addEventListener('input', function (e) { S.q = e.target.value; writeHash(); paintTable(); });
    $('#cat-filter').addEventListener('change', function (e) { S.cat = e.target.value; writeHash(); paintTable(); });
    $('#wl-only').addEventListener('change', function (e) { S.wl = e.target.checked; writeHash(); paintTable(); });
    $$('.tabs button').forEach(function (btn) {
      btn.addEventListener('click', function () { S.tab = btn.dataset.tab; writeHash(); paintTable(); });
    });
    $('#board tbody').addEventListener('click', function (e) {
      var tr = e.target.closest('tr');
      if (tr) paintDetail(tr.dataset.slug);
    });
    $('#board thead').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-sort]');
      if (!th) return;
      var key = th.dataset.sort;
      if (key === S.sort) S.dir *= -1; else { S.sort = key; S.dir = 1; }
      paintTable();
      writeHash();
    });
    $('#detail').addEventListener('click', function (e) {
      if (e.target.classList.contains('close-detail')) hideDetail();
    });
    window.addEventListener('hashchange', function () { readHash(); syncUi(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
