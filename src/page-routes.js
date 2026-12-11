const sitePage = (props = {}) => ({ props });
const fullScreen = (load) => ({ load, props: { fullScreen: true } });

export const pageRoutes = new Map([
  ['/', sitePage()],
  ['/map', { load: () => import('./App.vue') }],
  ['/triage', fullScreen(() => import('./MedicalTraining.vue'))],
  ['/flight-school/cockpit', fullScreen(() => import('./FlightCockpitDashboard.vue'))],
  ['/flight-simulator', fullScreen(() => import('./FlightSimulator.vue'))],
  ['/advanced-search', sitePage({ mapSearchPage: true })],
  ['/items', sitePage({ itemsPage: true })],
  ['/equipment', sitePage({ comparisonPage: 'equipment' })],
  ['/weapons', sitePage({ comparisonPage: 'weapons' })],
  ['/loadout', sitePage({ loadoutPage: true })],
  ['/loadout/compare', sitePage({ loadoutComparisonPage: true })],
  ['/classes', sitePage({ classesPage: true })],
  ['/atm-qm', sitePage({ purchasePage: true })],
  ['/chemistry', sitePage({ chemistryPage: true })],
  ['/chemistry/recipes', sitePage({ recipePage: true })],
  ['/medical', sitePage({ medicalPage: true })],
  ['/fortifications', sitePage({ fortificationsPage: true })],
  ['/traits', sitePage({ traitsPage: true })],
  ['/defense-guide', sitePage({ defenseGuidePage: true })],
  ['/new-player-guide', sitePage({ newPlayerGuidePage: true })],
  ['/flight-school', sitePage({ flightSchoolPage: true })],
]);
