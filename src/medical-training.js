// Summarized from the Gruntz Codex, Conditions.xml, SurgeryOps.xml, and HF2 scans.
// Keep build-sensitive doses, thresholds, and operation gates tied to game evidence.
export const medicalTools = {
  scanner: { name: 'HF2 health analyzer', slug: 'device-healthanalyzer' },
  trauma: { name: 'Trauma kit', slug: 'stack-medical-advanced-bruisepack' },
  burn: { name: 'Burn kit', slug: 'stack-medical-advanced-ointment' },
  ointment: { name: 'Ointment', slug: 'stack-medical-ointment' },
  splint: { name: 'Medical splints', slug: 'stack-medical-splint' },
  defib: { name: 'Emergency defibrillator', slug: 'device-defibrillator' },
  vein: { name: 'FixOVein', slug: 'tool-surgery-fixovein' },
  scalpel: { name: 'Scalpel', slug: 'tool-surgery-scalpel' },
  retractor: { name: 'Retractor', slug: 'tool-surgery-retractor' },
  hemostat: { name: 'Hemostat', slug: 'tool-surgery-hemostat' },
  boneGel: { name: 'Bone gel', slug: 'tool-surgery-bonegel' },
  boneSetter: { name: 'Bone setter', slug: 'tool-surgery-bonesetter' },
  line: { name: 'Surgical line', slug: 'tool-surgery-surgicalline' },
  graft: { name: 'Synth-graft', slug: 'tool-surgery-synthgraft' },
  saw: { name: 'Circular saw', slug: 'tool-surgery-circularsaw' },
  cautery: { name: 'Cautery', slug: 'tool-surgery-cautery' },
  surgicalBed: { name: 'Portable surgical bed', slug: 'roller-surgical' },
  tramadol: { name: 'Tramadol autoinjector', slug: 'reagentcontainer-hypospray-autoinjector-tramadol' },
  coagulex: { name: 'Coagulex autoinjector', slug: 'reagentcontainer-hypospray-autoinjector-coagulex' },
  imidazoline: { name: 'Imidazoline pill' },
  alkysine: { name: 'Alkysine pill' },
  dexalin: { name: 'Dexalin pill' },
  dexalinBottle: { name: 'Dexalin pill bottle', slug: 'storage-pillbottle-dexalin' },
  dialysis: { name: 'Portable dialysis machine', slug: 'tool-portadialysis' },
  dylovene: { name: 'Dylovene pill bottle', slug: 'storage-pillbottle-antitox' },
};

const splintNotes = { label: 'Gruntz fracture update', url: 'https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-2ebecf47f.1523/' };
const limbNotes = { label: 'Gruntz limb reattachment update', url: 'https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-8a8545a15.1472/' };
const reviveNotes = { label: 'Gruntz revive timer update', url: 'https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-e2a27ff2f.1495/' };
const transfusionNotes = { label: 'Gruntz transfusion and revival update', url: 'https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-a3bd28861.1874/' };

export const sutureTreatment = 'Surgical line treats brute damage and synth-graft treats burns. A full treatment removes half the matching damage on the selected limb when you start. It heals up to 10 points per pass. Once finished, that tool can treat the limb again only after new damage of the same type.';

