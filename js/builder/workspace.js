import { CONFIG } from '../config.js';
import { TOOLBOX, registerBlocks } from './blocks.js';

let workspace = null;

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
    return workspace;
  }
  const theme = Blockly.Theme.defineTheme('tradenova', {
    base: Blockly.Themes.Classic,
    componentStyles: {
      workspaceBackgroundColour: '#0d1b24',
      toolboxBackgroundColour: '#0d1b24',
      toolboxForegroundColour: '#e7f3f6',
      flyoutBackgroundColour: '#102430',
      flyoutForegroundColour: '#e7f3f6',
      flyoutOpacity: 0.96,
      scrollbarColour: '#3ee0b0',
      insertionMarkerColour: '#f2c14e',
      cursorColour: '#3ee0b0',
    },
  });
  workspace = Blockly.inject(container, {
    toolbox: TOOLBOX,
    trashcan: true,
    scrollbars: true,
    renderer: 'zelos',
    theme: theme,
    media: 'https://cdn.jsdelivr.net/npm/blockly@11.2.2/media/',
    zoom: { controls: true, wheel: false, startScale: 0.75 },
    grid: { spacing: 20, length: 3, colour: '#163140', snap: true },
  });
  workspace.addChangeListener(() => {
    if (workspace.isDragging && workspace.isDragging()) return;
    try {
      const xml = Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(workspace));
      localStorage.setItem(CONFIG.WORKSPACE_KEY, xml);
    } catch (e) {}
  });
  window.addEventListener('resize', () => {
    if (workspace) Blockly.svgResize(workspace);
  });
  return workspace;
}

export function resizeBuilder() {
  if (workspace && window.Blockly) window.Blockly.svgResize(workspace);
}

export function loadXml(xmlText) {
  const Blockly = xmlApi();
  if (!workspace) throw new Error('Builder is not ready');
  const dom = Blockly.utils.xml.textToDom(xmlText);
  workspace.clear();
  Blockly.Xml.domToWorkspace(dom, workspace);
  localStorage.setItem(CONFIG.WORKSPACE_KEY, xmlText);
  Blockly.svgResize(workspace);
  const root = workspace.getBlocksByType('trade_definition', false)[0];
  if (root) workspace.centerOnBlock(root.id);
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
