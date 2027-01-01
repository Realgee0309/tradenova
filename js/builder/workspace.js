import { CONFIG } from '../config.js';
import { TOOLBOX, registerBlocks } from './blocks.js';

let workspace = null;
let frameSerial = 0;
let fittingFlyout = false;
let flyoutScale = 1;

function xmlApi() {
  if (!window.Blockly) throw new Error('Blockly failed to load');
  return window.Blockly;
}

export function getWorkspace() {
  return workspace;
}

export function mountBuilder(container) {
  const Blockly = xmlApi();
  registerBlocks();
  if (workspace) {
    Blockly.svgResize(workspace);
    polishWorkspaceChrome();
    return workspace;
  }
  const theme = Blockly.Theme.defineTheme('tradenova', {
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#f7f8f9',
      toolboxBackgroundColour: '#ffffff',
      toolboxForegroundColour: '#1f2933',
      flyoutBackgroundColour: '#f4f6f7',
      flyoutForegroundColour: '#1f2933',
      flyoutOpacity: 1,
      scrollbarColour: '#9aa3ab',
      insertionMarkerColour: '#1f6f8b',
      cursorColour: '#1f6f8b',
    },
  });
  workspace = Blockly.inject(container, {
    toolbox: TOOLBOX,
    trashcan: true,
    scrollbars: false,
    renderer: 'zelos',
    theme: theme,
    media: 'https://cdn.jsdelivr.net/npm/blockly@11.2.2/media/',
    zoom: { controls: false, wheel: true, startScale: 0.85, maxScale: 1.6, minScale: 0.28 },
    move: { scrollbars: false, drag: true, wheel: true },
    grid: { spacing: 24, length: 0, colour: 'transparent', snap: false },
  });
  polishWorkspaceChrome();
  bindFlyoutScale();
  bindCategoryTap();
  workspace.addChangeListener((event) => {
    syncFlyoutChrome();
    if (workspace.isDragging && workspace.isDragging()) return;
    if (event && event.type === Blockly.Events.UI) return;
    try {
      const xml = Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace));
      localStorage.setItem(CONFIG.WORKSPACE_KEY, xml);
    } catch (e) {}
  });
  const toolbox = container.querySelector('.blocklyToolboxDiv') || document.querySelector('.blocklyToolboxDiv');
  if (toolbox) {
    toolbox.addEventListener('click', () => {
      syncFlyoutChrome();
      setTimeout(syncFlyoutChrome, 40);
      setTimeout(syncFlyoutChrome, 160);
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setTimeout(syncFlyoutChrome, 40);
  });
  document.addEventListener('pointerup', () => {
    setTimeout(syncFlyoutChrome, 40);
  });
  window.addEventListener('resize', () => {
    if (workspace) Blockly.svgResize(workspace);
    fitFlyout();
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => fitFlyout()).catch(() => {});
  }
  return workspace;
}

export function resizeBuilder() {
  if (workspace && window.Blockly) window.Blockly.svgResize(workspace);
  polishWorkspaceChrome();
}

export function setToolboxVisible(visible) {
  if (!workspace) return;
  const toolbox = workspace.getToolbox && workspace.getToolbox();
  if (toolbox && typeof toolbox.setVisible === 'function') toolbox.setVisible(!!visible);
  const flyout = workspace.getFlyout && workspace.getFlyout();
  if (!visible && flyout && typeof flyout.hide === 'function') flyout.hide();
  resizeBuilder();
  syncFlyoutChrome();
}

function workspaceBounds() {
  const blocks = workspace.getAllBlocks(false);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  blocks.forEach((block) => {
    const xy = block.getRelativeToSurfaceXY();
    const size = block.getHeightWidth();
    minX = Math.min(minX, xy.x);
    minY = Math.min(minY, xy.y);
    maxX = Math.max(maxX, xy.x + size.width);
    maxY = Math.max(maxY, xy.y + size.height);
  });
  return {
    minX,
    minY,
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
  };
}

