import type {
  BarthelScores,
  ClinicalBilanData,
  ClinicalKnowledgeEntry,
  DanielsGrade,
  MuscleGradeEntry,
} from '../types/clinical';

export const ALL_SPECIALTIES: string[] = [
  'Kinésithérapie Généraliste',
  'Orthopédie & Traumatologie',
  'Neurologie',
  'Pédiatrie',
  'Rhumatologie',
  'Respiratoire',
  'Gériatrie',
  'Kinésithérapie du Sport',
  'Cardio-Vasculaire',
  'Périnéo-Sphinctérienne',
  'Maxillo-Faciale & ATM',
  'Vestibulaire',
  'Lymphologie & Vasculaire',
  'Oncologie & Soins de Support',
  'Brûlologie & Cicatrices',
];

export const PATHOLOGY_CATEGORIES: Array<{
  id: string;
  name: string;
  items: string[];
}> = [
  {
    id: 'ortho',
    name: 'Orthopédie & Traumatologie',
    items: [
      'Fracture du col du fémur (post-ostéosynthèse)',
      'Prothèse totale de hanche (PTH)',
      'Prothèse totale de genou (PTG)',
      'Rupture du ligament croisé antérieur (LCA)',
      'Entorse externe de cheville',
      'Tendinopathie de la coiffe des rotateurs',
      'Capsulite rétractile de l’épaule',
      'Fracture de l’extrémité inférieure du radius (Pouteau-Colles)',
      'Syndromes canalaires (canal carpien)',
      'Fracture diaphysaire tibia / fémur',
    ],
  },
  {
    id: 'rachis',
    name: 'Rachis & Troubles Posturaux',
    items: [
      'Lombalgie commune aiguë / chronique',
      'Lombosciatique (hernie discale L4-L5 / L5-S1)',
      'Cervicalgie commune / névralgie cervico-brachiale',
      'Coup du lapin (whiplash)',
      'Canal lombaire étroit',
      'Scoliose idiopathique',
      'Cyphose dorsale / maladie de Scheuermann',
      'Spondylolisthésis',
    ],
  },
  {
    id: 'neuro',
    name: 'Neurologie',
    items: [
      'AVC — Hémiplégie / Hémiparésie',
      'Maladie de Parkinson',
      'Sclérose en plaques (SEP)',
      'Paralysie faciale périphérique',
      'Atteinte nerf périphérique (sciatalgie, radial, cubital)',
      'Syndrome de Guillain-Barré',
      'Traumatisme crânien (TC)',
      'Lésion médullaire (paraplégie / tétraplégie)',
    ],
  },
  {
    id: 'pediatrie',
    name: 'Pédiatrie',
    items: [
      'Bronchiolite du nourrisson',
      'Torticolis congénital',
      'Plagiocéphalie positionnelle',
      'Pied bot varus équin (PBVE)',
      'Retard psychomoteur',
      'Paralysie cérébrale (IMC)',
      'Scoliose de l’adolescent',
    ],
  },
  {
    id: 'rhumato',
    name: 'Rhumatologie',
    items: [
      'Gonarthrose / Coxarthrose',
      'Polyarthrite rhumatoïde (PR)',
      'Spondylarthrite ankylosante (SPA)',
      'Ostéoporose avec risque fracturaire',
      'Fibromyalgie',
      'Algodystrophie / SDRC type I',
      'Arthrose digitale / rhizarthrose',
    ],
  },
  {
    id: 'respi',
    name: 'Respiratoire',
    items: [
      'BPCO (broncho-pneumopathie chronique obstructive)',
      'Asthme sévère / réentraînement',
      'Pneumopathie / encombrement bronchique',
      'Dilatation des bronches (DDB)',
      'Syndrome restrictif post-chirurgie thoracique',
      'Réhabilitation post-COVID / dyspnée',
    ],
  },
  {
    id: 'geriatrie',
    name: 'Gériatrie',
    items: [
      'Syndrome post-chute / désadaptation psychomotrice',
      'Sarcopénie et perte d’autonomie AVQ',
      'Troubles de l’équilibre et de la marche du sujet âgé',
      'Syndrome d’immobilisation',
      'Troubles neurocognitifs majeurs (maintien moteur)',
    ],
  },
  {
    id: 'sport',
    name: 'Kinésithérapie du Sport',
    items: [
      'Lésion musculaire (élongation, claquage ischio-jambiers)',
      'Pubalgie du sportif',
      'Tendinopathie achilléenne / rotulienne',
      'Épicondylite / épitrochléite',
      'Instabilité chronique de cheville / épaule',
      'Périostite tibiale',
    ],
  },
  {
    id: 'cardio',
    name: 'Cardio-Vasculaire',
    items: [
      'Réadaptation post-infarctus du myocarde',
      'Insuffisance cardiaque chronique stabilisée',
      'Post-pontage / chirurgie valvulaire',
      'Artériopathie oblitérante des membres inférieurs (AOMI)',
    ],
  },
  {
    id: 'perinee',
    name: 'Périnéo-Sphinctérienne',
    items: [
      'Incontinence urinaire d’effort / par impériosité',
      'Rééducation post-partum',
      'Prolapsus pelvien (grade modéré)',
      'Rééducation post-prostatectomie',
      'Douleurs pelvi-périnéales chroniques',
    ],
  },
  {
    id: 'maxillo',
    name: 'Maxillo-Faciale & ATM',
    items: [
      'Dysfonctionnement de l’ATM (SADAM)',
      'Trismus / raideur post-chirurgie buccale',
      'Bruxisme et céphalées de tension',
      'Rééducation linguale et déglutition',
    ],
  },
  {
    id: 'vestibulaire',
    name: 'Vestibulaire',
    items: [
      'VPPB (vertige paroxystique positionnel bénin)',
      'Névrite vestibulaire',
      'Maladie de Ménière (phase intercritique)',
      'Instabilité vestibulaire bilatérale',
    ],
  },
  {
    id: 'lympho',
    name: 'Lymphologie & Vasculaire',
    items: [
      'Lymphœdème primaire / secondaire du membre supérieur',
      'Lymphœdème des membres inférieurs',
      'Insuffisance veineuse chronique',
      'Œdème post-traumatique / post-opératoire',
    ],
  },
  {
    id: 'onco',
    name: 'Oncologie & Soins de Support',
    items: [
      'Post-chirurgie cancer du sein (épaule / drainage)',
      'Fatigue liée aux traitements oncologiques',
      'Neuropathies périphériques chimio-induites',
      'Raideur cicatricielle post-radiothérapie',
    ],
  },
  {
    id: 'brulologie',
    name: 'Brûlologie & Cicatrices',
    items: [
      'Brûlures graves (prévention des rétractions)',
      'Cicatrices hypertrophiques / chéloïdes',
      'Cicatrices adhérentes post-chirurgicales',
      'Post-greffe cutanée',
    ],
  },
];