export const treatments = {
  scan: {
    title: 'Read the HF2 scan', cue: 'Health, pulse, limb findings, organs, and chemical contents', tools: ['scanner'],
    steps: [
      'Use the HF2 on the patient. Check the status banner and pulse, then read Medical Advice.',
      'Read the named zone on each limb row. Check the damage columns and flags separately. One row can show several problems at once.',
      'Check Organ Damage and Chemical Contents for specific organ injuries, active medicine, and overdose warnings. Check the live scan after treatment to see what changed.',
    ],
  },
  bleeding: {
    title: 'External bleeding', cue: 'BLEEDING on a limb row', tools: ['trauma'],
    steps: [
      'Target the exact zone listed on the HF2. Apply gauze to bandage it, or use a trauma kit to treat the brute wound and bandage it.',
      'Check the live scan for BANDAGED and check other zones for active bleeding. Read any IB flag separately.',
    ],
  },
  internal: {
    title: 'Internal bleeding', cue: 'IB on a limb row or falling blood without visible bleeding', tools: ['coagulex', 'vein'],
    steps: [
      'Coagulex is usually the quicker first option when available. Check Chemical Contents first. Coagulex in the bloodstream helps mend internal bleeding over time.',
      'For surgical repair, target the IB zone and use the Internal Bleeding Repair operation when the skin is open.',
      'Check the live scan for the IB flag and blood trend. A bandaged wound can still have IB.',
    ],
  },
  blood: {
    title: 'Blood loss and transfusion', cue: 'Very low or critical blood on the HF2', tools: ['scanner'],
    steps: [
      'Check the blood level and type on the HF2. Compare the level with the previous scan and check the limb rows for external bleeding and IB.',
      'In game, control bleeding first, then select a full compatible blood pack. The pack controls above the hand slots let you choose Inject or Draw, set the transfer amount, and set the interval. Choose Inject, set the amount and interval, then click the patient to start the transfer.',
      'Check the pack and the live HF2 scan as the transfusion runs. If the blood level is still falling, look for untreated external bleeding or internal bleeding and address that too.',
      'Before defib, check the live scan to see that the blood level has recovered enough to support the revive. A patient can go down again quickly if their blood is still critically low.',
      'Keep checking blood, oxygen damage, and bleeding after the revive, especially if the blood level was still falling on the earlier scans.',
    ], source: transfusionNotes,
  },
  fracture: {
    title: 'Fracture', cue: 'BROKEN or a FRACTURE entry', tools: ['splint', 'boneGel', 'boneSetter'],
    steps: [
      'Splint the affected zone to stabilize it. Check the HF2 for SPLINT, the amount of Osteracil needed, and the time left to mend.',
      'A full 15 U syringe of Osteracil covers a splinted fracture in the documented build. Use the scanner readout to follow the case.',
      'The surgical route is Glue Bone followed by Set Bone. Check the zone on the live scan for the BROKEN flag after treatment.',
    ], source: splintNotes,
  },
  brute: {
    title: 'Brute damage', cue: 'BRUTE in the scan', tools: ['trauma'],
    steps: [
      'Use a trauma kit on the damaged zone for local treatment. Bicaridine and Meralyne are in-game medicines for brute damage.',
      'Check the same row for bleeding, fractures, or embedded objects. Treat those findings on their own.',
    ],
  },
  burn: {
    title: 'Burn damage', cue: 'BURN in the scan', tools: ['burn', 'ointment'],
    steps: [
      'Get the patient away from the damage source and use ointment or a burn kit on the affected zone.',
      'Kelotane and Dermaline treat burn damage. Check what is already in the patient before administering medicine.',
    ],
  },
  embedded: {
    title: 'Embedded object', cue: 'Shrapnel or another embedded object in the affected zone',
    steps: [
      'Use the scan to locate the injury. For the surgical route, open the skin on that zone and follow Embedded Object Removal with a tool that supports it.',
      'Recheck the zone for bleeding and close the surgical site when the needed operations are finished.',
    ],
  },
  oxygen: {
    title: 'Oxygen loss', cue: 'Rising OXYGEN damage on repeat HF2 scans or gasping', tools: ['scanner', 'dexalinBottle'],
    steps: [
      'Compare the HF2 OXYGEN damage reading with the previous scan. A climbing number means oxygen damage is getting worse.',
      'Check Chemical Contents and offer Dexalin when oxygen damage is rising and the patient needs it. Dexalin Plus also treats oxygen damage.',
      'If the HF2 shows damaged lungs, offer Dexalin early if they do not already have it on board, even before the OXYGEN damage reading starts to rise.',
      'Check the blood level, bleeding flags, lung damage, and critical status. Treat the cause alongside the oxygen damage. Keep watching the trend if the cause is still present.',
    ],
  },
  critical: {
    title: 'Unconscious or critical', cue: 'Downed with a pulse',
    steps: [
      'Read the banner and pulse. For a living patient, look for active blood loss, oxygen damage, organ injuries, and other causes shown in the scan.',
      'Inaprovaline prevents oxygen damage from Severe and Horrible pain and provides some pain reduction. Treat the underlying injuries and watch the HF2 oxygen reading.',
    ],
  },
  revive: {
    title: 'Defibrillation', cue: 'REVIVAL POSSIBLE or DEFIBRILLATION REQUIRED', tools: ['line', 'graft', 'defib'],
    steps: [
      'Check the HF2 revival verdict and the remaining window. The base window is five minutes after death. Successful CPR can extend it while the team treats damage.',
      'Use a combined BRUTE and BURN reading below 200% as a conservative treatment target. The game checks whether effective health is above −100% after the shock applies healing and clears oxygen damage. Toxin damage can still prevent revival.',
      sutureTreatment,
      'Check blood before shocking. If the HF2 shows very low or critical blood, control the bleeding, transfuse compatible blood, and monitor the live scan. A shock can bring a patient back briefly while their blood remains too low to keep them stable.',
      'Check Medical Advice for other blockers, such as a destroyed heart. Once the damage is below the cutoff and the patient can still be revived, use the emergency defibrillator.',
      'A successful revive returns the patient unconscious. Scan again and keep treating.',
      'Read Medical Advice at the bottom of the HF2. GONE FOREVER means the defibrillator cannot revive the patient.',
    ], source: reviveNotes,
  },
  pastRevival: {
    title: 'When revival is impossible', cue: 'HF2 Medical Advice · GONE FOREVER // NO TREATMENT POSSIBLE', tools: ['scanner'],
    steps: [
      'The standard revive window is five minutes after death. Successful CPR during the window can extend it, so check the remaining revive timer.',
      'When the revive window expires, the marine is permanently dead. At the bottom of the HF2, Medical Advice reads GONE FOREVER // NO TREATMENT POSSIBLE. Once that final verdict appears, CPR and defibrillation will fail.',
      'Other cases, such as decapitation, can put a body past revival earlier. Use the current HF2 verdict. If the scan still shows REVIVAL POSSIBLE with a treatment blocker, follow that advice while the window remains open.',
    ], source: reviveNotes,
  },
  brain: {
    title: 'Brain damage and concussion', cue: 'Brain damage in Organ Damage, or a CONCUSSED moodlet',
    steps: [
      'Select Head to check local wounds and read the brain entry separately in Organ Damage. Alkysine can start treating brain damage without opening the skull.',
      'Concussion is a separate condition that fades over time in the game.',
      'For the surgical route, Brain Repair targets Head and requires the bone to be open.',
    ],
  },
  eyes: {
    title: 'Eye damage', cue: 'Eyes flagged in Organ Damage or blurred sight',
    steps: [
      'Check the Eyes finding. Imidazoline treats eye damage and can start working without setting up Eye Repair.',
      'Eye Repair uses the separate Eyes operation zone and requires open skin there. Check the scan for the operation available in that zone.',
    ],
  },
  chest: {
    title: 'Heart, lung, or liver damage', cue: 'BRUISED or BROKEN in Organ Damage at the chest',
    steps: [
      'Read the individual organ rows. Peridaxon suppresses organ complications while it is in the bloodstream. Use the organ readout to check for injury that still needs treatment.',
      'Damaged lungs are a cue to offer Dexalin early, even while the OXYGEN damage reading is still clear. Recheck oxygen and follow up on the lung injury itself.',
      'If the liver is damaged, check Chemical Contents for an OD or OD CRITICAL flag. Use the flagged reagent and the other scan findings to work out what is happening.',
      'For a broken heart, lung, or liver, target Chest for Organ Rejuvenation. The operation requires the bone to be open.',
      'Recheck pulse, oxygen damage, and the organ row. On a deceased patient, check the revival verdict again after treating the organ.',
    ],
  },
  kidneys: {
    title: 'Kidney damage', cue: 'Kidneys flagged in Organ Damage',
    steps: [
      'Check whether the scan shows bruised or broken kidneys. Peridaxon suppresses organ complications while active.',
      'For broken kidneys, Organ Rejuvenation targets Groin and requires the skin to be open.',
    ],
  },
  missing: {
    title: 'Missing limb and reattachment', cue: 'An arm, hand, leg, or foot is severed', tools: ['vein', 'line'],
    steps: [
      'Control bleeding and scan the exact missing zone. Use Stump Repair on an untreated stump. FixOVein and surgical line support this operation.',
      'Hold the matching donor limb in the active hand. Select the exact missing zone on the recipient and use the limb for the Reattach operation. If the operation is unavailable, recheck the stump, body part, and side.',
      'Check the live scan after reattachment. Donor injuries come with the limb, including wounds that the recipient may still need treated.',
      'A matching prosthetic is another route. Follow the attachment and Secure Prosthetic operations shown for the zone.',
    ], source: limbNotes,
  },
  donor: {
    title: 'Amputation and donor limbs', cue: 'Recover a matching limb from a deceased human donor', tools: ['scanner', 'scalpel', 'retractor', 'saw'],
    steps: [
      'Scan the recipient for the exact missing part. For example, a missing Right hand needs a donor Right hand. Arms, hands, legs, and feet are separate zones.',
      'A deceased human such as a PAVN soldier can supply a donor limb. Scan the donor for an intact part on the correct side, or look for a matching human limb that is already severed.',
      'If the limb is still attached, select that zone on the donor. Follow Incise Skin and Retract Skin to open it, then use a circular saw for Amputation. Pick up the severed limb.',
      'Prepare the recipient’s stump, then switch to the severed limb in your active hand and select the matching zone for reattachment. Scan the attached limb to check its condition.',
    ], source: limbNotes,
  },
  overdose: {
    title: 'Toxins and overdose', cue: 'TOXIN damage or OD / OD CRITICAL beside a reagent', tools: ['dialysis', 'dylovene'],
    steps: [
      'Read Chemical Contents to identify the specific reagent and how much is still present. Hold further doses of the flagged medicine.',
      'Dialysis removes the excess reagent from the bloodstream and costs the patient blood. Check the blood level before starting, monitor it during treatment, and watch the live scan to see when the OD flag clears.',
      'Check Organ Damage for a liver finding and follow it on later scans, even after the overdose flag clears.',
      'Use Dylovene for toxin damage. Check TOXIN in the damage summary and OD in Chemical Contents separately to see which problem still needs treatment.',
    ],
  },
};

