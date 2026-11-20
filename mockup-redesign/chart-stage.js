/**
 * chart-stage.js — Universal Data Visualization & Accessible SVG Chart Helper
 *
 * Provides tooltip positioning, SVG export, and clean multi-series SVG line/bar
 * rendering with direct series labels and tabular-nums formatting.
 */
(function () {
  if (window.UDCharts) return;

  function createTooltip() {
    let tip = document.getElementById('ud-chart-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'ud-chart-tooltip';
      tip.style.cssText =
        'position:fixed;pointer-events:none;z-index:9999;background:rgba(15,23,42,0.95);' +
        'color:#f8fafc;border:1px solid rgba(255,255,255,0.16);border-radius:8px;padding:8px 10px;' +
        'font-size:12px;font-variant-numeric:tabular-nums;box-shadow:0 10px 25px rgba(0,0,0,0.4);' +
        'opacity:0;transition:opacity 0.12s ease;';
      document.body.appendChild(tip);
    }
    return {
      show(html, clientX, clientY) {
        tip.innerHTML = html;
        tip.style.opacity = '1';
        tip.style.left = Math.min(window.innerWidth - 220, clientX + 14) + 'px';
        tip.style.top = Math.max(12, clientY - 28) + 'px';
      },
      hide() {
        tip.style.opacity = '0';
      },
    };
  }

  function exportSvg(svgElement, filename = 'chart.svg') {
    if (!svgElement) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(svgElement);
    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  window.UDCharts = { createTooltip, exportSvg };
})();
