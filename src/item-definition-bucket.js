export const itemDefinitionBucketCount = 64;

export function itemDefinitionBucket(slug) {
  let hash = 0;
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) % itemDefinitionBucketCount;
  return hash;
}
