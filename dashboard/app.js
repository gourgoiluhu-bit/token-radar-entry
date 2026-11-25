// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and renders the
// ranked board, a name search, a category filter, a per-row detail with the farm plan, and a simple
// bar for implied value. No network and no imports: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: '', selected: null };
  var watchlist = new Set(DATA.watchlist || []);

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // Farm plan, derived from the row's own record (category, chains, TVL, age) so data.js stays small.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ];
  }

  // The dataset is every pre-token protocol in RADAR, ranked by implied value.
  function allRows() {
    return (DATA.rows || []).slice().sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; });
  }
  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var cat = state.category.trim().toLowerCase();
    return allRows().filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) < 0) return false;
      if (cat && (r.category || 'other').toLowerCase().indexOf(cat) < 0) return false;
      return true;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }),
        el('span', { class: 'brand-name', text: 'Token Radar' })
      ),
      el('div', { class: 'top-meta' },
        el('span', { text: 'As of ' + DATA.as_of }),
        el('span', { text: DATA.board_size + ' protocols ranked' }),
        el('span', { text: 'Model ' + DATA.model_version })
      )
    );
  }

  function controls() {
    var search = el('input', { id: 'q', type: 'search', placeholder: 'Search by name', value: state.q, 'aria-label': 'Search by name' });
    search.addEventListener('input', function () { state.q = search.value; render(); });
    var cat = el('input', { id: 'category', type: 'text', placeholder: 'Filter by category', value: state.category, 'aria-label': 'Filter by category' });
    cat.addEventListener('input', function () { state.category = cat.value; render(); });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Name' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), cat),
      el('span', { class: 'count', text: visibleRows().length + ' of ' + DATA.board_size + ' shown' })
    );
  }

  function bar(value, max) {
    var pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
    return el('div', { class: 'bar', 'aria-hidden': 'true' }, el('span', { class: 'bar-fill', style: 'width:' + pct + '%' }));
  }

  function boardTable() {
    var list = visibleRows();
    var max = list.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 0);
    var head = el('tr', null,
      el('th', { text: 'Rank' }),
      el('th', { text: 'Name' }),
      el('th', { text: 'Implied value' }),
      el('th', { text: 'TVL' }),
      el('th', { text: '7d change' }),
      el('th', { text: 'Age' }),
      el('th', { text: 'Status' }),
      el('th', { text: 'Category' }),
      el('th', { text: 'Chains' }),
      el('th', { text: 'Farm steps' })
    );
    var body = list.map(function (r) {
      return el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : null,
        tabindex: '0',
        onclick: function () { select(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', { text: r.name }),
        el('td', { class: 'num' },
          el('div', { class: 'value' }, el('b', { text: fmtUsd(r.implied_value_usd) }), bar(r.implied_value_usd, max))
        ),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + ((r.change_7d || 0) < 0 ? 'neg' : 'pos'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { text: 'pre-token' }),
        el('td', { text: r.category || 'Other' }),
        el('td', { text: (r.chains && r.chains.length ? r.chains.join(', ') : '—') }),
        el('td', { class: 'num', text: String(farmSteps(r).length) })
      );
    });
    var panel = el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null, el('thead', null, head), el('tbody', null, body))));
    if (!list.length) panel = el('div', { class: 'panel empty', text: 'No protocol matches those filters.' });
    return panel;
  }

  function detail() {
    if (!state.selected) return null;
    var row = (DATA.rows || []).filter(function (r) { return r.slug === state.selected; })[0];
    if (!row) return null;
    var steps = farmSteps(row);
    return el('aside', { class: 'detail', 'aria-label': 'Protocol detail' },
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
          el('h2', { text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
        ),
        el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { state.selected = null; render(); } })
      ),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day change' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Token status' }), el('b', { text: 'pre-token' }))
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Farm plan' }),
        el('ol', { class: 'steps' }, steps.map(function (s) {
          return el('li', null, el('b', { text: s.text }), el('span', { class: 'cost', text: 'Cost: ' + s.cost + '. Time: ' + s.time + '.' }));
        }))
      )
    );
  }

  function select(slug) { state.selected = slug; render(); }

  function render() {
    var hadFocus = document.activeElement && document.activeElement.id === 'q';
    var shell = el('div', { class: 'shell' }, header(), controls(), boardTable(), detail());
    app.textContent = '';
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (hadFocus) document.getElementById('q').focus();
  }

  render();
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.selected) { state.selected = null; render(); } });
})();
