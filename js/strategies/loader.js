const FILES = {
  starter: 'strategies/starter.xml',
  martingale: 'strategies/martingale.xml',
  dalembert: 'strategies/dalembert.xml',
  oscars: 'strategies/oscars_grind.xml',
};

export const QUICK_STRATEGIES = [
  { id: 'martingale', name: 'Martingale', file: FILES.martingale },
  { id: 'dalembert', name: "D'Alembert", file: FILES.dalembert },
  { id: 'oscars', name: "Oscar's Grind", file: FILES.oscars },
];

export async function loadStrategyXml(id) {
  const file = FILES[id];
  if (!file) throw new Error('Unknown strategy');
  const response = await fetch(file, { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load ' + file);
  const text = await response.text();
  if (!text.includes('trade_definition')) throw new Error(file + ' is not a bot XML file');
  return text;
}