export const CHRONIC_CONDITIONS: Array<{ id: string; label: string }> = [
  { id: 'hta', label: 'Hypertension artérielle (HTA)' },
  { id: 'diabete', label: 'Diabète de type 1 / type 2' },
  { id: 'osteoporose', label: 'Ostéoporose sévère' },
  { id: 'anticoagulants', label: 'Anticoagulants / Antiagrégants' },
  { id: 'insuff_cardiaque', label: 'Insuffisance cardiaque' },
  { id: 'bpco', label: 'Insuffisance respiratoire / BPCO' },
  { id: 'insuff_renale', label: 'Insuffisance rénale chronique' },
  { id: 'epilepsie', label: 'Épilepsie' },
  { id: 'cancer', label: 'Cancer évolutif / Antécédent oncologique' },
  { id: 'cognitif', label: 'Troubles cognitifs / Démence' },
  { id: 'auto_immune', label: 'Maladie auto-immune / Corticothérapie au long cours' },
  { id: 'pacemaker', label: 'Porteur de pacemaker / stimulateur' },
];

export const CLINICAL_KNOWLEDGE_BASE: ClinicalKnowledgeEntry[] = [
  {
    id: 'ortho',
    category: 'Orthopédie & Traumatologie',
    name: 'Fractures, prothèses (PTH/PTG), ligaments et tendinopathies',
    strategy:
      'Respect strict des délais de consolidation et des protocoles chirurgicaux. Progression par paliers : contrôle douleur/œdème, récupération articulaire douce, renforcement progressif (isométrique puis concentrique/excentrique) et proprioception fonctionnelle.',
    challenges:
      'Concilier récupération précoce des amplitudes et protection du matériel d’ostéosynthèse ou des greffes ligamentaires. Prévenir l’enraidissement et l’amyotrophie quadricipitale.',
    avoidErrors:
      'Ne jamais forcer en fin d’amplitude sur fracture non consolidée ni réaliser d’adduction/rotation interne/flexion > 90° en phase précoce après PTH voie postérieure. Éviter les chaînes ouvertes agressives précoces après ligamentoplastie du LCA.',
    redFlags:
      'Douleur brutale et déformation, signe de phlébite (mollet chaud/tendu/douloureux), écoulement cicatriciel ou fièvre (infection prothétique), déficit vasculo-nerveux distal (pâleur, fourmillements, perte motrice).',
  },
  {
    id: 'rachis',
    category: 'Rachis & Troubles Posturaux',
    name: 'Lombalgies, sciatiques, cervicalgies et déviations rachidiennes',
    strategy:
      'Éducation thérapeutique active, maintien du mouvement précoce, renforcement des stabilisateurs profonds (gainage doux), mobilité thoracique/hanche et reprise graduée des activités quotidiennes.',
    challenges:
      'Désamorcer la kinésiophobie et les croyances catastrophistes tout en adaptant la charge mécanique à l’irritabilité tissulaire et à la présence éventuelle de radiculalgies.',
    avoidErrors:
      'Éviter le repos strict prolongé, la sur-médicalisation et les manipulations cervicales à haute vélocité sans exclusion formelle de drapeaux rouges vasculaires.',
    redFlags:
      'Syndrome de la queue de cheval (troubles sphinctériens, anesthésie en selle), déficit moteur évolutif, fièvre avec douleur nocturne constante, perte de poids inexpliquée, traumatisme à haute énergie.',
  },
  {
    id: 'neuro',
    category: 'Neurologie',
    name: 'AVC, Parkinson, sclérose en plaques et neuropathies périphériques',
    strategy:
      'Rééducation orientée tâche et plasticité cérébrale : répétition intensive significative, travail de l’équilibre, des transferts, de la marche, gestion de la spasticité et apprentissage des stratégies de compensation sécuritaires.',
    challenges:
      'Fatigabilité neurologique rapide (SEP, AVC), troubles cognitifs/phasiques, héminégligence, risque élevé de chute et adaptation continue à la fluctuation pharmacologique (phénomène ON/OFF dans Parkinson).',
    avoidErrors:
      'Ne pas provoquer d’épuisement thermique ou physique (phénomène d’Uhthoff dans la SEP). Ne jamais tirer sur le membre supérieur hémiplégique flasque (risque de subluxation gléno-humérale et SDRC).',
    redFlags:
      'Apparition brutale d’un nouveau déficit moteur, aphasie, trouble visuel ou céphalée en coup de tonnerre (urgence AVC). Dysphagie aiguë avec fausse route ou crise comitiale.',
  },
  {
    id: 'pediatrie',
    category: 'Pédiatrie',
    name: 'Bronchiolite, torticolis, plagiocéphalie et retard moteur',
    strategy:
      'Approche ludique, douce et centrée sur la guidance parentale. Positionnements ergonomiques, stimulations sensori-motrices progressives et techniques respiratoires atraumatiques adaptées à l’âge.',
    challenges:
      'Adhésion et tolérance émotionnelle du nourrisson/enfant, coordination étroite avec les parents pour la continuité quotidienne au domicile et suivi des courbes de développement.',
    avoidErrors:
      'Aucune manœuvre respiratoire forcée ni mobilisation cervicale brutale. Ne jamais sous-estimer un signe de détresse respiratoire même transitoire.',
    redFlags:
      'Tirage intercostal marqué, battement des ailes du nez, fréquence respiratoire > 60/min, cyanose, refus alimentaire prolongé, fièvre mal tolérée ou hypotonie aiguë inhabituelle.',
  },
  {
    id: 'rhumato',
    category: 'Rhumatologie',
    name: 'Arthrose, polyarthrite rhumatoïde, SPA, ostéoporose et SDRC',
    strategy:
      'Adapter systématiquement l’intensité à l’état inflammatoire : économie articulaire en poussée, mobilisation douce indolore, renforcement musculaire en charge progressive hors poussée et activité physique adaptée régulière.',
    challenges:
      'Maintenir la fonction et la masse osseuse/musculaire malgré la douleur chronique, les raideurs matinales et les poussées inflammatoires imprévisibles.',
    avoidErrors:
      'Éviter toute mobilisation forcée, chaleur intense ou charge lourde sur une articulation chaude en poussée aiguë ou dans un SDRC en phase chaude. Pas de flexion rachidienne répétée en charge dans l’ostéoporose sévère.',
    redFlags:
      'Arthrite aiguë fébrile (suspicion d’arthrite septique), fracture pathologique sur douleur osseuse brutale, subluxation atloïdo-axoïdienne (PR) ou compression médullaire.',
  },
  {
    id: 'respi',
    category: 'Respiratoire',
    name: 'BPCO, asthme, encombrement bronchique et réhabilitation',
    strategy:
      'Désencombrement bronchique par modulation du flux expiratoire, réentraînement à l’effort contrôlé (SpO2 / dyspnée de Borg), ventilation dirigée abdomino-diaphragmatique et éducation thérapeutique.',
    challenges:
      'Éviter la désaturation et l’épuisement respiratoire tout en améliorant la capacité fonctionnelle à l’effort et l’autonomie dans les AVQ.',
    avoidErrors:
      'Ne pas poursuivre l’exercice en cas de désaturation < 88–90 % ou de tachypnée sévère. Éviter les percussions thoraciques violentes chez les sujets ostéoporotiques ou sous anticoagulants.',
    redFlags:
      'Dyspnée aiguë de repos ne cédant pas, hémoptysie, douleur thoracique pleurale, fièvre élevée avec aggravation rapide, SpO2 < 88 % malgré repos/oxygène prescrit, confusion.',
  },
  {
    id: 'geriatrie',
    category: 'Gériatrie',
    name: 'Prévention des chutes, sarcopénie et maintien d’autonomie',
    strategy:
      'Renforcement des membres inférieurs en position fonctionnelle (lever de chaise), travail de l’équilibre statique et dynamique, sécurisation des transferts, apprentissage du relever de sol et aides techniques adaptées.',
    challenges:
      'Polymédication (risque d’hypotension orthostatique et somnolence), troubles sensoriels/cognitifs, perte de confiance post-chute et fatigue générale.',
    avoidErrors:
      'Ne jamais verticaliser brusquement un patient alité longtemps. Éviter les doubles tâches trop complexes en début de rééducation et ne pas négliger le chaussage.',
    redFlags:
      'Chute avec traumatisme crânien (surtout sous anticoagulants), douleur de hanche/impotence après chute, hypotension sévère symptomatique, syndrome confusionnel aigu.',
  },
  {
    id: 'sport',
    category: 'Kinésithérapie du Sport',
    name: 'Lésions musculaires, tendinopathies et retour au terrain',
    strategy:
      'Quantification progressive du stress mécanique, travail excentrique contrôlé, renforcement pliométrique gradué et tests objectifs de retour au sport (symétrie force/sauts et tolérance à la fatigue).',
    challenges:
      'Gérer la pression de reprise précoce tout en respectant le remodelage tissulaire afin de réduire le risque de récidive.',
    avoidErrors:
      'Éviter la reprise complète sans tests fonctionnels symétriques, les étirements intenses précoces sur lésion musculaire fraîche et l’infiltration/repos total prolongé dans les tendinopathies.',
    redFlags:
      'Douleur en coup de poignard avec hématome volumineux et encoche palpable (rupture complète), blocage mécanique articulaire vrai, douleur osseuse nocturne focalisée (fracture de fatigue).',
  },
  {
    id: 'cardio',
    category: 'Cardio-Vasculaire',
    name: 'Réadaptation cardiaque, post-opératoire et AOMI',
    strategy:
      'Réentraînement aérobie individualisé selon la fréquence cardiaque cible et l’échelle de Borg, surveillance systématique TA/FC/SpO2 avant, pendant et après l’effort, et marche fractionnée pour l’AOMI.',
    challenges:
      'Optimiser l’endurance en respectant les seuils ischémiques, les bêtabloquants (FC émoussée) et les consignes de protection sternale post-chirurgie.',
    avoidErrors:
      'Éviter les efforts isométriques soutenus en apnée (manœuvre de Valsalva) et les changements de position trop rapides.',
    redFlags:
      'Douleur thoracique constrictive irradiant au bras/mâchoire, malaise lipothymique, arythmie nouvelle, dyspnée disproportionnée, pâleur ou douleur aiguë froide d’un membre inférieur.',
  },
  {
    id: 'perinee',
    category: 'Périnéo-Sphinctérienne',
    name: 'Incontinence, post-partum, prolapsus et post-prostatectomie',
    strategy:
      'Bilan palpatoire et fonctionnel respectueux avec consentement éclairé, prise de conscience périnéale, renforcement progressif endurance/vitesse, verrouillage à l’effort et rééducation comportementale.',
    challenges:
      'Lever les tabous, prévenir les hyperpressions abdominales chroniques et intégrer les réflexes périnéaux dans les activités sportives et quotidiennes.',
    avoidErrors:
      'Éviter les exercices abdominaux hyperpressifs précoces en post-partum ou en cas de prolapsus. Ne jamais pratiquer de stop-pipi régulier comme exercice de rééducation.',
    redFlags:
      'Rétention aiguë d’urine, hématurie, douleur pelvienne aiguë fébrile, saignement inhabituel ou aggravation brutale d’un prolapsus avec gêne urinaire.',
  },
  {
    id: 'maxillo',
    category: 'Maxillo-Faciale & ATM',
    name: 'Dysfonctions ATM, trismus, bruxisme et déglutition',
    strategy:
      'Relâchement myofascial intra/extra-buccal doux, mobilisations analgésiques de l’ATM, correction posturale cranio-cervicale, exercices de décontraction mandibulaire et auto-rééducation.',
    challenges:
      'Intrication fréquente entre stress psycho-émotionnel, posture cervicale et parafonctions occlusales (bruxisme).',
    avoidErrors:
      'Ne jamais forcer l’ouverture buccale au-delà du seuil douloureux ni réaliser de manœuvres articulaires brusques sur luxation récidivante.',
    redFlags:
      'Limitation brutale totale avec fièvre ou tuméfaction faciale (cellulite/infection dentaire), déficit sensitif facial nouveau, asymétrie faciale brutale.',
  },
  {
    id: 'vestibulaire',
    category: 'Vestibulaire',
    name: 'VPPB, névrite vestibulaire et instabilité',
    strategy:
      'Identification précise du canal atteint, manœuvres libératoires validées pour le VPPB, exercices d’habituation et de stabilisation du regard (VOR) et réentraînement proprioceptif.',
    challenges:
      'Reproduire brièvement les symptômes de manière sécurisée pour guider la compensation centrale tout en limitant les nausées et le risque de chute.',
    avoidErrors:
      'Ne pas réaliser de manœuvres libératoires sans exclure une cause centrale ni forcer l’extension cervicale extrême en cas de fragilité vasculaire.',
    redFlags:
      'Vertige associé à diplopie, dysarthrie, céphalée inhabituelle, ataxie sévère ou déficit neurologique focal (urgence AVC de la fosse postérieure).',
  },
  {
    id: 'lympho',
    category: 'Lymphologie & Vasculaire',
    name: 'Lymphœdème primaire/secondaire et insuffisance veineuse',
    strategy:
      'Drainage lymphatique manuel doux, bandages multicouches compressifs peu élastiques, exercices sous contention, soins cutanés rigoureux et éducation à l’auto-bandage et à la compression.',
    challenges:
      'Maintenir l’observance au long cours pour la phase de stabilisation et prévenir les épisodes infectieux récidivants.',
    avoidErrors:
      'Aucune compression forte en cas d’AOMI sévère (IPS bas). Pas de massage profond vigoureux ni d’exposition à la chaleur excessive sur un membre lymphœdémateux.',
    redFlags:
      'Rougeur chaude extensive, fièvre et frissons (érysipèle / cellulite : urgence médicale), thrombose veineuse profonde ou plaie nécrotique.',
  },
  {
    id: 'onco',
    category: 'Oncologie & Soins de Support',
    name: 'Post-chirurgie du sein, fatigue et neuropathies chimio-induites',
    strategy:
      'Activité physique adaptée graduée pour lutter contre la fatigue, mobilisation douce de l’épaule et assouplissement cicatriciel, prévention/traitement du lymphœdème et travail proprioceptif des extrémités.',
    challenges:
      'Fluctuation énergétique importante selon les cycles de chimiothérapie/radiothérapie, fragilité cutanée et risque métastatique osseux.',
    avoidErrors:
      'Éviter toute surcharge mécanique non autorisée en cas de métastases osseuses connues. Ne jamais masser agressivement une zone irradiée inflammatoire.',
    redFlags:
      'Douleur osseuse nouvelle nocturne croissante, déficit neurologique aigu (compression médullaire), fièvre en période de neutropénie, dyspnée aiguë.',
  },
  {
    id: 'brulologie',
    category: 'Brûlologie & Cicatrices',
    name: 'Brûlures graves, cicatrices hypertrophiques et greffes',
    strategy:
      'Postures de capacité cutanée maximale anti-rétractiles, assouplissement tissulaire progressif (vacuothérapie douce / massages adaptés selon maturation), vêtements compressifs et hydratation continue.',
    challenges:
      'Accompagner un processus de maturation cicatricielle très long (12 à 18 mois) tout en préservant le confort et l’image corporelle du patient.',
    avoidErrors:
      'Ne jamais cisailler une greffe cutanée fraîche ni travailler en tension excessive sur un tissu inflammatoire fragile.',
    redFlags:
      'Signes d’infection locale (pus, odeur, fièvre), rupture cutanée extensive, douleur neuropathique brutale mal contrôlée ou rétraction fonctionnelle rapide.',
  },
];

