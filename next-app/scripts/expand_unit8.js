const { saveUnitContent, prisma } = require('./save_unit_helper');

const comprehensiveUnit8 = {
    title: "Unit 8: Disaster Management, Remote Sensing & GIS — Comprehensive eNotes",
    subject: "APPSC General Studies & Mental Ability",
    version: "2026.2 (Comprehensive Edition)",
    headings: [
        {
            id: "u8-topic-1",
            heading: "1. Disaster Management Institutional Framework & Statutory Structure in India",
            tag: "Disaster Mgmt • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Disaster Management Act, 2005: Enacted post-2004 Indian Ocean Tsunami; provides 3-tier statutory institutional framework (National, State, District).",
                "Apex Authorities: NDMA (National Disaster Management Authority) chaired by Prime Minister; SDMA chaired by State Chief Minister; DDMA co-chaired by District Collector and Zilla Parishad Chairman.",
                "NDRF (National Disaster Response Force): Multi-disciplinary specialized force raised under Section 44 of DM Act 2005; 16 operational battalions on deputation from CAPFs.",
                "Disaster Financing: National Disaster Response Fund (NDRF) & State Disaster Response Fund (SDRF - 75% funded by Centre, 25% by General Category States under Finance Commission recommendations).",
                "Sendai Framework for Disaster Risk Reduction (2015-2030): Adopted at 3rd UN World Conference in Japan; 4 priorities and 7 global targets shifting paradigm from reactive relief to proactive risk reduction ('Build Back Better')."
            ],
            summary: "Comprehensive breakdown of India's disaster management legislation, institutional hierarchy, disaster relief funds, and the global Sendai Framework.",
            content: `## 1. Disaster Management Architecture, Legislation & Global Frameworks

The 2004 Indian Ocean Tsunami catalyzed a paradigm shift in Indian disaster governance, transforming policy from post-event reactive relief into proactive disaster risk reduction, preparedness, and mitigation.

### 1.1 The Disaster Management Act, 2005: 3-Tier Statutory Machinery
Enacted on **December 26, 2005**, the Disaster Management Act creates a synchronized institutional hierarchy:

| Level | Statutory Body | Chairperson | Key Operational Role |
|---|---|---|---|
| **National Level** | **NDMA** (National Disaster Management Authority) | **Prime Minister of India** | Lays down national policies, plans, and guidelines for disaster management (up to 9 members; Vice-Chairman has Cabinet Minister rank). |
| **National Executive** | **NEC** (National Executive Committee) | **Union Home Secretary** | Coordinates and monitors implementation of the National Policy; prepares the National Plan. |
| **State Level** | **SDMA** (State Disaster Management Authority) | **Chief Minister of the State** | Approves State Disaster Management Plan; coordinates district preparedness. |
| **District Level** | **DDMA** (District Disaster Management Authority) | **District Collector / Magistrate / DC** | Co-chaired by the elected Chairperson of the Zilla Parishad; direct executing agency on the ground. |

### 1.2 Specialized Operational Wings
- **National Disaster Response Force (NDRF)**:
  - Constituted under **Section 44** of the DM Act, 2005 as a specialized strike force capable of responding to natural calamities and CBRN (Chemical, Biological, Radiological, and Nuclear) emergencies.
  - Personnel drawn on deputation from Central Armed Police Forces (BSF, CRPF, CISF, ITBP, SSB, Assam Rifles). Motto: *Apad Seva Sadaiv*.
  - **10th Battalion of NDRF** is stationed at **Acharya Nagarjuna University campus, Guntur, Andhra Pradesh**, providing rapid coverage across AP and Telangana.
- **National Institute of Disaster Management (NIDM)**:
  - Statutory research, training, and capacity-building institute under Section 42 of the Act. Southern campus established at Kondapavuluru near Gannavaram, Andhra Pradesh.

### 1.3 The Sendai Framework for Disaster Risk Reduction (2015 - 2030)
Adopted at the 3rd UN World Conference on Disaster Risk Reduction in Sendai, Miyagi, Japan (March 2015), succeeding the Hyogo Framework for Action (2005-2015):
- **The 4 Priority Action Areas**:
  1. **Priority 1**: Understanding disaster risk in all its dimensions.
  2. **Priority 2**: Strengthening disaster risk governance to manage disaster risk.
  3. **Priority 3**: Investing in disaster risk reduction for resilience (structural and non-structural measures).
  4. **Priority 4**: Enhancing disaster preparedness for effective response and to **"Build Back Better"** in recovery, rehabilitation, and reconstruction.
- **PM's 10-Point Agenda on DRR**: Formulated by Prime Minister Modi during the 2016 Asian Ministerial Conference on DRR, aligning India's national development schemes with Sendai goals.`
        },
        {
            id: "u8-topic-2",
            heading: "2. Major Natural Hazards & Vulnerability Profile of Andhra Pradesh (Cyclones, Floods)",
            tag: "AP Hazards & Vulnerability • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Coastal Hazard Profile: AP's 974 km coastline is among the most cyclone-vulnerable regions in the world; ~44% of AP's geographical area is vulnerable to tropical cyclones and storm surges.",
                "Bay of Bengal Cyclogenesis: Bay of Bengal generates 4-5 times more tropical cyclones than the Arabian Sea due to warmer Sea Surface Temperatures (SST > 26.5°C), high humidity, and freshwater runoff.",
                "IMD Cyclone Classification: Low Pressure → Depression → Deep Depression → Cyclonic Storm (62-88 km/h) → Severe CS → Very Severe CS → Extremely Severe CS → Super Cyclonic Storm (winds >= 222 km/h).",
                "Historic AP Disasters: Diviseema Cyclone 1977 (over 10,000 casualties from a 6-meter storm surge in Krishna district); Cyclone Hudhud 2014 (devastated Visakhapatnam); Cyclone Michaung 2023.",
                "Riverine & Urban Floods: Godavari flash floods (Prakasam/Sir Arthur Cotton barrages discharge over 20-25 lakh cusecs); Budameru flash floods in Vijayawada (2024); Rayalaseema semi-arid droughts."
            ],
            summary: "Comprehensive scientific analysis of tropical cyclogenesis in the Bay of Bengal, storm surge dynamics, delta flood hydrology, and multi-hazard vulnerability in Andhra Pradesh.",
            content: `## 2. Hazard Vulnerability Profile of Andhra Pradesh

Andhra Pradesh experiences multi-hazard vulnerability owing to its extensive low-lying coastline, delta river confluences, and semi-arid inland tracts.

### 2.1 Tropical Cyclones & Bay of Bengal Dynamics
Tropical cyclones are warm-core, low-pressure atmospheric vortex systems characterized by spiral convective cloud bands rotating anticlockwise in the Northern Hemisphere.

#### Prerequisites for Tropical Cyclogenesis
1. **Sea Surface Temperature (SST)**: Warm ocean waters exceeding **$+26.5^\\circ\\text{C}$** up to a depth of $50\\text{ metres}$.
2. **Coriolis Force**: Must be strong enough to create a cyclonic vortex (cannot form between $0^\\circ - 5^\\circ$ latitude of the equator).
3. **Low Vertical Wind Shear**: Minimal variation in wind speed and direction between lower and upper troposphere.
4. **Pre-existing Low-Pressure Disturbance**: An atmospheric wave or low-pressure trough.

#### India Meteorological Department (IMD) Cyclone Intensity Scale
| Classification | Sustained Wind Speed (knots) | Wind Speed (km/h) | Potential Damage Category |
|---|---|---|---|
| **Low Pressure Area** | $<17\\text{ knots}$ | $<31\\text{ km/h}$ | Incipient low |
| **Depression** | $17 - 27\\text{ knots}$ | $31 - 49\\text{ km/h}$ | Squally weather |
| **Deep Depression** | $28 - 33\\text{ knots}$ | $50 - 61\\text{ km/h}$ | Heavy rainfall bands |
| **Cyclonic Storm (CS)** | $34 - 47\\text{ knots}$ | **$62 - 88\\text{ km/h}$** | Minor infrastructure damage |
| **Severe Cyclonic Storm (SCS)** | $48 - 63\\text{ knots}$ | **$89 - 117\\text{ km/h}$** | Uprooting of trees, thatch blown |
| **Very Severe Cyclonic Storm (VSCS)** | $64 - 89\\text{ knots}$ | **$118 - 166\\text{ km/h}$** | Extensive structural damage |
| **Extremely Severe Cyclonic Storm (ESCS)** | $90 - 119\\text{ knots}$ | **$167 - 221\\text{ km/h}$** | Catastrophic devastation (e.g., Hudhud) |
| **Super Cyclonic Storm (SuCS)** | $\\ge 120\\text{ knots}$ | **$\\ge 222\\text{ km/h}$** | Extreme destruction (e.g., 1977 Diviseema, 1999 Odisha) |

### 2.2 Historic Milestones in AP Cyclone Disasters
- **1977 Diviseema Super Cyclone (November 19, 1977)**:
  - Struck Diviseema (Krishna district) with sustained winds over $200\\text{ km/h}$ and an unprecedented **$6\\text{-metre high storm surge}$** that swept $12\\text{ km}$ inland.
  - Over **10,000 human lives lost**; transformed India's coastal cyclone warning protocols, leading to the construction of permanent elevated cyclone shelters.
- **2014 Cyclone Hudhud (October 12, 2014)**:
  - Made landfall directly over **Visakhapatnam City** as a Category-4 equivalent Very Severe Cyclonic Storm ($205\\text{ km/h}$).
  - Caused colossal structural, airport, and electrical grid devastation (>₹21,000 Crore damage), but precise early warnings minimized casualties.

### 2.3 Floods and Droughts in Andhra Pradesh
- **Riverine Floods**: The combined lower deltas of the Godavari and Krishna rivers are vulnerable to massive inundations during peak monsoon months (August-September). High discharges through the Polavaram, Dowleswaram, and Prakasam barrages create backwater submergence.
- **Urban & Riverine Flash Floods (Vijayawada - 2024)**: The overflowing of the **Budameru Rivulet** (known historically as the "Sorrow of Krishna") inundated extensive municipal divisions of Vijayawada.
- **Droughts in Rayalaseema**: Anantapur, Sri Sathya Sai, and Kurnool lie in the rain-shadow of the Western Ghats, receiving less than $550\\text{ mm}$ of average annual rainfall; acute groundwater depletion necessitates long-term lift irrigation (HNSS).`
        },
        {
            id: "u8-topic-3",
            heading: "3. Disaster Preparedness, Early Warning Systems & Incident Response",
            tag: "Disaster Preparedness • Core",
            readTime: "22 mins",
            keyTakeaways: [
                "Early Warning Systems (EWS): IMD 4-stage cyclone warning system — Pre-Cyclone Watch (72h), Cyclone Alert (Yellow - 48h), Cyclone Warning (Orange - 24h), Post-Landfall Outlook (Red - 12h before landfall).",
                "Color-Coded Weather Alerts: Green (No warning - all clear), Yellow (Be updated - watches), Orange (Be prepared - severe conditions), Red (Take action - extreme danger).",
                "Structural Mitigation: Multi-Purpose Cyclone Shelters (MPCS) constructed under National Cyclone Risk Mitigation Project (NCRMP); saline embankments and coastal shelterbelts (Casuarina and Mangroves).",
                "Incident Response System (IRS): Standardized incident management system adapted from US ICS; designates Incident Commander (IC), Planning, Operations, and Logistics sections.",
                "Tsunami Early Warning: Indian National Centre for Ocean Information Services (INCOIS - Hyderabad); issues real-time alerts within 10 minutes of undersea earthquakes."
            ],
            summary: "Comprehensive guide to multi-stage early warning dissemination, color-coded meteorological alerts, coastal structural mitigation, and Incident Response System protocols.",
            content: `## 3. Early Warning Systems, Disaster Preparedness & Crisis Operations

Preparedness involves continuous risk assessment, structural mitigation, multi-agency drills, and high-fidelity real-time early warning dissemination.

### 3.1 IMD Cyclone Warning Protocol & Colour-Coded Weather Bulletins
The India Meteorological Department (IMD) issues specialized maritime and cyclone bulletins across **4 distinct stages**:
1. **Pre-Cyclone Watch**: Issued at least **72 hours in advance** by Area Cyclone Warning Centres (ACWCs) or Cyclone Warning Centres (CWCs - Visakhapatnam for AP coast) when a depression forms.
2. **Cyclone Alert (Yellow Message)**: Issued at least **48 hours in advance** indicating the coastal districts expected to experience adverse weather.
3. **Cyclone Warning (Orange Message)**: Issued at least **24 hours in advance**, detailing the precise landfall point, intensity, and storm surge height.
4. **Post-Landfall Outlook (Red Message)**: Issued at least **12 hours in advance of landfall**, forecasting wind devastation and inland rain-induced inundations.

#### IMD Color-Coded Warning Hierarchy
| Warning Color Code | Action Description | Meaning for Public & Administration |
|---|---|---|
| **Green** | **No Warning** | Weather is normal; no adverse conditions expected. |
| **Yellow** | **Be Updated / Watch** | Potentially severe weather; authorities must monitor situation and prepare contingency plans. |
| **Orange** | **Be Prepared / Alert** | High probability of severe weather disrupting transport, power, and communications; evacuations initiated. |
| **Red** | **Take Action / Warning** | Extremely severe weather imminent with severe threat to life and property; total administrative mobilization. |

### 3.2 Indian Tsunami Early Warning System (ITEWS - INCOIS)
- Established post-2004 tsunami at the **Indian National Centre for Ocean Information Services (INCOIS)**, an autonomous body under the Ministry of Earth Sciences (MoES) in Hyderabad.
- Utilises a network of Bottom Pressure Recorders (BPRs - Tsunami buoys), coastal tide gauges, and seismic stations.
- Capable of detecting mega tsunamigenic undersea earthquakes ($M_w \\ge 6.5$) in the Andaman-Sumatra trench and Makran subduction zone, issuing nationwide bulletins within **10 minutes**.

### 3.3 The Incident Response System (IRS)
- Recommended by the High Powered Committee (HPC) and formalized by NDMA to eliminate confusion during crisis operations.
- **Incident Commander (IC)**: Usually the District Collector at the district level or Revenue Divisional Officer (RDO) at the sub-division level.
- **The Core Sections**:
  - **Operations Section**: Executes rescue, debris clearance, medical triage, and mass evacuation.
  - **Planning Section**: Gathers spatial intelligence, prepares Action Plans, and tracks resource allocation.
  - **Logistics Section**: Procures food packets, clean water, tents, communication radios, fuel, and transport.`
        },
        {
            id: "u8-topic-4",
            heading: "4. Remote Sensing Fundamentals, Sensors & Space Applications in India",
            tag: "Remote Sensing • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "Remote Sensing Definition: Acquiring information about an object or phenomenon without making physical contact with it, using reflected or emitted electromagnetic radiation.",
                "Electromagnetic Spectrum (EMS): Visible (0.4-0.7 um), Near Infrared (NIR - 0.7-1.1 um - healthy vegetation shows high NIR reflectance due to mesophyll structure), Thermal Infrared (TIR - surface heat), Microwave (1mm-1m - all-weather, day-night SAR imaging).",
                "Sensors: Passive (detects natural sunlight/emission - multispectral cameras) vs Active (emits own radiation - RADAR, LiDAR).",
                "Satellite Orbits: Low Earth Orbit (LEO - 200-2,000 km), Sun-Synchronous Polar Orbit (SSO - passes over at the same local solar time daily; ideal for Earth observation), Geostationary Orbit (GEO - 35,786 km above equator, orbital period 24h, stationary relative to Earth; INSAT/GSAT weather monitoring).",
                "ISRO Remote Sensing Satellites: IRS-1A (1988), Resourcesat (agriculture/water), Cartosat (high-resolution stereo cartography), Oceansat (ocean color/winds), RISAT (Radar Imaging Satellite)."
            ],
            summary: "Comprehensive technical exposition of electromagnetic radiation principles, spectral signatures, sensor resolutions, satellite orbital mechanics, and ISRO's Earth observation fleet.",
            content: `## 4. Fundamentals of Remote Sensing & India's Earth Observation Programme

Remote sensing provides synoptic, repetitive, and multispectral Earth observation capabilities essential for disaster assessment, agriculture monitoring, and spatial planning.

### 4.1 Physics of Remote Sensing & Electromagnetic Radiation (EMR)
- **Spectral Energy Interactions**:
  All objects above absolute zero ($-273.15^\\circ\\text{C}$ or $0\\text{ K}$) emit electromagnetic energy governed by **Planck's Law** and **Stefan-Boltzmann Law** ($E = \\sigma T^4$).
- **The Four Resolutions of Remote Sensing**:
  1. **Spatial Resolution**: The size of the smallest area on the ground represented by a single pixel (e.g., Cartosat-3 has a panchromatic spatial resolution of $\\approx 0.28\\text{ metres}$).
  2. **Spectral Resolution**: The number and width of spectral bands captured across the EMS (Multispectral vs. Hyperspectral imaging).
  3. **Radiometric Resolution**: The sensor's sensitivity to fine differences in reflected energy, measured in bits ($8\\text{-bit} = 256\\text{ grey levels}$, $12\\text{-bit} = 4,096\\text{ levels}$).
  4. **Temporal Resolution**: The revisit time taken by the satellite to re-image the exact same geographical location (e.g., Resourcesat: 5 days with AWiFS, 24 days with LISS-III).

### 4.2 Spectral Reflectance Characteristics
- **Vegetation**: Healthy green leaves absorb blue ($0.45\\,\\mu\\text{m}$) and red ($0.65\\,\\mu\\text{m}$) light via chlorophyll for photosynthesis, while strongly reflecting **Green light ($0.55\\,\\mu\\text{m}$)** and scattering **Near-Infrared (NIR: $0.7 - 1.1\\,\\mu\\text{m}$)** due to internal cellular mesophyll structure.
- **Normalized Difference Vegetation Index (NDVI)**:
  $$\\text{NDVI} = \\frac{\\text{NIR} - \\text{Red}}{\\text{NIR} + \\text{Red}}$$
  - Values range from $-1$ to $+1$. Water bodies exhibit negative values ($-0.1$ to $-0.5$); bare soil yields low positive values ($0.1$ to $0.2$); dense, healthy forests yield high positive values ($0.6$ to $0.8$).

### 4.3 Satellite Orbits & Earth Observation
| Orbit Type | Altitude & Orbital Inclination | Orbital Period | Primary Mission Application |
|---|---|---|---|
| **Sun-Synchronous Polar Orbit (SSO)** | $600 - 800\\text{ km}$; near-polar inclination ($\\,\\approx 98^\\circ$) | $\\approx 90 - 100\\text{ minutes}$ | Passes over any given latitude at the **same local mean solar time**, providing identical solar illumination; used for **IRS, Cartosat, Resourcesat, Landsat, Sentinel**. |
| **Geostationary Orbit (GEO)** | **$35,786\\text{ km}$** directly above the Equator ($0^\\circ$ inclination) | **$24\\text{ hours}$** (matches Earth's rotation) | Satellite appears stationary over a fixed longitude; continuous 24/7 monitoring of weather, cloud dynamics, cyclones; **INSAT-3D, INSAT-3DR, GSAT**. |

### 4.4 ISRO Earth Observation (EO) Fleet
- **Cartosat Series**: Dedicated to high-resolution stereo cartographic mapping, urban cadastral surveys, and border surveillance.
- **Resourcesat Series (LISS-IV, LISS-III, AWiFS)**: Dedicated to agricultural crop acreage estimation, soil moisture, and forest mapping.
- **Oceansat Series**: Carries Ocean Colour Monitor (OCM) and Ku-band Scatterometer for sea-surface wind vectors, cyclone tracking, and marine fishery potential advisory (PFZ).
- **RISAT Series (Radar Imaging Satellites)**: C-band and X-band Synthetic Aperture Radar (SAR); penetrates cloud cover, haze, and rain, providing day-and-night imaging for flood inundation mapping.`
        },
        {
            id: "u8-topic-5",
            heading: "5. Geographic Information Systems (GIS), GPS/NavIC & Spatial Applications",
            tag: "GIS & NavIC • High-Yield",
            readTime: "22 mins",
            keyTakeaways: [
                "GIS Components: Hardware, Software, Spatial Data, People, and Analytical Methods; integrates spatial geographic location with attribute tabular data.",
                "Spatial Data Models: Vector (discrete geographic features represented as Points, Lines, Polygons) vs Raster (continuous surfaces represented as regular grid cells/pixels: elevation, temperature, satellite imagery).",
                "NavIC (Navigation with Indian Constellation / IRNSS): Regional satellite navigation system with 7 satellites (3 in Geostationary GEO, 4 in Geosynchronous GSO); covers India + 1,500 km beyond boundaries.",
                "Dual Navigation Services: Standard Positioning Service (SPS - civilian accuracy <10m) and Restricted Service (RS - encrypted military accuracy <5m).",
                "Bhuvan Geoportal: ISRO's indigenous web-GIS platform; powers national portals like National Database for Emergency Management (NDEM), School GIS, and MGNREGA asset geotagging."
            ],
            summary: "Comprehensive guide to GIS data architectures, spatial overlay analysis, global/regional navigation systems (GPS vs NavIC), and national web-GIS platforms.",
            content: `## 5. Geographic Information Systems (GIS), Spatial Analysis & NavIC Navigation

Geographic Information Systems (GIS) provide the analytical software framework that combines spatial geographic geometry with tabular attribute records to model, query, and visualize geographic patterns.

### 5.1 Vector vs. Raster Spatial Data Models
Spatial data in GIS is modeled through two primary digital representations:

| Characteristic | Vector Data Model | Raster Data Model |
|---|---|---|
| **Fundamental Geometry** | Defined by precise coordinate vertices ($X, Y$ pairs) forming **Points, Lines, and Polygons**. | Composed of a matrix of identical square **cells / pixels** arranged in rows and columns. |
| **Typical Real-World Features** | Discrete features: Borewells (Points), Roads / Rivers (Lines), District boundaries / Land parcels (Polygons). | Continuous surfaces: Elevation models (DEM), slope, land-surface temperature, satellite multispectral bands. |
| **Data Volume & Storage** | Compact file size; high positional accuracy. | Larger file size depending on pixel grid resolution. |
| **Spatial Analysis** | Topological overlay, network routing, buffering, proximity analysis. | Map algebra, cell-by-cell mathematical modeling, continuous surface interpolation. |

### 5.2 Key GIS Analytical Operations
- **Buffering**: Creating a zone of specified distance around a selected point, line, or polygon feature (e.g., identifying all hospitals within a $5\\text{ km}$ buffer of an industrial hazardous plant).
- **Spatial Overlay (Intersect / Union / Clip)**: Superimposing multiple independent spatial layers (e.g., combining Soil Type + Slope + Rainfall + Land Use to generate a Crop Suitability Map).
- **Digital Elevation Model (DEM)**: Digital 3D representation of terrain topography used to calculate watershed boundaries, stream order, slope gradient, and flood inundation zones.

### 5.3 NavIC: Navigation with Indian Constellation (IRNSS)
- **Autonomous Regional Satellite Navigation**: Designed by ISRO to provide accurate real-time positioning, velocity, and timing services independently of the US GPS, Russian GLONASS, European Galileo, or Chinese BeiDou.
- **Coverage Area**: Covers the entire Indian landmass and an extended primary service zone extending up to **$1,500\\text{ kilometres}$** beyond India's sovereign borders.
- **Constellation Architecture**:
  - Consists of **7 operational satellites** in space:
    - **3 Satellites in Geostationary Orbit (GEO)** at $32.5^\\circ\\text{E}, 83^\\circ\\text{E}$, and $129.5^\\circ\\text{E}$ longitudes over the equator.
    - **4 Satellites in Geosynchronous Orbit (GSO)** with an orbital inclination of $29^\\circ$, operating in pairs at $55^\\circ\\text{E}$ and $111.75^\\circ\\text{E}$.
- **Dual Services Provided**:
  1. **Standard Positioning Service (SPS)**: Unencrypted, open civilian signal providing positional accuracy better than **$10\\text{ metres}$** across the Indian territory.
  2. **Restricted Service (RS)**: Encrypted dual-frequency service reserved for armed forces, strategic agencies, and government maritime tracking.
- **Atomic Clock Standard**: Utilises high-precision Rubidium Atomic Clocks to ensure nanosecond time synchronisation.

### 5.4 ISRO Bhuvan Geoportal & National Spatial Infrastructure
- **Bhuvan Geoportal (ISRO / NRSC)**:
  - Indian Earth observation web portal visualizing multispectral satellite imagery, digital elevation models, and thematic spatial layers.
  - **National Database for Emergency Management (NDEM)**: Real-time decision-support system aggregating satellite flood overlays, forest fire alerts, cyclone tracks, and drought vulnerabilities for disaster managers.
  - **Yuktdhara**: Geospatial planning portal under Bhuvan for facilitating rural development planning under MGNREGA through spatial geotagging of physical assets.`
        }
    ]
};

async function run() {
    await saveUnitContent(2115, comprehensiveUnit8, "Comprehensive textbook-quality study eNotes covering Disaster Management Act 2005, NDMA, AP Cyclones, Early Warning IMD Alerts, Remote Sensing, Satellite Orbits, GIS, and NavIC/IRNSS.");
}

run()
    .then(() => {
        console.log("Unit 8 expansion complete!");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error expanding Unit 8:", err);
        process.exit(1);
    });
