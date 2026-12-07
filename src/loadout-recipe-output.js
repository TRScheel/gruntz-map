import { describeMixture, readRecipeFolders, summarizeRecipe, validateRecipe } from './chemistry-recipes.js';
import { withdraw } from './chemistry-practice.js';

export function readLoadoutRecipeOutputs() {
  return readRecipeFolders().flatMap((folder, folderIndex) => folder.loadouts.flatMap((entry, recipeIndex) => {
    try {
      const { name, steps } = validateRecipe(entry?.document);
      return summarizeRecipe(steps).flatMap(({ packed, dose }, step) => {
        if (!packed || !dose) return [];
        const form = steps[step].action === 'pills' ? 'pill' : 'bottle';
        return [{
          id: `recipe-${folderIndex}-${recipeIndex}-${step}`,
          slug: form === 'pill' ? 'reagentcontainer-pill-custom1' : 'reagentcontainer-glass-bottle',
          name: `${name} ${form}`,
          folder: folder.name,
          recipe: { name, form, mixture: withdraw({ ...packed }, dose) },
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