export const GONIOMETRY_ITEMS: Array<{
  id: string;
  region: 'Membre Supérieur' | 'Main' | 'Membre Inférieur' | 'Rachis';
  joint: string;
  movement: string;
  normalRange: string;
}> = [
  { id: 'epaule_flex', region: 'Membre Supérieur', joint: 'Épaule', movement: 'Flexion (Antépulsion)', normalRange: '0–180°' },
  { id: 'epaule_ext', region: 'Membre Supérieur', joint: 'Épaule', movement: 'Extension (Rétropulsion)', normalRange: '0–50°' },
  { id: 'epaule_abd', region: 'Membre Supérieur', joint: 'Épaule', movement: 'Abduction', normalRange: '0–180°' },
  { id: 'epaule_re', region: 'Membre Supérieur', joint: 'Épaule', movement: 'Rotation Externe (RE1)', normalRange: '0–60°' },
  { id: 'epaule_ri', region: 'Membre Supérieur', joint: 'Épaule', movement: 'Rotation Interne (RI1)', normalRange: '0–80°' },
  { id: 'coude_flex', region: 'Membre Supérieur', joint: 'Coude', movement: 'Flexion', normalRange: '0–145°' },
  { id: 'coude_ext', region: 'Membre Supérieur', joint: 'Coude', movement: 'Extension', normalRange: '0°' },
  { id: 'avb_pron', region: 'Membre Supérieur', joint: 'Avant-bras', movement: 'Pronation', normalRange: '0–85°' },
  { id: 'avb_sup', region: 'Membre Supérieur', joint: 'Avant-bras', movement: 'Supination', normalRange: '0–90°' },
  { id: 'poignet_flex', region: 'Main', joint: 'Poignet', movement: 'Flexion palmaire', normalRange: '0–80°' },
  { id: 'poignet_ext', region: 'Main', joint: 'Poignet', movement: 'Extension dorsale', normalRange: '0–70°' },
  { id: 'poignet_ir', region: 'Main', joint: 'Poignet', movement: 'Inclinaison radiale', normalRange: '0–20°' },
  { id: 'poignet_iu', region: 'Main', joint: 'Poignet', movement: 'Inclinaison ulnaire', normalRange: '0–35°' },
  { id: 'doigts_mcp', region: 'Main', joint: 'Doigts (MCP)', movement: 'Flexion MCP', normalRange: '0–90°' },
  { id: 'pouce_opp', region: 'Main', joint: 'Pouce', movement: 'Opposition (Kapandji)', normalRange: '0–10' },
  { id: 'hanche_flex', region: 'Membre Inférieur', joint: 'Hanche', movement: 'Flexion (genou fléchi)', normalRange: '0–125°' },
  { id: 'hanche_ext', region: 'Membre Inférieur', joint: 'Hanche', movement: 'Extension', normalRange: '0–20°' },
  { id: 'hanche_abd', region: 'Membre Inférieur', joint: 'Hanche', movement: 'Abduction', normalRange: '0–45°' },
  { id: 'hanche_add', region: 'Membre Inférieur', joint: 'Hanche', movement: 'Adduction', normalRange: '0–30°' },
  { id: 'hanche_re', region: 'Membre Inférieur', joint: 'Hanche', movement: 'Rotation Externe', normalRange: '0–45°' },
  { id: 'hanche_ri', region: 'Membre Inférieur', joint: 'Hanche', movement: 'Rotation Interne', normalRange: '0–35°' },
  { id: 'genou_flex', region: 'Membre Inférieur', joint: 'Genou', movement: 'Flexion', normalRange: '0–140°' },
  { id: 'genou_ext', region: 'Membre Inférieur', joint: 'Genou', movement: 'Extension', normalRange: '0°' },
  { id: 'cheville_fd', region: 'Membre Inférieur', joint: 'Cheville', movement: 'Flexion dorsale', normalRange: '0–20°' },
  { id: 'cheville_fp', region: 'Membre Inférieur', joint: 'Cheville', movement: 'Flexion plantaire', normalRange: '0–45°' },
  { id: 'cheville_inv', region: 'Membre Inférieur', joint: 'Pied', movement: 'Inversion / Éversion', normalRange: '30° / 20°' },
  { id: 'cerv_flex', region: 'Rachis', joint: 'Cervical', movement: 'Flexion', normalRange: '0–45°' },
  { id: 'cerv_ext', region: 'Rachis', joint: 'Cervical', movement: 'Extension', normalRange: '0–45°' },
  { id: 'cerv_rot', region: 'Rachis', joint: 'Cervical', movement: 'Rotation G / D', normalRange: '0–70°' },
  { id: 'cerv_incl', region: 'Rachis', joint: 'Cervical', movement: 'Inclinaison latérale', normalRange: '0–35°' },
  { id: 'lomb_flex', region: 'Rachis', joint: 'Lombaire', movement: 'Flexion (DMS cm)', normalRange: '0 cm' },
  { id: 'lomb_ext', region: 'Rachis', joint: 'Lombaire', movement: 'Extension', normalRange: '0–30°' },
  { id: 'lomb_incl', region: 'Rachis', joint: 'Lombaire', movement: 'Inclinaison latérale', normalRange: '0–25°' },
];

