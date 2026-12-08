const tooltipStyle = [
  'position:fixed', 'z-index:9999', 'box-sizing:border-box', 'max-width:min(320px,calc(100vw - 24px))',
  'padding:12px 14px', 'border:2px solid #6fbd82', 'background:#07120c', 'color:#e4efe3',
  'box-shadow:0 6px 20px #000c', 'font:500 12px/1.45 Inter,Arial,sans-serif', 'text-align:left',
  'pointer-events:none',
].join(';');

function setTooltip(el, value) {
  const tooltip = el._flightTooltip;
  const content = [value.title || 'FLIGHT CONTROL', value.description || '', value.meaning || ''];
  if (el._flightTooltipContent?.some((part, index) => part !== content[index])) {
    tooltip.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = content[0];
    title.style.cssText = 'display:block;margin-bottom:5px;color:#a5f2b4;font:800 12px ui-monospace,monospace;letter-spacing:.04em';
    tooltip.append(title);
    for (const [text, color] of [[content[1], '#e4efe3'], [content[2], '#f4dfa0']]) {
      if (!text) continue;
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      paragraph.style.cssText = `margin:4px 0 0;color:${color}`;
      tooltip.append(paragraph);
    }
    el._flightTooltipContent = content;
  }
  const bounds = el.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 24);
  tooltip.style.width = `${width}px`;
  tooltip.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, bounds.left + bounds.width / 2 - width / 2))}px`;
  tooltip.style.top = `${bounds.bottom + 168 < window.innerHeight ? bounds.bottom + 8 : Math.max(12, bounds.top - 168)}px`;
}

function show(el) {
  if (el._flightCallout) return;
  setTooltip(el, el._flightCalloutValue || {});
  el._flightTooltip.hidden = false;
}
function hide(el) { if (el._flightTooltip) el._flightTooltip.hidden = true; }

export const vCallout = {
  mounted(el, binding) {
    el._flightCalloutValue = binding.value;
    el._flightTooltip = document.createElement('div');
    el._flightTooltip.setAttribute('role', 'tooltip');
    el._flightTooltip.hidden = true;
    el._flightTooltip.style.cssText = tooltipStyle;
    document.body.append(el._flightTooltip);
    el._flightCalloutId = `flight-callout-${Math.random().toString(36).slice(2)}`;
    el._flightTooltip.id = el._flightCalloutId;
    el.setAttribute('aria-describedby', el._flightCalloutId);
    if (!el.matches('button,a,input,select,[tabindex]')) el.tabIndex = 0;
    el._flightShow = () => show(el);
    el._flightHide = () => hide(el);
    el.addEventListener('mouseenter', el._flightShow);
    el.addEventListener('mouseleave', el._flightHide);
    el.addEventListener('focus', el._flightShow);
    el.addEventListener('blur', el._flightHide);
  },
  updated(el, binding) {
    el._flightCalloutValue = binding.value;
    if (el._flightTooltip && !el._flightTooltip.hidden) setTooltip(el, binding.value);
  },
  unmounted(el) {
    el.removeEventListener('mouseenter', el._flightShow);
    el.removeEventListener('mouseleave', el._flightHide);
    el.removeEventListener('focus', el._flightShow);
    el.removeEventListener('blur', el._flightHide);
    el._flightTooltip?.remove();
  },
};
