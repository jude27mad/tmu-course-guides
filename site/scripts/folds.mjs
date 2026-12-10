// A piece of work opens on its facts; its checklist, rules, notes and source are folded <details> under them
// (ItemCards.jsx). The browser checks that type a note or tick a line open the folds first.
export async function openFolds(page) {
  await page.locator('[data-assignment-detail]').waitFor();
  await page.locator('[data-assignment-detail] details').evaluateAll((folds) => {
    folds.forEach((fold) => {
      // eslint-disable-next-line no-param-reassign
      fold.open = true;
    });
  });
}