const limbFindings = ['bleeding', 'internal', 'fracture', 'brute', 'burn', 'embedded'];
export const bodyZones = [
  { id: 'head', label: 'Head', column: 2, row: 1, findings: ['brain', ...limbFindings] },
  { id: 'eyes', label: 'Eyes', column: 2, row: 2, findings: ['eyes'] },
  { id: 'chest', label: 'Chest', column: 2, row: 3, findings: ['chest', ...limbFindings] },
  { id: 'groin', label: 'Groin', column: 2, row: 4, findings: ['kidneys', ...limbFindings] },
  ...['left', 'right'].flatMap((side, index) =>
    ['Arm', 'Hand', 'Leg', 'Foot'].map((part, partIndex) => ({
      id: `${side}-${part.toLowerCase()}`,
      label: `${side === 'left' ? 'Left' : 'Right'} ${part.toLowerCase()}`,
      column: index === 0 ? 3 : 1,
      row: partIndex + 3,
      findings: [...limbFindings, 'missing'],
    }))),
];

export const numpadTargets = {
  Numpad8: ['head', 'eyes'],
  Numpad5: ['chest'],
  Numpad4: ['right-arm', 'right-hand'],
  Numpad6: ['left-arm', 'left-hand'],
  Numpad2: ['groin'],
  Numpad1: ['right-leg', 'right-foot'],
  Numpad3: ['left-leg', 'left-foot'],
};

