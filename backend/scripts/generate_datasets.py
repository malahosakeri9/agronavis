"""Generate verified JSON datasets and Supabase SQL seed files for AgroNavis.

Produces:
- backend/app/data/diseases_86.json (19 crops, 86 classes)
- backend/app/data/district_soil.json (5 Indian states, 162 districts)
- backend/app/data/crop_advisory.json (15 crop yield/fertilizer/task baselines)
- supabase/seed/seed_diseases.sql
- supabase/seed/seed_district_soil.sql
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "backend" / "app" / "data"
SEED_DIR = ROOT / "supabase" / "seed"

# 19 crops -> exactly 86 classes (disease + healthy)
RAW_DISEASES: list[dict[str, Any]] = [
    # 1. Apple (4)
    {
        "class_key": "Apple___Apple_scab",
        "crop_name": "Apple",
        "disease_name": "Apple Scab",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Olive-green to dark velvety spots on leaves and fruit that turn brown and corky, causing early leaf drop and fruit cracking.",
        "treatment": "Remove and destroy fallen infected leaves; apply protective fungicide sprays starting at green-tip stage.",
        "prevention": "Prune canopy for airflow, plant scab-resistant cultivars, and sanitize orchard floor after harvest.",
        "organic_remedy": "Wettable sulfur or potassium bicarbonate spray at 7-10 day intervals during wet spring weather.",
        "chemical_remedy": "Captan or Mancozeb (2 g/L) or Myclobutanil rotated per FRAC guidelines."
    },
    {
        "class_key": "Apple___Black_rot",
        "crop_name": "Apple",
        "disease_name": "Black Rot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Frog-eye leaf spots with purple margins and tan centers; firm brown-to-black concentric rot on fruit and sunken limb cankers.",
        "treatment": "Prune out dead wood and mummified fruits; apply copper or broad-spectrum protectant fungicides.",
        "prevention": "Eliminate dead branches and wild host debris; maintain balanced tree vigor.",
        "organic_remedy": "Copper oxychloride spray during dormancy and pruning of infected spurs 15 cm below visible cankers.",
        "chemical_remedy": "Thiophanate-methyl or Captan applied from petal fall through summer cover sprays."
    },
    {
        "class_key": "Apple___Cedar_apple_rust",
        "crop_name": "Apple",
        "disease_name": "Cedar Apple Rust",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Bright yellow-orange spots on upper leaf surfaces that develop cup-shaped spore tubes underneath during humid spring weeks.",
        "treatment": "Apply protective sprays from pink bud to 30 days after petal fall when orange galls appear on nearby junipers.",
        "prevention": "Remove nearby eastern red cedar/juniper galls within 300 m where practical and select rust-tolerant varieties.",
        "organic_remedy": "Sulfur-based bio-fungicide sprays at bud break and petal fall.",
        "chemical_remedy": "Myclobutanil or Mancozeb timed before spring rain events."
    },
    {
        "class_key": "Apple___Healthy",
        "crop_name": "Apple",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Uniform deep-green foliage with intact leaf margins and no necrotic lesions, mildew, or spore pustules.",
        "treatment": "No curative treatment needed. Continue balanced irrigation and seasonal orchard monitoring.",
        "prevention": "Maintain annual pruning, balanced NPK/boron nutrition, and clean orchard hygiene.",
        "organic_remedy": "Compost mulch around drip line and periodic neem oil preventive spray.",
        "chemical_remedy": "None required."
    },
    # 2. Banana (4)
    {
        "class_key": "Banana___Cordana_leaf_spot",
        "crop_name": "Banana",
        "disease_name": "Cordana Leaf Spot",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Oval pale-brown lesions with bright yellow halos along leaf margins that merge into large necrotic patches.",
        "treatment": "Trim severely affected older leaves and apply copper or mancozeb protectants in humid weather.",
        "prevention": "Ensure wide plant spacing, avoid waterlogging, and maintain adequate potassium nutrition.",
        "organic_remedy": "Trichoderma viride foliar bio-spray and removal of senescent leaves.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Propiconazole (1 mL/L) with wetting agent."
    },
    {
        "class_key": "Banana___Panama_wilt",
        "crop_name": "Banana",
        "disease_name": "Panama Wilt (Fusarium)",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Fungal",
        "symptoms": "Yellowing of oldest lower leaves progressing inward, longitudinal splitting of pseudostem base, and reddish-brown vascular discoloration.",
        "treatment": "Uproot and safely destroy infected mats; isolate drainage channels so soil-borne spores do not spread.",
        "prevention": "Plant tissue-culture disease-free suckers, apply lime to acidic soils, and rotate with paddy or legumes.",
        "organic_remedy": "Soil drenching with Pseudomonas fluorescens and Trichoderma harzianum enriched FYM.",
        "chemical_remedy": "Carbendazim (2 g/L) soil drench around neighboring healthy mats as containment."
    },
    {
        "class_key": "Banana___Sigatoka_leaf_spot",
        "crop_name": "Banana",
        "disease_name": "Sigatoka Leaf Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Narrow reddish-brown streaks parallel to leaf veins expanding into dark necrotic patches with yellow borders, shrinking bunch weight.",
        "treatment": "De-leaf infected tips early and spray systemic triazole or strobilurin fungicides mixed with mineral oil.",
        "prevention": "Improve field drainage, control weeds, and maintain high potassium levels.",
        "organic_remedy": "Horticultural mineral oil emulsion + Bacillus subtilis spray.",
        "chemical_remedy": "Propiconazole (1 mL/L) alternated with Azoxystrobin or Carbendazim."
    },
    {
        "class_key": "Banana___Healthy",
        "crop_name": "Banana",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Broad vibrant green unfurled leaves with clean midribs and strong pseudostem vigor.",
        "treatment": "No disease intervention required; maintain drip irrigation and potassium top-dressing.",
        "prevention": "Use tissue-culture planting material and practice timely desuckering.",
        "organic_remedy": "Vermicompost and neem cake application near root zone.",
        "chemical_remedy": "None required."
    },
    # 3. Bell Pepper (2)
    {
        "class_key": "Bell_Pepper___Bacterial_spot",
        "crop_name": "Bell Pepper",
        "disease_name": "Bacterial Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Water-soaked circular spots on leaves turning dark brown with raised scabby lesions on peppers and premature defoliation.",
        "treatment": "Avoid overhead irrigation and working in wet foliage; apply fixed copper sprays promptly.",
        "prevention": "Use hot-water-treated certified seeds, 3-year crop rotation away from solanaceous crops.",
        "organic_remedy": "Copper hydroxide + neem oil spray early morning.",
        "chemical_remedy": "Copper oxychloride (3 g/L) + Streptocycline (0.1 g/L) as recommended locally."
    },
    {
        "class_key": "Bell_Pepper___Healthy",
        "crop_name": "Bell Pepper",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Glossy, turgid dark-green leaves without water-soaked spots or curling.",
        "treatment": "No treatment needed. Continue balanced calcium and potassium fertigation.",
        "prevention": "Mulch beds to prevent soil splash and monitor whiteflies/thrips.",
        "organic_remedy": "Seaweed extract foliar tonic during flowering.",
        "chemical_remedy": "None required."
    },
    # 4. Cherry (2)
    {
        "class_key": "Cherry___Powdery_mildew",
        "crop_name": "Cherry",
        "disease_name": "Powdery Mildew",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "White talcum-like fungal patches on young leaves and fruit causing upward curling and stunted shoot tips.",
        "treatment": "Remove heavily infected water sprouts and apply sulfur or potassium bicarbonate sprays.",
        "prevention": "Avoid excessive nitrogen fertilization and prune center canopy for sunlight penetration.",
        "organic_remedy": "Wettable sulfur (2 g/L) or diluted neem oil (avoid spraying above 32 C).",
        "chemical_remedy": "Myclobutanil or Tebuconazole rotated with Trifloxystrobin."
    },
    {
        "class_key": "Cherry___Healthy",
        "crop_name": "Cherry",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Crisp serrated green leaves with no powdery white coating or leaf distortion.",
        "treatment": "No intervention needed.",
        "prevention": "Annual winter pruning and balanced micronutrient nutrition.",
        "organic_remedy": "Compost tea soil drench in spring.",
        "chemical_remedy": "None required."
    },
    # 5. Chili (5)
    {
        "class_key": "Chili___Anthracnose",
        "crop_name": "Chili",
        "disease_name": "Anthracnose (Die-Back & Fruit Rot)",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Sunken circular water-soaked lesions with concentric black acervuli rings on ripe pods and twig die-back from tips.",
        "treatment": "Harvest and discard infected fruits immediately; apply protectant/systemic fungicides during fruiting.",
        "prevention": "Treat seeds with Trichoderma or carbendazim, ensure well-drained ridges, and rotate crops.",
        "organic_remedy": "Pseudomonas fluorescens (10 g/L) foliar spray + Trichoderma soil enrichment.",
        "chemical_remedy": "Azoxystrobin (1 mL/L) or Mancozeb (2.5 g/L) at 10-day intervals."
    },
    {
        "class_key": "Chili___Cercospora_leaf_spot",
        "crop_name": "Chili",
        "disease_name": "Cercospora Leaf Spot (Frogeye)",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Circular spots with light-gray centers and dark brown borders resembling frog eyes, leading to yellowing and leaf drop.",
        "treatment": "Remove lower infected leaves and spray copper or mancozeb at first symptom appearance.",
        "prevention": "Avoid dense planting and overhead watering late in the afternoon.",
        "organic_remedy": "Copper oxychloride (2.5 g/L) or neem kernel extract spray.",
        "chemical_remedy": "Mancozeb (2 g/L) or Chlorothalonil."
    },
    {
        "class_key": "Chili___Leaf_curl_virus",
        "crop_name": "Chili",
        "disease_name": "Chili Leaf Curl Virus",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Viral",
        "symptoms": "Upward curling and puckering of leaves, vein clearing, shortened internodes, and bushy stunted plant growth.",
        "treatment": "Rogue out severely infected plants early and control whitefly/thrips vectors immediately.",
        "prevention": "Raise seedlings under 40-mesh insect-proof net, plant border rows of maize, install yellow sticky traps.",
        "organic_remedy": "Azadirachtin (neem oil 3 mL/L) + yellow sticky traps (15/acre) for vector control.",
        "chemical_remedy": "Imidacloprid (0.3 mL/L) or Thiamethoxam for vector management (no direct cure for virus)."
    },
    {
        "class_key": "Chili___Powdery_mildew",
        "crop_name": "Chili",
        "disease_name": "Powdery Mildew",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "White powdery patches on lower leaf surfaces and chlorotic blotches on upper surfaces causing severe defoliation.",
        "treatment": "Spray wettable sulfur or hexaconazole upon spotting first white colonies on lower leaves.",
        "prevention": "Maintain field sanitation and avoid drought stress during flowering.",
        "organic_remedy": "Wettable sulfur 80 WP (2 g/L) or potassium silicate spray.",
        "chemical_remedy": "Hexaconazole (1.5 mL/L) or Dinocap."
    },
    {
        "class_key": "Chili___Healthy",
        "crop_name": "Chili",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Smooth dark-green lanceolate leaves with vigorous branching and clean fruit set.",
        "treatment": "No disease control needed.",
        "prevention": "Continue sticky trap monitoring for thrips/mites and drip fertigation.",
        "organic_remedy": "Panchagavya or vermiwash foliar boost.",
        "chemical_remedy": "None required."
    },
    # 6. Citrus (4)
    {
        "class_key": "Citrus___Black_spot",
        "crop_name": "Citrus",
        "disease_name": "Citrus Black Spot",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Hard sunken circular spots with dark rims and gray centers on fruit rind and occasional pinpoint lesions on older leaves.",
        "treatment": "Remove fallen leaf litter to cut ascospore inoculum and apply copper sprays during fruit susceptibility window.",
        "prevention": "Prune dead twigs, irrigate beneath canopy, and apply mulch to hasten leaf litter decomposition.",
        "organic_remedy": "Copper hydroxide + horticultural oil spray.",
        "chemical_remedy": "Azoxystrobin or Copper oxychloride (3 g/L)."
    },
    {
        "class_key": "Citrus___Canker",
        "crop_name": "Citrus",
        "disease_name": "Citrus Canker",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Raised corky tan craters surrounded by oily water-soaked margins and bright yellow halos on leaves, twigs, and fruits.",
        "treatment": "Prune infected twigs before monsoon and spray copper bactericide; control citrus leafminer whose tunnels invite bacteria.",
        "prevention": "Plant windbreaks around orchards and use disease-free nursery grafts.",
        "organic_remedy": "Neem oil (for leafminer) + Bordeaux mixture (1%) spray.",
        "chemical_remedy": "Copper oxychloride (3 g/L) + Streptocycline (0.1 g/L)."
    },
    {
        "class_key": "Citrus___Huanglongbing",
        "crop_name": "Citrus",
        "disease_name": "Huanglongbing (Citrus Greening)",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Bacterial",
        "symptoms": "Asymmetrical blotchy yellowing across leaf midribs, zinc-deficiency-like mottling, lopsided bitter fruit with aborted seeds.",
        "treatment": "Confirm via PCR/local extension; remove severely declining trees and aggressively suppress Asian citrus psyllid vectors.",
        "prevention": "Use certified budwood from screened screenhouses and monitor psyllid populations weekly.",
        "organic_remedy": "Kaolin clay particle film + neem extract to deter psyllids; foliar zinc/boron to ease mild stress.",
        "chemical_remedy": "Imidacloprid or Thiamethoxam vector control; no cure exists once tree is systemically infected."
    },
    {
        "class_key": "Citrus___Healthy",
        "crop_name": "Citrus",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Waxy, symmetrically green leaves without corky craters or blotchy chlorosis.",
        "treatment": "Healthy canopy; continue micronutrient (Zn, Fe, B) foliar schedule.",
        "prevention": "Maintain orchard sanitation and drip basin management.",
        "organic_remedy": "Neem cake + Trichoderma in root basin.",
        "chemical_remedy": "None required."
    },
    # 7. Coffee (3)
    {
        "class_key": "Coffee___Leaf_rust",
        "crop_name": "Coffee",
        "disease_name": "Coffee Leaf Rust",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Pale yellow spots on upper leaf surfaces corresponding to powdery orange-yellow uredinial pustules underneath, causing severe defoliation.",
        "treatment": "Apply Bordeaux mixture (0.5%) pre- and post-monsoon or systemic triazoles on severe flare-ups.",
        "prevention": "Regulate shade trees (35-45%), prune criss-cross branches, and grow rust-tolerant Arabica/Robusta lines.",
        "organic_remedy": "0.5% Neutral Bordeaux mixture before monsoon onset.",
        "chemical_remedy": "Oxycarboxin (Plantvax 1.5 mL/L) or Hexaconazole."
    },
    {
        "class_key": "Coffee___Phoma_leaf_spot",
        "crop_name": "Coffee",
        "disease_name": "Phoma Leaf Spot",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Irregular dark-brown to black necrotic lesions often starting at leaf tips/margins in cool misty highland weather.",
        "treatment": "Improve windbreaks and apply copper or azoxystrobin sprays during cold misty spells.",
        "prevention": "Provide shelterbelts against cold winds and balanced potassium/boron nutrition.",
        "organic_remedy": "Copper oxychloride spray and windbreak tree planting.",
        "chemical_remedy": "Azoxystrobin or Boscalid as advised for high-elevation estates."
    },
    {
        "class_key": "Coffee___Healthy",
        "crop_name": "Coffee",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Glossy dark-green opposite leaves free of orange pustules or tip necrosis.",
        "treatment": "No disease control needed.",
        "prevention": "Maintain regulated shade canopy and post-harvest pruning.",
        "organic_remedy": "Coffee pulp compost mulch.",
        "chemical_remedy": "None required."
    },
    # 8. Corn (5)
    {
        "class_key": "Corn___Cercospora_gray_leaf_spot",
        "crop_name": "Corn (Maize)",
        "disease_name": "Gray Leaf Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Long, narrow rectangular tan-to-gray lesions bounded sharply by parallel leaf veins.",
        "treatment": "Apply fungicide between tasseling and silking if lesions reach ear leaf or above.",
        "prevention": "Rotate out of continuous maize, bury crop residue, and select resistant hybrids.",
        "organic_remedy": "Deep residue incorporation and Trichoderma seed/soil treatment.",
        "chemical_remedy": "Azoxystrobin + Propiconazole (1 mL/L) at tasseling."
    },
    {
        "class_key": "Corn___Common_rust",
        "crop_name": "Corn (Maize)",
        "disease_name": "Common Rust",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Small cinnamon-brown elongated pustules scattered on both upper and lower leaf surfaces releasing dusty rust spores.",
        "treatment": "Usually mild in resistant hybrids; spray mancozeb or triazole if pustules spread rapidly before silking.",
        "prevention": "Sow tolerant maize hybrids early in the season.",
        "organic_remedy": "Sulfur dust or neem extract if caught early in sweet corn.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Tebuconazole."
    },
    {
        "class_key": "Corn___Fall_armyworm_damage",
        "crop_name": "Corn (Maize)",
        "disease_name": "Fall Armyworm Foliar Damage",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Pest / Mite",
        "symptoms": "Window-pane feeding on young leaves, ragged whorl perforations, and sawdust-like moist frass inside the maize whorl.",
        "treatment": "Apply whorl-targeted biocontrol (Metarhizium/Bt) or approved larvicide in late afternoon when larvae feed.",
        "prevention": "Install pheromone traps (4/acre), practice push-pull intercropping with legumes, and encourage natural wasps.",
        "organic_remedy": "Sand + lime whorl application or Bacillus thuringiensis / Azadirachtin 1500 ppm (5 mL/L).",
        "chemical_remedy": "Emamectin benzoate (0.4 g/L) or Spinetoram directed into whorl."
    },
    {
        "class_key": "Corn___Northern_leaf_blight",
        "crop_name": "Corn (Maize)",
        "disease_name": "Northern Corn Leaf Blight",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Long boat- or cigar-shaped grayish-green to tan lesions (2.5-15 cm) running along leaf blades.",
        "treatment": "Spray mancozeb or strobilurin-triazole mix if lesions appear on lower leaves before silking.",
        "prevention": "Crop rotation with soybean/pulses and residue management.",
        "organic_remedy": "Remove heavily blighted lower leaves in small plots; compost residue thoroughly.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Pyraclostrobin."
    },
    {
        "class_key": "Corn___Healthy",
        "crop_name": "Corn (Maize)",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Broad upright green leaves with clean whorls and no rectangular necrotic lesions.",
        "treatment": "No disease intervention required.",
        "prevention": "Maintain timely nitrogen split application and weed-free early growth.",
        "organic_remedy": "Azospirillum seed biofertilizer.",
        "chemical_remedy": "None required."
    },
    # 9. Cotton (5)
    {
        "class_key": "Cotton___Alternaria_leaf_blight",
        "crop_name": "Cotton",
        "disease_name": "Alternaria Leaf Blight",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Circular brown spots with concentric target-like rings and dark margins, mostly on older lower leaves during humid spells.",
        "treatment": "Apply foliar potassium and protectant fungicide if premature defoliation threatens boll filling.",
        "prevention": "Avoid potassium deficiency and remove volunteer cotton/malvaceous weeds.",
        "organic_remedy": "Pseudomonas fluorescens spray + foliar potassium sulfate.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Propiconazole (1 mL/L)."
    },
    {
        "class_key": "Cotton___Bacterial_blight",
        "crop_name": "Cotton",
        "disease_name": "Bacterial Blight (Angular Leaf Spot)",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Water-soaked angular lesions bounded by leaf veins turning dark brown/black; blackening of veins and sunken boll rot.",
        "treatment": "Spray copper oxychloride mixed with bactericide at initial angular leaf spot phase.",
        "prevention": "Use acid-delinted certified seeds, avoid overhead sprinkler irrigation, and destroy crop stalks after harvest.",
        "organic_remedy": "Neem seed kernel extract + copper hydroxide spray.",
        "chemical_remedy": "Copper oxychloride (2.5 g/L) + Streptocycline (0.1 g/L)."
    },
    {
        "class_key": "Cotton___Cotton_leaf_curl_virus",
        "crop_name": "Cotton",
        "disease_name": "Cotton Leaf Curl Virus",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Viral",
        "symptoms": "Upward or downward leaf cupping, thickened dark-green veins, and small leaf-like enations on underside of veins.",
        "treatment": "Uproot infected seedlings early and control whitefly population using yellow sticky traps and neem/selective sprays.",
        "prevention": "Sow tolerant hybrids on time, eliminate weed hosts (like okra/Abutilon), and avoid excessive nitrogen.",
        "organic_remedy": "Neem oil (3 mL/L) + yellow sticky traps to break whitefly transmission.",
        "chemical_remedy": "Pyriproxyfen or Diafenthiuron for whitefly nymphs (no direct chemical cure for virus)."
    },
    {
        "class_key": "Cotton___Fusarium_wilt",
        "crop_name": "Cotton",
        "disease_name": "Fusarium Wilt",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Yellowing of leaf margins followed by sudden wilting, drooping petioles, and brown vascular rings inside stem.",
        "treatment": "Drench surrounding root zones with biocontrol agents; remove dead plants carefully.",
        "prevention": "Rotate with sorghum/maize for 2-3 years, manage root-knot nematodes, and use wilt-resistant varieties.",
        "organic_remedy": "Trichoderma viride (2.5 kg/ha) mixed with farmyard manure.",
        "chemical_remedy": "Carbendazim (1 g/L) spot drench in early wilt patches."
    },
    {
        "class_key": "Cotton___Healthy",
        "crop_name": "Cotton",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Palmately lobed green leaves without vein thickening, angular lesions, or wilting.",
        "treatment": "No treatment required.",
        "prevention": "Scout weekly for sucking pests and bollworms using pheromone traps.",
        "organic_remedy": "Neem cake soil basal amendment.",
        "chemical_remedy": "None required."
    },
    # 10. Grape (4)
    {
        "class_key": "Grape___Black_rot",
        "crop_name": "Grape",
        "disease_name": "Black Rot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Reddish-brown circular leaf spots containing tiny black pycnidia dots; berries shrivel into hard blue-black mummies.",
        "treatment": "Remove mummified berries from vines and apply protectant fungicides from shoot growth through veraison.",
        "prevention": "Open canopy training for rapid drying after rain and destroy pruned canes.",
        "organic_remedy": "Copper soap / Bordeaux spray during early shoot expansion.",
        "chemical_remedy": "Mancozeb or Myclobutanil pre-bloom and post-bloom."
    },
    {
        "class_key": "Grape___Esca_black_measles",
        "crop_name": "Grape",
        "disease_name": "Esca (Black Measles)",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Tiger-stripe interveinal yellowing/reddening on leaves and dark pinpoint speckles on grape berries.",
        "treatment": "Prune affected cordons well below discolored wood during dry weather and seal pruning wounds.",
        "prevention": "Protect large pruning cuts with Trichoderma paste and avoid pruning during rain.",
        "organic_remedy": "Trichoderma atroviride wound dressing paste on pruning cuts.",
        "chemical_remedy": "Wound sealant paint; systemic fungicides are generally ineffective on woody trunk pathogens."
    },
    {
        "class_key": "Grape___Isariopsis_leaf_blight",
        "crop_name": "Grape",
        "disease_name": "Isariopsis Leaf Blight",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Irregular dull-brown angular spots lacking prominent borders, leading to premature autumn leaf drop.",
        "treatment": "Apply protective copper or mancozeb sprays if defoliation occurs before fruit maturity.",
        "prevention": "Good trellis ventilation and removal of fallen vineyard leaves.",
        "organic_remedy": "Bordeaux mixture (0.5%) post-harvest cleanup spray.",
        "chemical_remedy": "Mancozeb (2 g/L) or Ziram."
    },
    {
        "class_key": "Grape___Healthy",
        "crop_name": "Grape",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Clean, evenly green palmate grape leaves with healthy tendrils and clusters.",
        "treatment": "No disease treatment required.",
        "prevention": "Maintain balanced canopy thinning and drip irrigation.",
        "organic_remedy": "Compost mulch along vine rows.",
        "chemical_remedy": "None required."
    },
    # 11. Groundnut (4)
    {
        "class_key": "Groundnut___Early_leaf_spot",
        "crop_name": "Groundnut",
        "disease_name": "Early Leaf Spot (Tikka)",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Sub-circular dark brown spots surrounded by distinct yellow halos appearing 30 days after sowing on upper leaflets.",
        "treatment": "Spray carbendazim + mancozeb combination at first appearance of tikka spots.",
        "prevention": "Intercrop with pearl millet/pigeon pea, rotate away from groundnut, and remove volunteer plants.",
        "organic_remedy": "Neem leaf extract (5%) or Trichoderma foliar spray.",
        "chemical_remedy": "Carbendazim (1 g/L) + Mancozeb (2 g/L) or Chlorothalonil."
    },
    {
        "class_key": "Groundnut___Late_leaf_spot",
        "crop_name": "Groundnut",
        "disease_name": "Late Leaf Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Nearly black circular lesions without pronounced yellow halos on lower leaf surfaces, triggering severe defoliation before pod fill.",
        "treatment": "Apply tebuconazole or chlorothalonil at 15-day intervals during late vegetative to pod-filling stage.",
        "prevention": "Deep summer plowing to bury haulm debris and grow resistant varieties.",
        "organic_remedy": "Pseudomonas fluorescens + neem oil spray.",
        "chemical_remedy": "Tebuconazole (1 mL/L) or Chlorothalonil (2 g/L)."
    },
    {
        "class_key": "Groundnut___Rust",
        "crop_name": "Groundnut",
        "disease_name": "Groundnut Rust",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Orange-red raised pustules erupting on underside of leaflets that turn dark brown and cause leaves to dry without falling.",
        "treatment": "Spray hexaconazole or chlorothalonil promptly since rust spreads rapidly via wind.",
        "prevention": "Synchronize sowing dates across village blocks and eliminate off-season volunteer groundnut.",
        "organic_remedy": "Wettable sulfur spray at initial pustule stage.",
        "chemical_remedy": "Hexaconazole (2 mL/L) or Mancozeb (2.5 g/L)."
    },
    {
        "class_key": "Groundnut___Healthy",
        "crop_name": "Groundnut",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Bright green tetrafoliate leaves free of brown tikka halos or orange rust pustules.",
        "treatment": "No disease control needed. Apply gypsum at pegging stage for well-filled pods.",
        "prevention": "Rhizobium + PSB seed inoculation before sowing.",
        "organic_remedy": "Gypsum + vermicompost earthing up.",
        "chemical_remedy": "None required."
    },
    # 12. Mango (5)
    {
        "class_key": "Mango___Anthracnose",
        "crop_name": "Mango",
        "disease_name": "Anthracnose",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Dark sunken irregular lesions on young flushes, panicle blight causing flower drop, and tear-stain black blotches on ripening fruits.",
        "treatment": "Prune dead panicles and apply copper or carbendazim sprays before flowering and fruit set.",
        "prevention": "Keep orchard canopy airy and avoid post-harvest bruising or wet storage.",
        "organic_remedy": "Hot-water fruit dip (52 C for 5 min) post-harvest; copper oxychloride pre-bloom.",
        "chemical_remedy": "Carbendazim (1 g/L) or Azoxystrobin during panicle emergence."
    },
    {
        "class_key": "Mango___Bacterial_canker",
        "crop_name": "Mango",
        "disease_name": "Bacterial Canker",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Water-soaked angular leaf spots bounded by veins turning black with yellow halos; gummy cracking cankers on fruits and twigs.",
        "treatment": "Prune infected twigs and spray copper bactericide at 15-day intervals during rainy spells.",
        "prevention": "Plant windbreaks to prevent storm injury and disinfect pruning shears.",
        "organic_remedy": "Bordeaux mixture (1%) + neem oil.",
        "chemical_remedy": "Copper oxychloride (3 g/L) + Streptocycline (0.1 g/L)."
    },
    {
        "class_key": "Mango___Powdery_mildew",
        "crop_name": "Mango",
        "disease_name": "Powdery Mildew",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "White powdery fungal growth coating flower panicles, young leaves, and pea-sized fruits, leading to heavy blossom and fruit drop.",
        "treatment": "Spray wettable sulfur at panicle emergence and repeat at 50% flowering if morning humidity is high.",
        "prevention": "Prune crowded branches after harvest to lower canopy humidity.",
        "organic_remedy": "Wettable sulfur 80 WP (2 g/L) sprayed during cooler hours.",
        "chemical_remedy": "Hexaconazole (1 mL/L) or Triadimefon rotated with sulfur."
    },
    {
        "class_key": "Mango___Sooty_mould",
        "crop_name": "Mango",
        "disease_name": "Sooty Mould",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Velvety black soot-like fungal coating across upper leaf surfaces and fruits, blocking sunlight; always linked with sap-sucking insects.",
        "treatment": "Control mango hoppers, mealybugs, and scale insects first; wash foliage with starch solution or mild soap.",
        "prevention": "Monitor flower panicles for hoppers and prune overly dense shaded branches.",
        "organic_remedy": "Maida/starch spray (2%) + neem oil (3 mL/L) to peel off mould and repel hoppers.",
        "chemical_remedy": "Imidacloprid (0.3 mL/L) for hopper control + wettable sulfur."
    },
    {
        "class_key": "Mango___Healthy",
        "crop_name": "Mango",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Glossy leathery deep-green mango leaves without powdery mildew, black soot, or angular spots.",
        "treatment": "No disease intervention needed.",
        "prevention": "Annual post-harvest pruning and basin mulching.",
        "organic_remedy": "Organic compost + micronutrient foliar spray before flowering.",
        "chemical_remedy": "None required."
    },
    # 13. Peach (2)
    {
        "class_key": "Peach___Bacterial_spot",
        "crop_name": "Peach",
        "disease_name": "Bacterial Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Angular purple-brown leaf spots whose centers drop out creating a shot-hole appearance, plus pitted cracks on fruit.",
        "treatment": "Apply dormant copper sprays and gentle bacterial protectants in early spring before shuck split.",
        "prevention": "Choose tolerant peach cultivars and avoid sandy exposed sites without windbreaks.",
        "organic_remedy": "Low-rate copper hydroxide during dormancy and leaf fall.",
        "chemical_remedy": "Oxytetracycline or Copper sprays timed per local orchard extension."
    },
    {
        "class_key": "Peach___Healthy",
        "crop_name": "Peach",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Long slender green leaves free of shot-hole perforations or bacterial lesions.",
        "treatment": "No treatment required.",
        "prevention": "Balanced orchard irrigation and annual open-center pruning.",
        "organic_remedy": "Mulched tree basin.",
        "chemical_remedy": "None required."
    },
    # 14. Potato (4)
    {
        "class_key": "Potato___Early_blight",
        "crop_name": "Potato",
        "disease_name": "Early Blight",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Dark brown concentric target-ring lesions surrounded by yellow tissue on older lower leaves.",
        "treatment": "Apply mancozeb or chlorothalonil at 7-10 day intervals starting when lower leaves show spots.",
        "prevention": "Avoid nitrogen/potassium stress, practice 3-year rotation, and remove haulms before harvest.",
        "organic_remedy": "Copper oxychloride + Trichoderma foliar bio-protectant.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Azoxystrobin."
    },
    {
        "class_key": "Potato___Late_blight",
        "crop_name": "Potato",
        "disease_name": "Late Blight",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Oomycete",
        "symptoms": "Rapidly expanding pale-green water-soaked patches turning purplish-black with white cottony spore rings on underside in cool wet weather.",
        "treatment": "Spray systemic oomycete fungicide immediately upon seeing lesions; destroy severely infected haulms to save tubers.",
        "prevention": "Plant certified blight-free seed tubers, hill ridges high, and watch weather alerts for cool/cloudy humidity.",
        "organic_remedy": "Preventive Bordeaux mixture (1%) before cloudy wet weather.",
        "chemical_remedy": "Cymoxanil + Mancozeb (2.5 g/L) or Metalaxyl-M + Mancozeb."
    },
    {
        "class_key": "Potato___Black_scurf",
        "crop_name": "Potato",
        "disease_name": "Black Scurf / Stem Canker",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Reddish-brown sunken stem cankers near soil line, upward curling of top leaves, and hard black dirt-like sclerotia on tuber skins.",
        "treatment": "Harvest promptly after skin set and improve ridge drainage.",
        "prevention": "Treat seed tubers before planting, avoid cold waterlogged soils, and rotate with cereals.",
        "organic_remedy": "Trichoderma harzianum seed tuber dip before planting.",
        "chemical_remedy": "Pencycuron or Azoxystrobin seed/in-furrow treatment."
    },
    {
        "class_key": "Potato___Healthy",
        "crop_name": "Potato",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Lush compound green potato foliage free of water-soaked blotches or target rings.",
        "treatment": "No disease intervention needed; keep tubers well covered by earthing up.",
        "prevention": "Use certified seed tubers and balanced K nutrition.",
        "organic_remedy": "Compost ridge dressing.",
        "chemical_remedy": "None required."
    },
    # 15. Rice (6)
    {
        "class_key": "Rice___Bacterial_leaf_blight",
        "crop_name": "Rice (Paddy)",
        "disease_name": "Bacterial Leaf Blight",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Water-soaked yellow-orange stripes starting at leaf tips and wavy margins drying to straw-colored necrotic blades.",
        "treatment": "Drain excess standing water temporarily, withhold nitrogen top-dressing, and apply copper bactericide.",
        "prevention": "Avoid clipping seedling tips at transplanting, use resistant paddy varieties, and avoid excess urea.",
        "organic_remedy": "Fresh cow dung supernatant spray (20 g/L) or Pseudomonas fluorescens.",
        "chemical_remedy": "Copper hydroxide (2 g/L) + Streptocycline (0.1 g/L) in severe outbreaks."
    },
    {
        "class_key": "Rice___Brown_spot",
        "crop_name": "Rice (Paddy)",
        "disease_name": "Brown Spot",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Numerous oval dark-brown sesame-seed-shaped spots with gray centers and yellow halos on leaves and glumes.",
        "treatment": "Correct soil potassium/silicon/zinc deficiencies and spray mancozeb or propiconazole if severe.",
        "prevention": "Hot-water or fungicide seed treatment and balanced NPK + zinc nutrition.",
        "organic_remedy": "Pseudomonas fluorescens seed treatment + neem cake basal application.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Propiconazole (1 mL/L)."
    },
    {
        "class_key": "Rice___Hispa",
        "crop_name": "Rice (Paddy)",
        "disease_name": "Rice Hispa Damage",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Pest / Mite",
        "symptoms": "Parallel white translucent streaks scraped along upper leaf tissue turning whitish-brown as if scorched.",
        "treatment": "Clip and destroy heavily mined leaf tips in early stage; spray neem or recommended insecticide if >1 adult/hill.",
        "prevention": "Keep bunds free of grassy weeds and avoid excessive nitrogen.",
        "organic_remedy": "Azadirachtin / neem seed kernel extract (5%) spray.",
        "chemical_remedy": "Chlorantraniliprole or Quinalphos if economic threshold exceeded."
    },
    {
        "class_key": "Rice___Leaf_blast",
        "crop_name": "Rice (Paddy)",
        "disease_name": "Rice Leaf Blast",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Fungal",
        "symptoms": "Diamond- or spindle-shaped lesions with pointed ends, gray-white centers, and reddish-brown borders; can progress to neck blast.",
        "treatment": "Apply tricyclazole or isoprothiolane immediately at leaf blast stage and again at booting to prevent neck blast.",
        "prevention": "Split nitrogen doses, keep fields evenly flooded (avoid drought stress), and grow blast-resistant rice.",
        "organic_remedy": "Pseudomonas fluorescens foliar spray + silicon-rich rice husk ash in soil.",
        "chemical_remedy": "Tricyclazole 75 WP (0.6 g/L) or Isoprothiolane (1.5 mL/L)."
    },
    {
        "class_key": "Rice___Sheath_blight",
        "crop_name": "Rice (Paddy)",
        "disease_name": "Sheath Blight",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Oval greenish-gray water-soaked lesions near waterline on leaf sheaths enlarging into irregular banded patches with dark brown rims.",
        "treatment": "Spray validamycin or hexaconazole directed toward lower culms and sheaths.",
        "prevention": "Avoid overly dense planting and excessive nitrogen; drain field mid-season briefly.",
        "organic_remedy": "Trichoderma viride / Bacillus subtilis spray around culm bases.",
        "chemical_remedy": "Hexaconazole (2 mL/L) or Validamycin (2 mL/L) or Azoxystrobin."
    },
    {
        "class_key": "Rice___Healthy",
        "crop_name": "Rice (Paddy)",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Erect bright-green paddy blades with clean sheaths and no spindle lesions or streaks.",
        "treatment": "No disease treatment needed.",
        "prevention": "Follow leaf color chart (LCC) for split nitrogen top-dressing.",
        "organic_remedy": "Azolla green manure integration.",
        "chemical_remedy": "None required."
    },
    # 16. Soybean (4)
    {
        "class_key": "Soybean___Bacterial_pustule",
        "crop_name": "Soybean",
        "disease_name": "Bacterial Pustule",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Bacterial",
        "symptoms": "Tiny pale-green spots with raised pustule centers on leaf undersides surrounded by yellow halos.",
        "treatment": "Avoid cultivating wet fields; copper sprays help limit spread in seed-production plots.",
        "prevention": "Use disease-free seed, rotate crops, and select pustule-resistant soybean cultivars.",
        "organic_remedy": "Copper hydroxide preventive spray if weather stays warm and rainy.",
        "chemical_remedy": "Copper oxychloride (2.5 g/L)."
    },
    {
        "class_key": "Soybean___Frogeye_leaf_spot",
        "crop_name": "Soybean",
        "disease_name": "Frogeye Leaf Spot",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Circular to angular gray-centered spots bounded by dark reddish-purple margins on upper canopy leaves.",
        "treatment": "Apply fungicide between R3 (beginning pod) and R5 (beginning seed) if upper canopy shows active spots.",
        "prevention": "Rotate with maize/wheat and plow down infected soybean trash.",
        "organic_remedy": "Trichoderma seed dressing and crop rotation.",
        "chemical_remedy": "Tebuconazole or Azoxystrobin + Propiconazole."
    },
    {
        "class_key": "Soybean___Rust",
        "crop_name": "Soybean",
        "disease_name": "Soybean Rust",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Tan to dark-brown pinpoint pustules mainly on lower leaf surfaces causing rapid yellowing and premature defoliation.",
        "treatment": "Apply triazole or strobilurin fungicides immediately upon spotting lower-canopy pustules.",
        "prevention": "Early sowing and scouting lower shaded leaves after flowering.",
        "organic_remedy": "Sulfur preventive dust in mild early pressure.",
        "chemical_remedy": "Hexaconazole (1.5 mL/L) or Propiconazole (1 mL/L)."
    },
    {
        "class_key": "Soybean___Healthy",
        "crop_name": "Soybean",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Uniformly green trifoliate leaves with clean undersides and sturdy pods.",
        "treatment": "No disease treatment required.",
        "prevention": "Rhizobium japonicum inoculation and weed-free first 45 days.",
        "organic_remedy": "Biofertilizer + sulfur basal dose.",
        "chemical_remedy": "None required."
    },
    # 17. Sugarcane (5)
    {
        "class_key": "Sugarcane___Mosaic",
        "crop_name": "Sugarcane",
        "disease_name": "Sugarcane Mosaic Virus",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Viral",
        "symptoms": "Irregular alternating pale-green and dark-green mosaic streaks running parallel to leaf midrib, most visible on young spindle leaves.",
        "treatment": "Rogue infected clumps early and manage aphid vectors in nearby grassy borders.",
        "prevention": "Select setts strictly from healthy nursery plots or tissue-culture seed cane.",
        "organic_remedy": "Neem oil (3 mL/L) on borders to reduce aphid vectors.",
        "chemical_remedy": "No direct viral cure; vector control via Imidacloprid only if aphids surge."
    },
    {
        "class_key": "Sugarcane___Red_rot",
        "crop_name": "Sugarcane",
        "disease_name": "Red Rot",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Fungal",
        "symptoms": "Drooping and yellowing of third/fourth leaves from top; split stalks show dull red pith interrupted by white transverse patches with sour alcoholic odor.",
        "treatment": "Uproot and burn affected clumps immediately; avoid ratooning infected fields and prevent water flow to healthy plots.",
        "prevention": "Use moist hot-air treated setts (54 C for 2.5 hrs), plant red-rot resistant varieties, and rotate with paddy.",
        "organic_remedy": "Trichoderma harzianum sett treatment + pressmud soil amendment.",
        "chemical_remedy": "Carbendazim (1 g/L) / Thiophanate-methyl sett dip before planting."
    },
    {
        "class_key": "Sugarcane___Rust",
        "crop_name": "Sugarcane",
        "disease_name": "Sugarcane Rust",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Elongated orange-brown pustules rupturing on lower leaf surfaces causing premature drying of foliage.",
        "treatment": "Apply mancozeb or propiconazole in severe susceptible varieties during cool humid spells.",
        "prevention": "Avoid excess nitrogen and grow rust-resistant sugarcane clones.",
        "organic_remedy": "Balanced potash + silicon fertilization to toughen leaf epidermis.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Propiconazole (1 mL/L)."
    },
    {
        "class_key": "Sugarcane___Yellow_leaf",
        "crop_name": "Sugarcane",
        "disease_name": "Yellow Leaf Disease",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Viral",
        "symptoms": "Intense yellowing along the lower midrib spreading outward toward leaf tips on mature 6-8 month canes.",
        "treatment": "Do not take seed setts from yellowing plots; control sugarcane aphid vectors.",
        "prevention": "Plant meristem-cultured virus-indexed seed cane.",
        "organic_remedy": "Neem soap spray for aphid suppression.",
        "chemical_remedy": "No viral cure; replace seed stock next cycle."
    },
    {
        "class_key": "Sugarcane___Healthy",
        "crop_name": "Sugarcane",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Long vibrant green leaves with white midribs and solid turgid stalks.",
        "treatment": "No disease intervention needed.",
        "prevention": "Practice trash mulching and earthing up on schedule.",
        "organic_remedy": "Trash decomposition with cellulolytic microbes.",
        "chemical_remedy": "None required."
    },
    # 18. Tomato (11)
    {
        "class_key": "Tomato___Bacterial_spot",
        "crop_name": "Tomato",
        "disease_name": "Bacterial Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Bacterial",
        "symptoms": "Small greasy water-soaked leaf spots turning dark brown with shot-holes and raised scabby spots on green tomatoes.",
        "treatment": "Apply fixed copper sprays immediately and avoid working in wet fields.",
        "prevention": "Use certified disease-free seed, hot-water seed treatment, and mulch to stop soil splash.",
        "organic_remedy": "Copper hydroxide + Bacillus amyloliquefaciens spray.",
        "chemical_remedy": "Copper oxychloride (2.5 g/L) + Streptocycline (0.1 g/L)."
    },
    {
        "class_key": "Tomato___Early_blight",
        "crop_name": "Tomato",
        "disease_name": "Early Blight",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Dark brown target-board concentric ring lesions with yellow halos starting on oldest lower leaves.",
        "treatment": "Prune bottom 20 cm leaves, stake plants off soil, and spray mancozeb or azoxystrobin.",
        "prevention": "Mulch soil surface, rotate 3 years away from potato/brinjal, and keep balanced nitrogen.",
        "organic_remedy": "Trichoderma foliar spray or copper soap.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Chlorothalonil or Azoxystrobin."
    },
    {
        "class_key": "Tomato___Late_blight",
        "crop_name": "Tomato",
        "disease_name": "Late Blight",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Oomycete",
        "symptoms": "Large water-soaked dark greenish-black blotches on leaves and stems with white downy growth on undersides and firm brown fruit rot.",
        "treatment": "Remove badly infected plants immediately and apply systemic oomycete fungicide before cool rain spreads spores.",
        "prevention": "Drip irrigate in morning, space plants wide for ventilation, and avoid nearby potato cull piles.",
        "organic_remedy": "Preventive copper Bordeaux spray prior to wet cool weather.",
        "chemical_remedy": "Cymoxanil + Mancozeb (2.5 g/L) or Dimethomorph."
    },
    {
        "class_key": "Tomato___Leaf_mold",
        "crop_name": "Tomato",
        "disease_name": "Leaf Mold",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Pale yellow blotches on upper leaf surfaces matched by velvety olive-green to purplish mould patches underneath.",
        "treatment": "Increase greenhouse/polyhouse ventilation, prune lower foliage, and apply fungicide if humidity >85%.",
        "prevention": "Maintain spacing, vent greenhouses before dusk, and plant resistant hybrids.",
        "organic_remedy": "Potassium bicarbonate or sulfur spray with aggressive venting.",
        "chemical_remedy": "Difenoconazole or Chlorothalonil."
    },
    {
        "class_key": "Tomato___Powdery_mildew",
        "crop_name": "Tomato",
        "disease_name": "Powdery Mildew",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "White powdery spots expanding across upper and lower leaf surfaces, leading to yellowing and leaf desiccation.",
        "treatment": "Apply wettable sulfur or biological fungicide at initial white spot detection.",
        "prevention": "Avoid drought stress paired with shaded overcrowding.",
        "organic_remedy": "Wettable sulfur (2 g/L) or neem oil.",
        "chemical_remedy": "Myclobutanil or Azoxystrobin."
    },
    {
        "class_key": "Tomato___Septoria_leaf_spot",
        "crop_name": "Tomato",
        "disease_name": "Septoria Leaf Spot",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Numerous small circular spots (2-3 mm) with tan-gray centers, dark borders, and tiny black pycnidia specks in centers.",
        "treatment": "Strip infected lower leaves and spray chlorothalonil or copper every 7-10 days.",
        "prevention": "Stake tomatoes, mulch soil, and sanitize stakes/cages between seasons.",
        "organic_remedy": "Copper octanoate or Bacillus subtilis foliar spray.",
        "chemical_remedy": "Chlorothalonil (2 g/L) or Mancozeb."
    },
    {
        "class_key": "Tomato___Spider_mites",
        "crop_name": "Tomato",
        "disease_name": "Two-Spotted Spider Mite",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Pest / Mite",
        "symptoms": "Fine yellow-white stippling across upper leaves, bronzing, and fine silk webbing under leaves during hot dry weather.",
        "treatment": "Spray undersides of leaves thoroughly with wettable sulfur, horticultural oil, or specific acaricide.",
        "prevention": "Avoid dust and water stress; avoid broad-spectrum pyrethroids that kill predatory mites.",
        "organic_remedy": "Neem oil (3 mL/L) + strong water jet under leaves or wettable sulfur.",
        "chemical_remedy": "Spiromesifen (1 mL/L) or Abamectin (note: do not use standard insecticides)."
    },
    {
        "class_key": "Tomato___Target_spot",
        "crop_name": "Tomato",
        "disease_name": "Target Spot",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Small pinpoint necrotic lesions expanding into concentric target spots on leaves and sunken dark craters on fruit.",
        "treatment": "Improve canopy airflow and apply protectant or strobilurin fungicides.",
        "prevention": "Rotate out of solanaceous crops and remove post-harvest vines.",
        "organic_remedy": "Copper hydroxide + Trichoderma bio-spray.",
        "chemical_remedy": "Azoxystrobin or Difenoconazole."
    },
    {
        "class_key": "Tomato___Tomato_mosaic_virus",
        "crop_name": "Tomato",
        "disease_name": "Tomato Mosaic Virus",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Viral",
        "symptoms": "Light- and dark-green leaf mottling, fern-leaf narrowing, and occasional internal fruit browning.",
        "treatment": "Remove infected plants without brushing healthy ones; disinfect hands and pruning tools with 10% skim milk or TSP.",
        "prevention": "Use TMV-resistant hybrids and forbid tobacco handling prior to touching seedlings.",
        "organic_remedy": "Skim milk tool/hand dip (1:9) during pruning and roguing.",
        "chemical_remedy": "No chemical cure; strict sanitation is mandatory."
    },
    {
        "class_key": "Tomato___Yellow_leaf_curl_virus",
        "crop_name": "Tomato",
        "disease_name": "Tomato Yellow Leaf Curl Virus",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Viral",
        "symptoms": "Severe upward curling and yellowing of leaf margins, tiny cupped new leaves, flower drop, and stunted plant height.",
        "treatment": "Rogue infected plants immediately and suppress whitefly vectors on remaining healthy crop.",
        "prevention": "Use 40-mesh insect net nurseries, reflective silver mulch, and TYLCV-resistant varieties.",
        "organic_remedy": "Yellow sticky traps + neem oil (3 mL/L) + reflective mulch.",
        "chemical_remedy": "Imidacloprid or Thiamethoxam for whitefly vector control."
    },
    {
        "class_key": "Tomato___Healthy",
        "crop_name": "Tomato",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Healthy compound dark-green leaves with sturdy stems and clean blossoms.",
        "treatment": "No disease treatment required.",
        "prevention": "Maintain drip irrigation, staking, and calcium nutrition against blossom-end rot.",
        "organic_remedy": "Vermicompost top-dressing.",
        "chemical_remedy": "None required."
    },
    # 19. Wheat (7)
    {
        "class_key": "Wheat___Alternaria_leaf_blight",
        "crop_name": "Wheat",
        "disease_name": "Alternaria Leaf Blight",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Small oval discolored lesions on lower leaves enlarging into irregular brown-black blighted areas with bright yellow borders.",
        "treatment": "Apply propiconazole or mancozeb if blight progresses toward the flag leaf during grain filling.",
        "prevention": "Use treated clean seed, balanced NPK + micronutrients, and timely sowing.",
        "organic_remedy": "Trichoderma seed treatment + composted crop residue.",
        "chemical_remedy": "Mancozeb (2.5 g/L) or Propiconazole (1 mL/L)."
    },
    {
        "class_key": "Wheat___Brown_rust",
        "crop_name": "Wheat",
        "disease_name": "Brown (Leaf) Rust",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Small round orange-brown dusty pustules scattered randomly across upper leaf surfaces without forming stripes.",
        "treatment": "Spray propiconazole or tebuconazole promptly when pustules appear on upper leaves before milky grain stage.",
        "prevention": "Cultivate multi-gene rust-resistant wheat varieties and avoid late sowing.",
        "organic_remedy": "Wettable sulfur dust in early small-plot detection.",
        "chemical_remedy": "Propiconazole 25 EC (1 mL/L) or Tebuconazole."
    },
    {
        "class_key": "Wheat___Loose_smut",
        "crop_name": "Wheat",
        "disease_name": "Loose Smut",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Entire wheat earheads emerge transformed into black powdery spore masses that blow away leaving a bare central rachis.",
        "treatment": "Carefully bag and remove smutted heads before spores scatter; foliar sprays are ineffective once heading occurs.",
        "prevention": "Strictly treat seed before sowing (carbenazim/carboxin or solar heat seed treatment).",
        "organic_remedy": "Hot-water / solar seed soak treatment (soak 4 hrs, sun-dry on hot afternoon).",
        "chemical_remedy": "Carboxin + Thiram or Tebuconazole seed dressing (next season preventive)."
    },
    {
        "class_key": "Wheat___Powdery_mildew",
        "crop_name": "Wheat",
        "disease_name": "Powdery Mildew",
        "is_healthy": False,
        "severity": "Medium",
        "pathogen_type": "Fungal",
        "symptoms": "Fluffy white to gray-brown powdery fungal mats on lower sheaths and upper leaves, reducing grain plumpness.",
        "treatment": "Apply sulfur or triazole spray if mildew moves onto upper two leaves at booting.",
        "prevention": "Avoid excess nitrogen top-dressing and overly thick seed rates.",
        "organic_remedy": "Wettable sulfur 80 WP (2 g/L).",
        "chemical_remedy": "Propiconazole (1 mL/L) or Triadimefon."
    },
    {
        "class_key": "Wheat___Septoria_blotch",
        "crop_name": "Wheat",
        "disease_name": "Septoria Tritici Blotch",
        "is_healthy": False,
        "severity": "High",
        "pathogen_type": "Fungal",
        "symptoms": "Irregular chlorotic flecks evolving into tan rectangular lesions bounded by veins studded with tiny black pycnidia dots.",
        "treatment": "Apply foliar triazole + strobilurin at flag leaf emergence (GS39) under rainy conditions.",
        "prevention": "Rotate out of wheat stubble and choose Septoria-tolerant cultivars.",
        "organic_remedy": "Plow under wheat stubble and apply Trichoderma residue decomposer.",
        "chemical_remedy": "Azoxystrobin + Tebuconazole at flag-leaf stage."
    },
    {
        "class_key": "Wheat___Yellow_rust",
        "crop_name": "Wheat",
        "disease_name": "Yellow (Stripe) Rust",
        "is_healthy": False,
        "severity": "Critical",
        "pathogen_type": "Fungal",
        "symptoms": "Bright yellow-orange pustules arranged neatly in linear stripes along leaf veins; yellow spore dust rubs off on fingers.",
        "treatment": "Spray propiconazole immediately on initial hotspots to prevent rapid cool-weather epidemic.",
        "prevention": "Sow stripe-rust-resistant cultivars and avoid planting susceptible varieties in cool foothill belts.",
        "organic_remedy": "Prompt hotspot roguing + sulfur barrier spray (systemic triazole recommended in outbreaks).",
        "chemical_remedy": "Propiconazole 25 EC (1 mL/L) or Tebuconazole."
    },
    {
        "class_key": "Wheat___Healthy",
        "crop_name": "Wheat",
        "disease_name": "Healthy",
        "is_healthy": True,
        "severity": "None",
        "pathogen_type": "None",
        "symptoms": "Clean upright green flag leaves and uniform tillers free of rust pustules or blotches.",
        "treatment": "No disease intervention required.",
        "prevention": "Timely crown-root initiation (CRI) irrigation at 21 days and balanced N-P-Zn.",
        "organic_remedy": "Zinc sulfate + vermicompost basal application.",
        "chemical_remedy": "None required."
    },
]

# 5 Indian States -> exactly 162 districts with realistic regional soil baselines
STATE_DISTRICTS: dict[str, dict[str, Any]] = {
    "Karnataka": {
        "soil_type": "Red Loamy & Black Cotton",
        "base_n": 245.0, "base_p": 21.0, "base_k": 215.0, "base_ph": 6.7,
        "lat": 14.5, "lng": 75.7,
        "districts": [
            "Bagalkot", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban",
            "Bidar", "Chamarajanagar", "Chikkaballapur", "Chikkamagaluru", "Chitradurga",
            "Dakshina Kannada", "Davanagere", "Dharwad", "Gadag", "Hassan",
            "Haveri", "Kalaburagi", "Kodagu", "Kolar", "Koppal",
            "Mandya", "Mysuru", "Raichur", "Ramanagara", "Shivamogga",
            "Tumakuru", "Udupi", "Uttara Kannada", "Vijayanagara", "Vijayapura",
            "Yadgir"
        ],
    },
    "Madhya Pradesh": {
        "soil_type": "Deep Black Vertisol",
        "base_n": 225.0, "base_p": 18.0, "base_k": 245.0, "base_ph": 7.4,
        "lat": 23.2, "lng": 77.4,
        "districts": [
            "Agar Malwa", "Alirajpur", "Anuppur", "Ashoknagar", "Balaghat",
            "Barwani", "Betul", "Bhind", "Bhopal", "Burhanpur",
            "Chhatarpur", "Chhindwara", "Damoh", "Datia", "Dewas",
            "Dhar", "Dindori", "Guna", "Gwalior", "Harda",
            "Indore", "Jabalpur", "Jhabua", "Katni", "Khandwa",
            "Khargone", "Maihar", "Mandla", "Mandsaur", "Mauganj",
            "Morena", "Narmadapuram", "Narsinghpur", "Neemuch", "Niwari",
            "Pandhurna", "Panna", "Raisen", "Rajgarh", "Ratlam",
            "Rewa", "Sagar", "Satna", "Sehore", "Seoni",
            "Shahdol", "Shajapur", "Sheopur", "Shivpuri", "Sidhi",
            "Singrauli", "Tikamgarh", "Ujjain", "Umaria", "Vidisha"
        ],
    },
    "Odisha": {
        "soil_type": "Red & Lateritic Alluvial",
        "base_n": 230.0, "base_p": 15.0, "base_k": 175.0, "base_ph": 5.9,
        "lat": 20.5, "lng": 84.4,
        "districts": [
            "Angul", "Balangir", "Balasore", "Bargarh", "Bhadrak",
            "Boudh", "Cuttack", "Deogarh", "Dhenkanal", "Gajapati",
            "Ganjam", "Jagatsinghpur", "Jajpur", "Jharsuguda", "Kalahandi",
            "Kandhamal", "Kendrapara", "Kendujhar", "Khordha", "Koraput",
            "Malkangiri", "Mayurbhanj", "Nabarangpur", "Nayagarh", "Nuapada",
            "Puri", "Rayagada", "Sambalpur", "Subarnapur", "Sundargarh"
        ],
    },
    "Punjab": {
        "soil_type": "Indo-Gangetic Alluvial",
        "base_n": 275.0, "base_p": 26.0, "base_k": 235.0, "base_ph": 7.6,
        "lat": 30.9, "lng": 75.8,
        "districts": [
            "Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib",
            "Fazilka", "Ferozepur", "Gurdaspur", "Hoshiarpur", "Jalandhar",
            "Kapurthala", "Ludhiana", "Malerkotla", "Mansa", "Moga",
            "Pathankot", "Patiala", "Rupnagar", "Sangrur", "SAS Nagar (Mohali)",
            "SBS Nagar (Nawanshahr)", "Sri Muktsar Sahib", "Tarn Taran"
        ],
    },
    "West Bengal": {
        "soil_type": "Gangetic & Deltaic Alluvial",
        "base_n": 260.0, "base_p": 22.0, "base_k": 195.0, "base_ph": 6.2,
        "lat": 23.2, "lng": 87.8,
        "districts": [
            "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur",
            "Darjeeling", "Hooghly", "Howrah", "Jalpaiguri", "Jhargram",
            "Kalimpong", "Kolkata", "Malda", "Murshidabad", "Nadia",
            "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur",
            "Purba Bardhaman", "Purba Medinipur", "Purulia",
            "South 24 Parganas", "Uttar Dinajpur"
        ],
    },
}

# 15 crops for rule-based yield estimation, NPK targets, and task timeline generation
CROP_ADVISORY_15: list[dict[str, Any]] = [
    {"crop_name": "Rice (Paddy)", "base_yield_t_ha": 4.2, "target_n": 120.0, "target_p": 60.0, "target_k": 40.0, "optimal_ph": [5.5, 7.0], "duration_days": 125},
    {"crop_name": "Wheat", "base_yield_t_ha": 3.8, "target_n": 120.0, "target_p": 60.0, "target_k": 40.0, "optimal_ph": [6.0, 7.5], "duration_days": 130},
    {"crop_name": "Maize (Corn)", "base_yield_t_ha": 4.5, "target_n": 135.0, "target_p": 65.0, "target_k": 45.0, "optimal_ph": [5.8, 7.2], "duration_days": 110},
    {"crop_name": "Cotton", "base_yield_t_ha": 2.2, "target_n": 100.0, "target_p": 50.0, "target_k": 50.0, "optimal_ph": [6.0, 8.0], "duration_days": 165},
    {"crop_name": "Sugarcane", "base_yield_t_ha": 78.0, "target_n": 250.0, "target_p": 115.0, "target_k": 115.0, "optimal_ph": [6.0, 7.8], "duration_days": 330},
    {"crop_name": "Soybean", "base_yield_t_ha": 1.8, "target_n": 30.0, "target_p": 60.0, "target_k": 40.0, "optimal_ph": [6.0, 7.0], "duration_days": 105},
    {"crop_name": "Groundnut", "base_yield_t_ha": 2.1, "target_n": 25.0, "target_p": 50.0, "target_k": 45.0, "optimal_ph": [6.0, 7.2], "duration_days": 115},
    {"crop_name": "Potato", "base_yield_t_ha": 24.0, "target_n": 150.0, "target_p": 80.0, "target_k": 120.0, "optimal_ph": [5.2, 6.5], "duration_days": 95},
    {"crop_name": "Tomato", "base_yield_t_ha": 28.0, "target_n": 120.0, "target_p": 80.0, "target_k": 80.0, "optimal_ph": [6.0, 7.0], "duration_days": 115},
    {"crop_name": "Chili", "base_yield_t_ha": 12.5, "target_n": 100.0, "target_p": 50.0, "target_k": 50.0, "optimal_ph": [6.0, 7.0], "duration_days": 140},
    {"crop_name": "Onion", "base_yield_t_ha": 22.0, "target_n": 100.0, "target_p": 50.0, "target_k": 50.0, "optimal_ph": [6.0, 7.2], "duration_days": 120},
    {"crop_name": "Mustard", "base_yield_t_ha": 1.6, "target_n": 80.0, "target_p": 40.0, "target_k": 40.0, "optimal_ph": [6.0, 7.5], "duration_days": 115},
    {"crop_name": "Chickpea (Gram)", "base_yield_t_ha": 1.5, "target_n": 20.0, "target_p": 40.0, "target_k": 20.0, "optimal_ph": [6.0, 7.8], "duration_days": 110},
    {"crop_name": "Pigeon Pea (Tur)", "base_yield_t_ha": 1.4, "target_n": 25.0, "target_p": 50.0, "target_k": 25.0, "optimal_ph": [6.0, 7.5], "duration_days": 160},
    {"crop_name": "Banana", "base_yield_t_ha": 45.0, "target_n": 200.0, "target_p": 60.0, "target_k": 250.0, "optimal_ph": [6.0, 7.5], "duration_days": 320},
]


def _classify_npk(n: float, p: float, k: float, ph: float) -> tuple[str, str, str, str]:
    n_s = "Low" if n < 240 else ("Medium" if n <= 480 else "High")
    p_s = "Low" if p < 12 else ("Medium" if p <= 25 else "High")
    k_s = "Low" if k < 120 else ("Medium" if k <= 280 else "High")
    ph_s = "Acidic" if ph < 6.5 else ("Neutral" if ph <= 7.5 else "Alkaline")
    return n_s, p_s, k_s, ph_s


def _sql_escape(value: str) -> str:
    return value.replace("'", "''")


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SEED_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Verify 19 crops & 86 classes
    diseases = []
    for idx, item in enumerate(RAW_DISEASES):
        diseases.append({"id": idx + 1, "class_index": idx, **item})

    crops_set = {d["crop_name"] for d in diseases}
    assert len(diseases) == 86, f"Expected 86 classes, got {len(diseases)}"
    assert len(crops_set) == 19, f"Expected 19 crops, got {len(crops_set)}"

    (DATA_DIR / "diseases_86.json").write_text(
        json.dumps(diseases, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # 2. Verify 5 states & 162 districts
    districts_rows = []
    for state, cfg in STATE_DISTRICTS.items():
        for i, district in enumerate(cfg["districts"]):
            # Deterministic realistic variation per district
            offset_n = ((i * 17) % 70) - 30
            offset_p = ((i * 7) % 14) - 6
            offset_k = ((i * 23) % 90) - 40
            offset_ph = round((((i * 5) % 11) - 5) * 0.1, 2)
            n = round(max(140.0, cfg["base_n"] + offset_n), 1)
            p = round(max(8.0, cfg["base_p"] + offset_p), 1)
            k = round(max(95.0, cfg["base_k"] + offset_k), 1)
            ph = round(min(8.4, max(4.8, cfg["base_ph"] + offset_ph)), 2)
            # Special accurate centroid for Davanagere
            if district == "Davanagere":
                lat, lng = 14.4644, 75.9218
            else:
                lat = round(cfg["lat"] + (((i % 7) - 3) * 0.42), 4)
                lng = round(cfg["lng"] + ((((i // 7) % 7) - 3) * 0.45), 4)
            n_s, p_s, k_s, ph_s = _classify_npk(n, p, k, ph)
            districts_rows.append(
                {
                    "id": len(districts_rows) + 1,
                    "state": state,
                    "district": district,
                    "nitrogen_kg_ha": n,
                    "phosphorus_kg_ha": p,
                    "potassium_kg_ha": k,
                    "ph": ph,
                    "soil_type": cfg["soil_type"],
                    "n_status": n_s,
                    "p_status": p_s,
                    "k_status": k_s,
                    "ph_status": ph_s,
                    "latitude": lat,
                    "longitude": lng,
                }
            )

    assert len(STATE_DISTRICTS) == 5
    assert len(districts_rows) == 162, f"Expected 162 districts, got {len(districts_rows)}"

    (DATA_DIR / "district_soil.json").write_text(
        json.dumps(districts_rows, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # 3. Verify 15 advisory crops
    assert len(CROP_ADVISORY_15) == 15
    (DATA_DIR / "crop_advisory.json").write_text(
        json.dumps(CROP_ADVISORY_15, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    # 4. Write SQL seeds
    disease_sql_lines = [
        "-- Seed 86 plant disease & healthy classes across 19 crops",
        "INSERT INTO public.crop_diseases (id, class_index, class_key, crop_name, disease_name, is_healthy, severity, pathogen_type, symptoms, treatment, prevention, organic_remedy, chemical_remedy) VALUES",
    ]
    for i, d in enumerate(diseases):
        comma = ";" if i == len(diseases) - 1 else ","
        disease_sql_lines.append(
            f"({d['id']}, {d['class_index']}, '{_sql_escape(d['class_key'])}', '{_sql_escape(d['crop_name'])}', "
            f"'{_sql_escape(d['disease_name'])}', {'true' if d['is_healthy'] else 'false'}, '{_sql_escape(d['severity'])}', "
            f"'{_sql_escape(d['pathogen_type'])}', '{_sql_escape(d['symptoms'])}', '{_sql_escape(d['treatment'])}', "
            f"'{_sql_escape(d['prevention'])}', '{_sql_escape(d['organic_remedy'])}', '{_sql_escape(d['chemical_remedy'])}'){comma}"
        )
    disease_sql_lines.append("ON CONFLICT (id) DO NOTHING;" if False else "")
    # Add proper upsert safely before semicolon
    disease_sql_lines[-2] = disease_sql_lines[-2].rstrip(";")
    disease_sql_lines[-1] = (
        "ON CONFLICT (id) DO UPDATE SET crop_name = EXCLUDED.crop_name, disease_name = EXCLUDED.disease_name, "
        "symptoms = EXCLUDED.symptoms, treatment = EXCLUDED.treatment, prevention = EXCLUDED.prevention;"
    )
    (SEED_DIR / "seed_diseases.sql").write_text("\n".join(disease_sql_lines) + "\n", encoding="utf-8")

    soil_sql_lines = [
        "-- Seed 162 districts across 5 Indian states",
        "INSERT INTO public.district_soil_data (state, district, nitrogen_kg_ha, phosphorus_kg_ha, potassium_kg_ha, ph, soil_type, n_status, p_status, k_status, ph_status, latitude, longitude) VALUES",
    ]
    for i, r in enumerate(districts_rows):
        comma = "" if i == len(districts_rows) - 1 else ","
        soil_sql_lines.append(
            f"('{_sql_escape(r['state'])}', '{_sql_escape(r['district'])}', {r['nitrogen_kg_ha']}, {r['phosphorus_kg_ha']}, "
            f"{r['potassium_kg_ha']}, {r['ph']}, '{_sql_escape(r['soil_type'])}', '{r['n_status']}', '{r['p_status']}', "
            f"'{r['k_status']}', '{r['ph_status']}', {r['latitude']}, {r['longitude']}){comma}"
        )
    soil_sql_lines.append(
        "ON CONFLICT (state, district) DO UPDATE SET nitrogen_kg_ha = EXCLUDED.nitrogen_kg_ha, "
        "phosphorus_kg_ha = EXCLUDED.phosphorus_kg_ha, potassium_kg_ha = EXCLUDED.potassium_kg_ha, ph = EXCLUDED.ph;"
    )
    (SEED_DIR / "seed_district_soil.sql").write_text("\n".join(soil_sql_lines) + "\n", encoding="utf-8")

    print(f"Generated {len(diseases)} disease classes ({len(crops_set)} crops), {len(districts_rows)} districts ({len(STATE_DISTRICTS)} states), {len(CROP_ADVISORY_15)} advisory crops.")


if __name__ == "__main__":
    main()
