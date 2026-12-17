import { describeMixture, formulationContainers, readRecipeFolders, summarizeRecipe, validateRecipe } from './chemistry-recipes.js';
import { withdraw } from './chemistry-practice.js';
import { quoteChemistryRecipe } from './chemistry-sourcing.js';

export function readLoadoutRecipeOutputs(purchaseCatalog) {
  return readRecipeFolders().flatMap((folder, folderIndex) => folder.loadouts.flatMap((entry, recipeIndex) => {
    try {
      const { name, steps } = validateRecipe(entry?.document);
      const results = summarizeRecipe(steps, entry.document.containers);
      const quote = quoteChemistryRecipe(entry.document, purchaseCatalog);
      const costing = {
        batchId: `${folder.id}:${entry.id}`,
        packages: quote.packages,
        atm: quote.atm,
        qm: quote.qm,
        fee: quote.fee,
      };
      const pillResult = [...steps.keys()].reverse().find((step) => steps[step].action === 'pills');
      return results.flatMap(({ packed, dose, bottled }, step) => {
        if (bottled && pillResult !== undefined) {
          const pillData = steps[step].action === 'pills' && steps[step].bottlePills ? results[step] : results[pillResult];
          const pillDose = pillData.dose;
          if (!pillData.packed || !pillDose) return [];
          const pillMixture = withdraw({ ...pillData.packed }, pillDose);
          return Array.from({ length: bottled.keep }, (_, bottleIndex) => ({
            id: `recipe-${folderIndex}-${recipeIndex}-${step}-pill-bottle-${bottleIndex}`,
            slug: 'storage-pillbottle',
            name: `${name} pill bottle ${bottleIndex + 1}`,
            folder: folder.name,
            recipe: { name, form: 'pill', mixture: { ...pillMixture }, costing },
            children: Array.from({ length: bottled.pillsPerBottle }, (_, pillIndex) => ({
              slug: 'reagentcontainer-pill-custom1', name: `${name} pill ${pillIndex + 1}`, kind: 'With',
              spawned: false, recipe: { name, form: 'pill', fill: true, mixture: { ...pillMixture } },
            })),
          }));
        }
        if (!packed || !dose) return [];
        const form = steps[step].action === 'pills' ? 'pill' : 'bottle';
        const quantity = steps[step].count || 1;
        const container = steps[step].action === 'fill' ? steps[step].container : '';
        return [{
          id: `recipe-${folderIndex}-${recipeIndex}-${step}`,
          slug: form === 'pill' ? 'reagentcontainer-pill-custom1' : 'reagentcontainer-glass-bottle',
          name: `${name} ${container ? formulationContainers[container]?.label || container : form}`,
          folder: folder.name,
          recipe: { name, form, mixture: withdraw({ ...packed }, dose), costing },
          quantity,
          container,
        }];
      });
    } catch {
      // An outdated or invalid saved recipe cannot supply gear.
      return [];
    }
  }));
}

export function recipeMixtureLabel(item) {
  return item?.recipe ? describeMixture(item.recipe.mixture) : '';
}

export function recipeOutputAmount(item) {
  return Object.values(item.recipe.mixture).reduce((sum, amount) => sum + amount, 0);
}