// Patient type -> donor types. Verified by checking every pair in the installed game's BloodCompatibility.Accepts.
export const bloodCompatibility = {
  'O−': ['O−'],
  'O+': ['O−', 'O+'],
  'A−': ['O−', 'A−'],
  'A+': ['O−', 'O+', 'A−', 'A+'],
  'B−': ['O−', 'B−'],
  'B+': ['O−', 'O+', 'B−', 'B+'],
  'AB−': ['O−', 'A−', 'B−', 'AB−'],
  'AB+': ['O−', 'O+', 'A−', 'A+', 'B−', 'B+', 'AB−', 'AB+'],
};

export const organChecks = [
  { organ: 'Liver', check: 'Look for an overdose in Chemical Contents. Track the liver finding separately on follow-up.' },
  { organ: 'Heart', check: 'Check the pulse and status. For a deceased patient, read the HF2 revival verdict.' },
  { organ: 'Lungs', check: 'Offer Dexalin early for damaged lungs, even before OXYGEN damage rises. Recheck oxygen and blood level.' },
  { organ: 'Kidneys', check: 'Read the kidney row itself. Kidney surgery targets Groin.' },
  { organ: 'Brain and eyes', check: 'Read each organ individually. Brain Repair targets Head, while Eye Repair targets Eyes.' },
];