export function frameRoot(narrow) {
  if (!workspace) return;
  const root = workspace.getBlocksByType('trade_definition', false)[0];
  if (!root) return;
  const host = document.getElementById('blocklyDiv');
  if (!host || host.clientWidth < 40 || host.clientHeight < 40) return;
  if (window.Blockly) window.Blockly.svgResize(workspace);
  const bounds = workspaceBounds();
  const metrics = workspace.getMetrics() || {};
  const viewWidth = metrics.viewWidth || host.clientWidth || (narrow ? 320 : 900);
  const viewHeight = metrics.viewHeight || host.clientHeight || (narrow ? 480 : 640);
  const left = narrow ? 16 : 28;
  const right = narrow ? 36 : 56;
  const top = narrow ? 16 : 28;
  const bottom = narrow ? 84 : 88;
  const maxScale = narrow ? 0.74 : 0.95;
  const fit = Math.min(
    (viewWidth - left - right) / bounds.width,
    (viewHeight - top - bottom) / bounds.height
  );
  let scale = Math.min(maxScale, Math.max(0.18, fit));
  if (narrow) {
    const trade = root.getHeightWidth();
    const tradeFit = (viewWidth - left - right) / Math.max(trade.width, 1);
    scale = Math.min(maxScale, Math.max(0.38, Math.min(scale, tradeFit, 0.68)));
  }
  workspace.setScale(scale);
  const fits = scale + 0.001 >= fit;
  if (typeof workspace.scroll === 'function') {
    const spareX = fits ? Math.max(0, viewWidth - left - right - bounds.width * scale) : 0;
    workspace.scroll(
      left + spareX / 2 - bounds.minX * scale,
      top - bounds.minY * scale
    );
  } else {
    workspace.centerOnBlock(root.id);
  }
  settleFrame(left, top, right, bottom);
}

function settleFrame(left, top, right, bottom) {
  const host = document.getElementById('blocklyDiv');
  if (!host || !workspace) return;
  const toolbox = document.querySelector('.blocklyToolboxDiv');
  const toolboxVisible = toolbox && getComputedStyle(toolbox).display !== 'none';
  const minLeft = toolboxVisible ? toolbox.getBoundingClientRect().right + 4 : host.getBoundingClientRect().left + 4;
  for (let i = 0; i < 5; i += 1) {
    const hostBox = host.getBoundingClientRect();
    const clipped = workspace.getAllBlocks(false).some((block) => {
      const box = block.getSvgRoot().getBoundingClientRect();
      return box.left < minLeft || box.right > hostBox.right - 4 || box.top < hostBox.top + 4 || box.bottom > hostBox.bottom - 8;
    });
    if (!clipped || workspace.scale <= 0.28) break;
    const next = Math.max(0.28, workspace.scale * 0.92);
    workspace.setScale(next);
    const bounds = workspaceBounds();
    const metrics = workspace.getMetrics() || {};
    const viewWidth = metrics.viewWidth || host.clientWidth;
    const spareX = Math.max(0, viewWidth - left - right - bounds.width * next);
    if (typeof workspace.scroll === 'function') {
      workspace.scroll(left + spareX / 2 - bounds.minX * next, top - bounds.minY * next);
    }
  }
}

export function frameRootWhenReady(narrow, tries) {
  const left = tries == null ? 24 : tries;
  const host = document.getElementById('blocklyDiv');
  if (host && host.clientWidth >= 40 && host.clientHeight >= 40) {
    frameRoot(narrow);
    return;
  }
  if (left > 0) requestAnimationFrame(() => frameRootWhenReady(narrow, left - 1));
}

export function scheduleFrame(narrow) {
  const serial = ++frameSerial;
  const run = () => {
    /* Framing closes an open flyout, so leave the view alone once one is open. */
    if (serial === frameSerial && !visibleFlyout()) frameRootWhenReady(narrow);
  };
  run();
  setTimeout(run, 180);
  setTimeout(run, 420);
}

export function loadXml(xmlText) {
  const Blockly = xmlApi();
  if (!workspace) throw new Error('Builder is not ready');
  const dom = Blockly.utils.xml.textToDom(xmlText);
  workspace.clear();
  Blockly.Xml.domToWorkspace(dom, workspace);
  localStorage.setItem(CONFIG.WORKSPACE_KEY, xmlText);
  Blockly.svgResize(workspace);
  scheduleFrame(window.innerWidth < 768);
}

export function workspaceXml() {
  const Blockly = xmlApi();
  if (!workspace) return '';
  return Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace));
}

