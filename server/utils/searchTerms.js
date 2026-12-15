const synonymGroups = [
  ['phone', 'mobile', 'cellphone', 'smartphone', 'telephone'],
  ['wallet', 'purse', 'card holder'],
  ['backpack', 'bag', 'rucksack'],
  ['laptop', 'notebook', 'computer'],
  ['keys', 'keyring', 'key chain'],
  [' spectacles', 'glasses', 'eyeglasses'],
];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getSearchTerms = (query = '') => {
  const normalized = query.trim().toLowerCase();
  const terms = new Set([normalized]);
  for (const group of synonymGroups) {
    if (group.some((term) => normalized.includes(term.trim()))) group.forEach((term) => terms.add(term.trim()));
  }
  return [...terms].filter(Boolean).map(escapeRegex);
};

const buildTextSearch = (query) => {
  const terms = getSearchTerms(query);
  return terms.flatMap((term) => [
    { title: { $regex: term, $options: 'i' } },
    { description: { $regex: term, $options: 'i' } },
    { location: { $regex: term, $options: 'i' } },
  ]);
};

module.exports = { getSearchTerms, buildTextSearch };