export const triageTopics = ['scan', 'oxygen', 'blood', 'bleeding', 'internal', 'critical', 'revive', 'pastRevival', 'overdose'];
export const surgeryTopics = ['donor', 'missing', 'internal', 'fracture', 'embedded', 'chest', 'kidneys', 'brain', 'eyes'];

export const medicineCases = [
  {
    condition: 'Internal bleeding',
    medicine: 'Coagulex (Coag)',
    operation: 'Internal Bleeding Repair on the affected zone',
    scanPanel: 'Limbs', scanSubject: 'Chest', scanFlag: 'IB', followUpFlag: 'IB cleared', reagent: 'Coagulex',
    finding: 'Chest has an IB flag. Chemical Contents shows no Coagulex.',
    medicalAdvice: ['Internal bleeding · Administer Coagulex or repair the vessel.', 'Internal bleeding cleared.'],
    tool: 'coagulex',
    feedback: 'Coagulex can start mending the internal bleed without opening the injured zone.',
    followUp: 'Live HF2 update · The IB flag cleared in this case. Check the blood level and any other injuries.',
  },
  {
    condition: 'Eye damage',
    medicine: 'Imidazoline (Imi)',
    operation: 'Eye Repair on the Eyes zone',
    scanPanel: 'Organs', scanSubject: 'Eyes', scanFlag: 'Damaged', followUpFlag: 'Improved', reagent: 'Imidazoline',
    finding: 'Eye damage. The patient is awake and has no Imidazoline on board.',
    medicalAdvice: ['Eye damage · Administer Imidazoline.', 'Eye damage improving.'],
    tool: 'imidazoline',
    feedback: 'Imidazoline treats the eye damage without opening the Eyes surgery zone.',
    followUp: 'Live HF2 update · Eye damage improved. Check the Eyes reading before giving more.',
  },
  {
    condition: 'Brain damage',
    medicine: 'Alkysine (Alk)',
    operation: 'Brain Repair on the Head zone',
    scanPanel: 'Organs', scanSubject: 'Brain', scanFlag: 'Damaged', followUpFlag: 'Improved', reagent: 'Alkysine',
    finding: 'Brain damage. The patient is awake and has no Alkysine on board.',
    medicalAdvice: ['Brain damage · Administer Alkysine.', 'Brain damage improving.'],
    tool: 'alkysine',
    feedback: 'Alkysine treats the brain damage without opening the skull.',
    followUp: 'Live HF2 update · Brain damage improved. Check the brain reading and any separate head wounds.',
  },
  {
    condition: 'Lung injury or rising oxygen damage',
    medicine: 'Dexalin (Dex)',
    followUp: 'Give Dex early for damaged lungs. Keep checking oxygen, blood level, and bleeding.',
    scanPanel: 'Vitals', oxygen: [18, 8], reagent: 'Dexalin',
    finding: 'OXYGEN damage rose from 6% to 18%. The patient is awake, their lungs are bruised, and no Dexalin is on board.',
    medicalAdvice: ['Oxygen damage · Administer Dexalin.', 'Oxygen damage falling. Lung injury remains.'],
    tool: 'dexalin',
    feedback: 'Dexalin treats the oxygen damage. Keep checking the lungs and oxygen trend.',
    followUp: 'Live HF2 update · OXYGEN damage fell to 8% in this case. The lungs are still bruised. Keep monitoring oxygen and address the lung injury.',
  },
  {
    scanPanel: 'Organs', scanSubject: 'Lungs', scanFlag: 'Broken', followUpFlag: 'Broken', ongoingInjury: true, oxygen: [0, 0], reagent: 'Dexalin',
    finding: 'Lungs are broken. OXYGEN damage is still 0%, and Chemical Contents shows no Dexalin. The patient is awake.',
    medicalAdvice: ['Lungs · Broken organ.', 'Lungs · Broken organ.'],
    task: 'Choose a medicine before oxygen damage starts to build.',
    tool: 'dexalin',
    feedback: 'Damaged lungs can cause oxygen loss. Giving Dexalin early helps the patient while you deal with the lung injury.',
    followUp: 'Live HF2 update · OXYGEN damage is still 0% in this case. The lungs remain broken. Keep watching oxygen and arrange treatment for the lungs.',
  },
  {
    scanPanel: 'Organs', scanSubject: 'Liver', scanFlag: 'Bruised', followUpFlag: 'Bruised', ongoingInjury: true,
    blood: ['Enough for dialysis', 'Falling after dialysis'],
    scanChemicals: 'Oxycodone · OD', followUpChemicals: 'Oxycodone · OD flag cleared',
    finding: 'The liver is bruised and Chemical Contents flags an Oxycodone overdose. The patient has enough blood for dialysis in this drill.',
    medicalAdvice: ['Oxycodone overdose detected.', 'Overdose flag cleared. Blood level falling.'],
    task: 'Hold Oxycodone and choose the equipment that clears the excess reagent. Watch the blood level.',
    tool: 'dialysis',
    feedback: 'Dialysis removes the excess reagent but costs blood. Keep monitoring blood while treating the overdose.',
    followUp: 'The Oxycodone OD flag cleared after dialysis. Blood has fallen and the liver is still bruised. Check both again.',
  },
  {
    scanPanel: 'Vitals', toxin: [18, 8],
    scanChemicals: 'No overdose flagged.', followUpChemicals: 'Dylovene administered. No overdose flagged.',
    finding: 'TOXIN damage remains after the overdose has cleared.',
    medicalAdvice: ['Toxin damage · Administer Dylovene.', 'Toxin damage falling.'],
    task: 'Choose the medicine that treats the remaining toxin damage.',
    tool: 'dylovene',
    feedback: 'Dylovene treats toxin damage. The OD flag already cleared, so there is no need to remove more blood with dialysis for this case.',
    followUp: 'TOXIN damage dropped from 18% to 8%. Continue checking that it is falling.',
  },
];

