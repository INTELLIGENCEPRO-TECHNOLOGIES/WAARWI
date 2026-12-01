import assert from 'node:assert/strict';

export async function verifyDashboardMenuSpacing(page) {
  const gap = await page.locator('.neo-dashboard-menu').evaluate(button => {
    const dashboard = document.querySelector('.neo-dashboard-landing');
    const title = dashboard.querySelector('.dashboard-toolbar-title, .neo-dashboard-placeholder h1, .neo-dashboard-feedback h1');
    return title.getBoundingClientRect().left - button.getBoundingClientRect().right;
  });

  assert.ok(gap >= 12, `Le titre du tableau de bord est à seulement ${gap}px du bouton Menu`);
}

export async function verifyArticleBulkActions(dialog) {
  const options = await dialog.locator('.article-bulk-action').evaluateAll(labels => labels.map(label => {
    const { left, top, width, height, right, bottom } = label.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    return {
      label: label.textContent.trim(),
      height,
      inView: left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight,
      accessible: label.contains(hit),
    };
  }));

  assert.equal(options.length, 6, 'Les six actions en masse doivent être affichées dans la fenêtre');
  for (const option of options) {
    assert.ok(option.height >= 48 && option.inView && option.accessible, `L’action « ${option.label} » est inaccessible ou trop serrée`);
  }
}

export async function verifyFlatSessionActions(menu) {
  const commands = await menu.locator('button.pos-pop-item, button.pos-sheet-item').evaluateAll(nodes => nodes.map(button => {
    const style = getComputedStyle(button);
    return { label: button.textContent.trim(), height: button.getBoundingClientRect().height, shadow: style.boxShadow, padding: Number.parseFloat(style.paddingInlineStart) };
  }));

  assert.ok(commands.length > 0, 'Le menu de session doit afficher les commandes de la caisse');
  for (const command of commands) {
    assert.ok(command.height >= 44 && command.padding >= 16, `La commande « ${command.label} » manque d’espace`);
    assert.equal(command.shadow, 'none', `La commande « ${command.label} » conserve une ombre individuelle`);
  }
}

export async function verifyReportPaperIsolation(page) {
  const surfaces = await page.locator('.print-preview').evaluate(preview => ({
    dark: document.documentElement.dataset.theme === 'dark',
    body: getComputedStyle(document.body).backgroundColor,
    paper: getComputedStyle(preview).backgroundColor,
  }));

  if (surfaces.dark) assert.equal(surfaces.body, 'rgb(28, 28, 30)', 'Le fond papier déborde de l’aperçu du rapport');
  assert.equal(surfaces.paper, 'rgb(255, 255, 255)', 'L’aperçu du rapport doit conserver son support papier');
}