export const DANIELS_GRADES: DanielsGrade[] = [
  '',
  '0/5',
  '1/5',
  '2/5',
  '3-/5',
  '3/5',
  '3+/5',
  '4-/5',
  '4/5',
  '4+/5',
  '5/5',
];

export const DANIELS_TOOLTIPS: Record<DanielsGrade, string> = {
  '': 'Non évalué',
  '0/5': '0 — Aucune contraction musculaire palpable ni visible',
  '1/5': '1 — Contraction palpable/visible sans mouvement',
  '2/5': '2 — Mouvement complet sans pesanteur (pesanteur éliminée)',
  '3-/5': '3- — Mouvement contre pesanteur incomplet (> 50 %)',
  '3/5': '3 — Mouvement complet contre pesanteur sans résistance',
  '3+/5': '3+ — Contre pesanteur + résistance minimale',
  '4-/5': '4- — Contre pesanteur + résistance légère',
  '4/5': '4 — Contre pesanteur + résistance modérée',
  '4+/5': '4+ — Contre pesanteur + forte résistance (presque normale)',
  '5/5': '5 — Force normale contre résistance maximale',
};

export const MUSCLE_TESTING_ITEMS: Array<{
  id: string;
  region: 'Membre Supérieur' | 'Membre Inférieur' | 'Tronc';
  name: string;
  movement: string;
  position: string;
  root: string;
}> = [
  { id: 'deltoide', region: 'Membre Supérieur', name: 'Deltoïde moyen', movement: 'Abduction d’épaule', position: 'Assis', root: 'C5' },
  { id: 'biceps', region: 'Membre Supérieur', name: 'Biceps brachial', movement: 'Flexion du coude', position: 'Assis', root: 'C5-C6' },
  { id: 'triceps', region: 'Membre Supérieur', name: 'Triceps brachial', movement: 'Extension du coude', position: 'Décubitus / Assis', root: 'C7' },
  { id: 'ext_poignet', region: 'Membre Supérieur', name: 'Extenseurs du poignet', movement: 'Extension dorsale', position: 'Assis', root: 'C6' },
  { id: 'fl_doigts', region: 'Membre Supérieur', name: 'Fléchisseurs des doigts', movement: 'Préhension', position: 'Assis', root: 'C8' },
  { id: 'interosseux', region: 'Membre Supérieur', name: 'Interosseux dorsaux', movement: 'Écartement des doigts', position: 'Assis', root: 'T1' },
  { id: 'coiffe_re', region: 'Membre Supérieur', name: 'Infra-épineux / Petit rond', movement: 'Rotation externe épaule', position: 'Assis / Procubitus', root: 'C5-C6' },
  { id: 'psoas', region: 'Membre Inférieur', name: 'Ilio-psoas', movement: 'Flexion de hanche', position: 'Assis / Décubitus', root: 'L1-L2' },
  { id: 'quadriceps', region: 'Membre Inférieur', name: 'Quadriceps', movement: 'Extension du genou', position: 'Assis', root: 'L3-L4' },
  { id: 'moy_fessier', region: 'Membre Inférieur', name: 'Moyen fessier', movement: 'Abduction de hanche', position: 'Décubitus latéral', root: 'L5-S1' },
  { id: 'grand_fessier', region: 'Membre Inférieur', name: 'Grand fessier', movement: 'Extension de hanche', position: 'Procubitus', root: 'L5-S2' },
  { id: 'ischios', region: 'Membre Inférieur', name: 'Ischio-jambiers', movement: 'Flexion du genou', position: 'Procubitus', root: 'L5-S2' },
  { id: 'tibial_ant', region: 'Membre Inférieur', name: 'Tibial antérieur', movement: 'Flexion dorsale cheville', position: 'Assis', root: 'L4' },
  { id: 'ehl', region: 'Membre Inférieur', name: 'Extenseur propre de l’hallux', movement: 'Extension gros orteil', position: 'Décubitus', root: 'L5' },
  { id: 'triceps_sural', region: 'Membre Inférieur', name: 'Triceps sural', movement: 'Flexion plantaire / Pointe de pied', position: 'Debout / Procubitus', root: 'S1' },
  { id: 'abdos', region: 'Tronc', name: 'Grand droit / Abdominaux', movement: 'Flexion du tronc', position: 'Décubitus dorsal', root: 'T6-T12' },
  { id: 'obliques', region: 'Tronc', name: 'Obliques (rotateurs)', movement: 'Rotation du tronc', position: 'Décubitus dorsal', root: 'T6-T12' },
  { id: 'spinaux', region: 'Tronc', name: 'Érecteurs du rachis', movement: 'Extension lombaire', position: 'Procubitus', root: 'L1-S1' },
  { id: 'flech_cerv', region: 'Tronc', name: 'Fléchisseurs profonds cervicaux', movement: 'Rentrée menton / Flexion', position: 'Décubitus dorsal', root: 'C1-C4' },
];

