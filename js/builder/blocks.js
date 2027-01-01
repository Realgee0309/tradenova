  const MARKETS = [
    ['Derived', 'synthetic_index'],
  ];
  const SUBMARKETS = [
    ['Continuous Indices', 'random_index'],
  ];
  const SYMBOLS = [
    ['Volatility 10 Index', 'R_10'],
    ['Volatility 25 Index', 'R_25'],
    ['Volatility 50 Index', 'R_50'],
    ['Volatility 75 Index', 'R_75'],
    ['Volatility 100 Index', 'R_100'],
    ['Volatility 10 (1s) Index', '1HZ10V'],
    ['Volatility 25 (1s) Index', '1HZ25V'],
    ['Volatility 50 (1s) Index', '1HZ50V'],
    ['Volatility 75 (1s) Index', '1HZ75V'],
    ['Volatility 100 (1s) Index', '1HZ100V'],
    ['AUD Basket', 'WLDAUD'],
  ];
  const TRADE_CATS = [
    ['Up/Down', 'callput'],
    ['Digits', 'digits'],
  ];
  const TRADE_TYPES = [
    ['Rise/Fall', 'callput'],
    ['Even/Odd', 'evenodd'],
    ['Over/Under', 'overunder'],
    ['Matches/Differs', 'matchdiff'],
  ];
  const CONTRACT_SIDES = [
    ['Both', 'both'],
    ['Rise', 'CALL'],
    ['Fall', 'PUT'],
    ['Even', 'DIGITEVEN'],
    ['Odd', 'DIGITODD'],
  ];
  const PURCHASE = [
    ['Rise', 'CALL'],
    ['Fall', 'PUT'],
    ['Even', 'DIGITEVEN'],
    ['Odd', 'DIGITODD'],
    ['Over', 'DIGITOVER'],
    ['Under', 'DIGITUNDER'],
    ['Matches', 'DIGITMATCH'],
    ['Differs', 'DIGITDIFF'],
  ];

  function define(name, init) {
    Blockly.Blocks[name] = { init: init };
  }

  define('trade_definition', function () {
    this.appendStatementInput('TRADE_OPTIONS').appendField('1. Trade parameters');
    this.appendStatementInput('SUBMARKET').appendField('Trade options');
    this.setColour('#1a5270');
    this.setDeletable(false);
    this.setMovable(true);
  });

  define('trade_definition_market', function () {
    this.appendDummyInput()
      .appendField('Market')
      .appendField(new Blockly.FieldDropdown(MARKETS), 'MARKET_LIST')
      .appendField(new Blockly.FieldDropdown(SUBMARKETS), 'SUBMARKET_LIST')
      .appendField(new Blockly.FieldDropdown(SYMBOLS), 'SYMBOL_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#1a5270');
  });

  define('trade_definition_tradetype', function () {
    this.appendDummyInput()
      .appendField('Trade type')
      .appendField(new Blockly.FieldDropdown(TRADE_CATS), 'TRADETYPECAT_LIST')
      .appendField(new Blockly.FieldDropdown(TRADE_TYPES), 'TRADETYPE_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#1a5270');
  });

  define('trade_definition_contracttype', function () {
    this.appendDummyInput()
      .appendField('Contract type')
      .appendField(new Blockly.FieldDropdown(CONTRACT_SIDES), 'TYPE_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#1a5270');
  });

  define('trade_definition_candleinterval', function () {
    this.appendDummyInput()
      .appendField('Candle interval')
      .appendField(new Blockly.FieldDropdown([['Default', '60'], ['1 minute', '60'], ['2 minutes', '120'], ['5 minutes', '300']]), 'CANDLEINTERVAL_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#1a5270');
  });

  define('trade_definition_restartbuysell', function () {
    this.appendDummyInput()
      .appendField('Restart buy/sell on error')
      .appendField(new Blockly.FieldDropdown([['Yes', 'TRUE'], ['No', 'FALSE']]), 'TIME_MACHINE_ENABLED');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#1a5270');
  });

  define('trade_definition_restartonerror', function () {
    this.appendDummyInput()
      .appendField('Restart last trade on error')
      .appendField(new Blockly.FieldDropdown([['Yes', 'TRUE'], ['No', 'FALSE']]), 'RESTARTONERROR');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#1a5270');
  });

  Blockly.Blocks.trade_definition_tradeoptions = {
    init: function () {
      this.appendDummyInput()
        .appendField('Duration')
        .appendField(new Blockly.FieldDropdown([['Ticks', 't'], ['Seconds', 's'], ['Minutes', 'm']]), 'DURATIONTYPE_LIST')
        .appendField(new Blockly.FieldDropdown([['USD', 'USD'], ['EUR', 'EUR'], ['GBP', 'GBP']]), 'CURRENCY_LIST');
      this.appendValueInput('DURATION').setCheck('Number').appendField('Duration value');
      this.appendValueInput('AMOUNT').setCheck('Number').appendField('Stake');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour('#1a5270');
      this.barrier_ = false;
      this.prediction_ = false;
    },
    mutationToDom: function () {
      const container = Blockly.utils.xml.createElement('mutation');
      container.setAttribute('has_first_barrier', this.barrier_ ? 'true' : 'false');
      container.setAttribute('has_second_barrier', 'false');
      container.setAttribute('has_prediction', this.prediction_ ? 'true' : 'false');
      return container;
    },
    domToMutation: function (xml) {
      this.barrier_ = xml.getAttribute('has_first_barrier') === 'true';
      this.prediction_ = xml.getAttribute('has_prediction') === 'true';
      if (this.prediction_ && !this.getInput('PREDICTION')) {
        this.appendValueInput('PREDICTION').setCheck('Number').appendField('Prediction');
      }
      if (this.barrier_ && !this.getInput('BARRIEROFFSET')) {
        this.appendValueInput('BARRIEROFFSET').setCheck('Number').appendField('Barrier');
      }
    },
  };

  define('before_purchase', function () {
    this.appendDummyInput().appendField('2. Purchase conditions');
    this.appendStatementInput('BEFOREPURCHASE_STACK');
    this.setColour('#1e7a46');
    this.setDeletable(false);
  });

  define('purchase', function () {
    this.appendDummyInput()
      .appendField('Purchase')
      .appendField(new Blockly.FieldDropdown(PURCHASE), 'PURCHASE_LIST');
    this.setPreviousStatement(true);
    this.setColour('#1e7a46');
  });

  define('during_purchase', function () {
    this.appendDummyInput().appendField('3. Sell conditions');
    this.appendStatementInput('DURINGPURCHASE_STACK');
    this.setColour('#8d5a2b');
    this.setDeletable(false);
  });

  define('sell_at_market', function () {
    this.appendDummyInput().appendField('Sell at market');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#8d5a2b');
  });

  define('sell_price', function () {
    this.appendDummyInput().appendField('Sell price');
    this.setOutput(true, 'Number');
    this.setColour('#8d5a2b');
  });

  define('check_sell', function () {
    this.appendDummyInput().appendField('Sell is available');
    this.setOutput(true, 'Boolean');
    this.setColour('#8d5a2b');
  });

  define('after_purchase', function () {
    this.appendDummyInput().appendField('4. Restart trading conditions');
    this.appendStatementInput('AFTERPURCHASE_STACK');
    this.setColour('#a33b3b');
    this.setDeletable(false);
  });

  define('trade_again', function () {
    this.appendDummyInput().appendField('Trade again');
    this.setPreviousStatement(true);
    this.setColour('#a33b3b');
  });

  define('contract_check_result', function () {
    this.appendDummyInput()
      .appendField('Result is')
      .appendField(new Blockly.FieldDropdown([['Win', 'win'], ['Loss', 'loss']]), 'CHECK_RESULT');
    this.setOutput(true, 'Boolean');
    this.setColour('#a33b3b');
  });

  define('read_details', function () {
    this.appendDummyInput()
      .appendField('Contract details')
      .appendField(new Blockly.FieldDropdown([
        ['Profit', '4'],
        ['Purchase price', '1'],
        ['Payout', '2'],
        ['Contract type', '3'],
        ['Entry spot', '5'],
        ['Exit spot', '6'],
      ]), 'DETAIL_INDEX');
    this.setOutput(true, null);
    this.setColour('#a33b3b');
  });

  define('total_profit', function () {
    this.appendDummyInput().appendField('Total profit');
    this.setOutput(true, 'Number');
    this.setColour('#a33b3b');
  });

  define('notify', function () {
    this.appendValueInput('MESSAGE').appendField('Notify')
      .appendField(new Blockly.FieldDropdown([['success', 'success'], ['info', 'info'], ['warn', 'warn'], ['error', 'error']]), 'NOTIFICATION_TYPE')
      .appendField(new Blockly.FieldDropdown([['silent', 'silent'], ['announcement', 'announcement']]), 'NOTIFICATION_SOUND');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#2f6b5a');
  });

  define('text_prompt_ext', function () {
    this.appendValueInput('TEXT').appendField('Prompt for')
      .appendField(new Blockly.FieldDropdown([['number', 'NUMBER'], ['text', 'TEXT']]), 'TYPE');
    this.setOutput(true, null);
    this.setColour('#2f6b5a');
  });

  /* Deriv Bot text_join writes the joined text into a variable. */
  Blockly.Blocks.text_join = {
    init: function () {
      this.appendDummyInput()
        .appendField('Join text into')
        .appendField(new Blockly.FieldVariable('joinedText'), 'VARIABLE');
      this.appendStatementInput('STACK');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour('#2f6b5a');
      this.itemCount_ = 0;
    },
    mutationToDom: function () {
      const container = Blockly.utils.xml.createElement('mutation');
      container.setAttribute('items', this.itemCount_ || 0);
      return container;
    },
    domToMutation: function (xml) {
      this.itemCount_ = parseInt(xml.getAttribute('items') || '0', 10);
    },
  };

  define('text_statement', function () {
    this.appendValueInput('TEXT').appendField('text');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour('#2f6b5a');
  });

  define('tick_quote', function () {
    this.appendDummyInput().appendField('Last tick quote');
    this.setOutput(true, 'Number');
    this.setColour('#1f6f8b');
  });

  define('last_digit', function () {
    this.appendDummyInput().appendField('Last digit');
    this.setOutput(true, 'Number');
    this.setColour('#1f6f8b');
  });

