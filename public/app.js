const features = ['Analytics', 'API access', 'Priority support', 'Team seats', 'Custom reports'];
const tierNames = ['Free', 'Pro', 'Enterprise'];
let lastNarrations = { elasticity: '', discount: '' };
let activeAudioUrl = null;

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }
  });
  let body;
  try { body = await response.json(); }
  catch (_) { body = {}; }
  if (!response.ok) {
    const error = new Error(body.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body;
}

function values(ids) {
  return Object.fromEntries(ids.map(id => [id, document.getElementById(id).value]));
}

function displayResult(id, result) {
  document.getElementById(id).textContent = JSON.stringify(result, null, 2);
}

function formatNumber(value) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

function tierConfigFromForm() {
  return tierNames.map(name => ({
    name,
    price: document.querySelector(`[data-tier-price="${name}"]`).value,
    features: [...document.querySelectorAll(`[data-tier-feature="${name}"]:checked`)].map(input => input.value)
  }));
}

function renderTierComparison() {
  const tiers = tierConfigFromForm();
  const table = document.createElement('table');
  table.className = 'comparison-table';
  const head = document.createElement('thead');
  const headerRow = document.createElement('tr');
  const featureHeader = document.createElement('th');
  featureHeader.scope = 'col';
  featureHeader.textContent = 'Plan details';
  headerRow.append(featureHeader);
  tiers.forEach(tier => {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = tier.name;
    headerRow.append(cell);
  });
  head.append(headerRow);
  table.append(head);

  const body = document.createElement('tbody');
  const priceRow = document.createElement('tr');
  const priceLabel = document.createElement('th');
  priceLabel.scope = 'row';
  priceLabel.textContent = 'Monthly price';
  priceRow.append(priceLabel);
  tiers.forEach(tier => {
    const cell = document.createElement('td');
    const price = Number(tier.price);
    cell.textContent = tier.price !== '' && Number.isFinite(price) && price >= 0 ? formatNumber(price) : 'Set a price';
    priceRow.append(cell);
  });
  body.append(priceRow);

  features.forEach(feature => {
    const row = document.createElement('tr');
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = feature;
    row.append(label);
    tiers.forEach(tier => {
      const cell = document.createElement('td');
      const included = tier.features.includes(feature);
      cell.textContent = included ? 'Included' : '—';
      cell.setAttribute('aria-label', `${tier.name}: ${included ? 'included' : 'not included'}`);
      row.append(cell);
    });
    body.append(row);
  });
  table.append(body);

  const container = document.getElementById('tier-comparison');
  container.replaceChildren();
  const heading = document.createElement('h4');
  heading.textContent = 'Plan comparison';
  container.append(heading, table);
}

function buildTierEditor() {
  const builder = document.getElementById('tier-builder');
  builder.replaceChildren();
  const defaults = { Free: '0', Pro: '29', Enterprise: '99' };
  tierNames.forEach((name, tierIndex) => {
    const card = document.createElement('article');
    card.className = 'tier';
    const heading = document.createElement('h3');
    heading.textContent = name;
    card.append(heading);

    const priceLabel = document.createElement('label');
    priceLabel.textContent = 'Monthly price';
    const priceInput = document.createElement('input');
    priceInput.className = 'tier-price';
    priceInput.type = 'number';
    priceInput.min = '0';
    priceInput.step = 'any';
    priceInput.value = defaults[name];
    priceInput.dataset.tierPrice = name;
    priceInput.setAttribute('aria-label', `${name} monthly price`);
    priceLabel.append(priceInput);
    card.append(priceLabel);

    const featureList = document.createElement('div');
    featureList.className = 'tier-features';
    features.forEach((feature, featureIndex) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = feature;
      checkbox.dataset.tierFeature = name;
      checkbox.checked = featureIndex < tierIndex + 1;
      checkbox.setAttribute('aria-label', `${feature} included in ${name}`);
      label.append(checkbox, document.createTextNode(` ${feature}`));
      featureList.append(label);
    });
    card.append(featureList);
    builder.append(card);
  });
  builder.addEventListener('input', renderTierComparison);
  builder.addEventListener('change', renderTierComparison);
  renderTierComparison();
}

