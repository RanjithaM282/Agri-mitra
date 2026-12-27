"""Crop stage plan definitions for Agri Mitra Crop Monitor.

Supports crop-specific stages (Rice, Tomato, Ragi, Wheat, Cotton, Maize,
Chilli, General) with milestone details, durations, checklists, and observation
rules.
"""

from __future__ import annotations
from typing import Any, Dict, List

# Stage templates per crop category / crop name
# Each stage defines:
#   stage_key: stable machine key (e.g. 'sowing', 'seedling', 'vegetative', etc.)
#   stage_order: 1..N order in the lifecycle
#   stage_name: human friendly display name
#   description: agricultural explanation of what happens and what to inspect
#   typical_duration_days: typical length of the stage
#   checklists: list of dicts: { id, label, required: bool, help_text }
#   observation_prompt: specific guidance for the farmer when inspecting

STAGE_PLANS: Dict[str, List[Dict[str, Any]]] = {
    'tomato': [
        {
            'stage_key': 'land_prep',
            'stage_order': 1,
            'stage_name': 'Land Preparation & Nursery',
            'description': 'Plough field to a fine tilth, incorporate farmyard manure (FYM), and prepare raised nursery beds for seed sowing.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'soil_testing', 'label': 'Test soil pH (optimum 6.0 - 7.0)', 'required': True, 'help_text': 'Soil pH between 6.0 and 7.0 promotes optimal nutrient absorption.'},
                {'id': 'fym_application', 'label': 'Incorporate well-decomposed FYM (10 tonnes/acre)', 'required': True, 'help_text': 'Improves soil structure and organic matter.'},
                {'id': 'nursery_sowing', 'label': 'Sow treated seeds in nursery raised beds / pro-trays', 'required': True, 'help_text': 'Treat seeds with Trichoderma viride to prevent damping-off.'},
                {'id': 'bed_mulching', 'label': 'Cover nursery with shade net / straw mulch', 'required': False, 'help_text': 'Retains moisture until germination occurs.'},
            ],
            'observation_prompt': 'Check seedbed moisture, seedling emergence percentage in pro-trays, and ensure no water stagnation.',
        },
        {
            'stage_key': 'transplanting',
            'stage_order': 2,
            'stage_name': 'Transplanting & Establishment',
            'description': 'Transplant 25-30 day-old healthy seedlings into main field with proper spacing (60x45 cm or paired row).',
            'typical_duration_days': 15,
            'checklists': [
                {'id': 'seedling_selection', 'label': 'Select sturdy seedlings with 4-5 true leaves', 'required': True, 'help_text': 'Discard weak, yellowing, or virus-affected plants.'},
                {'id': 'evening_transplanting', 'label': 'Transplant during evening hours or overcast days', 'required': True, 'help_text': 'Minimizes transplant shock and water loss.'},
                {'id': 'life_irrigation', 'label': 'Provide immediate light irrigation', 'required': True, 'help_text': 'Settles soil around root zones.'},
                {'id': 'gap_filling', 'label': 'Complete gap filling within 7 days', 'required': False, 'help_text': 'Replaces seedlings that failed to establish.'},
            ],
            'observation_prompt': 'Assess seedling survival rate, check for collar rot or wilting, and verify that root establishment is taking place.',
        },
        {
            'stage_key': 'vegetative',
            'stage_order': 3,
            'stage_name': 'Vegetative Growth & Staking',
            'description': 'Rapid shoot and foliage growth. Provide bamboo/string staking for indeterminate varieties, top-dress nitrogen, and mulch.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'staking_support', 'label': 'Stake plants with bamboo sticks / trellising twine', 'required': True, 'help_text': 'Prevents lodging and keeps fruit clean from soil-borne pathogens.'},
                {'id': 'weeding_earthing', 'label': 'Carry out first weeding and earthing up', 'required': True, 'help_text': 'Loosens soil and provides mechanical root support.'},
                {'id': 'first_topdress', 'label': 'Apply first split of Nitrogen/Potash fertilizer', 'required': True, 'help_text': 'Boosts foliage and stem strength before flowering.'},
                {'id': 'pruning_suckers', 'label': 'Prune lower side suckers up to first flower cluster', 'required': False, 'help_text': 'Improves airflow and directs vigor to the main vine.'},
            ],
            'observation_prompt': 'Inspect leaves for early blight, leaf curl virus, aphids, and whiteflies. Measure plant height and canopy spread.',
        },
        {
            'stage_key': 'flowering',
            'stage_order': 4,
            'stage_name': 'Flowering & Fruit Set',
            'description': 'Yellow flower clusters appear and transition into small green fruitlets. Avoid moisture stress to prevent flower drop.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'consistent_moisture', 'label': 'Maintain consistent soil moisture (avoid waterlogging or drought)', 'required': True, 'help_text': 'Moisture fluctuations cause flower and fruit drop.'},
                {'id': 'micronutrient_spray', 'label': 'Foliar spray of Boron & Calcium (prevents blossom end rot)', 'required': True, 'help_text': 'Calcium deficiency leads to black spots on blossom ends.'},
                {'id': 'pest_monitoring', 'label': 'Install yellow sticky traps for whiteflies / thrips', 'required': True, 'help_text': 'Monitors vector populations before viral spread.'},
                {'id': 'pollination_check', 'label': 'Check flower cluster retention and fruit set count', 'required': False, 'help_text': 'Good fruit set produces 4-6 tomatoes per cluster.'},
            ],
            'observation_prompt': 'Note flower drop intensity, check underside of leaves for red spider mites or pinworms, and verify fruit set progress.',
        },
        {
            'stage_key': 'fruit_development',
            'stage_order': 5,
            'stage_name': 'Fruit Development & Color Break',
            'description': 'Fruit expands to mature green size and enters breaker/turning stage (first blush of pink/orange).',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'potash_boost', 'label': 'Apply potassium-rich fertigation / top-dress', 'required': True, 'help_text': 'Potassium improves fruit size, color, firmness, and shelf life.'},
                {'id': 'fruit_borer_check', 'label': 'Inspect fruit for Helicoverpa borer damage', 'required': True, 'help_text': 'Look for bore holes near the calyx.'},
                {'id': 'sunscald_prevention', 'label': 'Ensure adequate foliage cover over developing fruit', 'required': False, 'help_text': 'Direct sun exposure burns exposed fruit shoulders.'},
            ],
            'observation_prompt': 'Record average fruit diameter, note any signs of fruit cracking, blossom-end rot, or fruit borer entry holes.',
        },
        {
            'stage_key': 'harvest',
            'stage_order': 6,
            'stage_name': 'Harvesting & Market Dispatch',
            'description': 'Pluck fruit at turning/breaker stage for long-distance transport, or ripe red for local mandi sale. Harvest in morning hours.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'harvest_morning', 'label': 'Harvest during cool morning hours with stalks intact', 'required': True, 'help_text': 'Reduces field heat and post-harvest transpiration.'},
                {'id': 'sorting_grading', 'label': 'Grade harvest into A/B/C categories by size and color', 'required': True, 'help_text': 'Graded produce commands higher mandi prices.'},
                {'id': 'clean_crating', 'label': 'Pack in clean plastic crates (not overfilled)', 'required': True, 'help_text': 'Prevents crush bruising and fungal breakdown in transit.'},
                {'id': 'harvest_entry', 'label': 'Record actual harvest quantity and mandi sales', 'required': True, 'help_text': 'Links yield and revenue into Agri Mitra analytics.'},
            ],
            'observation_prompt': 'Record total kilograms harvested per picking, average grade quality, and mandi price realization.',
        },
    ],

    'rice': [
        {
            'stage_key': 'land_prep',
            'stage_order': 1,
            'stage_name': 'Puddling & Nursery Raising',
            'description': 'Plough dry field, flood, and puddle twice. Prepare wet nursery bed and sow pre-germinated paddy seeds.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'seed_treatment', 'label': 'Treat seeds with Carbendazim / salt water float test', 'required': True, 'help_text': 'Eliminates chaffy seeds and seed-borne fungal spores.'},
                {'id': 'wet_nursery_prep', 'label': 'Prepare nursery bed with 2-3 cm standing water', 'required': True, 'help_text': 'Ensures uniform emergence of seedlings.'},
                {'id': 'field_puddling', 'label': 'Puddle main field thoroughly and level with wooden plank', 'required': True, 'help_text': 'Forms an impervious hardpan that prevents deep percolation.'},
                {'id': 'basal_npk', 'label': 'Incorporate basal dose of DAP / MOP and Zinc sulphate', 'required': True, 'help_text': 'Zinc is essential to prevent Khaira disease in paddy.'},
            ],
            'observation_prompt': 'Check seedling vigor in nursery, standing water depth, and absence of green leaf hopper or thrips.',
        },
        {
            'stage_key': 'transplanting',
            'stage_order': 2,
            'stage_name': 'Transplanting & Tillering Initiation',
            'description': 'Transplant 20-25 day seedlings (2-3 per hill at 20x15 cm spacing). Maintain 2-3 cm shallow water layer.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'optimal_spacing', 'label': 'Transplant at 20x15 cm with 2-3 seedlings per hill', 'required': True, 'help_text': 'Adequate spacing allows sunlight penetration for tiller development.'},
                {'id': 'shallow_water', 'label': 'Maintain shallow water (2-3 cm) during initial 10 days', 'required': True, 'help_text': 'Helps quick root anchorage without rotting the crown.'},
                {'id': 'early_weeding', 'label': 'Operate cono-weeder or manual weeding at 15 DAT', 'required': True, 'help_text': 'Aerates roots and churns weeds into the mud.'},
            ],
            'observation_prompt': 'Count number of tillers per hill, inspect for yellow stem borer egg masses or dead hearts, and check water level.',
        },
        {
            'stage_key': 'vegetative',
            'stage_order': 3,
            'stage_name': 'Active Tillering & Panicle Initiation',
            'description': 'Maximum tiller production and transition to reproductive panicle initiation beneath the leaf sheath.',
            'typical_duration_days': 30,
            'checklists': [
                {'id': 'first_topdress', 'label': 'Broadcast urea in 2-3 splits at active tillering', 'required': True, 'help_text': 'Top-dress when water is drained or shallow to prevent leaching.'},
                {'id': 'awd_irrigation', 'label': 'Practice Alternate Wetting & Drying (AWD)', 'required': True, 'help_text': 'Saves 25% water and strengthens tillers against lodging.'},
                {'id': 'pest_check_bph', 'label': 'Part tiller canopy and inspect base for Brown Planthopper (BPH)', 'required': True, 'help_text': 'BPH causes hopper burn if left undetected at hill base.'},
            ],
            'observation_prompt': 'Record average tillers per hill (aim for 15-20), check leaf tips for bacterial leaf blight, and inspect stem base.',
        },
        {
            'stage_key': 'flowering',
            'stage_order': 4,
            'stage_name': 'Booting & Panicle Exsertion (Flowering)',
            'description': 'Flag leaf swells (booting stage), followed by panicle emergence and anthesis. Critical water requirement period.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'critical_irrigation', 'label': 'Ensure 5 cm standing water during heading/flowering', 'required': True, 'help_text': 'Water deficit during flowering causes chaffy/empty grains.'},
                {'id': 'blast_inspection', 'label': 'Inspect flag leaf and neck for neck blast / sheath blight', 'required': True, 'help_text': 'Neck blast cuts off sap flow to the emerging grains.'},
                {'id': 'no_chemical_during_anthesis', 'label': 'Avoid spraying chemical pesticides during morning flowering', 'required': True, 'help_text': 'Protects pollinators and prevents pollen wash-off.'},
            ],
            'observation_prompt': 'Note percentage of panicles fully exserted, inspect panicle neck for brown lesions, check for gundhi bug activity.',
        },
        {
            'stage_key': 'grain_filling',
            'stage_order': 5,
            'stage_name': 'Grain Filling (Milky to Dough Stage)',
            'description': 'Grains fill with milky starch, harden into soft and hard dough stages, and panicles bend downward.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'gundhi_bug_check', 'label': 'Check for rice bug / gundhi bug attacking milky grains', 'required': True, 'help_text': 'Sucks sap from milky grains leaving black stained empty husks.'},
                {'id': 'drain_field_late', 'label': 'Drain standing water 10-12 days before expected harvest', 'required': True, 'help_text': 'Promotes uniform grain ripening and hardens soil for harvest machinery.'},
            ],
            'observation_prompt': 'Inspect grain hardness (milk vs dough vs mature), count filled vs unfilled grains per panicle, and verify field drainage.',
        },
        {
            'stage_key': 'harvest',
            'stage_order': 6,
            'stage_name': 'Maturity, Harvesting & Threshing',
            'description': '85% of grains turn golden yellow. Harvest with combine harvester or sickle, thresh, clean, and dry to 14% moisture.',
            'typical_duration_days': 15,
            'checklists': [
                {'id': 'grain_maturity_check', 'label': 'Confirm 80-85% grains in panicle are straw-golden', 'required': True, 'help_text': 'Premature harvest leads to high moisture; delayed harvest causes shattering.'},
                {'id': 'harvesting_field', 'label': 'Harvest crop and bundle for immediate threshing', 'required': True, 'help_text': 'Prevents rodent and bird loss in the open field.'},
                {'id': 'sun_drying', 'label': 'Sun dry grains on threshing floor to 12-14% moisture', 'required': True, 'help_text': 'Prevents fungal mold and aflatoxin development during storage.'},
                {'id': 'record_yield', 'label': 'Record total quintals harvested and gunny bags stored', 'required': True, 'help_text': 'Enters verified yield into Agri Mitra records.'},
            ],
            'observation_prompt': 'Record total harvested weight (quintals), grain moisture test results, and storage bag count.',
        },
    ],

    'ragi': [
        {
            'stage_key': 'land_prep',
            'stage_order': 1,
            'stage_name': 'Land Preparation & Sowing',
            'description': 'Deep summer ploughing followed by harrowing. Sow finger millet seeds with seed drill or raise nursery for transplanting.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'seed_treatment', 'label': 'Treat seeds with Azospirillum / Pseudomonas', 'required': True, 'help_text': 'Bio-fertilizer treatment enhances root development.'},
                {'id': 'furrow_sowing', 'label': 'Sow in furrows at 30 cm row spacing with 10 cm plant spacing', 'required': True, 'help_text': 'Enables easy inter-cultivation and weed control.'},
                {'id': 'fym_application', 'label': 'Apply 5 tonnes FYM per acre in the last ploughing', 'required': True, 'help_text': 'Improves drought resilience in rainfed soils.'},
            ],
            'observation_prompt': 'Check germination percentage, seedling emergence uniformity, and topsoil crust formation after rains.',
        },
        {
            'stage_key': 'vegetative',
            'stage_order': 2,
            'stage_name': 'Seedling Establishment & Tillering',
            'description': 'Thinning to maintain single seedling per hill. Carry out inter-cultivation with bullock / mini cultivator.',
            'typical_duration_days': 30,
            'checklists': [
                {'id': 'thinning_weeding', 'label': 'Complete thinning and first weeding at 15-20 DAS', 'required': True, 'help_text': 'Prevents resource competition between crowded seedlings.'},
                {'id': 'intercultivation', 'label': 'Pass blade harrow between rows (inter-cultivation)', 'required': True, 'help_text': 'Creates a dust mulch that conserves soil moisture.'},
                {'id': 'nitrogen_topdress', 'label': 'Apply nitrogen top dressing before flowering rains', 'required': False, 'help_text': 'Accelerates tiller count and earhead size.'},
            ],
            'observation_prompt': 'Count tillers per plant (healthy ragi produces 4-6 tillers), check for blast disease leaf spots or grasshopper damage.',
        },
        {
            'stage_key': 'flowering',
            'stage_order': 3,
            'stage_name': 'Earhead Emergence (Finger Stage) & Flowering',
            'description': 'Characteristic fingers/spikes emerge from the boot leaf and spread like an open hand. Critical period for neck blast check.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'blast_prevention', 'label': 'Inspect finger joints and neck for ragi blast', 'required': True, 'help_text': 'Neck and finger blast are the primary yield threats in finger millet.'},
                {'id': 'protective_irrigation', 'label': 'Provide protective irrigation if dry spell exceeds 12 days', 'required': True, 'help_text': 'A single life-saving irrigation at heading boosts grain set dramatically.'},
            ],
            'observation_prompt': 'Note finger spread (number of fingers per earhead, typically 6-9), check for grain smut or neck blast lesions.',
        },
        {
            'stage_key': 'maturity_harvest',
            'stage_order': 4,
            'stage_name': 'Earhead Browning & Harvesting',
            'description': 'Fingers turn rusty brown and grains become firm and hard. Cut earheads with sickle, dry on yard, and thresh.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'browning_check', 'label': 'Confirm 90% earheads have turned completely brown', 'required': True, 'help_text': 'Grains will easily roll out of husks when squeezed between fingers.'},
                {'id': 'earhead_cutting', 'label': 'Harvest earheads selectively or sickle cut whole straw', 'required': True, 'help_text': 'Earhead-first harvest preserves high-quality cattle straw.'},
                {'id': 'threshing_winnowing', 'label': 'Thresh dry earheads using tractor roller or stone roller', 'required': True, 'help_text': 'Separate tiny ragi grains and winnow off glumes.'},
                {'id': 'record_ragi_yield', 'label': 'Record harvested grain quintals and straw bundles', 'required': True, 'help_text': 'Both grain and straw represent substantial farm value.'},
            ],
            'observation_prompt': 'Record total ragi yield in quintals, note straw yield, and check grain moisture before storing in clean bins.',
        },
    ],

    'maize': [
        {
            'stage_key': 'land_prep',
            'stage_order': 1,
            'stage_name': 'Land Preparation & Sowing',
            'description': 'Prepare ridges and furrows (60 cm apart). Dibble seeds on the ridge side at 20 cm spacing.',
            'typical_duration_days': 15,
            'checklists': [
                {'id': 'seed_treatment', 'label': 'Treat seeds with Imidacloprid / Thiram', 'required': True, 'help_text': 'Protects against shoot fly and seed rots.'},
                {'id': 'ridge_furrow_sowing', 'label': 'Sow seeds 4-5 cm deep on sides of ridges', 'required': True, 'help_text': 'Prevents water stagnating directly over seeds.'},
                {'id': 'pre_emergence_herbicide', 'label': 'Apply Atrazine herbicide within 48 hours of sowing', 'required': False, 'help_text': 'Prevents broadleaf and grassy weed flush during emergence.'},
            ],
            'observation_prompt': 'Check seedling emergence at 5-7 days, assess plant population per 100 meters of ridge.',
        },
        {
            'stage_key': 'vegetative',
            'stage_order': 2,
            'stage_name': 'Knee-High to Grand Vegetative Growth',
            'description': 'Fast vegetative expansion. Crucial stage to scout for Fall Armyworm (FAW) in the central whorl.',
            'typical_duration_days': 30,
            'checklists': [
                {'id': 'faw_scouting', 'label': 'Scout central leaf whorls for Fall Armyworm (FAW) pinholes and frass', 'required': True, 'help_text': 'Early FAW detection prevents whorl destruction. Check 20 plants across 5 spots.'},
                {'id': 'earthing_up', 'label': 'Earth up soil around plant base (converts furrows to ridges)', 'required': True, 'help_text': 'Promotes prop roots and prevents lodging.'},
                {'id': 'urea_topdress', 'label': 'Apply second split of Urea (knee-high stage)', 'required': True, 'help_text': 'Fuels rapid internode elongation.'},
            ],
            'observation_prompt': 'Inspect whorls for caterpillar excreta (frass), measure plant height, check for zinc deficiency white striping.',
        },
        {
            'stage_key': 'flowering',
            'stage_order': 3,
            'stage_name': 'Tasseling & Silking',
            'description': 'Male tassels appear at top of plant followed by female silks from ear leaf axils. Moisture critical.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'no_moisture_stress', 'label': 'Ensure adequate irrigation during tasseling & silking', 'required': True, 'help_text': 'Moisture stress for even 2 days causes silk desiccation and barren cobs.'},
                {'id': 'stem_borer_check', 'label': 'Inspect stalks and cob shank for stem borer boreholes', 'required': True, 'help_text': 'Borer attacks on cob shank cause premature cob drop.'},
            ],
            'observation_prompt': 'Observe silk emergence timing relative to tassel pollen shed (nicking), check silk freshness and color.',
        },
        {
            'stage_key': 'grain_filling_harvest',
            'stage_order': 4,
            'stage_name': 'Cob Filling & Harvest Maturity',
            'description': 'Grains fill through milk, dough, and dent stages until black layer forms at grain base. Husk leaves turn dry paper-white.',
            'typical_duration_days': 35,
            'checklists': [
                {'id': 'black_layer_check', 'label': 'Check black layer formation at tip of kernel base', 'required': True, 'help_text': 'Black layer confirms physiological maturity; no more dry matter is being added.'},
                {'id': 'cob_harvest', 'label': 'De-husk and harvest dry cobs from stalks', 'required': True, 'help_text': 'Harvest before pre-monsoon showers wet mature cobs.'},
                {'id': 'shelling_drying', 'label': 'Shell cobs with maize sheller and sun dry kernels to 12% moisture', 'required': True, 'help_text': 'Prevents aflatoxin contamination.'},
                {'id': 'record_maize_yield', 'label': 'Record total grain quintals harvested', 'required': True, 'help_text': 'Records farm performance in Agri Mitra.'},
            ],
            'observation_prompt': 'Check kernel row count per cob, grain filling up to cob tip, and kernel moisture level.',
        },
    ],

    'general': [
        {
            'stage_key': 'land_prep',
            'stage_order': 1,
            'stage_name': 'Land Preparation & Sowing',
            'description': 'Plough, harrow, and prepare field beds. Apply base manure and sow treated seeds with correct spacing.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'soil_bed_prep', 'label': 'Plough and level field to optimal seedbed tilth', 'required': True, 'help_text': 'Ensures uniform seed placement and soil contact.'},
                {'id': 'seed_quality_check', 'label': 'Verify seed germination test and seed treatment', 'required': True, 'help_text': 'Protects emerging seedlings from damping-off and soil insects.'},
                {'id': 'basal_fertilizer', 'label': 'Incorporate recommended basal manure and nutrients', 'required': True, 'help_text': 'Provides immediate nutrition to expanding roots.'},
            ],
            'observation_prompt': 'Check emergence rate, topsoil moisture, and look for seed rot or bird pickings.',
        },
        {
            'stage_key': 'seedling_growth',
            'stage_order': 2,
            'stage_name': 'Seedling Growth & Early Establishment',
            'description': 'Young seedlings establish true leaves and develop their root system. Scout for early chewing pests and weeds.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'seedling_emergence', 'label': 'Verify seedling emergence across all plots', 'required': True, 'help_text': 'Confirm healthy establishment across rows.'},
                {'id': 'first_weeding', 'label': 'Carry out first weeding and soil aeration', 'required': True, 'help_text': 'Eliminates weed competition during early growth.'},
                {'id': 'initial_irrigation', 'label': 'Maintain light, timely irrigation without standing water', 'required': True, 'help_text': 'Prevents root rot and wilting.'},
            ],
            'observation_prompt': 'Have seedlings emerged? Note plant condition (healthy, yellowing, wilting), leaf color, and soil moisture.',
        },
        {
            'stage_key': 'vegetative',
            'stage_order': 3,
            'stage_name': 'Vegetative Canopy Development',
            'description': 'Foliage and stem expansion. Apply mid-season nutrients, scout for leaf-feeding insects, and irrigate as needed.',
            'typical_duration_days': 30,
            'checklists': [
                {'id': 'canopy_spread', 'label': 'Assess vegetative canopy cover and vigor', 'required': True, 'help_text': 'Good canopy covers soil and suppresses weed regrowth.'},
                {'id': 'nutrient_topdress', 'label': 'Apply scheduled top-dressing / organic compost', 'required': True, 'help_text': 'Sustains vegetative vigor leading to flowering.'},
                {'id': 'pest_disease_scout', 'label': 'Inspect foliage underside for sucking pests and leaf spots', 'required': True, 'help_text': 'Catches pests before economic threshold is breached.'},
            ],
            'observation_prompt': 'Measure average plant height, note visible deficiency symptoms, and check soil moisture.',
        },
        {
            'stage_key': 'flowering_fruiting',
            'stage_order': 4,
            'stage_name': 'Flowering & Reproductive Development',
            'description': 'Flowering, pollination, and early pod/fruit/grain formation. High water and nutrient demand phase.',
            'typical_duration_days': 25,
            'checklists': [
                {'id': 'flowering_moisture', 'label': 'Ensure adequate irrigation during flowering/fruiting', 'required': True, 'help_text': 'Moisture stress causes severe blossom and pod drop.'},
                {'id': 'flower_protection', 'label': 'Monitor and protect flowers against borers and rot', 'required': True, 'help_text': 'Preserves fruit set potential.'},
            ],
            'observation_prompt': 'Observe flowering density, fruit/grain set ratio, and watch for blossom-end rot or pest puncture.',
        },
        {
            'stage_key': 'maturity_harvest',
            'stage_order': 5,
            'stage_name': 'Maturity & Harvesting',
            'description': 'Crop reaches full physiological maturity. Harvest produce at correct moisture or color, dry, and record yield.',
            'typical_duration_days': 20,
            'checklists': [
                {'id': 'maturity_sign_check', 'label': 'Verify physiological maturity indicators', 'required': True, 'help_text': 'Check color change, grain hardness, or brix levels.'},
                {'id': 'field_harvest', 'label': 'Complete harvesting with clean handling tools', 'required': True, 'help_text': 'Preserves harvest quality and post-harvest shelf life.'},
                {'id': 'record_yield_data', 'label': 'Record actual harvest quantity, quality, and storage notes', 'required': True, 'help_text': 'Persists verified harvest yield into Agri Mitra records.'},
            ],
            'observation_prompt': 'Record total quantity harvested, unit, quality grade, and post-harvest storage observations.',
        },
    ],
}


def get_crop_plan_key(crop_name: str | None) -> str:
    """Normalize crop name to match supported stage plans."""
    if not crop_name:
        return 'general'
    cleaned = crop_name.strip().lower()
    if 'tomato' in cleaned:
        return 'tomato'
    if 'rice' in cleaned or 'paddy' in cleaned:
        return 'rice'
    if 'ragi' in cleaned or 'finger millet' in cleaned:
        return 'ragi'
    if 'maize' in cleaned or 'corn' in cleaned:
        return 'maize'
    if 'cotton' in cleaned or 'wheat' in cleaned or 'chilli' in cleaned or 'chili' in cleaned:
        # Default to general plan with crop-specific tailoring if needed
        return 'general'
    return 'general'


def get_stage_plan(crop_name: str | None) -> List[Dict[str, Any]]:
    """Return the list of stage templates for a given crop name."""
    key = get_crop_plan_key(crop_name)
    return STAGE_PLANS.get(key, STAGE_PLANS['general'])