export function downloadXml(filename) {
  const xml = workspaceXml();
  const blob = new Blob([xml], { type: 'text/xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'tradenova-bot.xml';
  link.click();
  URL.revokeObjectURL(url);
}

export function savedXml() {
  return localStorage.getItem(CONFIG.WORKSPACE_KEY) || '';
}

export function zoomBy(delta) {
  if (!workspace) return;
  frameSerial += 1;
  const next = Math.min(1.6, Math.max(0.22, workspace.scale + delta));
  workspace.setScale(next);
}

export function fitWorkspace() {
  scheduleFrame(window.innerWidth < 768);
}

function polishWorkspaceChrome() {
  const trash = document.querySelector('.blocklyTrash');
  if (trash && !trash.querySelector('.tn-trash')) {
    trash.querySelectorAll('image, clipPath').forEach((node) => node.remove());
    const mark = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    mark.setAttribute('class', 'tn-trash');
    mark.innerHTML = '<rect x="2" y="6" width="40" height="42" rx="6" fill="#ffffff" stroke="#cfd4d8"/><path d="M14 18h16M18 18v-3.2h8V18M16.5 22.5v16M22 22.5v16M27.5 22.5v16" fill="none" stroke="#5f6b76" stroke-width="1.7" stroke-linecap="round"/>';
    trash.appendChild(mark);
  }
  document.querySelectorAll('.blocklyTreeRow').forEach((row) => {
    const colour = row.style.borderLeftColor;
    if (colour) row.style.setProperty('--cat', colour);
  });
  bindFlyoutScale();
  syncFlyoutChrome();
}

function bindCategoryTap() {
  const toolbox = document.querySelector('.blocklyToolboxDiv');
  if (!toolbox || toolbox._tnTapBound) return;
  toolbox._tnTapBound = true;
  let press = null;
  toolbox.addEventListener('pointerdown', (event) => {
    const row = event.target.closest('.blocklyTreeRow, .blocklyToolboxCategory');
    if (!row || !workspace) {
      press = null;
      return;
    }
    const toolboxApi = workspace.getToolbox && workspace.getToolbox();
    const flyout = toolboxApi && toolboxApi.getFlyout && toolboxApi.getFlyout();
    const selected = toolboxApi && toolboxApi.getSelectedItem && toolboxApi.getSelectedItem();
    press = {
      name: (row.textContent || '').replace(/\s+/g, ' ').trim(),
      x: event.clientX,
      y: event.clientY,
      wasOpen: !!(flyout && flyout.isVisible && flyout.isVisible()),
      wasName: selected && selected.getName ? selected.getName() : '',
    };
  });
  toolbox.addEventListener('pointerup', (event) => {
    if (!press || !workspace) return;
    const start = press;
    press = null;
    const row = event.target.closest('.blocklyTreeRow, .blocklyToolboxCategory');
    const name = row ? (row.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (!name || name !== start.name) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
    setTimeout(() => {
      if (!workspace) return;
      const toolboxApi = workspace.getToolbox && workspace.getToolbox();
      if (!toolboxApi) return;
      const flyout = toolboxApi.getFlyout && toolboxApi.getFlyout();
      const open = !!(flyout && flyout.isVisible && flyout.isVisible());
      const selected = toolboxApi.getSelectedItem && toolboxApi.getSelectedItem();
      const selectedName = selected && selected.getName ? selected.getName() : '';
      if (open && selectedName === name) {
        syncFlyoutChrome();
        return;
      }
      if (start.wasOpen && start.wasName === name && !open) return;
      const items = toolboxApi.getToolboxItems ? toolboxApi.getToolboxItems() : [];
      const match = items.find((item) => item.getName && item.getName() === name);
      if (match && typeof toolboxApi.setSelectedItem === 'function') {
        toolboxApi.setSelectedItem(match);
        syncFlyoutChrome();
      }
    }, 60);
  });
}

function toolboxFlyout() {
  if (!workspace || !workspace.getToolbox) return null;
  const toolbox = workspace.getToolbox();
  return toolbox && toolbox.getFlyout ? toolbox.getFlyout() : null;
}

function bindFlyoutScale() {
  const flyout = toolboxFlyout();
  if (!flyout || flyout._tnScaleBound) return;
  flyout._tnScaleBound = true;
  flyout.getFlyoutScale = function () {
    return flyoutScale;
  };
  /* Blockly sizes the flyout to its blocks. On a phone it is a full-width drawer. */
  const position = flyout.position.bind(flyout);
  flyout.position = function () {
    const host = document.getElementById('blocklyDiv');
    if (host && window.innerWidth < 768) flyout.width_ = host.clientWidth;
    position();
  };
}

function flyoutContentWidth(flyout) {
  const flyWorkspace = flyout.getWorkspace();
  let maxWidth = 0;
  flyWorkspace.getTopBlocks(false).forEach((block) => {
    let width = block.getHeightWidth().width;
    if (block.outputConnection) width -= flyout.tabWidth_ || 0;
    maxWidth = Math.max(maxWidth, width);
  });
  (flyout.buttons_ || []).forEach((button) => {
    maxWidth = Math.max(maxWidth, button.width || 0);
  });
  return maxWidth + (flyout.MARGIN || 8) * 1.5 + (flyout.tabWidth_ || 8);
}

function availableFlyoutWidth() {
  const host = document.getElementById('blocklyDiv');
  const hostWidth = host ? host.clientWidth : window.innerWidth;
  const phone = window.innerWidth < 768;
  if (phone) return Math.max(220, hostWidth - 8);
  const toolbox = document.querySelector('.blocklyToolboxDiv');
  const toolboxWidth = toolbox && getComputedStyle(toolbox).display !== 'none'
    ? toolbox.getBoundingClientRect().width
    : 0;
  return Math.max(240, hostWidth - toolboxWidth - 12);
}

export function fitFlyout() {
  if (fittingFlyout || !workspace) return;
  const flyout = toolboxFlyout();
  if (!flyout || !flyout.isVisible || !flyout.isVisible()) return;
  fittingFlyout = true;
  try {
    bindFlyoutScale();
    const toolbox = workspace.getToolbox && workspace.getToolbox();
    if (toolbox && typeof toolbox.position === 'function') toolbox.position();
    flyoutScale = 1;
    flyout.reflow();
    const needed = flyoutContentWidth(flyout);
    const available = availableFlyoutWidth();
    if (needed > available) {
      flyoutScale = Math.max(window.innerWidth < 768 ? 0.62 : 0.72, available / needed);
      flyout.reflow();
    }
    if (typeof flyout.position === 'function') flyout.position();
    const flyoutEl = visibleFlyout() || flyout.svgGroup_;
    const flyBox = flyoutEl ? flyoutEl.getBoundingClientRect() : null;
    if (flyBox && flyBox.width > 20) {
      const clipped = flyout.getWorkspace().getTopBlocks(false).some((block) => {
        const box = block.getSvgRoot().getBoundingClientRect();
        return box.width > 0 && (box.left < flyBox.left + 4 || box.right > flyBox.right - 6);
      });
      if (clipped && flyoutScale > 0.62) {
        flyoutScale = Math.max(0.62, flyoutScale * 0.94);
        flyout.reflow();
        if (typeof flyout.position === 'function') flyout.position();
      }
    }
  } finally {
    fittingFlyout = false;
  }
}

function visibleFlyout() {
  return [...document.querySelectorAll('.blocklyFlyout')].find((el) => {
    if (getComputedStyle(el).display === 'none') return false;
    return el.getBoundingClientRect().width > 20;
  }) || null;
}

export function syncFlyoutChrome() {
  const flyout = visibleFlyout();
  document.body.classList.toggle('flyout-open', !!flyout);
  const blocksBtn = document.getElementById('btnBlocks');
  if (blocksBtn && window.innerWidth < 768) {
    blocksBtn.textContent = flyout ? 'Categories' : 'Blocks';
  }
  if (flyout && !fittingFlyout) {
    fitFlyout();
    requestAnimationFrame(() => fitFlyout());
  } else if (!flyout && workspace && workspace.getToolbox) {
    const toolbox = workspace.getToolbox();
    if (toolbox && typeof toolbox.position === 'function') toolbox.position();
  }
  document.querySelectorAll('.blocklyFlyoutScrollbar').forEach((bar) => {
    if (!flyout) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'block';
    const flyBox = flyout.getBoundingClientRect();
    const barBox = bar.getBoundingClientRect();
    const near = barBox.width > 0 && barBox.left >= flyBox.left - 4 && barBox.left <= flyBox.right + 8;
    const handle = bar.querySelector('.blocklyScrollbarHandle');
    const trackH = Number(bar.getAttribute('height') || 0);
    const handleH = handle ? Number(handle.getAttribute('height') || 0) : 0;
    const needed = trackH > 0 && handleH > 0 && handleH < trackH - 10;
    bar.style.display = near && needed ? 'block' : 'none';
  });
}

export function applyTradeChoices(choices) {
  if (!workspace) return;
  const market = workspace.getBlocksByType('trade_definition_market', false)[0];
  if (market && choices.symbol) market.setFieldValue(choices.symbol, 'SYMBOL_LIST');
  const tradeType = workspace.getBlocksByType('trade_definition_tradetype', false)[0];
  if (tradeType && choices.contract) {
    const digits = String(choices.contract).indexOf('DIGIT') === 0;
    tradeType.setFieldValue(digits ? 'digits' : 'callput', 'TRADETYPECAT_LIST');
    tradeType.setFieldValue(digits ? 'evenodd' : 'callput', 'TRADETYPE_LIST');
  }
  const purchase = workspace.getBlocksByType('purchase', false)[0];
  if (purchase && choices.contract) purchase.setFieldValue(choices.contract, 'PURCHASE_LIST');
  if (choices.stake != null) {
    const numbers = workspace.getBlocksByType('math_number', false);
    numbers.forEach((block) => {
      const parent = block.getParent();
      if (parent && parent.type === 'variables_set') {
        const field = parent.getField('VAR');
        const name = field ? field.getText() : '';
        if (name === 'initialStake' || name === 'stake') block.setFieldValue(String(choices.stake), 'NUM');
      }
    });
    const options = workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
    if (options) {
      const amount = options.getInputTargetBlock('AMOUNT');
      if (amount && amount.type === 'math_number') amount.setFieldValue(String(choices.stake), 'NUM');
    }
  }
}