const numberShadow = (value) => ({
    shadow: { type: 'math_number', fields: { NUM: value } },
  });
  const textShadow = (value) => ({
    shadow: { type: 'text', fields: { TEXT: value } },
  });
  const boolShadow = (value) => ({
    shadow: { type: 'logic_boolean', fields: { BOOL: value } },
  });

  export const TOOLBOX = {
    kind: 'categoryToolbox',
    contents: [
      {
        kind: 'category', name: 'Trade parameters', colour: '#1a5270',
        contents: [
          { kind: 'block', type: 'trade_definition' },
          { kind: 'block', type: 'trade_definition_market' },
          { kind: 'block', type: 'trade_definition_tradetype' },
          { kind: 'block', type: 'trade_definition_contracttype' },
          {
            kind: 'block',
            type: 'trade_definition_tradeoptions',
            inputs: {
              DURATION: numberShadow(5),
              AMOUNT: numberShadow(1),
            },
          },
        ],
      },
      {
        kind: 'category', name: 'Purchase conditions', colour: '#1e7a46',
        contents: [
          { kind: 'block', type: 'before_purchase' },
          { kind: 'block', type: 'purchase' },
        ],
      },
      {
        kind: 'category', name: 'Sell conditions', colour: '#8d5a2b',
        contents: [
          { kind: 'block', type: 'during_purchase' },
          { kind: 'block', type: 'sell_at_market' },
          { kind: 'block', type: 'check_sell' },
          { kind: 'block', type: 'sell_price' },
        ],
      },
      {
        kind: 'category', name: 'Restart trading', colour: '#a33b3b',
        contents: [
          { kind: 'block', type: 'after_purchase' },
          { kind: 'block', type: 'trade_again' },
          { kind: 'block', type: 'contract_check_result' },
          { kind: 'block', type: 'read_details' },
          { kind: 'block', type: 'total_profit' },
        ],
      },
      {
        kind: 'category', name: 'Analysis', colour: '#1f6f8b',
        contents: [
          { kind: 'block', type: 'tick_quote' },
          { kind: 'block', type: 'last_digit' },
        ],
      },
      {
        kind: 'category', name: 'Logic', colour: '#3e5166',
        contents: [
          {
            kind: 'block',
            type: 'controls_if',
            inputs: { IF0: boolShadow('TRUE') },
          },
          {
            kind: 'block',
            type: 'logic_compare',
            inputs: { A: numberShadow(0), B: numberShadow(0) },
          },
          {
            kind: 'block',
            type: 'logic_operation',
            inputs: { A: boolShadow('TRUE'), B: boolShadow('TRUE') },
          },
          {
            kind: 'block',
            type: 'logic_negate',
            inputs: { BOOL: boolShadow('TRUE') },
          },
          { kind: 'block', type: 'logic_boolean' },
          { kind: 'block', type: 'logic_null' },
        ],
      },
      {
        kind: 'category', name: 'Math', colour: '#2f5d7c',
        contents: [
          { kind: 'block', type: 'math_number', fields: { NUM: 0 } },
          {
            kind: 'block',
            type: 'math_arithmetic',
            inputs: { A: numberShadow(1), B: numberShadow(1) },
          },
          {
            kind: 'block',
            type: 'math_single',
            inputs: { NUM: numberShadow(9) },
          },
          {
            kind: 'block',
            type: 'math_round',
            inputs: { NUM: numberShadow(3.1) },
          },
          {
            kind: 'block',
            type: 'math_change',
            fields: { VAR: { name: 'stake' } },
            inputs: { DELTA: numberShadow(1) },
          },
        ],
      },
      {
        kind: 'category', name: 'Text', colour: '#2f6b5a',
        contents: [
          { kind: 'block', type: 'text' },
          { kind: 'block', type: 'text_join' },
          {
            kind: 'block',
            type: 'text_statement',
            inputs: { TEXT: textShadow('') },
          },
          {
            kind: 'block',
            type: 'text_print',
            inputs: { TEXT: textShadow('abc') },
          },
          {
            kind: 'block',
            type: 'notify',
            inputs: { MESSAGE: textShadow('') },
          },
          {
            kind: 'block',
            type: 'text_prompt_ext',
            inputs: { TEXT: textShadow('') },
          },
        ],
      },
      { kind: 'category', name: 'Variables', colour: '#5a4d6e', custom: 'VARIABLE' },
      { kind: 'category', name: 'Functions', colour: '#4b5563', custom: 'PROCEDURE' },
    ],
  };

