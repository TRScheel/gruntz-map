const tooltipStyle = [
  'position:fixed', 'z-index:2147483647', 'box-sizing:border-box', 'max-width:min(340px,calc(100vw - 24px))',
  'max-height:calc(100vh - 24px)', 'overflow:auto', 'padding:12px 14px', 'border:2px solid #8ee6a2',
  'background:#06130c', 'color:#f1f8f1', 'box-shadow:0 8px 24px #000e',
  'font:600 13px/1.5 Inter,Arial,sans-serif', 'text-align:left',
  'pointer-events:none',
].join(';');

function positionTooltip(el) {
  const tooltip = el._flightTooltip;
  if (!tooltip || tooltip.hidden) return;

  const bounds = el.getBoundingClientRect();
  const tooltipBounds = tooltip.getBoundingClientRect();
  const margin = 12;
  const gap = 8;
  const below = window.innerHeight - bounds.bottom - gap - margin;
  const above = bounds.top - gap - margin;
  const top = below >= tooltipBounds.height || below >= above
    ? Math.min(bounds.bottom + gap, window.innerHeight - tooltipBounds.height - margin)
    : Math.max(margin, bounds.top - tooltipBounds.height - gap);
  const left = Math.max(margin, Math.min(
    window.innerWidth - tooltipBounds.width - margin,
    bounds.left + bounds.width / 2 - tooltipBounds.width / 2,
  ));

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function setTooltip(el, value) {
  const tooltip = el._flightTooltip;
  const content = [value.title || 'FLIGHT CONTROL', value.description || '', value.meaning || ''];
  if (!el._flightTooltipContent || content.some((part, index) => part !== content[index])) {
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
  tooltip.style.width = `${Math.min(340, window.innerWidth - 24)}px`;
}

function show(el) {
  if (el._flightCallout) return;
  setTooltip(el, el._flightCalloutValue || {});
  el._flightTooltip.hidden = false;
  positionTooltip(el);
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
    el._flightReposition = () => positionTooltip(el);
    el.addEventListener('mouseenter', el._flightShow);
    el.addEventListener('mouseleave', el._flightHide);
    el.addEventListener('focus', el._flightShow);
    el.addEventListener('blur', el._flightHide);
    window.addEventListener('resize', el._flightReposition);
    window.addEventListener('scroll', el._flightReposition, true);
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
    window.removeEventListener('resize', el._flightReposition);
    window.removeEventListener('scroll', el._flightReposition, true);
    el._flightTooltip?.remove();
  },
};
