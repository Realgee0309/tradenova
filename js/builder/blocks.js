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
    this.setColour(230);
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
    this.setColour(230);
  });

  define('trade_definition_tradetype', function () {
    this.appendDummyInput()
      .appendField('Trade type')
      .appendField(new Blockly.FieldDropdown(TRADE_CATS), 'TRADETYPECAT_LIST')
      .appendField(new Blockly.FieldDropdown(TRADE_TYPES), 'TRADETYPE_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(230);
  });

  define('trade_definition_contracttype', function () {
    this.appendDummyInput()
      .appendField('Contract type')
      .appendField(new Blockly.FieldDropdown(CONTRACT_SIDES), 'TYPE_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(230);
  });

  define('trade_definition_candleinterval', function () {
    this.appendDummyInput()
      .appendField('Candle interval')
      .appendField(new Blockly.FieldDropdown([['Default', '60'], ['1 minute', '60'], ['2 minutes', '120'], ['5 minutes', '300']]), 'CANDLEINTERVAL_LIST');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(230);
  });

  define('trade_definition_restartbuysell', function () {
    this.appendDummyInput()
      .appendField('Restart buy/sell on error')
      .appendField(new Blockly.FieldDropdown([['Yes', 'TRUE'], ['No', 'FALSE']]), 'TIME_MACHINE_ENABLED');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(230);
  });

  define('trade_definition_restartonerror', function () {
    this.appendDummyInput()
      .appendField('Restart last trade on error')
      .appendField(new Blockly.FieldDropdown([['Yes', 'TRUE'], ['No', 'FALSE']]), 'RESTARTONERROR');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(230);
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
      this.setColour(230);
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
    this.appendStatementInput('BEFOREPURCHASE_STACK').appendField('2. Purchase conditions');
    this.setColour(120);
    this.setDeletable(false);
  });

  define('purchase', function () {
    this.appendDummyInput()
      .appendField('Purchase')
      .appendField(new Blockly.FieldDropdown(PURCHASE), 'PURCHASE_LIST');
    this.setPreviousStatement(true);
    this.setColour(120);
  });

  define('during_purchase', function () {
    this.appendStatementInput('DURINGPURCHASE_STACK').appendField('3. Sell conditions');
    this.setColour(20);
    this.setDeletable(false);
  });

  define('sell_at_market', function () {
    this.appendDummyInput().appendField('Sell at market');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(20);
  });

  define('sell_price', function () {
    this.appendDummyInput().appendField('Sell price');
    this.setOutput(true, 'Number');
    this.setColour(20);
  });

  define('check_sell', function () {
    this.appendDummyInput().appendField('Sell is available');
    this.setOutput(true, 'Boolean');
    this.setColour(20);
  });

  define('after_purchase', function () {
    this.appendStatementInput('AFTERPURCHASE_STACK').appendField('4. Restart trading conditions');
    this.setColour(0);
    this.setDeletable(false);
  });

  define('trade_again', function () {
    this.appendDummyInput().appendField('Trade again');
    this.setPreviousStatement(true);
    this.setColour(0);
  });

  define('contract_check_result', function () {
    this.appendDummyInput()
      .appendField('Result is')
      .appendField(new Blockly.FieldDropdown([['Win', 'win'], ['Loss', 'loss']]), 'CHECK_RESULT');
    this.setOutput(true, 'Boolean');
    this.setColour(0);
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
    this.setColour(0);
  });

  define('total_profit', function () {
    this.appendDummyInput().appendField('Total profit');
    this.setOutput(true, 'Number');
    this.setColour(0);
  });

  define('notify', function () {
    this.appendValueInput('MESSAGE').appendField('Notify')
      .appendField(new Blockly.FieldDropdown([['success', 'success'], ['info', 'info'], ['warn', 'warn'], ['error', 'error']]), 'NOTIFICATION_TYPE')
      .appendField(new Blockly.FieldDropdown([['silent', 'silent'], ['announcement', 'announcement']]), 'NOTIFICATION_SOUND');
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(160);
  });

  define('text_prompt_ext', function () {
    this.appendValueInput('TEXT').appendField('Prompt for')
      .appendField(new Blockly.FieldDropdown([['number', 'NUMBER'], ['text', 'TEXT']]), 'TYPE');
    this.setOutput(true, null);
    this.setColour(160);
  });

  /* Deriv Bot text_join writes the joined text into a variable. */
  Blockly.Blocks.text_join = {
    init: function () {
      this.appendDummyInput()
        .appendField('Join text into')
        .appendField(new Blockly.FieldVariable('item'), 'VARIABLE');
      this.appendStatementInput('STACK');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setColour(160);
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
    this.setColour(160);
  });

  define('tick_quote', function () {
    this.appendDummyInput().appendField('Last tick quote');
    this.setOutput(true, 'Number');
    this.setColour(60);
  });

  define('last_digit', function () {
    this.appendDummyInput().appendField('Last digit');
    this.setOutput(true, 'Number');
    this.setColour(60);
  });

export const TOOLBOX = {
    kind: 'categoryToolbox',
    contents: [
      {
        kind: 'category', name: 'Trade parameters', colour: '230',
        contents: [
          { kind: 'block', type: 'trade_definition' },
          { kind: 'block', type: 'trade_definition_market' },
          { kind: 'block', type: 'trade_definition_tradetype' },
          { kind: 'block', type: 'trade_definition_contracttype' },
          { kind: 'block', type: 'trade_definition_tradeoptions' },
        ],
      },
      {
        kind: 'category', name: 'Purchase conditions', colour: '120',
        contents: [
          { kind: 'block', type: 'before_purchase' },
          { kind: 'block', type: 'purchase' },
        ],
      },
      {
        kind: 'category', name: 'Sell conditions', colour: '20',
        contents: [
          { kind: 'block', type: 'during_purchase' },
          { kind: 'block', type: 'sell_at_market' },
          { kind: 'block', type: 'check_sell' },
          { kind: 'block', type: 'sell_price' },
        ],
      },
      {
        kind: 'category', name: 'Restart trading', colour: '0',
        contents: [
          { kind: 'block', type: 'after_purchase' },
          { kind: 'block', type: 'trade_again' },
          { kind: 'block', type: 'contract_check_result' },
          { kind: 'block', type: 'read_details' },
          { kind: 'block', type: 'total_profit' },
        ],
      },
      {
        kind: 'category', name: 'Analysis', colour: '60',
        contents: [
          { kind: 'block', type: 'tick_quote' },
          { kind: 'block', type: 'last_digit' },
        ],
      },
      {
        kind: 'category', name: 'Logic', colour: '210',
        contents: [
          { kind: 'block', type: 'controls_if' },
          { kind: 'block', type: 'logic_compare' },
          { kind: 'block', type: 'logic_operation' },
          { kind: 'block', type: 'logic_negate' },
          { kind: 'block', type: 'logic_boolean' },
          { kind: 'block', type: 'logic_null' },
        ],
      },
      {
        kind: 'category', name: 'Math', colour: '230',
        contents: [
          { kind: 'block', type: 'math_number' },
          { kind: 'block', type: 'math_arithmetic' },
          { kind: 'block', type: 'math_single' },
          { kind: 'block', type: 'math_round' },
          { kind: 'block', type: 'math_change' },
        ],
      },
      {
        kind: 'category', name: 'Text', colour: '160',
        contents: [
          { kind: 'block', type: 'text' },
          { kind: 'block', type: 'text_join' },
          { kind: 'block', type: 'text_statement' },
          { kind: 'block', type: 'text_print' },
          { kind: 'block', type: 'notify' },
          { kind: 'block', type: 'text_prompt_ext' },
        ],
      },
      { kind: 'category', name: 'Variables', colour: '330', custom: 'VARIABLE' },
      { kind: 'category', name: 'Functions', colour: '290', custom: 'PROCEDURE' },
    ],
  };

export { SYMBOLS };
export function registerBlocks() {
  /* Block definitions are registered when this module loads. */
}
