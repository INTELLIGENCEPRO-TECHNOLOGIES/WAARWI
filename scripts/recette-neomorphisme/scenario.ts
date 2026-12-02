const examples = ['demo', 'caisses', 'pharmacie', 'garanties', 'plateforme', 'tva'] as const;
type Scenario = (typeof examples)[number];
const scenarioStorage = 'waarwi:recette:scenario';
const selected = new URL(location.href).searchParams.get('recette');

function isScenario(value: string | null): value is Scenario {
  return examples.includes(value as Scenario);
}

function currentScenario(): Scenario {
  if (isScenario(selected)) {
    try { sessionStorage.setItem(scenarioStorage, selected); } catch { /* optional persistence */ }
    return selected;
  }
  try {
    const restored = sessionStorage.getItem(scenarioStorage);
    if (isScenario(restored)) return restored;
  } catch { /* fall back to the general demo */ }
  return 'demo';
}

export const scenario = currentScenario();
export const resetSession = isScenario(selected);