export const DEFAULT_BARTHEL: BarthelScores = {
  alimentation: 10,
  bain: 5,
  toilette: 5,
  habillage: 10,
  continenceFecale: 10,
  continenceUrinaire: 10,
  wc: 10,
  transferts: 15,
  mobilite: 15,
  escaliers: 10,
};

export const BARTHEL_ITEMS: Array<{
  key: keyof BarthelScores;
  label: string;
  options: Array<{ score: number; label: string }>;
}> = [
  {
    key: 'alimentation',
    label: 'Alimentation',
    options: [
      { score: 0, label: '0 — Dépendant' },
      { score: 5, label: '5 — Aide nécessaire (couper)' },
      { score: 10, label: '10 — Indépendant' },
    ],
  },
  {
    key: 'bain',
    label: 'Bain / Douche',
    options: [
      { score: 0, label: '0 — Dépendant' },
      { score: 5, label: '5 — Indépendant' },
    ],
  },
  {
    key: 'toilette',
    label: 'Soins personnels',
    options: [
      { score: 0, label: '0 — Aide nécessaire' },
      { score: 5, label: '5 — Indépendant' },
    ],
  },
  {
    key: 'habillage',
    label: 'Habillage',
    options: [
      { score: 0, label: '0 — Dépendant' },
      { score: 5, label: '5 — Aide partielle' },
      { score: 10, label: '10 — Indépendant' },
    ],
  },
  {
    key: 'continenceFecale',
    label: 'Continence fécale',
    options: [
      { score: 0, label: '0 — Incontinent' },
      { score: 5, label: '5 — Accidents occasionnels' },
      { score: 10, label: '10 — Continent' },
    ],
  },
  {
    key: 'continenceUrinaire',
    label: 'Continence urinaire',
    options: [
      { score: 0, label: '0 — Incontinent / Sonde' },
      { score: 5, label: '5 — Accidents occasionnels' },
      { score: 10, label: '10 — Continent' },
    ],
  },
  {
    key: 'wc',
    label: 'Utilisation des WC',
    options: [
      { score: 0, label: '0 — Dépendant' },
      { score: 5, label: '5 — Aide partielle' },
      { score: 10, label: '10 — Indépendant' },
    ],
  },
  {
    key: 'transferts',
    label: 'Transferts lit-fauteuil',
    options: [
      { score: 0, label: '0 — Incapable' },
      { score: 5, label: '5 — Aide majeure' },
      { score: 10, label: '10 — Aide mineure / Surveillance' },
      { score: 15, label: '15 — Indépendant' },
    ],
  },
  {
    key: 'mobilite',
    label: 'Déplacements (50 m)',
    options: [
      { score: 0, label: '0 — Immobile' },
      { score: 5, label: '5 — Fauteuil roulant autonome' },
      { score: 10, label: '10 — Marche avec aide' },
      { score: 15, label: '15 — Marche autonome' },
    ],
  },
  {
    key: 'escaliers',
    label: 'Escaliers',
    options: [
      { score: 0, label: '0 — Incapable' },
      { score: 5, label: '5 — Aide nécessaire' },
      { score: 10, label: '10 — Indépendant' },
    ],
  },
];

