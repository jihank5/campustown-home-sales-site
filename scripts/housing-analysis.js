(() => {
  'use strict';

  const VALID_MIN = 10000;
  const VALID_MAX = 5000000;
  const svgNS = 'http://www.w3.org/2000/svg';
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const currencyInput = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
  const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const percentUnsigned = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
  const percent1 = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  const percent2 = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 });
  const root = document.documentElement;
  const toggle = document.querySelector('#theme-toggle');
  toggle.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try { localStorage.setItem('home-sales-theme', theme); } catch {}
    toggle.textContent = `Use ${theme === 'dark' ? 'light' : 'dark'} mode`;
  });
  toggle.textContent = `Use ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`;

  function number(value) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  }
  function isoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const epoch = Date.parse(`${value}T00:00:00Z`);
    if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== value) return null;
    return { value, epoch, year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) };
  }
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i], next = text[i + 1];
      if (ch === '"' && quoted && next === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === ',' && !quoted) { row.push(field); field = ''; }
      else if ((ch === '\n' || ch === '\r') && !quoted) {
        if (ch === '\r' && next === '\n') i += 1;
        row.push(field);
        if (row.some(value => value !== '')) rows.push(row);
        row = []; field = '';
      } else field += ch;
    }
    row.push(field);
    if (row.some(value => value !== '')) rows.push(row);
    return rows;
  }
  function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }
  function mean(values) {
    if (!values.length) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  function groupBy(rows, keyFunction) {
    const grouped = new Map();
    rows.forEach(row => {
      const key = keyFunction(row);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(row);
    });
    return grouped;
  }
  function competitionRanks(rows, valueKey) {
    const sorted = [...rows].sort((a, b) => b[valueKey] - a[valueKey] || a.label.localeCompare(b.label));
    let previous = null, currentRank = 0;
    sorted.forEach((row, index) => {
      if (index === 0 || row[valueKey] !== previous) currentRank = index + 1;
      row.rank = currentRank;
      previous = row[valueKey];
    });
    return sorted;
  }
  function uniqueSorted(values, numeric = false) {
    const valuesUnique = [...new Set(values)];
    return valuesUnique.sort(numeric ? (a, b) => a - b : (a, b) => String(a).localeCompare(String(b)));
  }
  function labelFor(row) { return `${row.city}, ${row.state}`; }
  function byName(a, b) { return a.label.localeCompare(b.label); }
  function fmtDay(value) { return `${decimal.format(value)} ${Math.abs(value) === 1 ? 'day' : 'days'}`; }
  function pct(value) { return value === null || !Number.isFinite(value) ? 'n/a' : percent1.format(value); }
  function fmtAmount(value) { return Number.isInteger(value) ? currency.format(value) : currencyInput.format(value); }
  function fmtDateRange(minimum, maximum) { return `${fmtAmount(minimum)} to ${fmtAmount(maximum)}, inclusive`; }

  const chartTooltip = document.createElement('div');
  chartTooltip.className = 'chart-tooltip'; chartTooltip.id = 'chart-tooltip'; chartTooltip.setAttribute('role','tooltip');
  chartTooltip.setAttribute('aria-hidden','true'); document.body.append(chartTooltip);
  let tooltipTarget = null;
  function showTooltip(target, clientX, clientY) {
    const content = target?.dataset?.tooltip;
    if (!content) return;
    tooltipTarget = target; chartTooltip.textContent = content; chartTooltip.classList.add('visible'); chartTooltip.setAttribute('aria-hidden','false');
    target.setAttribute('aria-describedby','chart-tooltip');
    const box = chartTooltip.getBoundingClientRect(), margin = 12;
    const x = Math.max(margin, Math.min(window.innerWidth - box.width - margin, clientX + 14));
    const y = Math.max(margin, Math.min(window.innerHeight - box.height - margin, clientY + 14));
    chartTooltip.style.left = `${x}px`; chartTooltip.style.top = `${y}px`;
  }
  function hideTooltip(target) {
    if (target && tooltipTarget !== target) return;
    tooltipTarget?.removeAttribute('aria-describedby');
    tooltipTarget = null; chartTooltip.classList.remove('visible'); chartTooltip.setAttribute('aria-hidden','true');
  }
  document.addEventListener('pointerover', event => {
    const target = event.target.closest?.('[data-tooltip]');
    if (target) showTooltip(target, event.clientX, event.clientY);
  });
  document.addEventListener('pointermove', event => { if (tooltipTarget) showTooltip(tooltipTarget, event.clientX, event.clientY); });
  document.addEventListener('pointerout', event => {
    const target = event.target.closest?.('[data-tooltip]');
    const next = event.relatedTarget?.closest?.('[data-tooltip]');
    if (target && next !== target) hideTooltip(target);
  });
  document.addEventListener('focusin', event => {
    const target = event.target.closest?.('[data-tooltip]');
    if (target) { const box = target.getBoundingClientRect(); showTooltip(target, box.left + box.width / 2, box.top + box.height / 2); }
  });
  document.addEventListener('focusout', event => {
    const target = event.target.closest?.('[data-tooltip]');
    if (target) hideTooltip(target);
  });

  function setFinding(id, lead, items = null) {
    const element = document.getElementById(id);
    element.replaceChildren();
    const paragraph = document.createElement('p');
    paragraph.textContent = lead;
    element.append(paragraph);
    if (items && items.length) {
      const list = document.createElement('ul');
      items.forEach(item => {
        const li = document.createElement('li');
        li.textContent = item;
        list.append(li);
      });
      element.append(list);
    }
  }
  function emphasizeNames(id, names) {
    if (!names.length) return;
    const paragraph = document.querySelector(`#${id} p`);
    if (!paragraph) return;
    const pattern = new RegExp(names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|'), 'g');
    const text = paragraph.textContent, fragment = document.createDocumentFragment();
    let cursor = 0;
    for (const match of text.matchAll(pattern)) {
      fragment.append(document.createTextNode(text.slice(cursor, match.index)));
      const strong = document.createElement('strong'); strong.className = 'answer-city'; strong.textContent = match[0]; fragment.append(strong);
      cursor = match.index + match[0].length;
    }
    fragment.append(document.createTextNode(text.slice(cursor)));
    paragraph.replaceChildren(fragment);
  }
  function appendDataTable(containerId, headings, rows) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    if (!rows.length) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'data-table-wrap';
    const table = document.createElement('table');
    table.className = 'data-table';
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    headings.forEach((heading, index) => {
      const th = document.createElement('th');
      th.scope = 'col'; th.textContent = heading;
      if (index > 0) th.className = 'num';
      headRow.append(th);
    });
    thead.append(headRow); table.append(thead);
    const tbody = document.createElement('tbody');
    rows.forEach(values => {
      const tr = document.createElement('tr');
      values.forEach((value, index) => {
        const td = document.createElement('td');
        td.textContent = value;
        td.dataset.label = headings[index];
        if (index > 0) td.className = 'num';
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(tbody); wrapper.append(table); container.append(wrapper);
  }

  function renderPriceInsight({ priceRows, validRows, q2Leader, q2Leaders, q3, moved, unchanged }) {
    const underScope = priceRows.filter(row => row.price < VALID_MIN);
    const overScope = priceRows.filter(row => row.price > VALID_MAX);
    const underOneThousand = priceRows.filter(row => row.price < 1000).length;
    const zeroPrices = priceRows.filter(row => row.price === 0).length;
    const overallMean = mean(priceRows.map(row => row.price));
    const validMean = mean(validRows.map(row => row.price));
    const meanChange = overallMean ? (validMean - overallMean) / overallMean : null;
    const changeText = meanChange === null ? 'not available' : `${percentUnsigned.format(Math.abs(meanChange))} ${meanChange < 0 ? 'decrease' : 'increase'}`;
    const maxPrice = priceRows.length ? Math.max(...priceRows.map(row => row.price)) : null;
    const q2GapText = q2Leaders.map(row => row.label).join(', ');
    const changesText = moved.length ? moved.map(row => {
      const places = Math.abs(row.allRank - row.validRank);
      return `${row.label} moves from rank ${row.allRank} to ${row.validRank} (${row.validRank < row.allRank ? 'up' : 'down'} ${integer.format(places)} ${places === 1 ? 'place' : 'places'})`;
    }).join('; ') : 'no city changes rank';
    const lead = q2Leader ? `${q2GapText} ${q2Leaders.length > 1 ? 'tie for' : 'has'} Q2’s largest mean-to-median gap, at ${pct(q2Leader.gap)}. Its mean is ${currency.format(q2Leader.mean)} and its median is ${currency.format(q2Leader.median)}.` : 'Q2’s mean-to-median comparison is unavailable.';
    const text = `Price cleaning matters because the mean is sensitive to extreme values. The data sheet flags ${integer.format(underScope.length)} sales below $10,000, including ${integer.format(underOneThousand)} under $1,000 and ${integer.format(zeroPrices)} at $0, plus ${integer.format(overScope.length)} above $5,000,000; the highest recorded price is ${maxPrice === null ? 'unavailable' : currency.format(maxPrice)}. Applying the $10,000–$5,000,000 scope removes ${integer.format(underScope.length + overScope.length)} of ${integer.format(priceRows.length)} sales with usable prices and leaves ${integer.format(validRows.length)}. Across all usable prices, the overall mean changes from ${currency.format(overallMean)} to ${currency.format(validMean)}, a ${changeText}. This range is a comparison rule, not proof that every excluded record is wrong; some high-priced homes may be genuine. ${lead} The ${integer.format(q2Leader ? q2Leader.prices.filter(value => value > VALID_MAX).length : 0)} sales in that city above $5 million, including its ${q2Leader ? currency.format(Math.max(...q2Leader.prices)) : 'highest'} sale, help explain why the mean sits so far above the median. Q3 compares city mean rankings under both scopes: ${changesText}. The other ${integer.format(unchanged.length)} cities keep their rank. The table below lists every city’s mean before and after filtering alongside both ranks, so the ranking shifts can be checked against the changes in price levels.`;
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    document.getElementById('p1-text').replaceChildren(paragraph);

    const rows = [...q3].sort((a, b) => a.allRank - b.allRank || a.label.localeCompare(b.label)).map(row => {
      const movement = row.validRank < row.allRank ? `Up ${integer.format(row.allRank - row.validRank)}` : row.validRank > row.allRank ? `Down ${integer.format(row.validRank - row.allRank)}` : 'No change';
      return [row.label, currency.format(row.allMean), integer.format(row.allRank), currency.format(row.validMean), integer.format(row.validRank), movement];
    });
    appendDataTable('p1-table', ['City', 'Mean: all prices', 'Rank', 'Mean: valid prices', 'Rank', 'Rank movement'], rows);
    const table = document.querySelector('#p1-table table');
    if (table) {
      const caption = document.createElement('caption');
      caption.textContent = 'City mean sale prices and rankings before and after the $10,000–$5,000,000 price scope.';
      table.prepend(caption);
    }
  }

  function svgEl(tag, attributes = {}, content = null) {
    const element = document.createElementNS(svgNS, tag);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    if (content !== null) element.textContent = content;
    return element;
  }
  function addTitle(element, content) {
    element.dataset.tooltip = content;
    element.setAttribute('aria-label',content.replace(/\n/g,', '));
    return element;
  }
  function chartStart(id, width, height) {
    const svg = document.getElementById(id);
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
    const headingId = id === 'city-map' ? 'map-title' : `${id.replace(/-chart$/, '')}-title`;
    const heading = document.getElementById(headingId);
    const title = svgEl('title', { id:`${id}-svg-title` }, `${heading?.textContent.trim() || 'Housing market'} chart`);
    svg.setAttribute('aria-labelledby',title.id);
    svg.append(title);
    return svg;
  }
  function chartText(svg, x, y, text, className, anchor = 'middle', extra = {}) {
    svg.append(svgEl('text', { x, y, class: className, 'text-anchor': anchor, ...extra }, text));
  }
  function emptyChart(id, message = 'No qualifying data for these settings.') {
    const svg = chartStart(id, 900, 180);
    chartText(svg, 450, 92, message, 'empty-message');
  }
  function niceStep(range, target = 5) {
    if (!(range > 0)) return 1;
    const raw = range / target;
    const power = 10 ** Math.floor(Math.log10(raw));
    const fraction = raw / power;
    const choice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
    return choice * power;
  }
  function ticksBetween(min, max, target = 5) {
    const step = niceStep(max - min, target);
    const ticks = [];
    const first = Math.ceil((min - step * 1e-10) / step) * step;
    for (let value = first, guard = 0; value <= max + step * 1e-10 && guard < 30; value += step, guard += 1) ticks.push(Math.abs(value) < step * 1e-10 ? 0 : value);
    if (min <= 0 && max >= 0 && !ticks.some(value => Math.abs(value) < step * 1e-10)) ticks.push(0);
    return [...new Set(ticks)].sort((a, b) => a - b);
  }
  function drawHorizontalBars(id, rows, options) {
    const usable = rows.filter(row => row.value !== null && Number.isFinite(row.value));
    if (!usable.length) return emptyChart(id, options.emptyMessage || 'No qualifying data for these settings.');
    const width = 1080, left = 300, right = 145, top = 24, rowHeight = 32, bottom = 76;
    const values = usable.map(row => row.value);
    let min = options.min !== undefined ? options.min : Math.min(0, ...values);
    let max = options.max !== undefined ? options.max : Math.max(0, ...values);
    if (min === max) { if (max === 0) max = 1; else { min = Math.min(0, min); max += Math.abs(max) * .1 || 1; } }
    const step = niceStep(max - min, 5);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    if (min === max) max = min + step;
    const plotWidth = width - left - right;
    const height = top + rows.length * rowHeight + bottom;
    const x = value => left + (value - min) / (max - min) * plotWidth;
    const svg = chartStart(id, width, height);
    ticksBetween(min, max, 5).forEach(tick => {
      const tx = x(tick);
      svg.append(svgEl('line', { x1: tx, y1: top, x2: tx, y2: height - bottom, class: 'grid-line' }));
      chartText(svg, tx, height - 48, options.tickFormat(tick), 'axis-text');
    });
    if (min < 0 && max > 0) svg.append(svgEl('line', { x1: x(0), y1: top, x2: x(0), y2: height - bottom, class: 'zero-line' }));
    rows.forEach((row, index) => {
      const cy = top + index * rowHeight + rowHeight / 2;
      chartText(svg, left - 12, cy + 4, row.label, 'city-label', 'end');
      if (row.value === null || !Number.isFinite(row.value)) {
        chartText(svg, left + 8, cy + 4, 'No eligible data', 'axis-text', 'start');
        return;
      }
      const x0 = x(0), xv = x(row.value);
      const rect = svgEl('rect', { x: Math.min(x0, xv), y: cy - 8, width: Math.max(1, Math.abs(xv - x0)), height: 16, rx: 3, class: options.barClass ? options.barClass(row) : 'bar-main', tabindex: 0 });
      addTitle(rect, options.tooltip(row)); svg.append(rect);
      if (options.showLabels !== false) {
        const positive = row.value >= 0;
        const labelX = positive ? Math.min(width - right + 6, xv + 7) : Math.max(left, xv - 7);
        chartText(svg, labelX, cy + 4, options.valueFormat(row.value), 'value-label', positive ? 'start' : 'end');
      }
    });
    chartText(svg, left + plotWidth / 2, height - 13, options.axisTitle, 'axis-title');
  }

  function drawDivergingBars(id, rows) {
    const data = rows.filter(row => row.change !== null && Number.isFinite(row.change));
    if (!data.length) return emptyChart(id, 'No campus area has usable medians for both years.');
    const minValue = Math.min(0, ...data.map(row => row.change));
    const maxValue = Math.max(0, ...data.map(row => row.change));
    const pad = (maxValue - minValue || Math.abs(maxValue) || 1) * .12;
    const width = 1080, left = 300, right = 125, top = 24, rowHeight = 34, bottom = 76;
    let min = minValue - (minValue < 0 ? pad : 0), max = maxValue + (maxValue > 0 ? pad : 0);
    const step = niceStep(max - min, 5); min = Math.floor(min / step) * step; max = Math.ceil(max / step) * step;
    if (min >= 0) min = -step; if (max <= 0) max = step;
    const plotWidth = width - left - right, height = top + rows.length * rowHeight + bottom;
    const x = value => left + (value - min) / (max - min) * plotWidth;
    const svg = chartStart(id, width, height);
    ticksBetween(min, max).forEach(tick => {
      svg.append(svgEl('line', { x1: x(tick), y1: top, x2: x(tick), y2: height - bottom, class: tick === 0 ? 'zero-line' : 'grid-line' }));
      chartText(svg, x(tick), height - 48, pct(tick), 'axis-text');
    });
    rows.forEach((row, index) => {
      const cy = top + index * rowHeight + rowHeight / 2;
      chartText(svg, left - 12, cy + 4, row.label, 'city-label', 'end');
      if (row.change === null) { chartText(svg, left + 8, cy + 4, 'Not available', 'axis-text', 'start'); return; }
      const x0 = x(0), xv = x(row.change);
      const cls = row.change > 0 ? 'move-up' : row.change < 0 ? 'move-down' : 'move-same';
      const rect = svgEl('rect', { x: Math.min(x0, xv), y: cy - 8, width: Math.max(1, Math.abs(xv - x0)), height: 16, rx: 3, class: cls, tabindex: 0 });
      addTitle(rect, `${row.label}\n2024 median: ${currency.format(row.median2024)}\n2025 median: ${currency.format(row.median2025)}\nChange: ${pct(row.change)}`); svg.append(rect);
      chartText(svg, xv + (row.change >= 0 ? 7 : -7), cy + 4, pct(row.change), 'value-label', row.change >= 0 ? 'start' : 'end');
    });
    chartText(svg, left + plotWidth / 2, height - 13, 'Median price change, 2024 to 2025 (%)', 'axis-title');
  }

  function drawGroupedMeanMedian(id, rows) {
    if (!rows.length) return emptyChart(id);
    const width = 1100, left = 300, right = 42, top = 20, rowHeight = 34, bottom = 76;
    const threshold = 10000;
    const symlog = value => Math.sign(value) * Math.asinh(Math.abs(value) / threshold);
    const maxAbs = Math.max(threshold, ...rows.flatMap(row => [Math.abs(row.mean), Math.abs(row.median)]));
    const magnitude = 10 ** Math.ceil(Math.log10(maxAbs));
    const min = Math.min(0, ...rows.flatMap(row => [row.mean, row.median]));
    const max = Math.max(magnitude, ...rows.flatMap(row => [row.mean, row.median]));
    const sMin = symlog(min), sMax = symlog(max);
    const plotWidth = width - left - right, height = top + rows.length * rowHeight + bottom;
    const x = value => left + (symlog(value) - sMin) / (sMax - sMin) * plotWidth;
    const svg = chartStart(id, width, height);
    const candidates = [0];
    for (let value = threshold; value <= max * 1.01; value *= 10) candidates.push(value);
    if (min < 0) for (let value = threshold; value <= Math.abs(min) * 1.01; value *= 10) candidates.push(-value);
    candidates.sort((a, b) => a - b);
    candidates.forEach(tick => {
      if (tick < min || tick > max) return;
      svg.append(svgEl('line', { x1: x(tick), y1: top, x2: x(tick), y2: height - bottom, class: 'grid-line' }));
      chartText(svg, x(tick), height - 48, currency.format(tick), 'axis-text');
    });
    rows.forEach((row, index) => {
      const y = top + index * rowHeight;
      chartText(svg, left - 12, y + 22, row.label, 'city-label', 'end');
      [[row.mean, 'bar-mean', 5, 'Mean'], [row.median, 'bar-median', 19, 'Median']].forEach(([value, cls, offset, series]) => {
        const rect = svgEl('rect', { x: Math.min(x(0), x(value)), y: y + offset, width: Math.max(1, Math.abs(x(value) - x(0))), height: 9, rx: 2, class: cls, tabindex: 0 });
        addTitle(rect, `${row.label} — ${series}: ${currency.format(value)}\nMean: ${currency.format(row.mean)}\nMedian: ${currency.format(row.median)}\nMean above median: ${pct(row.gap)}\nSales: ${integer.format(row.count)}`);
        svg.append(rect);
      });
    });
    chartText(svg, left + plotWidth / 2, height - 13, 'Sale price (US dollars; symlog scale)', 'axis-title');
  }

  function drawSlope(id, rows) {
    if (!rows.length) return emptyChart(id);
    const width = 1080, leftX = 235, rightX = 845, top = 35, bottom = 65;
    const maxRank = Math.max(1, ...rows.flatMap(row => [row.allRank, row.validRank]));
    const height = Math.max(560, top + rows.length * 22 + bottom);
    const y = rank => maxRank === 1 ? (top + height - bottom) / 2 : top + (rank - 1) / (maxRank - 1) * (height - top - bottom);
    const svg = chartStart(id, width, height);
    for (let rank = 1; rank <= maxRank; rank += 1) {
      const yy = y(rank);
      svg.append(svgEl('line', { x1: leftX, y1: yy, x2: rightX, y2: yy, class: 'grid-line' }));
      chartText(svg, leftX - 17, yy + 4, String(rank), 'axis-text', 'end');
      chartText(svg, rightX + 17, yy + 4, String(rank), 'axis-text', 'start');
    }
    rows.forEach(row => {
      const direction = row.validRank < row.allRank ? 'move-up' : row.validRank > row.allRank ? 'move-down' : 'move-same';
      const line = svgEl('line', { x1: leftX, y1: y(row.allRank), x2: rightX, y2: y(row.validRank), class: direction, 'stroke-width': 2.5, tabindex: 0 });
      addTitle(line, `${row.label}\nAll rows: rank ${row.allRank}, mean ${currency.format(row.allMean)}\nValid prices: rank ${row.validRank}, mean ${currency.format(row.validMean)}`); svg.append(line);
      [[leftX, row.allRank, row.allMean, 'All rows'], [rightX, row.validRank, row.validMean, 'Valid prices']].forEach(([cx, rank, avg, scope]) => {
        const point = svgEl('circle', { cx, cy: y(rank), r: 4.5, class: direction, tabindex: 0 });
        addTitle(point, `${row.label} — ${scope}\nRank ${rank}\nMean sale price: ${currency.format(avg)}`); svg.append(point);
      });
    });
    chartText(svg, leftX, height - 25, 'All rows', 'axis-title');
    chartText(svg, rightX, height - 25, 'Valid prices', 'axis-title');
    chartText(svg, width / 2, 18, 'Mean-price rank (1 = highest)', 'axis-title');
  }

  function drawLineChart(id, months, city, year) {
    const width = 1060, height = 460, left = 75, right = 35, top = 28, bottom = 78;
    const svg = chartStart(id, width, height);
    const maxCount = Math.max(0, ...months.map(item => item.count));
    const step = Math.max(1, niceStep(maxCount || 1, 5));
    const max = Math.ceil((maxCount || 1) / step) * step || 1;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const x = index => left + index / 11 * plotWidth;
    const y = value => top + plotHeight - value / max * plotHeight;
    for (let value = 0; value <= max; value += step) {
      svg.append(svgEl('line', { x1: left, y1: y(value), x2: width - right, y2: y(value), class: 'grid-line' }));
      chartText(svg, left - 12, y(value) + 4, integer.format(value), 'axis-text', 'end');
    }
    const path = months.map((item, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(item.count)}`).join(' ');
    svg.append(svgEl('path', { d: path, class: 'mean-line' }));
    months.forEach((item, index) => {
      const point = svgEl('circle', { cx: x(index), cy: y(item.count), r: 5, class: 'mean-point', tabindex: 0 });
      addTitle(point, `${city}, ${year}\n${item.month}: ${integer.format(item.count)} sales`); svg.append(point);
      chartText(svg, x(index), height - 50, item.month.slice(0, 3), 'axis-text');
    });
    chartText(svg, width / 2, height - 15, 'Month', 'axis-title');
    chartText(svg, 19, top + plotHeight / 2, 'Sales (count)', 'axis-title', 'middle', { transform: `rotate(-90 19 ${top + plotHeight / 2})` });
  }

  function drawHistogram(id, values, middle) {
    if (!values.length) return emptyChart(id, 'No qualifying sales have a usable campus distance.');
    let minimum = Math.min(...values), maximum = Math.max(...values);
    if (minimum === maximum) { minimum = Math.max(0, minimum - .5); maximum += .5; }
    const binCount = Math.min(12, Math.max(6, Math.ceil(Math.sqrt(values.length))));
    const width = 1060, height = 460, left = 82, right = 35, top = 30, bottom = 78;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const binWidth = (maximum - minimum) / binCount;
    const bins = Array.from({ length: binCount }, (_, index) => ({ start: minimum + index * binWidth, end: index === binCount - 1 ? maximum : minimum + (index + 1) * binWidth, count: 0 }));
    values.forEach(value => {
      const index = Math.min(binCount - 1, Math.floor((value - minimum) / binWidth));
      bins[index].count += 1;
    });
    const maxCount = Math.max(1, ...bins.map(bin => bin.count));
    const yStep = Math.max(1, niceStep(maxCount, 5)), yMax = Math.ceil(maxCount / yStep) * yStep;
    const x = value => left + (value - minimum) / (maximum - minimum) * plotWidth;
    const y = value => top + plotHeight - value / yMax * plotHeight;
    const svg = chartStart(id, width, height);
    for (let value = 0; value <= yMax; value += yStep) {
      svg.append(svgEl('line', { x1: left, y1: y(value), x2: width - right, y2: y(value), class: 'grid-line' }));
      chartText(svg, left - 12, y(value) + 4, integer.format(value), 'axis-text', 'end');
    }
    bins.forEach((bin, index) => {
      const rect = svgEl('rect', { x: x(bin.start) + 1, y: y(bin.count), width: Math.max(1, x(bin.end) - x(bin.start) - 2), height: Math.max(1, top + plotHeight - y(bin.count)), class: 'bar-main', tabindex: 0 });
      addTitle(rect, `Distance bin ${decimal.format(bin.start)} to ${decimal.format(bin.end)} miles\nSales: ${integer.format(bin.count)}`); svg.append(rect);
    });
    const tickCount = 5;
    for (let i = 0; i <= tickCount; i += 1) {
      const value = minimum + (maximum - minimum) * i / tickCount;
      chartText(svg, x(value), height - 50, decimal.format(value), 'axis-text');
    }
    const medianX = x(middle);
    const reference = svgEl('line', { x1: medianX, y1: top, x2: medianX, y2: top + plotHeight, class: 'median-reference', tabindex: 0 });
    addTitle(reference, `Median distance: ${decimal.format(middle)} miles`); svg.append(reference);
    chartText(svg, width / 2, height - 15, 'Miles to campus', 'axis-title');
    chartText(svg, 20, top + plotHeight / 2, 'Sales (count)', 'axis-title', 'middle', { transform: `rotate(-90 20 ${top + plotHeight / 2})` });
  }

  function populateSelect(select, values, formatValue = value => String(value)) {
    select.replaceChildren();
    values.forEach(value => {
      const option = document.createElement('option');
      option.value = String(value); option.textContent = formatValue(value); select.append(option);
    });
    select.disabled = values.length === 0;
  }

  function option(select, value, label, group = null) {
    const item = document.createElement('option');
    item.value = String(value); item.textContent = label;
    (group || select).append(item);
    return item;
  }

  function drawCityMap(svg, cityLocations, filteredRows, locationSelect) {
    const targetId = svg.id;
    const width = 860, height = 470, left = 70, right = 24, top = 24, bottom = 52;
    const west = -126, east = -66, south = 24, north = 50;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const x = longitude => left + (longitude - west) / (east - west) * plotWidth;
    const y = latitude => top + (north - latitude) / (north - south) * plotHeight;
    const chart = chartStart(targetId, width, height);
    chart.classList.add('map-svg');
    chart.append(svgEl('rect', { x: 0, y: 0, width, height, rx: 10, fill: 'var(--map-bg)' }));
    [-120,-110,-100,-90,-80,-70].forEach(longitude => {
      chart.append(svgEl('line', { x1:x(longitude), y1:top, x2:x(longitude), y2:height-bottom, class:'map-grid-line' }));
      chartText(chart, x(longitude), height - 24, `${Math.abs(longitude)}°W`, 'axis-text');
    });
    [25,30,35,40,45,50].forEach(latitude => {
      chart.append(svgEl('line', { x1:left, y1:y(latitude), x2:width-right, y2:y(latitude), class:'map-grid-line' }));
      chartText(chart, left - 10, y(latitude) + 4, `${latitude}°N`, 'axis-text', 'end');
    });

    // A schematic mainland outline provides geographic context; all city markers use CSV medians.
    const outline = [[-124.7,48.5],[-124.2,42],[-122.8,40],[-122,38],[-120,37],[-119,35],[-117,34],[-116,32.5],[-114.7,32.7],[-111,31.3],[-109,31.3],[-108,31.8],[-106.5,31.8],[-104.5,29.8],[-102.5,29.5],[-100,29],[-98,26],[-97,26],[-96,28],[-94,29],[-92,29],[-90,29],[-89,30.2],[-87,30.3],[-85,30],[-83,29.8],[-81,25],[-80.2,25],[-80,28],[-80.5,30.5],[-81,32],[-79,33],[-78.5,34],[-77,35],[-76,37],[-75,38],[-74.5,40],[-73.5,41],[-72,41.5],[-71.5,42],[-70.2,43],[-69.8,45],[-71,45.2],[-73,45],[-75,44],[-77,43],[-79,43],[-80.5,42],[-82,41.7],[-83,41.8],[-84.5,41.8],[-86.6,42],[-88,45],[-90,47],[-92,48],[-95,49],[-100,49],[-105,49],[-110,49],[-115,49],[-120,49],[-124.7,48.5]];
    const d = outline.map(([longitude, latitude], index) => `${index ? 'L' : 'M'} ${x(longitude)} ${y(latitude)}`).join(' ') + ' Z';
    chart.append(svgEl('path', { d, class:'map-land' }));

    const salesByCity = groupBy(filteredRows, row => row.label);
    const maxCount = Math.max(1, ...[...salesByCity.values()].map(rows => rows.length));
    const selectedLocation = locationSelect.value;
    cityLocations.forEach(city => {
      const count = salesByCity.get(city.label)?.length || 0;
      const point = svgEl('circle', {
        cx:x(city.longitude), cy:y(city.latitude), r:5 + 7 * Math.sqrt(count / maxCount),
        class:`map-city-point${selectedLocation === `city|${city.label}` || selectedLocation === `campus|${city.campus}` ? ' selected' : ''}`,
        tabindex:0, role:'button', 'aria-label':`${city.label}, ${city.campus}; ${integer.format(count)} matching sales`,
        'data-city':city.label
      });
      addTitle(point, `${city.label}\nCampus area: ${city.campus}\nMedian sales location: ${city.latitude.toFixed(4)}°N, ${Math.abs(city.longitude).toFixed(4)}°W\nMatching sales under the shared filters: ${integer.format(count)}\nSelect to filter the overview to this city.`);
      const selectCity = () => { locationSelect.value = `city|${city.label}`; locationSelect.dispatchEvent(new Event('change', { bubbles:true })); };
      point.addEventListener('click', selectCity);
      point.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectCity(); } });
      chart.append(point);
    });
    chartText(chart, left + plotWidth/2, height - 3, 'Longitude', 'axis-title');
  }

  function setupOverview({ allRows, validRows, cities, campuses }) {
    document.getElementById('loading-status').hidden = true;
    const locationSelect = document.getElementById('global-location');
    const yearSelect = document.getElementById('global-year');
    const bedsSelect = document.getElementById('global-beds');
    const priceMin = document.getElementById('global-price-min'), priceMax = document.getElementById('global-price-max');
    const distanceMin = document.getElementById('global-distance-min'), distanceMax = document.getElementById('global-distance-max');
    const distanceMinSlider = document.getElementById('global-distance-min-slider'), distanceMaxSlider = document.getElementById('global-distance-max-slider');
    const featureFields = { garage:'garage', basement:'basement', fireplace:'fireplace' };
    const featureSelects = Object.fromEntries(Object.keys(featureFields).map(key => [key, document.getElementById(`global-${key}`)]));
    const cityA = document.getElementById('compare-city-a'), cityB = document.getElementById('compare-city-b');
    const sortSelect = document.getElementById('overview-sort'), sortDirectionButton = document.getElementById('overview-sort-direction');
    const distanceValues = allRows.map(row => row.miles).filter(value => value !== null);
    const distanceDomainMin = Math.min(...distanceValues), distanceDomainMax = Math.max(...distanceValues);
    const years = uniqueSorted(allRows.map(row => row.saleDate?.year).filter(value => value !== undefined), true);
    const bedroomValues = uniqueSorted(allRows.map(row => row.beds).filter(value => value !== null), true);
    const cityMetadata = [...groupBy(allRows.filter(row => row.latitude !== null && row.longitude !== null), row => row.label)].map(([label, rows]) => ({
      label, campus:rows[0].university, latitude:median(rows.map(row => row.latitude)), longitude:median(rows.map(row => row.longitude))
    })).sort(byName);
    let sortKey = 'city', sortDirection = 1;

    locationSelect.replaceChildren();
    option(locationSelect, 'all', 'All locations');
    const campusGroup = document.createElement('optgroup'); campusGroup.label = 'Campus areas';
    campuses.forEach(value => option(locationSelect, `campus|${value}`, value, campusGroup)); locationSelect.append(campusGroup);
    const cityGroup = document.createElement('optgroup'); cityGroup.label = 'Cities';
    cities.forEach(value => option(locationSelect, `city|${value}`, value, cityGroup)); locationSelect.append(cityGroup);
    yearSelect.replaceChildren(); option(yearSelect, 'all', 'All sale years'); years.forEach(value => option(yearSelect, value, String(value)));
    bedsSelect.replaceChildren(); option(bedsSelect, 'all', 'Any bedroom count'); bedroomValues.forEach(value => option(bedsSelect, value, `${integer.format(value)} ${value === 1 ? 'bedroom' : 'bedrooms'}`));
    populateSelect(cityA, cities); populateSelect(cityB, cities);
    if (cities[0]) cityA.value = cities[0]; if (cities[1]) cityB.value = cities[1];

    [distanceMinSlider,distanceMaxSlider].forEach(slider => { slider.min=distanceDomainMin; slider.max=distanceDomainMax; slider.step='0.1'; });
    [distanceMin,distanceMax].forEach(input => { input.min=distanceDomainMin; input.max=distanceDomainMax; input.step='0.1'; });
    distanceMin.value=distanceDomainMin; distanceMax.value=distanceDomainMax;

    function allowed(select, value, fallback) { return [...select.options].some(item => item.value === String(value)) ? String(value) : fallback; }
    function clampDistance(value, fallback) {
      const parsed=number(value);
      return parsed === null ? fallback : Math.max(distanceDomainMin, Math.min(distanceDomainMax, parsed));
    }
    function loadUrlState() {
      const params = new URLSearchParams(location.search);
      locationSelect.value = allowed(locationSelect, params.get('loc') || 'all', 'all');
      yearSelect.value = allowed(yearSelect, params.get('year') || 'all', 'all');
      bedsSelect.value = allowed(bedsSelect, params.get('beds') || 'all', 'all');
      priceMin.value = params.has('pmin') ? params.get('pmin') : VALID_MIN;
      priceMax.value = params.has('pmax') ? params.get('pmax') : VALID_MAX;
      distanceMin.value = clampDistance(params.get('dmin'), distanceDomainMin);
      distanceMax.value = clampDistance(params.get('dmax'), distanceDomainMax);
      if (number(distanceMin.value) > number(distanceMax.value)) distanceMin.value = distanceMax.value;
      Object.values(featureSelects).forEach(select => { select.value = allowed(select, params.get(select.id.replace('global-','')) || 'any', 'any'); });
      if (params.has('ca')) cityA.value = allowed(cityA, params.get('ca'), cityA.value);
      if (params.has('cb')) cityB.value = allowed(cityB, params.get('cb'), cityB.value);
      distanceMinSlider.value = distanceMin.value; distanceMaxSlider.value = distanceMax.value;
    }

    function syncDistance(source) {
      let low=number(distanceMin.value), high=number(distanceMax.value);
      if (source === distanceMinSlider) low=number(distanceMinSlider.value);
      if (source === distanceMaxSlider) high=number(distanceMaxSlider.value);
      low=clampDistance(low,distanceDomainMin); high=clampDistance(high,distanceDomainMax);
      if (low > high) { if (source === distanceMinSlider || source === distanceMin) high=low; else low=high; }
      distanceMin.value=low; distanceMax.value=high; distanceMinSlider.value=low; distanceMaxSlider.value=high;
    }

    function writeUrl() {
      const params = new URLSearchParams({
        loc:locationSelect.value, year:yearSelect.value, beds:bedsSelect.value,
        pmin:priceMin.value, pmax:priceMax.value, dmin:distanceMin.value, dmax:distanceMax.value,
        garage:featureSelects.garage.value, basement:featureSelects.basement.value, fireplace:featureSelects.fireplace.value,
        ca:cityA.value, cb:cityB.value
      });
      history.replaceState(null,'',`${location.pathname}?${params.toString()}${location.hash}`);
    }

    function filterRows(includeLocation) {
      const lowPrice=number(priceMin.value), highPrice=number(priceMax.value);
      const lowDistance=number(distanceMin.value), highDistance=number(distanceMax.value);
      if (lowPrice === null || highPrice === null || lowPrice > highPrice || lowDistance === null || highDistance === null) return [];
      const selectedLocation=locationSelect.value, selectedYear=yearSelect.value, selectedBeds=bedsSelect.value;
      return validRows.filter(row => {
        if (row.price < lowPrice || row.price > highPrice) return false;
        if (selectedYear !== 'all' && row.saleDate?.year !== Number(selectedYear)) return false;
        if (selectedBeds !== 'all' && row.beds !== Number(selectedBeds)) return false;
        if (row.miles === null || row.miles < lowDistance || row.miles > highDistance) return false;
        for (const [key,field] of Object.entries(featureFields)) {
          const wanted=featureSelects[key].value;
          if (wanted === 'unknown' && row[field] !== null) return false;
          if ((wanted === '0' || wanted === '1') && row[field] !== Number(wanted)) return false;
        }
        if (includeLocation && selectedLocation !== 'all') {
          const [type,value]=selectedLocation.split('|');
          if (type === 'city' && row.label !== value) return false;
          if (type === 'campus' && row.university !== value) return false;
        }
        return true;
      });
    }

    function makeCityStats(rows) {
      return [...groupBy(rows,row=>row.label)].map(([label,group])=>({
        label,campus:group[0].university,count:group.length,medianPrice:median(group.map(row=>row.price)),
        medianMiles:median(group.filter(row=>row.miles!==null).map(row=>row.miles))
      }));
    }

    function renderOverviewTable(rows) {
      const tbody=document.getElementById('overview-table-body'); tbody.replaceChildren();
      const keys={city:'label',campus:'campus',count:'count',median:'medianPrice',distance:'medianMiles'};
      const sorted=[...rows].sort((a,b)=>{
        const av=a[keys[sortKey]],bv=b[keys[sortKey]];
        if (av===null || av===undefined) return bv===null || bv===undefined ? a.label.localeCompare(b.label) : 1;
        if (bv===null || bv===undefined) return -1;
        const result=typeof av==='string' ? av.localeCompare(bv) : av-bv;
        return result*sortDirection;
      });
      sorted.forEach(row=>{
        const tr=document.createElement('tr');
        const values=[row.label,row.campus,integer.format(row.count),currency.format(row.medianPrice),row.medianMiles===null?'n/a':`${decimal.format(row.medianMiles)} mi`];
        values.forEach((value,index)=>{
          const td=document.createElement('td');td.dataset.label=['City','Campus area','Sales','Median price','Median miles'][index];
          if(index===0){const button=document.createElement('button');button.type='button';button.className='table-city-select';button.textContent=value;button.addEventListener('click',event=>{event.stopPropagation();locationSelect.value=`city|${row.label}`;updateOverview();});td.append(button);}
          else td.textContent=value;
          if(index>1)td.classList.add('num');tr.append(td);
        });tbody.append(tr);
      });
      document.querySelectorAll('#overview-table thead th').forEach(th=>{
        const active=th.dataset.sort===sortKey;th.setAttribute('aria-sort',active?(sortDirection===1?'ascending':'descending'):'none');
        const button=th.querySelector('button');button.textContent=button.dataset.label;
      });
      sortSelect.value=sortKey;
      sortDirectionButton.textContent=sortDirection===1?'Ascending':'Descending';
    }

    function renderComparison(rows) {
      const grouped=groupBy(rows,row=>row.label);
      [[cityA,'compare-result-a'],[cityB,'compare-result-b']].forEach(([select,id])=>{
        const matches=grouped.get(select.value)||[];const medPrice=median(matches.map(row=>row.price));
        const result=document.getElementById(id);result.replaceChildren();
        for(const [label,value] of [['Matching sales',integer.format(matches.length)],['Median sale price',medPrice===null?'No match':currency.format(medPrice)]]){
          const item=document.createElement('div'),term=document.createElement('span'),data=document.createElement('strong');term.textContent=label;data.textContent=value;item.append(term,data);result.append(item);
        }
      });
    }

    function updateOverview(updateAddress=true) {
      const filtered=filterRows(true), comparisonRows=filterRows(false);
      const emptyState=document.getElementById('overview-empty');
      const lowPrice=number(priceMin.value),highPrice=number(priceMax.value);
      emptyState.hidden=filtered.length>0;
      if(lowPrice===null||highPrice===null)emptyState.textContent='Enter both ends of the sale-price range to see matching homes.';
      else if(lowPrice>highPrice)emptyState.textContent='The minimum price is above the maximum price. Adjust the range to continue.';
      else emptyState.textContent='No sales match these filters. Try widening the price or distance range, or reset the shared filters.';
      const days=filtered.filter(row=>row.daysOnMarket!==null).map(row=>row.daysOnMarket);
      document.getElementById('overview-count').textContent=integer.format(filtered.length);
      document.getElementById('overview-median').textContent=filtered.length?currency.format(median(filtered.map(row=>row.price))):'No matching sales';
      document.getElementById('overview-days').textContent=days.length?`${decimal.format(median(days))} days`:'No usable date pairs';
      renderOverviewTable(makeCityStats(filtered));
      renderComparison(comparisonRows);
      drawCityMap(document.getElementById('city-map'),cityMetadata,filtered,locationSelect);
      if(updateAddress)writeUrl();
    }

    function resetFilters() {
      locationSelect.value='all';yearSelect.value='all';bedsSelect.value='all';
      priceMin.value=VALID_MIN;priceMax.value=VALID_MAX;
      distanceMin.value=distanceDomainMin;distanceMax.value=distanceDomainMax;
      distanceMinSlider.value=distanceDomainMin;distanceMaxSlider.value=distanceDomainMax;
      Object.values(featureSelects).forEach(select=>select.value='any');
      cityA.value=cities[0]||'';cityB.value=cities[1]||cities[0]||'';updateOverview();
    }

    loadUrlState();
    [locationSelect,yearSelect,bedsSelect,priceMin,priceMax,...Object.values(featureSelects),cityA,cityB].forEach(control=>control.addEventListener('input',()=>updateOverview()));
    [locationSelect,yearSelect,bedsSelect,...Object.values(featureSelects),cityA,cityB].forEach(control=>control.addEventListener('change',()=>updateOverview()));
    [priceMin,priceMax].forEach(control=>control.addEventListener('change',()=>updateOverview()));
    distanceMin.addEventListener('input',()=>{syncDistance(distanceMin);updateOverview();});
    distanceMax.addEventListener('input',()=>{syncDistance(distanceMax);updateOverview();});
    distanceMinSlider.addEventListener('input',()=>{syncDistance(distanceMinSlider);updateOverview();});
    distanceMaxSlider.addEventListener('input',()=>{syncDistance(distanceMaxSlider);updateOverview();});
    document.getElementById('reset-global-filters').addEventListener('click',resetFilters);
    document.getElementById('copy-filter-link').addEventListener('click',async()=>{
      const status=document.getElementById('share-status');
      try { await navigator.clipboard.writeText(location.href);status.textContent='Link copied.'; }
      catch { status.textContent='Copy the current address to share these filters.'; }
    });
    document.querySelectorAll('#overview-table th[data-sort]').forEach(th=>th.addEventListener('click',()=>{
      if(sortKey===th.dataset.sort)sortDirection*=-1;else{sortKey=th.dataset.sort;sortDirection=1;}updateOverview(false);
    }));
    sortSelect.addEventListener('change',()=>{if(sortKey===sortSelect.value)sortDirection*=-1;else{sortKey=sortSelect.value;sortDirection=1;}updateOverview(false);});
    sortDirectionButton.addEventListener('click',()=>{sortDirection*=-1;updateOverview(false);});
    addEventListener('popstate',()=>{loadUrlState();updateOverview(false);});
    updateOverview();
  }

  function render(data) {
    const { allRows, priceRows, validRows, cities, campuses } = data;
    setupOverview({ allRows, validRows, cities, campuses });

    // Q1: fixed median price scope.
    const q1 = [...groupBy(validRows, row => row.label)].map(([label, rows]) => ({ label, value: median(rows.map(row => row.price)), count: rows.length })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
    const q1Top = q1.length ? q1.filter(row => row.value === q1[0].value) : [];
    setFinding('q1-answer', q1Top.length ? `${q1Top.map(row => row.label).join(', ')}${q1Top.length > 1 ? ' tie for' : ' has'} the highest median sale price at ${currency.format(q1Top[0].value)}.` : 'No city has a valid-price sale to calculate a median.');
    emphasizeNames('q1-answer', q1Top.map(row => row.label));
    drawHorizontalBars('q1-chart', q1, { axisTitle: 'Median sale price (US dollars)', tickFormat: currency.format, valueFormat: currency.format, barClass: row => q1Top.some(top => top.label === row.label) ? 'bar-highlight' : 'bar-main', tooltip: row => `${row.label}\nMedian sale price: ${currency.format(row.value)}\nQualifying sales: ${integer.format(row.count)}` });

    // Q2: all usable sale prices; no valid-price cut.
    const q2 = [...groupBy(priceRows, row => row.label)].map(([label, rows]) => {
      const prices = rows.map(row => row.price), avg = mean(prices), med = median(prices);
      return { label, mean: avg, median: med, gap: med > 0 ? (avg - med) / med : null, count: rows.length, prices };
    }).sort((a, b) => a.label.localeCompare(b.label));
    const q2Ranked = q2.filter(row => row.gap !== null).sort((a, b) => b.gap - a.gap || a.label.localeCompare(b.label));
    const q2Top = q2Ranked.length ? q2Ranked.filter(row => row.gap === q2Ranked[0].gap) : [];
    const q2Leader = q2Top.length ? q2Top[0] : null;
    if (q2Top.length) {
      const top = q2Top[0], overFive = top.prices.filter(price => price > VALID_MAX), maxPrice = Math.max(...top.prices);
      const extremeText = overFive.length ? `${integer.format(overFive.length)} sales exceed $5,000,000, and the maximum is ${currency.format(maxPrice)}. This small group of extreme prices pulls the mean upward while the median is much less affected.` : `The highest sale in the city is ${currency.format(maxPrice)}; the upper tail of its observed prices pulls the mean above the median.`;
      setFinding('q2-answer', `${q2Top.map(row => row.label).join(', ')}${q2Top.length > 1 ? ' tie for' : ' has'} the largest mean-above-median gap at ${pct(top.gap)}. The mean is ${currency.format(top.mean)} and the median is ${currency.format(top.median)}. ${extremeText}`);
    } else setFinding('q2-answer', 'No city has a positive, usable median sale price for the percentage-gap calculation.');
    drawGroupedMeanMedian('q2-chart', q2);

    // Q3: competition ranks on means, all rows vs valid-price subset.
    const meansFor = rows => [...groupBy(rows, row => row.label)].map(([label, group]) => ({ label, mean: mean(group.map(row => row.price)) }));
    const allMeans = competitionRanks(meansFor(priceRows), 'mean');
    const validMeans = competitionRanks(meansFor(validRows), 'mean');
    const allByCity = new Map(allMeans.map(row => [row.label, row]));
    const validByCity = new Map(validMeans.map(row => [row.label, row]));
    const q3 = cities.map(label => ({ label, allMean: allByCity.get(label)?.mean ?? null, validMean: validByCity.get(label)?.mean ?? null, allRank: allByCity.get(label)?.rank ?? null, validRank: validByCity.get(label)?.rank ?? null })).filter(row => row.allRank !== null && row.validRank !== null);
    const moved = q3.filter(row => row.allRank !== row.validRank);
    const unchanged = q3.filter(row => row.allRank === row.validRank);
    const movementText = row => {
      const places = Math.abs(row.allRank - row.validRank);
      const direction = row.validRank < row.allRank ? 'up' : 'down';
      return `${row.label}: rank ${row.allRank} to ${row.validRank}, ${direction} ${integer.format(places)} ${places === 1 ? 'place' : 'places'}.`;
    };
    setFinding('q3-answer', `${moved.length ? `${moved.length} ${moved.length === 1 ? 'city changes' : 'cities change'} rank after applying the valid-price scope.` : 'No city changes rank after applying the valid-price scope.'}${unchanged.length ? ` Unchanged: ${unchanged.map(row => row.label).join('; ')}.` : ''}`, moved.map(movementText));
    drawSlope('q3-chart', q3);
    appendDataTable('q3-table', ['City', 'All rows mean', 'All rows rank', 'Valid-price mean', 'Valid-price rank'], [...q3].sort((a, b) => a.allRank - b.allRank || a.label.localeCompare(b.label)).map(row => [row.label, currency.format(row.allMean), integer.format(row.allRank), currency.format(row.validMean), integer.format(row.validRank)]));
    renderPriceInsight({ priceRows, validRows, q2Leader, q2Leaders: q2Top, q3, moved, unchanged });

    // Q4: fixed valid-price medians, sale_date year.
    const q4 = campuses.map(label => {
      const campusRows = validRows.filter(row => row.university === label);
      const med2024 = median(campusRows.filter(row => row.saleDate?.year === 2024).map(row => row.price));
      const med2025 = median(campusRows.filter(row => row.saleDate?.year === 2025).map(row => row.price));
      return { label, median2024: med2024, median2025: med2025, change: med2024 !== null && med2024 !== 0 && med2025 !== null ? (med2025 - med2024) / med2024 : null };
    }).sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity) || a.label.localeCompare(b.label));
    const q4Changes = q4.filter(row => row.change !== null);
    const largestIncrease = q4Changes.filter(row => row.change > 0 && row.change === Math.max(...q4Changes.map(item => item.change)));
    const decreases = q4Changes.filter(row => row.change < 0);
    const q4Items = q4.map(row => `${row.label}: 2024 median ${row.median2024 === null ? 'n/a' : currency.format(row.median2024)}; 2025 median ${row.median2025 === null ? 'n/a' : currency.format(row.median2025)}; change ${pct(row.change)}.`);
    const q4Lead = `${largestIncrease.length ? `Largest increase: ${largestIncrease.map(row => row.label).join(', ')} at ${pct(largestIncrease[0].change)}.` : 'No campus area has a positive change with medians available in both years.'} ${decreases.length ? `Decreases: ${decreases.map(row => `${row.label} (${pct(row.change)})`).join('; ')}.` : 'No campus area has a decrease.'}`;
    setFinding('q4-answer', q4Lead, q4Items);
    drawDivergingBars('q4-chart', q4);

    // Q5: fixed valid-price days-on-market medians.
    const usableMarketRows = validRows.filter(row => row.daysOnMarket !== null);
    const q5 = campuses.map(label => {
      const rows = usableMarketRows.filter(row => row.university === label);
      return { label, value: median(rows.map(row => row.daysOnMarket)), count: rows.length };
    }).sort((a, b) => (a.value ?? Infinity) - (b.value ?? Infinity) || a.label.localeCompare(b.label));
    const q5Available = q5.filter(row => row.value !== null);
    const fastest = q5Available.length ? q5Available.filter(row => row.value === q5Available[0].value) : [];
    const slowestValue = q5Available.length ? q5Available[q5Available.length - 1].value : null;
    const slowest = q5Available.filter(row => row.value === slowestValue);
    setFinding('q5-answer', fastest.length ? `Fastest: ${fastest.map(row => row.label).join(', ')} at ${fmtDay(fastest[0].value)}. Slowest: ${slowest.map(row => row.label).join(', ')} at ${fmtDay(slowestValue)}.` : 'No campus area has valid-price sales with both listing and contract dates.', q5.map(row => `${row.label}: ${row.value === null ? 'n/a' : fmtDay(row.value)} median (${integer.format(row.count)} sales with both dates).`));
    drawHorizontalBars('q5-chart', q5, { axisTitle: 'Median days on market (days)', tickFormat: value => decimal.format(value), valueFormat: value => fmtDay(value), tooltip: row => `${row.label}\nMedian days on market: ${row.value === null ? 'n/a' : fmtDay(row.value)}\nSales with usable dates: ${integer.format(row.count)}` });

    // Q6: tax and sale totals from the same eligible rows.
    const taxEligible = validRows.filter(row => row.tax !== null && row.tax > 0 && row.tax < .1 * row.price);
    const q6 = campuses.map(label => {
      const rows = taxEligible.filter(row => row.university === label);
      const taxTotal = rows.reduce((sum, row) => sum + row.tax, 0);
      const saleTotal = rows.reduce((sum, row) => sum + row.price, 0);
      return { label, taxTotal, saleTotal, count: rows.length, value: saleTotal > 0 ? taxTotal / saleTotal : null };
    }).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.label.localeCompare(b.label));
    const taxWithData = q6.filter(row => row.value !== null);
    const topTax = taxWithData.length ? q6.filter(row => row.value === taxWithData[0].value) : [];
    const bottomTax = taxWithData.length ? q6.filter(row => row.value === taxWithData[taxWithData.length - 1].value) : [];
    setFinding('q6-answer', taxWithData.length ? `Highest burden: ${topTax.map(row => row.label).join(', ')} at ${percent2.format(topTax[0].value)}. Lowest burden: ${bottomTax.map(row => row.label).join(', ')} at ${percent2.format(bottomTax[0].value)}.` : 'No campus area has eligible tax and sale totals.', q6.map(row => `${row.label}: ${percent2.format(row.value)} burden; ${currency.format(row.taxTotal)} total eligible tax over ${currency.format(row.saleTotal)} in total eligible sale price (${integer.format(row.count)} sales).`));
    drawHorizontalBars('q6-chart', q6, { axisTitle: 'Aggregate annual property tax burden (%)', tickFormat: value => percent2.format(value), valueFormat: value => percent2.format(value), tooltip: row => `${row.label}\nTotal eligible annual tax: ${currency.format(row.taxTotal)}\nTotal eligible sale price: ${currency.format(row.saleTotal)}\nEligible sales: ${integer.format(row.count)}\nTax burden: ${percent2.format(row.value)}` });

    // Q7: independent bedroom selector, valid-price rows only.
    const bedSelect = document.getElementById('q7-beds');
    const bedCounts = uniqueSorted(allRows.map(row => row.beds).filter(value => value !== null), true);
    populateSelect(bedSelect, bedCounts, value => `${integer.format(value)} ${value === 1 ? 'bedroom' : 'bedrooms'}`);
    function updateQ7() {
      const beds = number(bedSelect.value);
      const rows = beds === null ? [] : validRows.filter(row => row.beds === beds);
      const grouped = [...groupBy(rows, row => row.label)].map(([label, group]) => ({ label, value: median(group.map(row => row.price)), count: group.length })).sort((a, b) => a.value - b.value || a.label.localeCompare(b.label));
      const lowest = grouped.length ? grouped.filter(row => row.value === grouped[0].value) : [];
      const bedLabel = beds === null ? 'selected bedroom count' : `${integer.format(beds)} ${beds === 1 ? 'bedroom' : 'bedrooms'}`;
      setFinding('q7-answer', lowest.length ? `${lowest.map(row => row.label).join(', ')}${lowest.length > 1 ? ' tie for' : ' has'} the lowest median sale price for ${bedLabel}, at ${currency.format(lowest[0].value)} (${integer.format(lowest[0].count)} qualifying sales).` : `No valid-price sales are available for ${bedLabel}.`);
      emphasizeNames('q7-answer', lowest.map(row => row.label));
      drawHorizontalBars('q7-chart', grouped, { axisTitle: `Median sale price for ${bedLabel} (US dollars)`, tickFormat: currency.format, valueFormat: currency.format, barClass: row => lowest.some(city => city.label === row.label) ? 'bar-highlight' : 'bar-main', tooltip: row => `${row.label}\nMedian sale price: ${currency.format(row.value)}\nQualifying sales: ${integer.format(row.count)}` });
    }
    bedSelect.addEventListener('change', updateQ7);
    updateQ7();

    // Q8: separate arbitrary inclusive price inputs, intersected with valid scope.
    const q8Min = document.getElementById('q8-min'), q8Max = document.getElementById('q8-max');
    function updateQ8() {
      const minimum = number(q8Min.value), maximum = number(q8Max.value);
      if (minimum === null || maximum === null) { setFinding('q8-answer', 'Enter both a minimum and a maximum sale price.'); return emptyChart('q8-chart', 'Enter both price limits to see results.'); }
      if (minimum > maximum) { setFinding('q8-answer', 'The minimum price must be less than or equal to the maximum price.'); return emptyChart('q8-chart', 'Price range is invalid: minimum exceeds maximum.'); }
      const scoped = validRows.filter(row => row.price >= minimum && row.price <= maximum && row.daysOnMarket !== null);
      const grouped = [...groupBy(scoped, row => row.label)].map(([label, rows]) => ({ label, value: median(rows.map(row => row.daysOnMarket)), count: rows.length })).sort((a, b) => a.value - b.value || a.label.localeCompare(b.label));
      const shortest = grouped.length ? grouped.filter(row => row.value === grouped[0].value) : [];
      setFinding('q8-answer', shortest.length ? `${shortest.map(row => row.label).join(', ')}${shortest.length > 1 ? ' tie for' : ' has'} the shortest median days on market at ${fmtDay(shortest[0].value)}. Selected range: ${fmtDateRange(minimum, maximum)}.` : `No sales with usable listing and contract dates fall within ${fmtDateRange(minimum, maximum)} and the valid-price scope.`, shortest.map(row => `${row.label}: ${fmtDay(row.value)} median using ${integer.format(row.count)} ${row.count === 1 ? 'sale' : 'sales'} with both dates.`));
      emphasizeNames('q8-answer', shortest.map(row => row.label));
      drawHorizontalBars('q8-chart', grouped, { axisTitle: 'Median days on market (days)', tickFormat: value => decimal.format(value), valueFormat: value => fmtDay(value), barClass: row => shortest.some(city => city.label === row.label) ? 'bar-highlight' : 'bar-main', tooltip: row => `${row.label}\nMedian days on market: ${fmtDay(row.value)}\nSales used (both dates present): ${integer.format(row.count)}\nSelected range: ${fmtDateRange(minimum, maximum)}` });
    }
    q8Min.addEventListener('input', updateQ8); q8Max.addEventListener('input', updateQ8);
    updateQ8();

    // Q9: independent city/year selectors and all valid sale dates (no price scope).
    const citySelect = document.getElementById('q9-city'), yearSelect = document.getElementById('q9-year');
    const years = uniqueSorted(allRows.map(row => row.saleDate?.year).filter(value => value !== undefined), true);
    populateSelect(citySelect, cities);
    populateSelect(yearSelect, years, value => String(value));
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    function updateQ9() {
      const city = citySelect.value, year = number(yearSelect.value);
      const counts = Array.from({ length: 12 }, () => 0);
      if (city && year !== null) allRows.forEach(row => { if (row.label === city && row.saleDate?.year === year) counts[row.saleDate.month - 1] += 1; });
      const months = monthNames.map((month, index) => ({ month, count: counts[index] }));
      const most = Math.max(...counts), leaders = months.filter(item => item.count === most);
      setFinding('q9-answer', city && year !== null ? `${leaders.map(item => item.month).join(', ')}${leaders.length > 1 ? ' tie for' : ' has'} the most sales for ${city} in ${year}, with ${integer.format(most)} ${most === 1 ? 'sale' : 'sales'}. All 12 months are shown.` : 'Choose a city and year to see monthly sales.');
      drawLineChart('q9-chart', months, city || 'Selected city', year ?? 'Selected year');
    }
    citySelect.addEventListener('change', updateQ9); yearSelect.addEventListener('change', updateQ9);
    updateQ9();

    // Q10: independent campus, maximum budget and minimum-bedroom inputs.
    const campusSelect = document.getElementById('q10-campus');
    const budgetInput = document.getElementById('q10-budget'), minBedsInput = document.getElementById('q10-beds');
    populateSelect(campusSelect, campuses);
    function updateQ10() {
      const campus = campusSelect.value, budget = number(budgetInput.value), minBeds = number(minBedsInput.value);
      if (budget === null || minBeds === null) { setFinding('q10-answer', 'Enter a maximum budget and minimum bedroom count.'); return emptyChart('q10-chart', 'Enter a budget and minimum bedroom count to see results.'); }
      const qualifying = validRows.filter(row => row.university === campus && row.price <= budget && row.beds !== null && row.beds >= minBeds);
      const distances = qualifying.filter(row => row.miles !== null).map(row => row.miles);
      const distanceMedian = median(distances);
      const prefix = `${campus}, maximum budget ${fmtAmount(budget)}, minimum ${decimal.format(minBeds)} ${minBeds === 1 ? 'bedroom' : 'bedrooms'}`;
      const resultText = distanceMedian === null ? `No usable campus distance is available among ${integer.format(qualifying.length)} qualifying sales for ${prefix}.` : `Median distance is ${decimal.format(distanceMedian)} miles for ${prefix}. ${integer.format(qualifying.length)} sales qualify; ${integer.format(distances.length)} with usable distance values are used for the median.`;
      setFinding('q10-answer', resultText);
      if (distanceMedian === null) emptyChart('q10-chart', qualifying.length ? 'Qualifying sales have no usable distance values.' : 'No sales meet these filters.');
      else drawHistogram('q10-chart', distances, distanceMedian);
    }
    campusSelect.addEventListener('change', updateQ10); budgetInput.addEventListener('input', updateQ10); minBedsInput.addEventListener('input', updateQ10);
    updateQ10();
  }

  fetch('data/college_town_home_sales.csv')
    .then(response => { if (!response.ok) throw new Error(`Could not load sales data (${response.status}).`); return response.text(); })
    .then(csv => {
      const records = parseCSV(csv);
      const headers = records.shift();
      const index = Object.fromEntries(headers.map((header, position) => [header, position]));
      const rows = records.map(fields => {
        const listDate = isoDate(fields[index.list_date]);
        const contractDate = isoDate(fields[index.contract_date]);
        const saleDate = isoDate(fields[index.sale_date]);
        const city = fields[index.city], state = fields[index.state];
        return {
          listingId: fields[index.listing_id], city, state, label: `${city}, ${state}`,
          university: fields[index.university], price: number(fields[index.sale_price]),
          beds: number(fields[index.beds]), tax: number(fields[index.tax_annual_amount]),
          miles: number(fields[index.miles_to_campus]), latitude: number(fields[index.latitude]), longitude: number(fields[index.longitude]),
          livingArea: number(fields[index.living_area_sqft]), yearBuilt: number(fields[index.year_built]),
          garage: number(fields[index.has_garage]), basement: number(fields[index.has_basement]), fireplace: number(fields[index.has_fireplace]),
          listDate, contractDate, saleDate,
          daysOnMarket: listDate && contractDate ? (contractDate.epoch - listDate.epoch) / 86400000 : null
        };
      });
      const allRows = rows;
      const priceRows = allRows.filter(row => row.price !== null);
      const validRows = priceRows.filter(row => row.price >= VALID_MIN && row.price <= VALID_MAX);
      const cities = uniqueSorted(allRows.map(row => row.label));
      const campuses = uniqueSorted(allRows.map(row => row.university).filter(Boolean));
      render({ allRows, priceRows, validRows, cities, campuses });
    })
    .catch(error => {
      const loading=document.getElementById('loading-status');
      loading.hidden=false; loading.classList.add('error'); loading.textContent=`We couldn’t load the sales data. ${error.message}`;
      document.getElementById('overview-empty').hidden=false;
      document.getElementById('overview-empty').textContent='The market overview is unavailable until the sales data can be loaded.';
      ['overview-count','overview-median','overview-days'].forEach(id=>{document.getElementById(id).textContent='Unavailable';});
      ['compare-result-a','compare-result-b'].forEach(id=>{document.getElementById(id).textContent='Unavailable until the data loads.';});
      document.querySelectorAll('.finding').forEach(element => {
        element.replaceChildren(); element.classList.add('error'); element.textContent = `Analysis data could not be loaded: ${error.message}`;
      });
      ['q1-chart','q2-chart','q3-chart','q4-chart','q5-chart','q6-chart','q7-chart','q8-chart','q9-chart','q10-chart'].forEach(id => emptyChart(id, 'Analysis data could not be loaded.'));
    });
})();