export const surgeryPreparation = {
  title: 'Prepare an awake patient for surgery',
  cue: 'Surgical surface, pain control, then the operation',
  tools: ['surgicalBed', 'tramadol'],
  steps: [
    'Have the patient lie down. Use a surgical bed or table when available to speed up the operation.',
    'If the patient is conscious, check Chemical Contents for pain medicine already on board. Manage pain before starting. A conscious patient can flinch in pain and cause the operation to fail.',
    'If the operation fails because the patient reacted to pain, pause and monitor the live scan. Recheck pain control and the current surgical state before trying again.',
  ],
};

export const targetingLesson = {
  title: 'Match the scanner to the aim zone', cue: 'HF2 finding → paper doll → treatment → check the live scan',
  steps: [
    'Read the exact HF2 row and say the full part and side, such as Right hand. Treat each flagged zone separately.',
    'Select that part on the in-game paper doll and read the aim zone label above it. Use the patient’s left or right. Arms and hands are separate, as are legs and feet.',
    'Apply the item to the patient with that aim zone selected. In surgery, check that the operation listed for the selected zone matches what you intend to do. Check your aim again when you move to another injury or patient.',
    'If the selected zone or operation is wrong, correct it before using the item. If a limb flag stays after the expected treatment, recheck the live findings and the target and the treatment used.',
  ],
  source: { label: 'Gruntz paper doll aim-zone update', url: 'https://forums.ahwoo.com/forums/gruntz/news/changelog-summary-f6683991a.1533/' },
};

