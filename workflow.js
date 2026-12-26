function scheduledChecks(workflow) {
  const url = new URL(workflow.steps[0].url);
  if (url.username || url.password || !/^https?:$/.test(url.protocol)) throw new Error('Choose a regular website.');
  const checks = workflow.steps.filter(step =>
    ['text', 'visible', 'gone', 'enabled', 'url'].includes(step.outcome) && new URL(step.url).href === url.href);
  if (!checks.length) throw new Error('Add a text, visible, gone, enabled or URL check on the first saved URL before scheduling.');
  for (const { outcome, match } of checks) {
    if (!match?.trim() || match.length > 450) throw new Error('Enter a match for every scheduled check.');
    if (outcome === 'url' && new URL(match, url).origin !== url.origin) {
      throw new Error('The expected URL must be on the approved origin.');
    }
  }
  return { url, checks };
}