async function saveScenario(name, type, inputs, result) {
  try {
    await api('/api/scenarios', { method: 'POST', body: JSON.stringify({ name, type, inputs, result }) });
    document.getElementById('scenario-message').textContent = 'Scenario saved to your account.';
  } catch (error) {
    document.getElementById('scenario-message').textContent = error.status === 401
      ? 'Sign in to save this scenario.'
      : `Simulation complete; scenario was not saved: ${error.message}`;
  }
}

function setNarration(kind, text) {
  lastNarrations[kind] = text;
  document.getElementById(`${kind}-narrate`).disabled = !text;
}

async function narrate(kind) {
  const status = document.getElementById(`${kind}-voice-status`);
  const button = document.getElementById(`${kind}-narrate`);
  button.disabled = true;
  status.textContent = 'Creating audio summary…';
  try {
    const response = await fetch('/api/voice/narrate', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: lastNarrations[kind] })
    });
    if (!response.ok) {
      let details = {};
      try { details = await response.json(); } catch (_) { /* use the status below */ }
      throw new Error(details.error || `Request failed (${response.status})`);
    }
    const blob = await response.blob();
    if (activeAudioUrl) URL.revokeObjectURL(activeAudioUrl);
    const audioUrl = URL.createObjectURL(blob);
    activeAudioUrl = audioUrl;
    const audio = new Audio(audioUrl);
    audio.addEventListener('ended', () => URL.revokeObjectURL(audioUrl), { once: true });
    await audio.play();
    status.textContent = 'Playing audio summary.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = !lastNarrations[kind];
  }
}

document.getElementById('elasticity-form').addEventListener('submit', async event => {
  event.preventDefault();
  const inputs = values(['oldPrice', 'oldVolume', 'elasticity', 'newPrice']);
  const output = document.getElementById('elasticity-result');
  output.textContent = 'Calculating…';
  try {
    const result = await api('/api/elasticity/simulate', { method: 'POST', body: JSON.stringify(inputs) });
    displayResult('elasticity-result', result);
    const startingVolume = Number(inputs.oldVolume);
    const newPrice = Number(inputs.newPrice);
    const demandChange = startingVolume === 0 ? 0 : ((result.newVolume - startingVolume) / startingVolume) * 100;
    setNarration('elasticity', `At a new price of ${formatNumber(newPrice)}, estimated demand is ${formatNumber(result.newVolume)} units, a ${formatNumber(demandChange)} percent change. Estimated revenue is ${formatNumber(result.revenue)}.`);
    await saveScenario('Elasticity scenario', 'elasticity', inputs, result);
  } catch (error) {
    output.textContent = error.message;
    setNarration('elasticity', '');
  }
});

document.getElementById('discount-form').addEventListener('submit', async event => {
  event.preventDefault();
  const inputs = values(['discount-price', 'discount-cost', 'discount-percent', 'volume-lift', 'discount-volume']);
  inputs.price = inputs['discount-price'];
  inputs.cost = inputs['discount-cost'];
  inputs.discountPercent = inputs['discount-percent'];
  inputs.expectedVolumeLift = inputs['volume-lift'];
  inputs.volume = inputs['discount-volume'];
  delete inputs['discount-price'];
  delete inputs['discount-cost'];
  delete inputs['discount-percent'];
  delete inputs['volume-lift'];
  delete inputs['discount-volume'];
  const output = document.getElementById('discount-result');
  output.textContent = 'Calculating…';
  try {
    const result = await api('/api/discounts/calculate', { method: 'POST', body: JSON.stringify(inputs) });
    displayResult('discount-result', result);
    setNarration('discount', `After the discount, realised price is ${formatNumber(result.after.realisedPrice)}. Revenue is ${formatNumber(result.after.revenue)}, cost is ${formatNumber(result.after.cost)}, and gross margin is ${formatNumber(result.after.margin)}.`);
    await saveScenario('Discount scenario', 'discount', inputs, result);
  } catch (error) {
    output.textContent = error.message;
    setNarration('discount', '');
  }
});

