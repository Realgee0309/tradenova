export class Interpreter {
  constructor(workspace, runtime) {
    this.workspace = workspace;
    this.runtime = runtime;
    this.vars = Object.create(null);
    this.purchaseType = null;
    this.tradeAgain = false;
    this.sellRequested = false;
    this.promptCache = Object.create(null);
  }

  getVar(name) {
    return Object.prototype.hasOwnProperty.call(this.vars, name) ? this.vars[name] : 0;
  }

  setVar(name, value) {
    this.vars[name] = value;
  }

  findRoot(type) {
    return this.workspace.getBlocksByType(type, false)[0] || null;
  }

  inputBlock(block, name) {
    return block.getInputTargetBlock(name);
  }

  statement(block, name) {
    const input = block.getInput(name);
    return input && input.connection ? input.connection.targetBlock() : null;
  }

  async evalValue(block) {
    if (!block || block.disabled) return null;
    const type = block.type;
    if (type === 'math_number') return Number(block.getFieldValue('NUM'));
    if (type === 'text') return block.getFieldValue('TEXT');
    if (type === 'logic_boolean') return block.getFieldValue('BOOL') === 'TRUE';
    if (type === 'logic_null') return null;
    if (type === 'variables_get') {
      const field = block.getField('VAR');
      return this.getVar(field ? field.getText() : block.getFieldValue('VAR'));
    }
    if (type === 'logic_compare') {
      const a = await this.evalValue(this.inputBlock(block, 'A'));
      const b = await this.evalValue(this.inputBlock(block, 'B'));
      const op = block.getFieldValue('OP');
      if (op === 'EQ') return a == b; // eslint-disable-line eqeqeq
      if (op === 'NEQ') return a != b; // eslint-disable-line eqeqeq
      if (op === 'LT') return Number(a) < Number(b);
      if (op === 'LTE') return Number(a) <= Number(b);
      if (op === 'GT') return Number(a) > Number(b);
      if (op === 'GTE') return Number(a) >= Number(b);
      return false;
    }
    if (type === 'logic_operation') {
      const a = !!(await this.evalValue(this.inputBlock(block, 'A')));
      const b = !!(await this.evalValue(this.inputBlock(block, 'B')));
      return block.getFieldValue('OP') === 'AND' ? a && b : a || b;
    }
    if (type === 'logic_negate') return !(await this.evalValue(this.inputBlock(block, 'BOOL')));
    if (type === 'math_arithmetic') {
      const a = Number(await this.evalValue(this.inputBlock(block, 'A')));
      const b = Number(await this.evalValue(this.inputBlock(block, 'B')));
      const op = block.getFieldValue('OP');
      if (op === 'ADD') return a + b;
      if (op === 'MINUS') return a - b;
      if (op === 'MULTIPLY') return a * b;
      if (op === 'DIVIDE') return b === 0 ? 0 : a / b;
      if (op === 'POWER') return Math.pow(a, b);
      return 0;
    }
    if (type === 'math_single' || type === 'math_round') {
      const n = Number(await this.evalValue(this.inputBlock(block, 'NUM')));
      const op = block.getFieldValue('OP');
      if (op === 'ROOT') return Math.sqrt(n);
      if (op === 'ABS') return Math.abs(n);
      if (op === 'NEG') return -n;
      if (op === 'LN') return Math.log(n);
      if (op === 'LOG10') return Math.log10(n);
      if (op === 'EXP') return Math.exp(n);
      if (op === 'POW10') return Math.pow(10, n);
      if (op === 'ROUNDUP') return Math.ceil(n);
      if (op === 'ROUNDDOWN') return Math.floor(n);
      if (op === 'ROUND') return Math.round(n);
      return n;
    }
    if (type === 'read_details') {
      const idx = String(block.getFieldValue('DETAIL_INDEX'));
      const c = this.runtime.contract || {};
      if (idx === '1') return Number(c.buy_price || 0);
      if (idx === '2') return Number(c.payout || c.sell_price || 0);
      if (idx === '3') return c.contract_type || '';
      if (idx === '5') return Number(c.entry_tick || 0);
      if (idx === '6') return Number(c.exit_tick || 0);
      return Number(c.profit || 0);
    }
    if (type === 'contract_check_result') {
      const profit = Number((this.runtime.contract && this.runtime.contract.profit) || 0);
      return block.getFieldValue('CHECK_RESULT') === 'win' ? profit > 0 : profit <= 0;
    }
    if (type === 'total_profit') return Number(this.runtime.totalProfit || 0);
    if (type === 'sell_price') return Number((this.runtime.contract && this.runtime.contract.bid_price) || 0);
    if (type === 'check_sell') return !!(this.runtime.contract && this.runtime.contract.is_valid_to_sell);
    if (type === 'tick_quote') return Number(this.runtime.lastQuote || 0);
    if (type === 'last_digit') {
      const digits = String(this.runtime.lastQuote == null ? '' : this.runtime.lastQuote).replace('.', '');
      return Number(digits.slice(-1) || 0);
    }
    if (type === 'text_prompt_ext') {
      const labelBlock = this.inputBlock(block, 'TEXT');
      const label = labelBlock ? String(await this.evalValue(labelBlock)) : 'Value';
      if (this.promptCache[block.id] != null) return this.promptCache[block.id];
      const kind = block.getFieldValue('TYPE') || 'NUMBER';
      const raw = await this.runtime.prompt(label, kind);
      const value = kind === 'NUMBER' ? Number(raw) : String(raw);
      this.promptCache[block.id] = value;
      return value;
    }
    if (type === 'procedures_callreturn') return this.callProcedure(block, true);
    if (type === 'text_join') return this.joinText(block);
    this.runtime.log('Unsupported value block: ' + type, 'warn');
    return null;
  }

  async joinText(block) {
    let node = this.statement(block, 'STACK');
    let out = '';
    while (node) {
      if (node.type === 'text_statement') {
        const piece = await this.evalValue(this.inputBlock(node, 'TEXT'));
        out += piece == null ? '' : String(piece);
      }
      node = node.getNextBlock();
    }
    return out;
  }

  findProcedure(name, wantReturn) {
    const types = wantReturn ? ['procedures_defreturn'] : ['procedures_defnoreturn', 'procedures_defreturn'];
    for (const type of types) {
      const found = this.workspace.getBlocksByType(type, false).find((block) => block.getFieldValue('NAME') === name);
      if (found) return found;
    }
    return null;
  }

  async callProcedure(block, wantReturn) {
    const mutation = block.mutationToDom ? block.mutationToDom() : null;
    const name = (mutation && mutation.getAttribute('name')) || '';
    const def = this.findProcedure(name, wantReturn);
    if (!def) {
      this.runtime.log('Missing function: ' + name, 'err');
      return wantReturn ? 0 : null;
    }
    const args = [];
    if (mutation) {
      const argNodes = mutation.getElementsByTagName('arg');
      for (let i = 0; i < argNodes.length; i++) args.push(argNodes[i].getAttribute('name'));
    }
    const previous = {};
    for (let i = 0; i < args.length; i++) {
      previous[args[i]] = this.vars[args[i]];
      this.setVar(args[i], await this.evalValue(this.inputBlock(block, 'ARG' + i)));
    }
    await this.runStack(this.statement(def, 'STACK'));
    let result = null;
    if (wantReturn && def.getInput('RETURN')) result = await this.evalValue(this.inputBlock(def, 'RETURN'));
    args.forEach((argName) => {
      if (previous[argName] === undefined) delete this.vars[argName];
      else this.vars[argName] = previous[argName];
    });
    return result;
  }

  async runStack(block) {
    let node = block;
    while (node && this.runtime.running !== false) {
      if (!node.disabled) await this.runStatement(node);
      if ((this.purchaseType && node.type === 'purchase') || (this.tradeAgain && node.type === 'trade_again')) return;
      node = node.getNextBlock();
    }
  }

  async runStatement(block) {
    const type = block.type;
    if (type === 'controls_if') {
      let n = 0;
      while (block.getInput('IF' + n)) {
        if (await this.evalValue(this.inputBlock(block, 'IF' + n))) {
          await this.runStack(this.statement(block, 'DO' + n));
          return;
        }
        n += 1;
      }
      if (block.getInput('ELSE')) await this.runStack(this.statement(block, 'ELSE'));
      return;
    }
    if (type === 'variables_set') {
      const field = block.getField('VAR');
      this.setVar(field ? field.getText() : block.getFieldValue('VAR'), await this.evalValue(this.inputBlock(block, 'VALUE')));
      return;
    }
    if (type === 'math_change') {
      const field = block.getField('VAR');
      const name = field ? field.getText() : block.getFieldValue('VAR');
      this.setVar(name, Number(this.getVar(name) || 0) + Number(await this.evalValue(this.inputBlock(block, 'DELTA'))));
      return;
    }
    if (type === 'text_join') {
      const text = await this.joinText(block);
      const field = block.getField('VARIABLE');
      if (field) this.setVar(field.getText(), text);
      return;
    }
    if (type === 'text_statement') return;
    if (type === 'notify' || type === 'text_print') {
      const msg = await this.evalValue(this.inputBlock(block, type === 'notify' ? 'MESSAGE' : 'TEXT'));
      const level = type === 'notify' ? block.getFieldValue('NOTIFICATION_TYPE') : 'info';
      this.runtime.log(String(msg), level === 'error' ? 'err' : level === 'warn' ? 'warn' : level === 'success' ? 'ok' : '');
      return;
    }
    if (type === 'purchase') {
      this.purchaseType = block.getFieldValue('PURCHASE_LIST');
      return;
    }
    if (type === 'sell_at_market') {
      this.sellRequested = true;
      return;
    }
    if (type === 'trade_again') {
      this.tradeAgain = true;
      return;
    }
    if (type === 'procedures_callnoreturn' || type === 'procedures_callreturn') {
      await this.callProcedure(block, type === 'procedures_callreturn');
      return;
    }
    if (type.indexOf('trade_definition') === 0) return;
    this.runtime.log('Skipped block: ' + type, 'warn');
  }

  async readTradeOptions() {
    if (!this.findRoot('trade_definition')) throw new Error('Trade parameters block is missing');
    const market = this.workspace.getBlocksByType('trade_definition_market', false)[0];
    const tradeopts = this.workspace.getBlocksByType('trade_definition_tradeoptions', false)[0];
    if (!market || !tradeopts) throw new Error('Trade market or stake block is missing');
    const restart = this.workspace.getBlocksByType('trade_definition_restartonerror', false)[0];
    return {
      symbol: market.getFieldValue('SYMBOL_LIST') || 'R_100',
      duration: Number(await this.evalValue(this.inputBlock(tradeopts, 'DURATION')) || 5),
      duration_unit: tradeopts.getFieldValue('DURATIONTYPE_LIST') || 't',
      amount: Number(await this.evalValue(this.inputBlock(tradeopts, 'AMOUNT')) || 1),
      currency: tradeopts.getFieldValue('CURRENCY_LIST') || 'USD',
      prediction: this.inputBlock(tradeopts, 'PREDICTION') ? await this.evalValue(this.inputBlock(tradeopts, 'PREDICTION')) : null,
      barrier: (this.inputBlock(tradeopts, 'BARRIEROFFSET') || this.inputBlock(tradeopts, 'BARRIER'))
        ? await this.evalValue(this.inputBlock(tradeopts, 'BARRIEROFFSET') || this.inputBlock(tradeopts, 'BARRIER'))
        : null,
      restartOnError: !restart || restart.getFieldValue('RESTARTONERROR') !== 'FALSE',
    };
  }

  async runLooseInit() {
    const tops = this.workspace.getTopBlocks(true);
    for (const block of tops) {
      if (['trade_definition', 'before_purchase', 'during_purchase', 'after_purchase', 'procedures_defnoreturn', 'procedures_defreturn'].includes(block.type)) continue;
      await this.runStack(block);
    }
  }

  async runBeforePurchase() {
    this.purchaseType = null;
    const root = this.findRoot('before_purchase');
    if (!root) throw new Error('Purchase conditions block is missing');
    await this.runStack(this.statement(root, 'BEFOREPURCHASE_STACK'));
    return this.purchaseType;
  }

  async runDuringPurchase() {
    this.sellRequested = false;
    const root = this.findRoot('during_purchase');
    if (!root) return false;
    await this.runStack(this.statement(root, 'DURINGPURCHASE_STACK'));
    return this.sellRequested;
  }

  async runAfterPurchase() {
    this.tradeAgain = false;
    const root = this.findRoot('after_purchase');
    if (!root) return false;
    await this.runStack(this.statement(root, 'AFTERPURCHASE_STACK'));
    return this.tradeAgain;
  }
}
