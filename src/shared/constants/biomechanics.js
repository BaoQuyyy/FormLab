/**
 * Peer-reviewed biomechanics constants & citations used across FormLab.
 * Literature measurements are strictly separated from engineering hysteresis margins.
 */
export const TEMPO_SCIENCE = {
  minValidMs: 500,     // Schoenfeld et al., 2015 (PubMed 25601394)
  optimalMaxMs: 8000,  // Similar hypertrophy across 0.5-8.0 s per rep
  verySlowWarnMs: 10000,
  source: 'Schoenfeld et al., 2015 (PubMed 25601394) & PMC9302196',
  url: 'https://pubmed.ncbi.nlm.nih.gov/25601394/'
};

export const FILTER_DEFAULTS = {
  minCutoff: 1.0,
  beta: 0.007,
  dCutoff: 1.0,
  source: 'Casiez, Roussel & Vogel, ACM CHI 2012',
  url: 'https://gery.casiez.net/1euro/'
};