document.getElementById('elasticity-narrate').addEventListener('click', () => narrate('elasticity'));
document.getElementById('discount-narrate').addEventListener('click', () => narrate('discount'));

document.getElementById('save-tier').addEventListener('click', async () => {
  const message = document.getElementById('tier-message');
  const name = document.getElementById('tier-name').value.trim();
  if (!name) {
    message.textContent = 'Enter a configuration name first.';
    document.getElementById('tier-name').focus();
    return;
  }
  try {
    const result = await api('/api/tiers', { method: 'POST', body: JSON.stringify({ name, tiers: tierConfigFromForm() }) });
    message.textContent = result.id ? 'Tier configuration saved to your account.' : 'Unable to save tier configuration.';
  } catch (error) {
    message.textContent = error.status === 401 ? 'Sign in to save this tier configuration.' : error.message;
  }
});

async function loadScenarios() {
  const message = document.getElementById('scenario-message');
  const list = document.getElementById('scenario-list');
  try {
    const search = document.getElementById('scenario-search').value;
    const rows = await api(`/api/scenarios?search=${encodeURIComponent(search)}`);
    message.textContent = '';
    list.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const text = document.createElement('p');
      text.textContent = 'No saved scenarios match this search.';
      empty.append(text);
      list.append(empty);
      return;
    }
    rows.forEach(row => {
      const article = document.createElement('article');
      const heading = document.createElement('h3');
      heading.textContent = row.name;
      const kind = document.createElement('p');
      kind.textContent = row.type;
      const result = document.createElement('pre');
      result.textContent = JSON.stringify(row.result, null, 2);
      article.append(heading, kind, result);
      list.append(article);
    });
  } catch (error) {
    if (error.status === 401) list.replaceChildren();
    message.textContent = error.status === 401 ? 'Sign in to view saved scenarios.' : error.message;
  }
}

document.getElementById('load-scenarios').addEventListener('click', loadScenarios);
document.getElementById('scenario-search').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    loadScenarios();
  }
});

document.getElementById('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const message = document.getElementById('account-message');
  try {
    const result = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: document.getElementById('login-user').value, password: document.getElementById('login-pass').value })
    });
    message.textContent = `Signed in as ${result.user.username}.`;
    document.getElementById('session-status').textContent = result.user.username;
    document.getElementById('logout-button').hidden = false;
    await loadScenarios();
  } catch (error) {
    message.textContent = error.message;
  }
});

document.getElementById('register-form').addEventListener('submit', async event => {
  event.preventDefault();
  const message = document.getElementById('account-message');
  try {
    const result = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: document.getElementById('register-user').value, password: document.getElementById('register-pass').value })
    });
    message.textContent = `Account created for ${result.username}. Sign in to continue.`;
    document.getElementById('login-user').value = result.username;
    document.getElementById('login-pass').focus();
  } catch (error) {
    message.textContent = error.message;
  }
});

document.getElementById('logout-button').addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
    document.getElementById('session-status').textContent = 'Local workspace';
    document.getElementById('logout-button').hidden = true;
    document.getElementById('account-message').textContent = 'Signed out.';
    document.getElementById('scenario-list').replaceChildren();
    document.getElementById('scenario-message').textContent = 'Sign in to view saved scenarios.';
  } catch (error) {
    document.getElementById('account-message').textContent = error.message;
  }
});

buildTierEditor();
api('/api/auth/me').then(user => {
  document.getElementById('session-status').textContent = user.username;
  document.getElementById('logout-button').hidden = false;
}).catch(() => {});