export function computeBarthelTotal(scores?: Partial<BarthelScores>): number {
  const merged: BarthelScores = { ...DEFAULT_BARTHEL, ...(scores || {}) };
  return Object.values(merged).reduce((sum, val) => sum + (Number(val) || 0), 0);
}

export function interpretBarthelScore(total: number): string {
  if (total >= 95) return 'Indépendance complète';
  if (total >= 65) return 'Dépendance légère';
  if (total >= 40) return 'Dépendance modérée';
  if (total >= 20) return 'Dépendance sévère';
  return 'Dépendance totale';
}

export function createEmptyBilan(): ClinicalBilanData {
  return {
    id: `bilan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: new Date().toISOString().slice(0, 10),
    morpho: {
      planFrontal: [],
      planSagittal: [],
      trophicite: [],
      etatCutane: [],
      attitudeAntalgique: '',
      mensurations: [
        { label: 'Tour de cuisse (+15 cm patella)', rightCm: '', leftCm: '' },
        { label: 'Tour de mollet (max)', rightCm: '', leftCm: '' },
        { label: 'Tour de bras', rightCm: '', leftCm: '' },
      ],
      notes: '',
    },
    douleur: {
      eva: 0,
      en: 0,
      evs: 'Absente',
      types: [],
      localisation: '',
      horaire: [],
      facteursAggravants: '',
      facteursSoulageants: '',
    },
    articulaire: {},
    musculaire: {},
    neurologique: {
      sensibiliteSuperficielle: 'Normale',
      sensibiliteProfonde: 'Normale',
      paresthesies: '',
      reflexes: '',
      tonus: 'Normal',
      ashworth: '',
      coordination: '',
      equilibre: '',
    },
    fonctionnel: {
      transfers: 'Autonome',
      marche: '',
      aidesTechniques: [],
      perimetreMarche: '',
      escaliers: '',
      avqImpact: '',
      tugSeconds: '',
      bergScore: '',
      tinettiScore: '',
    },
    cardioRespi: {
      frequenceRespiratoire: '',
      spo2: '',
      dyspneeBorg: 0,
      frequenceCardiaque: '',
      tensionArterielle: '',
      encombrement: 'Absent',
      auscultation: '',
    },
    testsSpecifiques: {
      testsOrthopediques: '',
      testsNeurologiques: '',
      drapeauxRougesDetectes: [],
      observations: '',
    },
    qualiteVie: {
      scoreAutonomie: 'Indépendant',
      participationSociale: '',
      motivationPatient: 'Élevée',
      objectifsPatient: '',
      facteursPsychosociaux: '',
      barthel: { ...DEFAULT_BARTHEL },
    },
    synthese: {
      deficiences: '',
      limitationsActivite: '',
      restrictionsParticipation: '',
      diagnosticKine: '',
      objectifsCourtTerme: '',
      objectifsMoyenTerme: '',
      objectifsLongTerme: '',
      planTraitement: '',
    },
  };
}

export function findMatchingKnowledge(pathologies: string[]): ClinicalKnowledgeEntry[] {
  if (!pathologies || pathologies.length === 0) return [];
  const lowerList = pathologies.map((p) => p.toLowerCase());
  const matchedIds = new Set<string>();

  for (const cat of PATHOLOGY_CATEGORIES) {
    const catMatch = cat.items.some((item) => lowerList.includes(item.toLowerCase()));
    if (catMatch) {
      matchedIds.add(cat.id);
    }
  }

  for (const entry of CLINICAL_KNOWLEDGE_BASE) {
    const catLower = entry.category.toLowerCase();
    const nameLower = entry.name.toLowerCase();
    if (
      lowerList.some(
        (p) =>
          p.includes(catLower.split(' ')[0]) ||
          catLower.includes(p.split(' ')[0]) ||
          nameLower.includes(p.split(' ')[0])
      )
    ) {
      matchedIds.add(entry.id);
    }
  }

  return CLINICAL_KNOWLEDGE_BASE.filter((e) => matchedIds.has(e.id));
}

export function generatePreliminaryInference(
  age: number,
  pathologies: string[],
  chronicConditions: string[]
): {
  ageProfile: string;
  expectedDeficits: string[];
  priorityTests: string[];
  safetyFlags: string[];
} {
  let ageProfile = 'Profil adulte standard — adapter la charge progressive à la tolérance et aux objectifs fonctionnels.';
  if (age > 0 && age < 16) {
    ageProfile =
      'Profil pédiatrique — privilégier une approche ludique, la guidance parentale et surveiller le développement moteur.';
  } else if (age >= 75) {
    ageProfile =
      'Profil gériatrique (≥ 75 ans) — priorité à la prévention des chutes, au maintien de l’autonomie AVQ et à la récupération entre les séries.';
  } else if (age >= 60) {
    ageProfile =
      'Profil senior — renforcer l’endurance, la masse musculaire et l’équilibre fonctionnel.';
  }

  const expectedDeficits: string[] = [];
  const priorityTests: string[] = [];
  const safetyFlags: string[] = [];

  const joined = (pathologies || []).join(' ').toLowerCase();

  if (joined.includes('épaule') || joined.includes('coiffe') || joined.includes('capsulite')) {
    expectedDeficits.push('Limitation des amplitudes élévation/rotation externe et inhibition motrice douloureuse.');
    priorityTests.push('Goniométrie épaule', 'Tests de conflit (Neer/Hawkins)', 'Testing deltoïde & rotateurs');
  }
  if (joined.includes('genou') || joined.includes('ptg') || joined.includes('lca') || joined.includes('gonarthrose')) {
    expectedDeficits.push('Déficit d’extension active (flexum), amyotrophie quadricipitale et boîterie d’esquive.');
    priorityTests.push('Goniométrie genou (flexion/extension)', 'Périmètre cuisse', 'Testing quadriceps / ischios');
  }
  if (joined.includes('lomb') || joined.includes('sciatique') || joined.includes('cervical')) {
    expectedDeficits.push('Raideur segmentaire rachidienne, kinésiophobie éventuelle et douleur irritative.');
    priorityTests.push('Distance doigts-sol / Schober', 'Test de Lasègue / élévation jambe tendue', 'Testing radiculaire L4-S1');
  }
  if (joined.includes('avc') || joined.includes('hémipl') || joined.includes('parkinson') || joined.includes('sep')) {
    expectedDeficits.push('Troubles de l’équilibre, asymétrie motrice ou spasticité, fatigabilité à la marche.');
    priorityTests.push('Timed Up and Go (TUG)', 'Indice de Barthel', 'Échelle d’Ashworth modifiée');
  }
  if (joined.includes('bpco') || joined.includes('asthme') || joined.includes('bronch')) {
    expectedDeficits.push('Dyspnée d’effort, diminution du périmètre de marche et éventuel encombrement.');
    priorityTests.push('SpO2 repos/effort', 'Échelle de Borg', 'Test de marche 6 min (TDM6)');
  }

  if (expectedDeficits.length === 0) {
    expectedDeficits.push('Évaluer les amplitudes articulaires, la douleur (EVA/EN) et le retentissement fonctionnel.');
  }
  if (priorityTests.length === 0) {
    priorityTests.push('EVA / EN', 'Goniométrie ciblée', 'Testing musculaire de Daniels', 'Évaluation fonctionnelle AVQ');
  }

  for (const cond of chronicConditions || []) {
    const c = cond.toLowerCase();
    if (c.includes('anticoagulant')) {
      safetyFlags.push('Sous anticoagulants : risque hémorragique accru — éviter les techniques manuelles traumatisantes et surveiller tout hématome.');
    }
    if (c.includes('ostéoporose')) {
      safetyFlags.push('Ostéoporose : éviter les mobilisations forcées, rotations/flexions rachidiennes en charge et chocs à fort impact.');
    }
    if (c.includes('hta') || c.includes('cardiaque')) {
      safetyFlags.push('Terrain cardiovasculaire : contrôler TA/FC, éviter l’apnée (Valsalva) et surveiller tout signe de dyspnée ou douleur thoracique.');
    }
    if (c.includes('diabète')) {
      safetyFlags.push('Diabète : surveiller les signes d’hypoglycémie à l’effort et inspecter les zones d’appui / pieds si neuropathie.');
    }
    if (c.includes('cancer') || c.includes('oncolog')) {
      safetyFlags.push('Contexte oncologique : vérifier l’absence de métastases osseuses avant charge mécanique ou mobilisation rachidienne.');
    }
    if (c.includes('pacemaker')) {
      safetyFlags.push('Pacemaker : contre-indication stricte aux courants électrothérapiques et ondes courtes à proximité.');
    }
  }

  return { ageProfile, expectedDeficits, priorityTests, safetyFlags };
}

function parseDanielsValue(grade: DanielsGrade): number | null {
  if (!grade) return null;
  const num = parseFloat(grade.split('/')[0].replace('+', '.3').replace('-', ''));
  if (Number.isNaN(num)) return null;
  return grade.includes('-') ? Math.max(0, num - 0.3) : num;
}

export function detectNerveRootAlerts(
  musculaire?: Record<string, MuscleGradeEntry>
): Array<{
  root: string;
  muscle: string;
  side: 'Gauche' | 'Droit';
  grade: DanielsGrade;
}> {
  if (!musculaire) return [];
  const alerts: Array<{
    root: string;
    muscle: string;
    side: 'Gauche' | 'Droit';
    grade: DanielsGrade;
  }> = [];

  for (const m of MUSCLE_TESTING_ITEMS) {
    const entry = musculaire[m.id];
    if (!entry) continue;
    const leftVal = parseDanielsValue(entry.left);
    if (leftVal !== null && leftVal < 4) {
      alerts.push({ root: m.root, muscle: m.name, side: 'Gauche', grade: entry.left });
    }
    const rightVal = parseDanielsValue(entry.right);
    if (rightVal !== null && rightVal < 4) {
      alerts.push({ root: m.root, muscle: m.name, side: 'Droit', grade: entry.right });
    }
  }
  return alerts;
}
