/**
 * Lightweight zero-dependency Prometheus Metrics Registry
 * Exposes counters, gauges, and latency histograms in OpenMetrics / Prometheus text format.
 */

const counters = new Map(); // name -> Map<labelKey, value>
const gauges = new Map();   // name -> Map<labelKey, value>
const histograms = new Map(); // name -> { buckets, map: Map<labelKey, { counts: number[], sum, count }> }

const DEFAULT_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

function serializeLabels(labels = {}) {
  const keys = Object.keys(labels).sort();
  if (!keys.length) return '';
  return keys.map((k) => `${k}="${String(labels[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',');
}

function incCounter(name, labels = {}, delta = 1) {
  if (!counters.has(name)) counters.set(name, new Map());
  const m = counters.get(name);
  const lk = serializeLabels(labels);
  m.set(lk, (m.get(lk) || 0) + delta);
}

function setGauge(name, value, labels = {}) {
  if (!gauges.has(name)) gauges.set(name, new Map());
  gauges.get(name).set(serializeLabels(labels), Number(value) || 0);
}

function observeHistogram(name, value, labels = {}, buckets = DEFAULT_BUCKETS) {
  if (!histograms.has(name)) histograms.set(name, { buckets, map: new Map() });
  const h = histograms.get(name);
  const lk = serializeLabels(labels);
  if (!h.map.has(lk)) {
    h.map.set(lk, { counts: new Array(h.buckets.length).fill(0), sum: 0, count: 0 });
  }
  const rec = h.map.get(lk);
  rec.sum += value;
  rec.count += 1;
  for (let i = 0; i < h.buckets.length; i++) {
    if (value <= h.buckets[i]) rec.counts[i] += 1;
  }
}

function renderPrometheus() {
  const lines = [];
  const mem = process.memoryUsage();
  setGauge('process_resident_memory_bytes', mem.rss);
  setGauge('nodejs_heap_used_bytes', mem.heapUsed);
  setGauge('nodejs_heap_total_bytes', mem.heapTotal);
  setGauge('nodejs_uptime_seconds', Math.round(process.uptime()));

  for (const [name, m] of counters.entries()) {
    lines.push(`# TYPE ${name} counter`);
    for (const [lk, val] of m.entries()) {
      lines.push(lk ? `${name}{${lk}} ${val}` : `${name} ${val}`);
    }
  }
  for (const [name, m] of gauges.entries()) {
    lines.push(`# TYPE ${name} gauge`);
    for (const [lk, val] of m.entries()) {
      lines.push(lk ? `${name}{${lk}} ${val}` : `${name} ${val}`);
    }
  }
  for (const [name, h] of histograms.entries()) {
    lines.push(`# TYPE ${name} histogram`);
    for (const [lk, rec] of h.map.entries()) {
      const prefix = lk ? `${lk},` : '';
      for (let i = 0; i < h.buckets.length; i++) {
        lines.push(`${name}_bucket{${prefix}le="${h.buckets[i]}"} ${rec.counts[i]}`);
      }
      lines.push(`${name}_bucket{${prefix}le="+Inf"} ${rec.count}`);
      lines.push(lk ? `${name}_sum{${lk}} ${rec.sum.toFixed(6)}` : `${name}_sum ${rec.sum.toFixed(6)}`);
      lines.push(lk ? `${name}_count{${lk}} ${rec.count}` : `${name}_count ${rec.count}`);
    }
  }
  return lines.join('\n') + '\n';
}

module.exports = {
  incCounter,
  setGauge,
  observeHistogram,
  renderPrometheus
};