export const targetingCases = [
  {
    scanPanel: 'Limbs', scanSubject: 'Right leg', scanFlag: 'Bleeding', followUpFlag: 'Bandaged',
    finding: 'Right leg is bleeding.',
    medicalAdvice: ['Defibrillation required.', 'Defibrillation required.'],
    task: 'Combined brute and burn exceed the revive threshold. Target the Right leg and use a trauma kit to reduce damage first.',
    zone: 'right-leg',
    tool: 'trauma',
    followUp: 'Right leg bandaged. Combined brute and burn are now below 200%. Defibrillation is required.',
    feedback: 'Target the Right leg. The Right foot is a separate treatment zone.',
    patientStatus: 'Deceased',
    health: [-108, -96],
    brute: [208, 196], burn: [0, 0], toxin: [0, 0], oxygen: [0, 0],
    vitals: { bloodPercent: 99, bloodVolume: 555, bloodType: 'O+', pulse: 0 },
    limbFindings: [
      { zone: 'Torso', brute: 37, burn: 0, flags: ['Broken', 'Bleeding', 'IB'] },
      { zone: 'Head', brute: 100, burn: 0, flags: ['Broken', 'Bleeding'] },
      { zone: 'Groin', brute: 6, burn: 0, flags: ['Bleeding'] },
      { zone: 'Right arm', brute: 44, burn: 0, flags: ['Bleeding'] },
      { zone: 'Left leg', brute: 79, burn: 0, flags: ['Broken', 'Bleeding'] },
      { zone: 'Right leg', brute: 47, burn: 0, flags: ['Bleeding'], treated: { brute: 35, flags: ['Bandaged'] } },
    ],
    surgeryFinding: { zone: 'Right leg', state: 'Cut', operations: ['RetractSkin', 'CloseSkin', 'FieldCauterize', 'SutureSkin'] },
    reagents: [
      { name: 'Oxycodone', units: 4.02, color: '#55d6b3' },
      { name: 'Tricordrazine', units: 7.14, color: '#e8aa55' },
      { name: 'Meralyne', units: 7.50, color: '#d96368' },
      { name: 'Bicaridine', units: 7.83, color: '#ed8777' },
      { name: 'Dexalin Plus', units: 0.24, color: '#8c9df2' },
    ],
  },
  {
    scanPanel: 'Limbs', scanSubject: 'Left foot', scanFlag: 'Broken', followUpFlag: 'Splinted',
    finding: 'Left foot is broken.',
    medicalAdvice: ['Fracture · Splint the left foot.', 'Left foot · Splinted.'],
    task: 'Choose the aim zone before applying a splint.',
    zone: 'left-foot',
    tool: 'splint',
    followUp: 'Left foot · SPLINTED. The fracture still needs to mend.',
    feedback: 'The fracture is on the Left foot. Left leg is a separate target.',
  },
  {
    scanPanel: 'Surgery', scanSubject: 'Eyes', scanFlag: 'Eye Repair', followUpFlag: 'Repair performed',
    finding: 'Eye Repair is available. The patient is conscious.',
    medicalAdvice: ['Eye injury · Eye Repair available.', 'Eye Repair performed.'],
    task: 'The surgical site is open. Manage pain, then use the retractor for Eye Repair.',
    zone: 'eyes',
    tool: 'retractor',
    painRelief: 'tramadol',
    surgeryFinding: { zone: 'Eyes', state: 'Open', operations: ['RepairEyes', 'CloseSkin', 'FieldCauterize', 'SutureSkin'], completedOperation: 'RepairEyes' },
    followUp: 'Eyes · Eye Repair performed. Check the organ reading before closing the site.',
    feedback: 'Eye Repair has an Eyes operation zone. Head is used for Brain Repair.',
  },
  {
    scanPanel: 'Organs', scanSubject: 'Kidneys', scanFlag: 'Broken', followUpFlag: 'Rejuvenation performed',
    finding: 'Broken kidneys.',
    medicalAdvice: ['Kidneys · Organ Rejuvenation available.', 'Organ Rejuvenation performed.'],
    task: 'The surgical site is open. Use a trauma kit for Organ Rejuvenation.',
    zone: 'groin',
    tool: 'trauma',
    followUp: 'Kidneys · Organ Rejuvenation performed. Recheck the organ before closing the site.',
    feedback: 'Kidney surgery targets Groin. Heart, lungs, and liver use Chest.',
  },
];
