const ModelSettings = (() => {
  const defaultModel = 'gpt-5.6-sol';
  const defaultClaudeModel = 'claude-sonnet-5-6';
  const defaultEffort = 'low';
  const economyModel = 'gpt-4.1-mini';
  const economyClaudeModel = 'claude-haiku-5-5';
  const gpt5Mini = 'gpt-5-mini';
  const isRetired = model => /^gpt-5-mini(?:-2025-08-07)?$/i.test(model?.trim());
  const retiredMessage = 'GPT-5 mini is retired. For AI runs, choose an available model such as GPT-5.4 mini in Settings and save.';
  const providerFor = model => /^claude-/i.test(String(model || '').trim()) ? 'claude' : 'openai';
  const economyModelFor = providerOrModel => (providerOrModel === 'claude' || providerFor(providerOrModel) === 'claude')
    ? economyClaudeModel : economyModel;
  const prices = {
    'gpt-4o': [2.5, 1.25, 10], 'gpt-4o-mini': [0.15, 0.075, 0.6],
    'gpt-4.1': [2, 0.5, 8], 'gpt-4.1-mini': [0.4, 0.1, 1.6],
    'gpt-5.6-sol': [5, 0.5, 30], 'gpt-5.6-terra': [2, 0.2, 12], 'gpt-5.6-luna': [0.2, 0.02, 1.2],
    'gpt-5.5': [5, 0.5, 30], 'gpt-5.4': [2.5, 0.25, 15], 'gpt-5.4-mini': [0.75, 0.075, 4.5],
    'gpt-5.4-nano': [0.2, 0.02, 1.25], 'gpt-5.2': [1.75, 0.175, 14],
    'gpt-5.1': [1.25, 0.125, 10], [gpt5Mini]: [0.25, 0.025, 2],
    'claude-sonnet-5-6': [3, 0.3, 15], 'claude-opus-5-6': [5, 0.5, 25], 'claude-haiku-5-5': [1, 0.1, 5],
    'claude-sonnet-4-6': [3, 0.3, 15], 'claude-opus-4-6': [5, 0.5, 25], 'claude-haiku-4-5': [1, 0.1, 5]
  };
  function validPrices(table) {
    return table && typeof table === 'object' && !Array.isArray(table) &&
      Object.entries(table).every(([model, rates]) => /^[a-z0-9._:-]{1,100}$/i.test(model) &&
        Array.isArray(rates) && rates.length === 3 && rates.every(rate => Number.isFinite(rate) && rate >= 0));
  }
  function editablePrices(saved) {
    if (!validPrices(saved)) return saved || prices;
    return { ...prices, ...saved };
  }
  function requirePrices({ model, economy, prices, provider }) {
    if (!validPrices(prices)) throw new Error('Enter a model price table with three nonnegative rates per model.');
    const econ = economyModelFor(provider || model);
    for (const name of economy ? [model, econ] : [model]) {
      if (!Object.hasOwn(prices, name)) {
        throw new Error(`Add estimated prices for "${name}" in Settings: [input, cached input, output] in USD per million tokens.`);
      }
    }
  }
  const options = [
    ['gpt-5.4-mini', 'GPT-5.4 mini', 'Everyday tasks', 'A lower-cost starting point for practice quizzes, summaries and forms.'],
    ['gpt-5.6-sol', 'GPT-5.6 Sol', 'Complex tasks', 'For difficult decisions across multiple pages. Higher cost than GPT-5.4 mini.'],
    ['gpt-5.6-terra', 'GPT-5.6 Terra', 'Balanced', 'For comparing options and following detailed instructions at a lower cost than Sol.'],
    ['gpt-5.6-luna', 'GPT-5.6 Luna', 'Simple tasks', 'A low-cost choice for sorting items or finding details on a page.'],
    ['gpt-5.5', 'GPT-5.5', 'Complex tasks', 'For detailed analysis and coding. Higher cost than GPT-5.4 mini.'],
    ['gpt-5.4', 'GPT-5.4', 'Detailed work', 'For research and multi-step tasks that need more reasoning than simple lookups.'],
    ['gpt-5.4-nano', 'GPT-5.4 nano', 'Simple tasks', 'Low-cost option for extracting short facts. Being phased out by OpenAI.'],
    ['gpt-5.2', 'GPT-5.2', 'Detailed work', 'An earlier model for complex instructions and long documents.'],
    ['gpt-5.1', 'GPT-5.1', 'Older model', 'For existing coding workflows. Being phased out by OpenAI.'],
    [gpt5Mini, 'GPT-5 mini (retired — historical costs only)'],
    ['gpt-4o', 'GPT-4o', 'Text & images', 'An earlier option for reading pages and describing images.'],
    ['gpt-4o-mini', 'GPT-4o mini', 'Simple tasks', 'A low-cost option for short summaries and straightforward questions.'],
    ['gpt-4.1', 'GPT-4.1', 'Instructions', 'For following detailed directions and reviewing code.'],
    ['gpt-4.1-mini', 'GPT-4.1 mini', 'Economy', 'A lower-cost choice for routine text. This is the model Economy mode uses.'],
    ['claude-sonnet-5-6', 'Claude Sonnet 5.6', 'Anthropic · Balanced', 'Fast and capable Anthropic model for coding, games, and browser automation.'],
    ['claude-opus-5-6', 'Claude Opus 5.6', 'Anthropic · Complex', 'Anthropic flagship model for demanding multi-step browser tasks.'],
    ['claude-haiku-5-5', 'Claude Haiku 5.5', 'Anthropic · Economy', 'Fast, low-cost Anthropic model used for Claude Economy mode.'],
    ['claude-sonnet-4-6', 'Claude Sonnet 4.6', 'Anthropic · 4.6', 'Previous-gen Claude Sonnet model.'],
    ['claude-opus-4-6', 'Claude Opus 4.6', 'Anthropic · 4.6', 'Previous-gen Claude Opus model.'],
    ['claude-haiku-4-5', 'Claude Haiku 4.5', 'Anthropic · 4.5', 'Compact previous-gen Claude Haiku model.'],
    ['custom', 'Custom model', 'Advanced', 'Enter the exact OpenAI or Claude model ID and add its prices under Advanced.']
  ];
  const efforts = new Set(['low', 'medium', 'high']);
  const usesReasoning = model => /^(?:gpt-5(?:[.-]|$)|o[134](?:-|$))/i.test(model);
  function normalize(settings = {}) {
    const hasEffort = efforts.has(settings.reasoningEffort);
    const model = settings.model || defaultModel;
    return {
      ...settings,
      provider: settings.provider === 'claude' || settings.provider === 'openai' ? settings.provider : providerFor(model),
      model,
      reasoningEffort: hasEffort ? settings.reasoningEffort : defaultEffort
    };
  }
  async function migrate() {
    const { settings, apiKeys = {} } = await chrome.storage.local.get(['settings', 'apiKeys']);
    if (settings && (!efforts.has(settings.reasoningEffort) || Object.hasOwn(settings, 'apiKey'))) {
      const { apiKey, ...preferences } = settings;
      if (apiKey) await chrome.storage.local.set({ apiKeys: { ...apiKeys, openai: apiKeys.openai || apiKey } });
      await chrome.storage.local.set({ settings: normalize(preferences) });
    }
  }
  return { options, prices, economyModel, economyClaudeModel, defaultModel, defaultClaudeModel, providerFor, economyModelFor, isRetired, retiredMessage, validPrices, editablePrices, requirePrices, usesReasoning, normalize, migrate };
})();