export { SYMBOLS };

function labelFor(options, value) {
  const match = options.find((item) => item[1] === value);
  return match ? match[0] : value;
}

export function symbolLabel(symbol) {
  return labelFor(SYMBOLS, symbol);
}

export function contractLabel(type) {
  return labelFor(PURCHASE, type);
}

const STANDARD_COLOURS = {
  controls_if: '#3e5166',
  logic_compare: '#3e5166',
  logic_operation: '#3e5166',
  logic_negate: '#3e5166',
  logic_boolean: '#3e5166',
  logic_null: '#3e5166',
  logic_ternary: '#3e5166',
  math_number: '#2f5d7c',
  math_arithmetic: '#2f5d7c',
  math_single: '#2f5d7c',
  math_round: '#2f5d7c',
  math_change: '#2f5d7c',
  math_modulo: '#2f5d7c',
  math_constrain: '#2f5d7c',
  text: '#2f6b5a',
  text_join: '#2f6b5a',
  text_print: '#2f6b5a',
  variables_get: '#5a4d6e',
  variables_set: '#5a4d6e',
  procedures_defnoreturn: '#4b5563',
  procedures_defreturn: '#4b5563',
  procedures_callnoreturn: '#4b5563',
  procedures_callreturn: '#4b5563',
  procedures_ifreturn: '#4b5563',
};

function paintStandardBlocks() {
  if (!window.Blockly || !Blockly.Blocks) return;
  Object.keys(STANDARD_COLOURS).forEach((type) => {
    const block = Blockly.Blocks[type];
    if (!block || block._tnPainted) return;
    const init = block.init;
    if (typeof init !== 'function') return;
    block.init = function () {
      init.call(this);
      this.setColour(STANDARD_COLOURS[type]);
    };
    block._tnPainted = true;
  });
}

export function registerBlocks() {
  paintStandardBlocks();
}
